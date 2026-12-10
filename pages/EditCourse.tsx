
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Course, Question } from '../types';
import { dbService } from '../services/dbService';
import { generateDiagram } from '../services/geminiService';
// import { useAuth } from '../services/AuthContext';
// import { Shield, Lock, Globe } from 'lucide-react';

const SketchModal: React.FC<{ onSave: (dataUrl: string) => void; onClose: () => void; title?: string }> = ({ onSave, onClose, title = "Draw Diagram" }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [color, setColor] = useState('#4f46e5');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    setIsDrawing(true);
    draw(e);
  };

  const stopDrawing = () => {
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.beginPath();
    }
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    ctx.strokeStyle = color;
    const rect = canvas.getBoundingClientRect();
    const x = ('touches' in e) ? e.touches[0].clientX - rect.left : (e as React.MouseEvent).clientX - rect.left;
    const y = ('touches' in e) ? e.touches[0].clientY - rect.top : (e as React.MouseEvent).clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-[2.5rem] w-full max-w-2xl overflow-hidden shadow-2xl">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center">
          <h3 className="text-xl font-black text-slate-900">{title}</h3>
          <div className="flex gap-2">
            {['#4f46e5', '#ef4444', '#22c55e', '#f59e0b', '#000000'].map(c => (
              <button key={c} onClick={() => setColor(c)} className={`w-8 h-8 rounded-full border-2 ${color === c ? 'border-slate-900 scale-110' : 'border-transparent'}`} style={{ backgroundColor: c }} />
            ))}
          </div>
        </div>
        <div className="p-6 flex flex-col items-center">
          <canvas 
            ref={canvasRef}
            width={600}
            height={400}
            onMouseDown={startDrawing}
            onMouseMove={draw}
            onMouseUp={stopDrawing}
            onMouseOut={stopDrawing}
            onTouchStart={startDrawing}
            onTouchMove={draw}
            onTouchEnd={stopDrawing}
            className="border-4 border-slate-100 rounded-3xl cursor-crosshair touch-none bg-white max-w-full"
          />
          <div className="mt-8 flex gap-4 w-full">
            <button onClick={clear} className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-2xl font-bold">Clear All</button>
            <button onClick={onClose} className="flex-1 py-4 bg-white text-slate-400 rounded-2xl font-bold">Cancel</button>
            <button onClick={() => canvasRef.current && onSave(canvasRef.current.toDataURL())} className="flex-[2] py-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-xl">Use Drawing</button>
          </div>
        </div>
      </div>
    </div>
  );
};

