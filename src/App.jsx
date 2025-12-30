import React, { useState, useEffect, useRef } from 'react';
import { Upload, Play, RefreshCw, Trophy, FileText, CheckCircle, XCircle, AlertCircle, Clock, Brain, User, CreditCard, Smile, Frown, Meh, StopCircle, Database, CloudUpload } from 'lucide-react';

// --- CONFIGURATION FOR INSTRUCTOR ---

// 1. Google Sheet ID สำหรับ "ดึงโจทย์" (ต้องตั้งแชร์เป็น Anyone with the link can view)
const INSTRUCTOR_SHEET_ID = "1ULpRF7WaVu_x1K-p53Z9Lol7y4jQK-Cs81KcicTnLj8"; 

// 2. Web App URL สำหรับ "ส่งคะแนน" (ได้จากการ Deploy ไฟล์ code.gs)
// *** นำ URL ที่ได้จากขั้นตอนที่ 1 มาใส่ในช่องว่างข้างล่างนี้ครับ ***
const INSTRUCTOR_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyjVQ_0c_s9-D3knS2RMbPBN2N2RrzesOld2DswkippXOU_TATePjjw-g1OM_54yM-a/exec"; 

// --- Components ---

const Button = ({ children, onClick, variant = 'primary', className = '', disabled = false }) => {
  const baseStyle = "px-6 py-3 rounded-xl font-bold transition-all duration-200 transform hover:scale-105 active:scale-95 flex items-center justify-center gap-2 shadow-lg";
  const variants = {
    primary: "bg-gradient-to-r from-blue-600 to-violet-600 text-white hover:shadow-blue-500/50",
    success: "bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:shadow-emerald-500/50",
    danger: "bg-gradient-to-r from-rose-500 to-red-600 text-white hover:shadow-rose-500/50",
    neutral: "bg-slate-700 text-slate-200 hover:bg-slate-600 hover:shadow-slate-500/30",
    outline: "border-2 border-slate-600 text-slate-300 hover:border-blue-500 hover:text-blue-400 bg-transparent"
  };

  return (
    <button 
      onClick={onClick} 
      disabled={disabled}
      className={`${baseStyle} ${variants[variant]} ${disabled ? 'opacity-50 cursor-not-allowed grayscale' : ''} ${className}`}
    >
      {children}
    </button>
  );
};

const Card = ({ children, className = '' }) => (
  <div className={`bg-slate-800/80 backdrop-blur-md border border-slate-700 rounded-2xl p-6 shadow-xl ${className}`}>
    {children}
  </div>
);

const Input = ({ label, icon: Icon, value, onChange, placeholder }) => (
  <div className="w-full">
    <label className="block text-sm font-medium text-slate-400 mb-1">{label}</label>
    <div className="relative">
      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
        <Icon className="h-5 w-5 text-slate-500" />
      </div>
      <input
        type="text"
        value={value}
        onChange={onChange}
        className="block w-full pl-10 pr-3 py-2.5 bg-slate-900/50 border border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white placeholder-slate-500 transition-colors"
        placeholder={placeholder}
      />
    </div>
  </div>
);

// --- Main App Component ---

