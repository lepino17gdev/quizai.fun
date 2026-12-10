
import React, { useState, useEffect, useRef, useLayoutEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Course } from '../types';
import { dbService } from '../services/dbService';
// import { useAuth } from '../services/AuthContext';

interface Step {
  id: string;
  targetId?: string;
  title: string;
  text: string;
  emoji: string;
  btn: string;
}

const VoucherModal: React.FC<{ onClose: () => void; onApply: () => void }> = ({ onClose, onApply }) => {
  const [code, setCode] = useState('');
  const [error, setError] = useState(false);

  const handleApply = () => {
    if (code.trim().toUpperCase() === 'VENTAN') {
      onApply();
    } else {
      setError(true);
      setTimeout(() => setError(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-[150] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-[2.5rem] w-full max-w-sm p-8 shadow-2xl animate-in zoom-in duration-300">
        <div className="text-center mb-8">
          <div className="text-5xl mb-4">🎟️</div>
          <h3 className="text-2xl font-black text-slate-900">Enter Voucher</h3>
          <p className="text-slate-500 text-sm font-medium mt-1">Unlock unlimited quizzes and questions.</p>
        </div>
        <input 
          type="text" 
          placeholder="Enter code..." 
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className={`w-full px-6 py-4 bg-slate-50 border-2 rounded-2xl font-black text-center text-xl tracking-widest outline-none transition-all ${error ? 'border-red-500 bg-red-50 animate-bounce' : 'border-slate-100 focus:border-indigo-600'}`}
        />
        <div className="mt-8 flex flex-col gap-3">
          <button onClick={handleApply} className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-black text-lg shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-95">Apply Voucher</button>
          <button onClick={onClose} className="w-full py-2 text-slate-400 font-bold text-xs uppercase tracking-widest hover:text-slate-600 transition-colors">Cancel</button>
        </div>
      </div>
    </div>
  );
};

const TutorialOverlay: React.FC<{ onClose: () => void; hasCourses: boolean }> = ({ onClose, hasCourses }) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  
  const steps = useMemo(() => {
    const baseSteps: Step[] = [
      {
        id: 'welcome',
        emoji: '👋',
        title: 'Welcome to QuizAI!',
        text: 'This is your Dashboard. It\'s where you manage your library and launch live learning sessions.',
        btn: 'Start Tour'
      },
      {
        id: 'join',
        targetId: 'join-btn-nav',
        emoji: '🎮',
        title: 'Joining a Game?',
        text: 'If you are a student or player, click this to enter a Game PIN and join a session hosted by someone else.',
        btn: 'Next'
      },
      {
        id: 'create',
        targetId: 'create-btn',
        emoji: '🪄',
        title: 'Create Your Quiz',
        text: 'Click here to use Gemini AI. You can upload any PDF or just type a topic to generate questions in seconds.',
        btn: 'Next'
      }
    ];

    const courseSteps: Step[] = [
      {
        id: 'host',
        targetId: 'host-btn-0',
        emoji: '📡',
        title: 'Host a Live Battle',
        text: 'Ready to play? This button generates a PIN and QR code for your players to join you instantly.',
        btn: 'Next'
      },
      {
        id: 'refine',
        targetId: 'edit-btn-0',
        emoji: '✍️',
        title: 'The Editor',
        text: 'Click the pencil to customize your quiz. You can add AI-drawn diagrams, sketches, or edit text here.',
        btn: 'Got it!'
      }
    ];

    const finalSteps: Step[] = [
      {
        id: 'ready',
        emoji: '🏆',
        title: 'All Set!',
        text: 'You\'re now a QuizAI Master. Create your first quiz or join an existing game to begin.',
        btn: 'Finish'
      }
    ];

    return [...baseSteps, ...(hasCourses ? courseSteps : []), ...finalSteps];
  }, [hasCourses]);

  const current = steps[stepIndex];

  useLayoutEffect(() => {
    const updateCoords = () => {
      if (current.targetId) {
        const el = document.getElementById(current.targetId);
        if (el) {
          const rect = el.getBoundingClientRect();
          const newCoords = {
            top: rect.top + window.scrollY,
            left: rect.left + window.scrollX,
            width: rect.width,
            height: rect.height,
          };
          
          setCoords(prev => {
            if (!prev) return newCoords;
            if (prev.top === newCoords.top && prev.left === newCoords.left && 
                prev.width === newCoords.width && prev.height === newCoords.height) {
              return prev;
            }
            return newCoords;
          });
        }
      } else {
        setCoords(null);
      }
    };

    updateCoords();
    const timer = setTimeout(updateCoords, 100);

    window.addEventListener('resize', updateCoords);
    window.addEventListener('scroll', updateCoords);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', updateCoords);
      window.removeEventListener('scroll', updateCoords);
    };
  }, [current.targetId, stepIndex]);

  return (
    <div className="fixed inset-0 z-[100] font-outfit overflow-hidden pointer-events-none">
      <div 
        className="absolute inset-0 bg-slate-900/70 backdrop-blur-[1px] transition-all duration-500 pointer-events-auto"
        style={{
          clipPath: coords 
            ? `polygon(0% 0%, 0% 100%, ${coords.left}px 100%, ${coords.left}px ${coords.top}px, ${coords.left + coords.width}px ${coords.top}px, ${coords.left + coords.width}px ${coords.top + coords.height}px, ${coords.left}px ${coords.top + coords.height}px, ${coords.left}px 100%, 100% 100%, 100% 0%)`
            : 'none'
        }}
      />

      {coords && (
        <div 
          className="absolute border-4 border-indigo-400 rounded-2xl pointer-events-none transition-all duration-500 animate-pulse shadow-[0_0_40px_rgba(129,140,248,0.6)] z-[101]"
          style={{
            top: coords.top - 8,
            left: coords.left - 8,
            width: coords.width + 16,
            height: coords.height + 16,
          }}
        />
      )}

      <div 
        className={`absolute w-[calc(100%-40px)] max-w-sm transition-all duration-500 flex flex-col items-center z-[102] pointer-events-auto ${
          !coords ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2' : ''
        }`}
        style={coords ? {
          top: coords.top + coords.height + 24 > window.innerHeight - 320 ? coords.top - 280 : coords.top + coords.height + 24,
          left: Math.max(20, Math.min(window.innerWidth - 380, coords.left + coords.width / 2 - 192)),
        } : {}}
      >
        <div className="bg-white rounded-[2.5rem] shadow-2xl p-8 text-center animate-in zoom-in duration-300 border border-slate-100 w-full">
          <div className="text-5xl mb-6">{current.emoji}</div>
          <h3 className="text-2xl font-black text-slate-900 mb-3 tracking-tight">{current.title}</h3>
          <p className="text-slate-500 text-sm font-medium leading-relaxed mb-8">
            {current.text}
          </p>
          
          <div className="flex items-center justify-between gap-4">
             <div className="flex gap-1.5">
               {steps.map((_, i) => (
                 <div key={i} className={`h-1.5 rounded-full transition-all duration-300 ${i === stepIndex ? 'w-6 bg-indigo-600' : 'w-1.5 bg-slate-200'}`} />
               ))}
             </div>
             <div className="flex gap-2">
                <button 
                  onClick={onClose} 
                  className="px-4 py-2 text-slate-400 font-bold text-xs hover:text-slate-600 transition-colors"
                >
                  Skip
                </button>
                <button 
                  onClick={() => {
                    if (stepIndex < steps.length - 1) setStepIndex(stepIndex + 1);
                    else onClose();
                  }}
                  className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-black text-sm shadow-lg shadow-indigo-100 active:scale-95 transition-all"
                >
                  {current.btn}
                </button>
             </div>
          </div>
        </div>
        
        {coords && (
          <div 
            className={`w-6 h-6 bg-white rotate-45 absolute -z-10 ${
              coords.top + coords.height + 24 > window.innerHeight - 320 ? '-bottom-3' : '-top-3'
            }`}
          />
        )}
      </div>
    </div>
  );
};

const Dashboard: React.FC = () => {
  const [courses, setCourses] = useState<Course[]>([]);
  // const { user, profile } = useAuth();
  const [showTutorial, setShowTutorial] = useState(false);
  const [showVoucher, setShowVoucher] = useState(false);
  const [isUnlimited, setIsUnlimited] = useState(() => localStorage.getItem('quiz_ai_voucher_active') === 'true');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const userId = localStorage.getItem('quiz_ai_user_session') || 'local_guest';
  const MAX_QUIZZES = 5;

  const loadCourses = async () => {
    const saved = await dbService.getQuizzesByUserId(userId);
    setCourses(saved);
  };

  useEffect(() => {
    loadCourses();
    setIsUnlimited(localStorage.getItem('quiz_ai_voucher_active') === 'true');
    const tutorialSeen = localStorage.getItem('quiz_tutorial_seen');
    if (!tutorialSeen) {
      setTimeout(() => setShowTutorial(true), 1500);
    }
  }, [userId]);

  const handleCloseTutorial = () => {
    localStorage.setItem('quiz_tutorial_seen', 'true');
    setShowTutorial(false);
  };

  const handleApplyVoucher = () => {
    localStorage.setItem('quiz_ai_voucher_active', 'true');
    setIsUnlimited(true);
    setShowVoucher(false);
  };

  const deleteCourse = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this quiz?")) return;
    await dbService.deleteQuiz(userId, id);
    loadCourses();
  };

  const startHosting = (courseId: string) => {
    const pin = Math.floor(100000 + Math.random() * 900000).toString();
    navigate(`/game/${courseId}?pin=${pin}`);
  };

  const exportLibrary = () => {
    if (courses.length === 0) {
      alert("No quizzes to export.");
      return;
    }
    const data = JSON.stringify(courses, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `quizai-library-${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const importLibrary = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const importedQuizzes = JSON.parse(text);
      if (!Array.isArray(importedQuizzes)) throw new Error("Invalid format");

      for (const quiz of importedQuizzes) {
        // Basic validation: must have id and questions
        if (quiz.id && Array.isArray(quiz.questions)) {
          await dbService.saveQuiz({ ...quiz, userId: userId });
        }
      }
      await loadCourses();
      alert(`Imported ${importedQuizzes.length} quizzes successfully!`);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      console.error(err);
      alert("Failed to import library. Please ensure the file is a valid QuizAI export JSON.");
    }
  };

  const isAtLimit = !isUnlimited && courses.length >= MAX_QUIZZES;

  return (
    <div className="max-w-7xl mx-auto px-4 py-12 sm:px-6 lg:px-8 font-outfit relative">
      {showTutorial && <TutorialOverlay onClose={handleCloseTutorial} hasCourses={courses.length > 0} />}
      {showVoucher && <VoucherModal onClose={() => setShowVoucher(false)} onApply={handleApplyVoucher} />}
      
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={importLibrary} 
        className="hidden" 
        accept=".json" 
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between mb-10 gap-4">
        <div>
          <h1 className="text-4xl font-black text-slate-900 tracking-tight">Your Quizzes</h1>
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 mt-2">
            <p className="text-slate-500 font-medium">Manage your collection and host live sessions.</p>
            
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-3 px-3 py-1 bg-white border border-slate-200 rounded-full shadow-sm w-fit">
                 {isUnlimited ? (
                   <>
                     <div className="w-24 h-1.5 bg-indigo-100 rounded-full overflow-hidden relative">
                        <div className="absolute inset-0 bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-500 animate-shimmer" style={{ backgroundSize: '200% 100%' }}></div>
                     </div>
                     <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600">✨ Pro Unlimited</span>
                   </>
                 ) : (
                   <>
                     <div className="w-24 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div 
                          className={`h-full transition-all duration-500 ${isAtLimit ? 'bg-red-500' : courses.length >= 4 ? 'bg-orange-500' : 'bg-indigo-600'}`}
                          style={{ width: `${(courses.length / MAX_QUIZZES) * 100}%` }}
                        />
                     </div>
                     <span className={`text-[10px] font-black uppercase tracking-widest ${isAtLimit ? 'text-red-600' : 'text-slate-400'}`}>
                        {courses.length} / {MAX_QUIZZES} Quizzes Used
                     </span>
                   </>
                 )}
              </div>
              
              {isUnlimited ? (
                <div className="flex items-center gap-2">
                  <button 
                    onClick={exportLibrary}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-[10px] font-black text-slate-600 hover:bg-slate-50 transition-all uppercase tracking-widest"
                    title="Backup all quizzes to a JSON file"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                    Export
                  </button>
                  <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-[10px] font-black text-slate-600 hover:bg-slate-50 transition-all uppercase tracking-widest"
                    title="Restore quizzes from a backup file"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
                    Import
                  </button>
                </div>
              ) : (
                <button 
                  onClick={() => setShowVoucher(true)}
                  className="text-[10px] font-black text-indigo-400 hover:text-indigo-600 uppercase tracking-widest transition-colors"
                >
                  Have a voucher?
                </button>
              )}
            </div>

            <button 
              id="help-btn"
              onClick={() => setShowTutorial(true)}
              className="text-xs font-black uppercase tracking-widest text-indigo-600 hover:text-indigo-800 flex items-center gap-1 group transition-colors"
            >
              <svg className="w-4 h-4 transition-transform group-hover:rotate-12" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              Help
            </button>
          </div>
        </div>

        {isAtLimit ? (
          <div className="flex flex-col items-end">
            <button 
              disabled
              className="inline-flex items-center px-8 py-4 border border-transparent text-lg font-bold rounded-2xl shadow-xl text-slate-400 bg-slate-100 cursor-not-allowed opacity-75"
            >
              <svg className="w-6 h-6 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              Limit Reached
            </button>
            <p className="text-[10px] font-black text-red-500 uppercase tracking-widest mt-2">Delete a quiz or use a voucher</p>
          </div>
        ) : (
          <Link 
            to="/create" 
            id="create-btn"
            className={`inline-flex items-center px-8 py-4 border border-transparent text-lg font-bold rounded-2xl shadow-xl text-white transition-all active:scale-95 ${isUnlimited ? 'bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700' : 'bg-indigo-600 hover:bg-indigo-700'}`}
          >
            <svg className="w-6 h-6 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
            </svg>
            Create with AI
          </Link>
        )}
      </div>

      {courses.length === 0 ? (
        <div className="bg-white rounded-[3rem] border-2 border-dashed border-slate-200 py-32 text-center">
          <div className="bg-indigo-50 text-indigo-400 p-6 rounded-3xl w-24 h-24 flex items-center justify-center mx-auto mb-8 shadow-inner">
            <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
          <h2 className="text-2xl font-black text-slate-900 mb-2 tracking-tight">No quizzes yet</h2>
          <p className="text-slate-500 max-w-sm mx-auto mb-8 font-medium">Upload a document or enter a topic to generate your first interactive quiz.</p>
          <div className="flex flex-col items-center gap-4">
            <Link to="/create" className="text-indigo-600 font-black text-lg hover:underline decoration-4 underline-offset-8">Start Creating &rarr;</Link>
            {isUnlimited && (
              <button onClick={() => fileInputRef.current?.click()} className="text-slate-400 font-bold text-xs uppercase tracking-widest hover:text-indigo-600 transition-colors">Or Import a Library</button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {courses.map((course, idx) => (
            <div key={course.id} id={`quiz-card-${idx}`} className="group bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden hover:shadow-2xl transition-all hover:-translate-y-2">
              <div className="h-44 bg-indigo-600 relative flex items-center justify-center overflow-hidden">
                 <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.8),transparent)]"></div>
                 <div className="absolute -bottom-4 -right-4 text-9xl opacity-10 transform rotate-12 group-hover:rotate-0 transition-transform">📝</div>
                 <span className="text-7xl drop-shadow-2xl transform group-hover:scale-110 transition-transform duration-500">
                    {course.questions[0]?.type === 'TRUE_FALSE' ? '⚖️' : '🎯'}
                 </span>
                 <div className="absolute top-4 left-4 flex gap-2">
                    <span className="bg-white/20 backdrop-blur-md px-3 py-1 rounded-full text-white text-[10px] font-black uppercase tracking-widest">
                        {course.questions.length} Questions
                    </span>
                 </div>
              </div>
              <div className="p-8">
                <div className="flex flex-wrap gap-2 mb-4">
                  {course.tags.map(tag => {
                    if (tag === 'AI Generated') {
                      return <span key={tag} className="px-3 py-1 bg-indigo-50 text-indigo-600 text-[10px] font-black uppercase tracking-widest rounded-lg flex items-center gap-1">✨ AI Generated</span>;
                    }
                    if (tag === 'QuizMaster Edited') {
                      return <span key={tag} title="Human Edited Content" className="px-3 py-1 bg-amber-50 text-amber-600 text-[10px] font-black uppercase tracking-widest rounded-lg">QuizMaster Edited</span>;
                    }
                    if (tag === 'QuizMaster Generated') {
                      return <span key={tag} className="px-3 py-1 bg-green-50 text-green-600 text-[10px] font-black uppercase tracking-widest rounded-lg">QuizMaster Generated</span>;
                    }
                    return <span key={tag} className="px-3 py-1 bg-slate-100 text-slate-500 text-[10px] font-black uppercase tracking-widest rounded-lg">{tag}</span>;
                  })}
                </div>
                <h3 className="text-2xl font-black text-slate-900 group-hover:text-indigo-600 transition-colors truncate mb-2">{course.title}</h3>
                <p className="text-slate-500 text-sm mb-8 line-clamp-2 font-medium leading-relaxed">{course.description}</p>
                
                <div className="flex gap-3">
                  <button 
                    id={idx === 0 ? 'host-btn-0' : undefined}
                    onClick={() => startHosting(course.id)}
                    className="flex-[2] bg-indigo-600 text-white font-black py-4 rounded-2xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100 active:scale-95"
                  >
                    Host Game
                  </button>
                  <Link 
                    id={idx === 0 ? 'edit-btn-0' : undefined}
                    to={`/edit/${course.id}`}
                    className="flex-1 bg-slate-100 text-slate-600 font-bold py-4 rounded-2xl hover:bg-slate-200 transition-all text-center flex items-center justify-center"
                    title="Edit Quiz"
                  >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </Link>
                  <button 
                    onClick={() => deleteCourse(course.id)}
                    className="p-4 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-2xl transition-all"
                    title="Delete Course"
                  >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <style>{`
        @keyframes shimmer {
          0% { background-position: -200% 0; }
          100% { background-position: 200% 0; }
        }
        .animate-shimmer {
          animation: shimmer 2s infinite linear;
        }
      `}</style>
    </div>
  );
};

export default Dashboard;