const EditCourse: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  // const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [course, setCourse] = useState<Course | null>(null);
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);
  const [isGeneratingImg, setIsGeneratingImg] = useState(false);
  const [diagramError, setDiagramError] = useState<string | null>(null);
  const [isUnlimited, setIsUnlimited] = useState(() => localStorage.getItem('quiz_ai_voucher_active') === 'true');
  const [showSketch, setShowSketch] = useState<{ active: boolean; type: 'question' | 'option'; optionIndex?: number }>({ active: false, type: 'question' });
  
  const questionFileInputRef = useRef<HTMLInputElement>(null);
  const optionFileInputRef = useRef<HTMLInputElement>(null);
  const [activeUploadIndex, setActiveUploadIndex] = useState<number | null>(null);

  const MAX_QUESTIONS_FREE = 10;

  useEffect(() => {
    setIsUnlimited(localStorage.getItem('quiz_ai_voucher_active') === 'true');

    const loadCourse = async () => {
      const userId = localStorage.getItem('quiz_ai_user_session') || 'local_guest';
      const found = await dbService.getQuizById(userId, id || '');
      if (found) {
        setCourse(found);
      } else {
        navigate('/');
      }
    };
    loadCourse();
  }, [id, navigate]);

  const saveToDb = async (updatedCourse: Course) => {
    const tags = [...(updatedCourse.tags || [])];
    const isAiGenerated = tags.includes('AI Generated');
    
    // Clean up old tags if they exist
    const cleanedTags = tags.filter(t => !['Human Modified', 'Human Generated', 'Human Edited'].includes(t));
    
    if (isAiGenerated) {
      if (!cleanedTags.includes('QuizMaster Edited')) {
        cleanedTags.push('QuizMaster Edited');
      }
    } else {
      if (!cleanedTags.includes('QuizMaster Generated')) {
        cleanedTags.push('QuizMaster Generated');
      }
    }
    
    const courseWithTags = { ...updatedCourse, tags: cleanedTags };
    await dbService.saveQuiz(courseWithTags);
    setCourse(courseWithTags);
  };

  const updateQuestion = (index: number, updates: Partial<Question>) => {
    if (!course) return;
    const newQuestions = [...course.questions];
    // Any manual update marks the question as quizmaster source
    newQuestions[index] = { 
      ...newQuestions[index], 
      ...updates,
      source: 'quizmaster' 
    };
    saveToDb({ ...course, questions: newQuestions });
  };

  const updateOptionImage = async (qIndex: number, optIndex: number, dataUrl?: string) => {
    if (!course) return;
    const q = course.questions[qIndex];
    const newImages = [...(q.optionImages || new Array(4).fill(undefined))];
    newImages[optIndex] = dataUrl;
    updateQuestion(qIndex, { optionImages: newImages });
  };

  const handleAiDiagram = async (target: 'question' | 'option', optIndex?: number) => {
    if (!course || !course.questions[activeQuestionIndex]) return;
    setIsGeneratingImg(true);
    setDiagramError(null);
    try {
      const text = target === 'question' 
        ? course.questions[activeQuestionIndex].question 
        : course.questions[activeQuestionIndex].options?.[optIndex!] || "diagram";
      const imgData = await generateDiagram(text);
      if (target === 'question') {
        updateQuestion(activeQuestionIndex, { imageUrl: imgData });
      } else {
        updateOptionImage(activeQuestionIndex, optIndex!, imgData);
      }
    } catch (e: any) {
      const msg = e?.message || "AI diagram generation failed.";
      const hint = e?.details?.hint ? ` ${e.details.hint}` : "";
      setDiagramError(`${msg}${hint}`);
    } finally {
      setIsGeneratingImg(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, type: 'question' | 'option', index?: number) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        if (type === 'question') {
          updateQuestion(activeQuestionIndex, { imageUrl: dataUrl });
        } else if (index !== undefined) {
          updateOptionImage(activeQuestionIndex, index, dataUrl);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  if (!course) return <div className="p-10 text-center font-outfit">Loading editor...</div>;

  const currentQ = course.questions[activeQuestionIndex];
  const isAtQuestionLimit = !isUnlimited && course.questions.length >= MAX_QUESTIONS_FREE;

  return (
    <div className="min-h-screen bg-slate-50 font-outfit">
      {showSketch.active && (
        <SketchModal 
          title={showSketch.type === 'question' ? 'Draw Question Diagram' : `Draw Option ${showSketch.optionIndex! + 1}`}
          onClose={() => setShowSketch({ ...showSketch, active: false })} 
          onSave={(data) => { 
            if (showSketch.type === 'question') {
              updateQuestion(activeQuestionIndex, { imageUrl: data });
            } else {
              updateOptionImage(activeQuestionIndex, showSketch.optionIndex!, data);
            }
            setShowSketch({ ...showSketch, active: false }); 
          }} 
        />
      )}

      <input 
        type="file" 
        ref={questionFileInputRef} 
        onChange={(e) => handleFileChange(e, 'question')} 
        className="hidden" 
        accept="image/*" 
      />
      <input 
        type="file" 
        ref={optionFileInputRef} 
        onChange={(e) => handleFileChange(e, 'option', activeUploadIndex ?? undefined)} 
        className="hidden" 
        accept="image/*" 
      />

      <div className="bg-white border-b border-slate-200 px-8 py-4 sticky top-0 z-50 flex justify-between items-center">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/')} className="text-slate-400 hover:text-slate-600 p-2 rounded-xl hover:bg-slate-100 transition-all">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          </button>
          <input className="text-2xl font-black text-slate-900 bg-transparent outline-none border-b-2 border-transparent focus:border-indigo-600" value={course.title} onChange={(e) => saveToDb({ ...course, title: e.target.value })} />
        </div>
        <div className="flex items-center gap-6">
          {/* Public/Private toggle hidden
          <div className="flex items-center bg-slate-100 p-1 rounded-xl">
             <button 
               onClick={() => saveToDb({...course, isPublic: !course.isPublic})}
               ...
             </button>
          </div>
          */}

          <div className="flex bg-slate-100 p-1 rounded-xl">
            <button 
              onClick={() => saveToDb({...course, mode: 'BATTLE'})}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${course.mode === 'BATTLE' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}
            >
              Battle
            </button>
            <button 
              onClick={() => saveToDb({...course, mode: 'EXAM'})}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${course.mode === 'EXAM' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}
            >
              Exam
            </button>
          </div>

          <div className="flex bg-slate-100 p-1 rounded-xl">
            <button 
              onClick={() => saveToDb({...course, timeLimitType: 'PER_QUESTION'})}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${course.timeLimitType === 'PER_QUESTION' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}
            >
              Per Question
            </button>
            <button 
              onClick={() => saveToDb({...course, timeLimitType: 'TOTAL_DURATION'})}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${course.timeLimitType === 'TOTAL_DURATION' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}
            >
              Total Exam
            </button>
          </div>
          
          {course.timeLimitType === 'TOTAL_DURATION' && (
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Duration</span>
              <div className="flex items-center gap-1">
                <input 
                  type="number" 
                  min="1"
                  value={Math.floor((course.totalDuration || 3600) / 60)} 
                  onChange={(e) => saveToDb({...course, totalDuration: (parseInt(e.target.value) || 1) * 60})} 
                  className="w-16 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold outline-none"
                />
                <span className="text-[10px] font-bold text-slate-400">m</span>
              </div>
            </div>
          )}

          <div className="flex flex-col items-end mr-4">
             <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Question Usage</span>
             <div className="flex items-center gap-2">
                <div className="w-20 h-1 bg-slate-100 rounded-full overflow-hidden">
                   <div 
                    className={`h-full transition-all duration-500 ${isUnlimited ? 'bg-indigo-600' : isAtQuestionLimit ? 'bg-orange-500' : 'bg-indigo-600'}`} 
                    style={{ width: isUnlimited ? '100%' : `${(course.questions.length / MAX_QUESTIONS_FREE) * 100}%` }}
                   ></div>
                </div>
                <span className="text-xs font-bold text-slate-600">{isUnlimited ? '∞' : `${course.questions.length}/${MAX_QUESTIONS_FREE}`}</span>
             </div>
          </div>
          <button onClick={() => navigate('/')} className="bg-indigo-600 text-white px-8 py-3 rounded-2xl font-black shadow-xl hover:bg-indigo-700 transition-all">Done Editing</button>
        </div>
      </div>

      {diagramError && (
        <div className="bg-red-50 border-b border-red-200 px-8 py-3 flex items-center justify-between text-red-700 text-sm">
          <span className="font-bold">{diagramError}</span>
          <button onClick={() => setDiagramError(null)} className="text-xs font-black uppercase tracking-wider hover:underline">Dismiss</button>
        </div>
      )}

      <div className="flex h-[calc(100vh-89px)]">
        <div className="w-80 bg-white border-r border-slate-200 overflow-y-auto p-4 space-y-3 shrink-0">
          {course.questions.map((q, i) => (
            <button key={q.id} onClick={() => setActiveQuestionIndex(i)} className={`w-full p-4 rounded-3xl text-left transition-all border-2 flex items-center justify-between group ${activeQuestionIndex === i ? 'bg-indigo-50 border-indigo-600 text-indigo-700 shadow-sm' : 'bg-white border-transparent text-slate-600 hover:bg-slate-50'}`}>
              <div className="flex items-center gap-3 overflow-hidden">
                <span className="font-black text-xs opacity-50 shrink-0">{i + 1}</span>
                {q.imageUrl && <div className="w-8 h-8 rounded-lg bg-indigo-100 shrink-0 overflow-hidden"><img src={q.imageUrl} className="w-full h-full object-cover" /></div>}
                <div className="flex flex-col truncate">
                  <span className="font-bold truncate">{q.question}</span>
                  <div className="flex items-center gap-1 mt-0.5">
                    {q.source === 'ai' ? (
                      <span className="text-[8px] font-black uppercase text-indigo-500 flex items-center gap-0.5">✨ AI</span>
                    ) : (
                      <span title="Human Edited Content" className="text-[8px] font-black uppercase text-amber-500 flex items-center gap-0.5">🧙 QuizMaster</span>
                    )}
                  </div>
                </div>
              </div>
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  if (course.questions.length > 1) {
                    const newQuestions = course.questions.filter((_, idx) => idx !== i);
                    saveToDb({ ...course, questions: newQuestions });
                    setActiveQuestionIndex(Math.max(0, i - 1));
                  }
                }}
                className="opacity-0 group-hover:opacity-100 hover:text-red-500 p-2 transition-opacity"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
              </button>
            </button>
          ))}
          
          {isAtQuestionLimit ? (
            <div className="p-4 bg-orange-50 rounded-3xl border-2 border-dashed border-orange-200 text-center">
              <p className="text-[10px] font-black text-orange-600 uppercase tracking-widest">Max Questions Reached</p>
              <p className="text-[9px] text-orange-400 font-medium">Free development tier limit.</p>
            </div>
          ) : (
            <button onClick={() => {
              const newQ: Question = { 
                id: Math.random().toString(36).substr(2, 9), 
                type: 'MULTIPLE_CHOICE', 
                question: 'New Question', 
                options: ['Option 1', 'Option 2', 'Option 3', 'Option 4'], 
                correctAnswer: 'Option 1', 
                points: 1000, 
                timeLimit: 30,
                source: 'quizmaster'
              };
              saveToDb({ ...course, questions: [...course.questions, newQ] });
              setActiveQuestionIndex(course.questions.length);
            }} className="w-full p-6 rounded-3xl border-2 border-dashed border-slate-200 text-slate-400 font-bold flex flex-col items-center justify-center gap-2 hover:border-indigo-400 hover:text-indigo-600 transition-all">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" /></svg>
              <span>Add Question</span>
            </button>
          )}
        </div>

        <div className="flex-grow overflow-y-auto p-8 lg:p-16 bg-slate-50">
          <div className="max-w-4xl mx-auto space-y-12 pb-20">
            <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div className="aspect-video bg-slate-100 rounded-3xl overflow-hidden border-2 border-slate-200 relative group flex items-center justify-center">
                {currentQ.imageUrl ? (
                  <>
                    <img src={currentQ.imageUrl} className="w-full h-full object-contain" />
                    <button onClick={() => updateQuestion(activeQuestionIndex, { imageUrl: undefined })} className="absolute top-4 right-4 bg-red-500 text-white p-2 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity shadow-lg"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg></button>
                  </>
                ) : (
                  <div className="text-center p-8">
                     <p className="text-slate-300 font-black mb-2">No Visual Attached</p>
                     <span className="text-4xl opacity-20">🖼️</span>
                  </div>
                )}
                {isGeneratingImg && <div className="absolute inset-0 bg-white/80 backdrop-blur-sm flex items-center justify-center z-10 animate-pulse"><span className="font-black text-indigo-600">Gemini is Drawing...</span></div>}
              </div>
              <div className="space-y-4">
                <button onClick={() => handleAiDiagram('question')} className="w-full py-4 bg-indigo-50 text-indigo-700 rounded-2xl font-black text-sm flex items-center justify-center gap-3 hover:bg-indigo-100 transition-all">✨ AI Generate Diagram</button>
                <div className="grid grid-cols-2 gap-3">
                  <button onClick={() => setShowSketch({ active: true, type: 'question' })} className="py-4 bg-slate-50 text-slate-600 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-slate-100">✍️ Sketch</button>
                  <button onClick={() => questionFileInputRef.current?.click()} className="py-4 bg-slate-50 text-slate-600 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-slate-100">📁 Upload</button>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between ml-2">
                <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Question</label>
                {currentQ.source === 'ai' ? (
                  <span className="text-[9px] font-black uppercase text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full flex items-center gap-1">✨ AI Generated Content</span>
                ) : (
                  <span title="Human Edited Content" className="text-[9px] font-black uppercase text-amber-600 bg-amber-50 px-3 py-1 rounded-full flex items-center gap-1">🧙 QuizMaster Content</span>
                )}
              </div>
              <textarea className="w-full text-3xl font-bold bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-sm focus:border-indigo-600 outline-none transition-all h-40 resize-none" value={currentQ.question} onChange={(e) => updateQuestion(activeQuestionIndex, { question: e.target.value })} />
            </div>

            <div className="space-y-4">
              <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 ml-2">Answers</label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {currentQ.options?.map((opt, i) => (
                  <div key={i} className={`p-6 rounded-[2.5rem] border-2 transition-all shadow-sm ${currentQ.correctAnswer === opt ? 'bg-green-50 border-green-500' : 'bg-white border-slate-100'}`}>
                    <div className="flex items-center gap-4 mb-5">
                      <button onClick={() => updateQuestion(activeQuestionIndex, { correctAnswer: opt })} className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center transition-all ${currentQ.correctAnswer === opt ? 'bg-green-500 text-white shadow-lg shadow-green-200' : 'bg-slate-100 text-slate-300 hover:text-slate-400'}`}>
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" /></svg>
                      </button>
                      <input className="bg-transparent font-black text-xl outline-none flex-grow text-slate-800" value={opt} onChange={(e) => {
                        const newOpts = [...(currentQ.options || [])];
                        newOpts[i] = e.target.value;
                        updateQuestion(activeQuestionIndex, { options: newOpts, correctAnswer: currentQ.correctAnswer === opt ? e.target.value : currentQ.correctAnswer });
                      }} />
                    </div>
                    <div className="flex gap-4">
                      <div className="w-24 h-24 bg-slate-50 rounded-2xl border-2 border-slate-100 flex items-center justify-center overflow-hidden shrink-0 group relative shadow-inner">
                        {currentQ.optionImages?.[i] ? (
                          <>
                            <img src={currentQ.optionImages[i]} className="w-full h-full object-contain" />
                            <button onClick={() => updateOptionImage(activeQuestionIndex, i, undefined)} className="absolute inset-0 bg-red-500/80 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M6 18L18 6M6 6l12 12" /></svg></button>
                          </>
                        ) : <span className="text-2xl opacity-10">🖼️</span>}
                      </div>
                      <div className="flex-grow flex flex-col gap-2">
                        <button onClick={() => handleAiDiagram('option', i)} className="flex-1 text-[11px] font-black bg-indigo-50 text-indigo-700 rounded-xl p-2 hover:bg-indigo-100 transition-all flex items-center justify-center gap-2">✨ AI Draw</button>
                        <div className="flex-1 grid grid-cols-2 gap-2">
                          <button onClick={() => setShowSketch({ active: true, type: 'option', optionIndex: i })} className="text-[11px] font-black bg-slate-50 text-slate-500 rounded-xl p-2 hover:bg-slate-100 transition-all">✍️ Sketch</button>
                          <button onClick={() => { setActiveUploadIndex(i); setTimeout(() => optionFileInputRef.current?.click(), 0); }} className="text-[11px] font-black bg-slate-50 text-slate-500 rounded-xl p-2 hover:bg-slate-100 transition-all">📁 File</button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 pt-8 border-t border-slate-200">
                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 ml-2">Time Limit {course.timeLimitType === 'TOTAL_DURATION' ? '(Global Active)' : ''}</label>
                  <div className="flex items-center gap-3">
                    <input 
                      type="number" 
                      min="0"
                      disabled={course.timeLimitType === 'TOTAL_DURATION'}
                      className={`flex-grow p-4 rounded-2xl border border-slate-200 font-bold ${course.timeLimitType === 'TOTAL_DURATION' ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-white'}`}
                      value={currentQ.timeLimit}
                      onChange={(e) => updateQuestion(activeQuestionIndex, { timeLimit: parseInt(e.target.value) || 0 })}
                      placeholder="Seconds"
                    />
                    <span className="text-xs font-bold text-slate-400">Sec</span>
                  </div>
                  {course.timeLimitType === 'TOTAL_DURATION' && <p className="text-[8px] text-indigo-500 font-bold uppercase ml-2">Using Global Exam Timer</p>}
               </div>
               <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 ml-2">Points</label>
                  <select 
                    className="w-full bg-white p-4 rounded-2xl border border-slate-200 font-bold"
                    value={currentQ.points}
                    onChange={(e) => updateQuestion(activeQuestionIndex, { points: parseInt(e.target.value) })}
                  >
                    <option value={500}>500 (Standard)</option>
                    <option value={1000}>1,000 (Bonus)</option>
                    <option value={2000}>2,000 (Super!)</option>
                  </select>
               </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EditCourse;