export default function SentimentHero() {
  // Game States: 'menu', 'playing', 'finished'
  const [gameState, setGameState] = useState('menu');
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  
  // Submission State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState(null); // 'success' | 'error' | null

  // Player Info
  const [playerInfo, setPlayerInfo] = useState({ name: '', id: '' });

  // Timer Settings
  const QUESTION_TIME_LIMIT = 10; // 10 seconds per question to prevent AI usage
  const [timeLeft, setTimeLeft] = useState(QUESTION_TIME_LIMIT);
  
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [feedback, setFeedback] = useState(null); // 'correct' | 'wrong' | 'timeout'
  const [lastScoreResult, setLastScoreResult] = useState(null); // Store info about the last score gain
  const [shaking, setShaking] = useState(false);
  const [history, setHistory] = useState([]); // To track user answers

  // Default demo data (10 items)
  const defaultData = [
    { text: "บริการดีมาก ประทับใจสุดๆ", sentiment: "positive" },
    { text: "อาหารรสชาติแย่ ไม่สดเลย", sentiment: "negative" },
    { text: "วันนี้ฝนตก รถติดนิดหน่อย", sentiment: "neutral" },
    { text: "ชอบบรรยากาศร้านนี้จัง", sentiment: "positive" },
    { text: "พนักงานพูดจาไม่สุภาพ", sentiment: "negative" },
    { text: "ฉันซื้อคอมพิวเตอร์มาใหม่", sentiment: "neutral" },
    { text: "แอปพลิเคชันใช้งานง่าย ลื่นไหล", sentiment: "positive" },
    { text: "รอนานมาก เสียเวลา", sentiment: "negative" },
    { text: "สีของเสื้อตัวนี้คือสีแดง", sentiment: "neutral" },
    { text: "รักเลย คุ้มค่าราคามาก", sentiment: "positive" }
  ];

  const timerRef = useRef(null);

  // --- CSV Parsing Logic (Shared) ---
  const parseCSV = (text) => {
    try {
      const rows = text.split('\n').map(row => row.trim()).filter(row => row);
      let dataRows = rows;
      if (rows.length > 0) {
         const header = rows[0].toLowerCase();
         if (header.includes('sentiment') || header.includes('text') || header.includes('ข้อความ')) {
            dataRows = rows.slice(1);
         }
      }

      const parsedData = dataRows.map(row => {
        // Handle CSVs with quotes or simple commas
        const parts = row.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/); 
        if (parts.length < 2) return null;
        
        let sentimentRaw = parts[1].replace(/['"]+/g, '').trim().toLowerCase();
        // Normalize sentiment labels
        let sentiment = 'neutral';
        if (['positive', 'pos', 'good', '1', 'บวก'].includes(sentimentRaw)) sentiment = 'positive';
        if (['negative', 'neg', 'bad', '-1', 'ลบ'].includes(sentimentRaw)) sentiment = 'negative';

        return {
          text: parts[0].replace(/['"]+/g, '').trim(),
          sentiment: sentiment
        };
      }).filter(item => item !== null);

      return parsedData;
    } catch (err) {
      console.error("CSV Parse Error:", err);
      return [];
    }
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      const parsedData = parseCSV(text);

      if (parsedData.length > 0) {
        setQuestions(shuffleArray(parsedData));
        alert(`โหลดข้อมูลสำเร็จ! จำนวน ${parsedData.length} ข้อ`);
      } else {
        alert("ไม่พบข้อมูลที่ถูกต้องในไฟล์ CSV");
      }
    };
    reader.readAsText(file);
  };

  const handleGoogleSheetLoad = async () => {
    let sheetId = INSTRUCTOR_SHEET_ID;
    
    // If no ID is hardcoded, ask the user
    if (!sheetId) {
      const input = prompt("กรุณากรอก Google Sheet ID (ต้องตั้งค่าแชร์เป็น Anyone with the link):");
      if (!input) return;
      // Try to extract ID if they pasted a full URL
      const match = input.match(/\/d\/([a-zA-Z0-9-_]+)/);
      sheetId = match ? match[1] : input;
    }

    setIsLoading(true);
    try {
      // Using Google Visualization API query to get CSV
      const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv`;
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error("Network response was not ok");
      }

      const text = await response.text();
      const parsedData = parseCSV(text);

      if (parsedData.length > 0) {
        // สุ่มโจทย์ทันทีที่โหลด เพื่อให้แต่ละเครื่องได้ลำดับไม่เหมือนกัน
        setQuestions(shuffleArray(parsedData));
        alert(`โหลดข้อมูลจาก Google Sheet สำเร็จ! จำนวน ${parsedData.length} ข้อ`);
      } else {
        alert("โหลดสำเร็จแต่ไม่พบข้อมูล หรือรูปแบบข้อมูลไม่ถูกต้อง");
      }
    } catch (error) {
      console.error("Sheet Load Error:", error);
      alert("เกิดข้อผิดพลาดในการโหลด Google Sheet\nกรุณาตรวจสอบ ID และการตั้งค่าสิทธิ์ (Public/Anyone with link)");
    } finally {
      setIsLoading(false);
    }
  };

  const shuffleArray = (array) => {
    return [...array].sort(() => Math.random() - 0.5);
  };

  const useDemoData = () => {
    setQuestions(shuffleArray(defaultData));
    // Optional: Alert user that demo data is loaded
    // alert("โหลดข้อมูลทดลองสำเร็จ (10 ข้อ)");
  };

  // --- Game Logic ---

  const startGame = () => {
    if (!playerInfo.name.trim() || !playerInfo.id.trim()) {
      alert("กรุณากรอกชื่อและรหัสนักศึกษาก่อนเริ่มเกม");
      return;
    }

    // Auto load demo data if no questions loaded yet
    if (questions.length === 0) {
      setQuestions(shuffleArray(defaultData));
    }
    
    setGameState('playing');
    setScore(0);
    setCurrentIndex(0);
    setTimeLeft(QUESTION_TIME_LIMIT); 
    setCombo(0);
    setMaxCombo(0);
    setHistory([]);
    setFeedback(null);
    setLastScoreResult(null);
    setSubmitStatus(null);
  };

  // Timer Effect (Per Question)
  useEffect(() => {
    if (gameState === 'playing' && feedback === null) {
      timerRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            handleAnswer('timeout');
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timerRef.current);
  }, [gameState, currentIndex, feedback]);

  const endGame = () => {
    clearInterval(timerRef.current);
    setGameState('finished');
  };

  const handleAnswer = (selectedSentiment) => {
    clearInterval(timerRef.current); // Stop timer immediately
    
    const currentQ = questions[currentIndex];
    
    let isCorrect = false;
    let finalFeedback = 'wrong';

    if (selectedSentiment === 'timeout') {
      finalFeedback = 'timeout';
      isCorrect = false;
    } else {
      isCorrect = currentQ.sentiment === selectedSentiment;
      finalFeedback = isCorrect ? 'correct' : 'wrong';
    }

    // Record history
    setHistory(prev => [...prev, { 
      ...currentQ, 
      userAnswer: selectedSentiment === 'timeout' ? 'หมดเวลา' : selectedSentiment, 
      isCorrect 
    }]);

    if (isCorrect) {
      // Score calculation logic: 3-2-1 Speed Multiplier
      let speedMultiplier = 1;
      
      // QUESTION_TIME_LIMIT is 10
      // 0-3s elapsed (7-10s left) -> x3
      // 3-6s elapsed (4-7s left) -> x2
      // 6-10s elapsed (<4s left) -> x1
      if (timeLeft >= 7) {
        speedMultiplier = 3;
      } else if (timeLeft >= 4) {
        speedMultiplier = 2;
      } else {
        speedMultiplier = 1;
      }

      const baseScore = 100;
      const points = (baseScore * speedMultiplier) + (combo * 10);
      
      setScore(prev => prev + points);
      setCombo(prev => {
        const newCombo = prev + 1;
        if (newCombo > maxCombo) setMaxCombo(newCombo);
        return newCombo;
      });
      setFeedback('correct');
      setLastScoreResult({ multiplier: speedMultiplier, points: points });
    } else {
      setCombo(0);
      setFeedback(finalFeedback);
      setShaking(true);
      setLastScoreResult(null);
      setTimeout(() => setShaking(false), 500);
    }

    // Next Question delay
    setTimeout(() => {
      setFeedback(null);
      setLastScoreResult(null);
      setTimeLeft(QUESTION_TIME_LIMIT); // Reset timer for next question
      if (currentIndex < questions.length - 1) {
        setCurrentIndex(prev => prev + 1);
      } else {
        endGame();
      }
    }, 1500); // Wait 1.5s to show feedback
  };

  const submitScoreToTeacher = async () => {
    if (!INSTRUCTOR_SCRIPT_URL) {
      alert("ไม่พบ URL สำหรับส่งคะแนน (INSTRUCTOR_SCRIPT_URL) กรุณาแจ้งอาจารย์ผู้สอนให้ระบุ URL");
      return;
    }

    setIsSubmitting(true);
    setSubmitStatus(null);

    const correctCount = history.filter(h => h.isCorrect).length;
    const accuracy = Math.round((correctCount / history.length) * 100) || 0;

    const payload = {
      name: playerInfo.name,
      id: playerInfo.id,
      score: score,
      accuracy: accuracy,
      maxCombo: maxCombo,
      details: history.map(h => ({
        q: h.text,
        ans: h.userAnswer,
        correct: h.isCorrect,
        key: h.sentiment
      }))
    };

    try {
      // ส่งข้อมูลไปยัง Google Apps Script
      const response = await fetch(INSTRUCTOR_SCRIPT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8', 
        },
        body: JSON.stringify(payload)
      });

      const result = await response.json();
      
      if (result.result === 'success') {
        setSubmitStatus('success');
      } else {
        throw new Error(result.error || 'Submission failed');
      }
    } catch (error) {
      console.error("Submission Error:", error);
      // Fallback: บางครั้ง Apps Script สำเร็จแต่ Browser บล็อก response (CORS opaque)
      // ให้ถือว่าอาจจะสำเร็จและแจ้งผู้ใช้ให้ตรวจสอบ
      alert("การเชื่อมต่อมีปัญหา หากที่ Google Sheet ยังไม่มีคะแนนขึ้น ให้ลองกดส่งใหม่อีกครั้ง");
      setSubmitStatus('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Keyboard support
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (gameState !== 'playing' || feedback !== null) return;
      if (e.key === 'ArrowLeft') handleAnswer('negative');
      if (e.key === 'ArrowDown') handleAnswer('neutral');
      if (e.key === 'ArrowRight') handleAnswer('positive');
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [gameState, currentIndex, feedback]);

  // --- Screens ---

  const renderMenu = () => (
    <div className="flex flex-col items-center justify-center space-y-8 animate-fade-in text-center max-w-2xl mx-auto w-full px-4">
      <div className="relative">
        <div className="absolute -inset-1 bg-gradient-to-r from-pink-600 to-purple-600 rounded-full blur opacity-75 animate-pulse"></div>
        <div className="relative bg-slate-900 rounded-full p-6">
          <Brain size={64} className="text-white" />
        </div>
      </div>
      
      <div>
        <h1 className="text-4xl md:text-5xl font-extrabold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 mb-2">
          Sentiment Hero
        </h1>
        {/* ADDED: By AJ.Seree */}
        <h2 className="text-2xl font-bold text-slate-300 mt-2">By AJ.Seree</h2>
        <p className="text-slate-400 text-lg mt-2">เกมทดสอบวิเคราะห์อารมณ์ข้อความ</p>
      </div>

      <Card className="w-full max-w-lg space-y-6 text-left">
        <h3 className="text-xl font-bold text-white flex items-center gap-2 border-b border-slate-700 pb-2">
          <User size={20} className="text-blue-400"/> 
          ลงทะเบียนผู้เล่น
        </h3>
        
        <div className="space-y-4">
          <Input 
            label="ชื่อ-นามสกุล (เฉพาะตัวอักษรไทย/อังกฤษ)" 
            icon={User} 
            placeholder="เช่น นายรักเรียน ขยันยิ่ง"
            value={playerInfo.name}
            onChange={(e) => {
                // ADDED: Name validation (Only allow Thai/English letters and spaces)
                const val = e.target.value;
                if (val === '' || /^[a-zA-Z\u0E00-\u0E7F\s]+$/.test(val)) {
                    setPlayerInfo({...playerInfo, name: val});
                }
            }}
          />
          <Input 
            label="รหัสนักศึกษา" 
            icon={CreditCard} 
            placeholder="เช่น 66010123"
            value={playerInfo.id}
            onChange={(e) => setPlayerInfo({...playerInfo, id: e.target.value})}
          />
        </div>

        <div className="space-y-3 pt-4 border-t border-slate-700">
          <p className="text-sm text-slate-400 text-center">
            เลือกแหล่งข้อมูลโจทย์
          </p>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
             {/* Google Sheet Button - Prominent */}
             <Button 
                variant="primary" 
                onClick={handleGoogleSheetLoad} 
                className={`col-span-1 sm:col-span-2 text-sm py-3 border border-blue-400/30 ${isLoading ? 'opacity-70' : ''}`}
                disabled={isLoading}
             >
              {isLoading ? (
                <RefreshCw size={18} className="animate-spin" />
              ) : (
                <Database size={18} />
              )}
              {INSTRUCTOR_SHEET_ID ? "โหลดโจทย์จากอาจารย์ (Google Sheet)" : "โหลดจาก Google Sheet"}
            </Button>

            <label className="flex-1 cursor-pointer group relative flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-700 hover:bg-slate-600 transition-all border border-slate-600 border-dashed hover:border-blue-400">
              <Upload size={18} className="text-slate-300 group-hover:text-blue-400" />
              <span className="text-slate-300 group-hover:text-white text-sm">อัปโหลด CSV</span>
              <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
            </label>
            
            {/* CHANGED: "ข้อมูลตัวอย่าง" to "ทดลอง" */}
            <Button variant="outline" onClick={useDemoData} className="flex-1 text-sm py-3">
              <RefreshCw size={18} /> ทดลอง (10 ข้อ)
            </Button>
          </div>
          
          {questions.length > 0 && (
            <div className="text-emerald-400 text-center text-sm font-medium bg-emerald-900/30 py-2 rounded-lg border border-emerald-500/30 flex items-center justify-center gap-2">
              <CheckCircle size={16}/> พร้อมเล่น: {questions.length} ข้อ
            </div>
          )}
        </div>

        <Button 
          onClick={startGame} 
          className="w-full text-lg shadow-blue-900/20 mt-2" 
          variant="success"
          disabled={!playerInfo.name || !playerInfo.id}
        >
          <Play size={24} fill="currentColor" /> เริ่มเกมทันที
        </Button>
      </Card>
    </div>
  );

  const renderGame = () => {
    const currentQ = questions[currentIndex];
    const progressPercent = ((currentIndex) / questions.length) * 100;
    const timePercent = (timeLeft / QUESTION_TIME_LIMIT) * 100;
    
    return (
      <div className="w-full max-w-4xl mx-auto space-y-6 animate-fade-in px-4">
        {/* Top Info Bar */}
        <div className="flex justify-between items-end px-2">
            <div className="text-sm text-slate-400">
                ผู้เล่น: <span className="text-white font-bold">{playerInfo.name}</span>
            </div>
            <div className="text-sm text-slate-400">
               ข้อที่ {currentIndex + 1} / {questions.length}
            </div>
        </div>

        {/* HUD */}
        <div className="flex justify-between items-center bg-slate-800/90 backdrop-blur rounded-xl p-4 border border-slate-700 shadow-lg relative overflow-hidden">
          {/* Timer Bar Background */}
          <div className="absolute bottom-0 left-0 h-1 bg-slate-700 w-full">
            <div 
                className={`h-full transition-all duration-1000 ease-linear ${timeLeft < 4 ? 'bg-red-500' : 'bg-blue-500'}`}
                style={{ width: `${timePercent}%` }}
            />
          </div>

          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg transition-colors ${timeLeft < 4 ? 'bg-red-500/20 text-red-400 animate-pulse' : 'bg-slate-700 text-blue-400'}`}>
              <Clock size={28} />
            </div>
            <div>
              <p className="text-xs text-slate-400 font-bold uppercase">เวลาข้อนี้</p>
              <p className={`text-3xl font-mono font-bold leading-none ${timeLeft < 4 ? 'text-red-400' : 'text-white'}`}>
                {timeLeft}<span className="text-sm ml-1 text-slate-500">s</span>
              </p>
            </div>
          </div>

          <div className="flex flex-col items-center">
             <div className="text-xs text-slate-400 font-bold uppercase tracking-wider">Combo</div>
             <div className={`text-3xl font-black italic transition-all ${combo > 1 ? 'text-yellow-400 scale-125' : 'text-slate-600 scale-100'}`}>
               x{combo}
             </div>
          </div>

          <div className="flex items-center gap-3 text-right">
            <div>
              <p className="text-xs text-slate-400 font-bold uppercase">คะแนน</p>
              <p className="text-2xl font-mono font-bold text-white">{score.toLocaleString()}</p>
            </div>
            <div className="bg-slate-700 p-2 rounded-lg">
              <Trophy className="text-yellow-400" size={24} />
            </div>
          </div>
        </div>

        {/* Game Area */}
        <div className="relative py-4">
          <Card className={`relative overflow-hidden min-h-[250px] flex items-center justify-center text-center transition-all duration-200 ${shaking ? 'animate-shake border-red-500' : ''}`}>
             
             {/* Feedback Overlay */}
             {feedback && (
               <div className={`absolute inset-0 z-20 flex flex-col items-center justify-center bg-opacity-95 backdrop-blur-md transition-all duration-300
                 ${feedback === 'correct' ? 'bg-emerald-900/90' : 'bg-rose-900/90'}`}>
                 
                 {feedback === 'correct' && (
                    <>
                        <CheckCircle size={80} className="text-emerald-400 animate-bounce-in mb-4" />
                        <h2 className="text-3xl font-bold text-white">ถูกต้อง!</h2>
                        {lastScoreResult && (
                          <div className="mt-4 text-center animate-fade-in">
                             <p className={`text-3xl font-black italic mb-1 drop-shadow-lg
                               ${lastScoreResult.multiplier === 3 ? 'text-yellow-400 scale-110' : 
                                 lastScoreResult.multiplier === 2 ? 'text-blue-300' : 'text-slate-300'}`}>
                               {lastScoreResult.multiplier === 3 ? '⚡ SPEED x3 ⚡' : 
                                lastScoreResult.multiplier === 2 ? '🚀 SPEED x2' : '👍 Speed x1'}
                             </p>
                             <p className="text-emerald-300 text-xl font-bold">+{lastScoreResult.points} คะแนน</p>
                          </div>
                        )}
                    </>
                 )}
                 {feedback === 'wrong' && (
                    <>
                        <XCircle size={80} className="text-rose-400 animate-bounce-in mb-4" />
                        <h2 className="text-3xl font-bold text-white">ผิดครับ!</h2>
                        <p className="text-rose-300 mt-2">คำตอบที่ถูกคือ: <span className="uppercase font-bold">{currentQ.sentiment}</span></p>
                    </>
                 )}
                 {feedback === 'timeout' && (
                    <>
                        <StopCircle size={80} className="text-orange-400 animate-bounce-in mb-4" />
                        <h2 className="text-3xl font-bold text-white">หมดเวลา!</h2>
                        <p className="text-orange-300 mt-2">คำตอบที่ถูกคือ: <span className="uppercase font-bold">{currentQ.sentiment}</span></p>
                    </>
                 )}
               </div>
             )}

             <div className="z-10 px-4 w-full">
               <h2 className="text-3xl md:text-5xl font-bold text-white leading-tight break-words">
                 "{currentQ?.text}"
               </h2>
             </div>
          </Card>
        </div>

        {/* Controls */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Button 
            variant="danger" 
            onClick={() => handleAnswer('negative')} 
            disabled={feedback !== null}
            className="h-24 text-xl group relative overflow-hidden transition-all hover:-translate-y-1"
          >
            <div className="flex flex-col items-center gap-2">
              <Frown size={32} className="text-white drop-shadow-md" />
              <div className="flex flex-col items-center leading-none">
                <span className="font-bold">Negative</span>
                <span className="text-sm opacity-80">(เชิงลบ)</span>
              </div>
            </div>
            <div className="absolute top-2 left-2 text-[10px] opacity-40 border border-white/30 rounded px-1 hidden md:block">←</div>
          </Button>

          <Button 
            variant="neutral" 
            onClick={() => handleAnswer('neutral')} 
            disabled={feedback !== null}
            className="h-24 text-xl group relative overflow-hidden border-2 border-slate-600 transition-all hover:-translate-y-1"
          >
             <div className="flex flex-col items-center gap-2">
              <Meh size={32} className="text-white drop-shadow-md" />
              <div className="flex flex-col items-center leading-none">
                <span className="font-bold">Neutral</span>
                <span className="text-sm opacity-80">(กลาง)</span>
              </div>
            </div>
            <div className="absolute top-2 left-2 text-[10px] opacity-40 border border-white/30 rounded px-1 hidden md:block">↓</div>
          </Button>

          <Button 
            variant="success" 
            onClick={() => handleAnswer('positive')} 
            disabled={feedback !== null}
            className="h-24 text-xl group relative overflow-hidden transition-all hover:-translate-y-1"
          >
            <div className="flex flex-col items-center gap-2">
              <Smile size={32} className="text-white drop-shadow-md" />
              <div className="flex flex-col items-center leading-none">
                <span className="font-bold">Positive</span>
                <span className="text-sm opacity-80">(เชิงบวก)</span>
              </div>
            </div>
            <div className="absolute top-2 right-2 text-[10px] opacity-40 border border-white/30 rounded px-1 hidden md:block">→</div>
          </Button>
        </div>
        
        <p className="text-center text-slate-500 text-sm mt-4">
            รีบตอบภายใน {QUESTION_TIME_LIMIT} วินาที!
        </p>
      </div>
    );
  };

  const renderResults = () => {
    const correctCount = history.filter(h => h.isCorrect).length;
    const accuracy = Math.round((correctCount / history.length) * 100) || 0;

    return (
      <div className="max-w-4xl mx-auto w-full animate-fade-in space-y-8 pb-10 px-4">
        <div className="text-center space-y-4">
          <div className="inline-block p-4 rounded-full bg-gradient-to-br from-yellow-400 to-orange-500 shadow-xl shadow-orange-500/20 mb-4">
            <Trophy size={48} className="text-white" />
          </div>
          <h2 className="text-4xl font-bold text-white">สรุปผลการทดสอบ</h2>
          
          <div className="inline-block bg-slate-800/50 px-6 py-3 rounded-xl border border-slate-700">
             <p className="text-slate-300">
                ผู้เล่น: <span className="text-white font-bold text-lg">{playerInfo.name}</span>
             </p>
             <p className="text-slate-400 text-sm">รหัส: {playerInfo.id}</p>
          </div>

          <div className="flex justify-center flex-wrap gap-8 mt-6">
            <div className="text-center">
              <p className="text-slate-400 text-sm uppercase font-bold">คะแนนรวม</p>
              <p className="text-4xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white to-slate-400">
                {score.toLocaleString()}
              </p>
            </div>
            <div className="text-center">
              <p className="text-slate-400 text-sm uppercase font-bold">ความแม่นยำ</p>
              <p className={`text-4xl font-black ${accuracy >= 80 ? 'text-emerald-400' : accuracy >= 50 ? 'text-yellow-400' : 'text-rose-400'}`}>
                {accuracy}%
              </p>
            </div>
            <div className="text-center">
              <p className="text-slate-400 text-sm uppercase font-bold">Max Combo</p>
              <p className="text-4xl font-black text-blue-400">{maxCombo}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="h-96 overflow-hidden flex flex-col">
            <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <AlertCircle size={20} className="text-rose-400"/> รายละเอียดข้อที่ผิด
            </h3>
            <div className="overflow-y-auto flex-1 pr-2 space-y-3 custom-scrollbar">
              {history.filter(h => !h.isCorrect).length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-500">
                  <CheckCircle size={48} className="mb-2 text-emerald-500/50"/>
                  <p>สุดยอด! คุณทำคะแนนได้เต็ม</p>
                </div>
              ) : (
                history.filter(h => !h.isCorrect).map((item, idx) => (
                  <div key={idx} className="bg-slate-900/50 p-3 rounded-lg border-l-4 border-rose-500 text-left">
                    <p className="text-white font-medium mb-1 line-clamp-2">"{item.text}"</p>
                    <div className="flex justify-between text-xs mt-2">
                      <span className="text-rose-400 bg-rose-400/10 px-2 py-1 rounded">ตอบ: {item.userAnswer}</span>
                      <span className="text-emerald-400 bg-emerald-400/10 px-2 py-1 rounded">เฉลย: {item.sentiment}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card className="flex flex-col justify-center items-center gap-6">
            <div className="text-center space-y-2">
              <h3 className="text-white font-bold text-lg">บันทึกผลคะแนน</h3>
              <p className="text-slate-400 text-sm">ส่งคะแนนให้อาจารย์ หรือโหลดเก็บไว้เอง</p>
            </div>
            
            {/* ปุ่มส่งคะแนนให้อาจารย์ */}
            <div className="w-full max-w-xs space-y-3">
               {submitStatus === 'success' ? (
                 <div className="bg-emerald-500/20 border border-emerald-500/50 rounded-xl p-4 text-center text-emerald-300 flex flex-col items-center gap-2 animate-fade-in">
                    <CheckCircle size={32} />
                    <span className="font-bold">ส่งคะแนนเรียบร้อยแล้ว!</span>
                 </div>
               ) : (
                 <Button 
                    onClick={submitScoreToTeacher} 
                    variant="primary" 
                    className={`w-full ${!INSTRUCTOR_SCRIPT_URL ? 'opacity-50 cursor-not-allowed' : ''}`}
                    disabled={isSubmitting || !INSTRUCTOR_SCRIPT_URL}
                  >
                   {isSubmitting ? <RefreshCw size={20} className="animate-spin" /> : <CloudUpload size={20} />}
                   {isSubmitting ? "กำลังส่งข้อมูล..." : "ส่งคะแนนเข้า Google Sheet"}
                 </Button>
               )}
            </div>

            <div className="w-full h-px bg-slate-700/50"></div>

            <Button onClick={() => {
              const exportData = {
                player: playerInfo,
                score: score,
                accuracy: accuracy,
                timestamp: new Date().toLocaleString(),
                details: history
              };
              const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportData, null, 2));
              const downloadAnchorNode = document.createElement('a');
              downloadAnchorNode.setAttribute("href",     dataStr);
              downloadAnchorNode.setAttribute("download", `sentiment_result_${playerInfo.id}.json`);
              document.body.appendChild(downloadAnchorNode);
              downloadAnchorNode.click();
              downloadAnchorNode.remove();
            }} variant="outline" className="w-full max-w-xs">
              <FileText size={20} /> ดาวน์โหลดผล (JSON)
            </Button>

            <Button onClick={() => setGameState('menu')} variant="outline" className="w-full max-w-xs">
              <RefreshCw size={20} /> กลับไปหน้าเมนู
            </Button>
          </Card>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans selection:bg-blue-500/30">
       {/* Background Effects */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_50%_0%,rgba(120,50,255,0.1),transparent_50%)]"></div>
        <div className="absolute top-[20%] right-[10%] w-72 h-72 bg-blue-600/10 rounded-full blur-3xl animate-pulse-slow"></div>
        <div className="absolute bottom-[10%] left-[5%] w-96 h-96 bg-purple-600/10 rounded-full blur-3xl animate-pulse-slow delay-1000"></div>
      </div>

      <div className="relative z-10 container mx-auto px-4 py-8 min-h-screen flex flex-col">
        {/* Header (Simplified) */}
        {gameState !== 'menu' && (
          <header className="flex justify-between items-center mb-6 opacity-50 hover:opacity-100 transition-opacity px-2">
            <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-400 cursor-pointer" onClick={() => setGameState('menu')}>
              Sentiment Hero
            </h1>
            <Button variant="outline" className="py-1 px-3 text-xs border-slate-700" onClick={() => setGameState('menu')}>
              ออกเกม
            </Button>
          </header>
        )}

        {/* Content */}
        <main className="flex-1 flex flex-col justify-center">
          {gameState === 'menu' && renderMenu()}
          {gameState === 'playing' && renderGame()}
          {gameState === 'finished' && renderResults()}
        </main>
        
        {/* Footer */}
        <footer className="mt-8 text-center text-slate-600 text-sm">
          <p>© Sentiment Analysis Learning Game for Students</p>
        </footer>
      </div>

      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-5px); }
          75% { transform: translateX(5px); }
        }
        .animate-shake { animation: shake 0.4s cubic-bezier(.36,.07,.19,.97) both; }
        
        @keyframes bounceIn {
          0% { transform: scale(0); opacity: 0; }
          60% { transform: scale(1.2); opacity: 1; }
          100% { transform: scale(1); }
        }
        .animate-bounce-in { animation: bounceIn 0.4s cubic-bezier(0.68, -0.55, 0.265, 1.55) both; }

        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in { animation: fadeIn 0.5s ease-out forwards; }

        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { bg: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #475569; border-radius: 20px; }
      `}</style>
    </div>
  );
}