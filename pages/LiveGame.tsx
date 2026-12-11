
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { Course, GameParticipant, GameSession, Question } from '../types';
import { AVATARS, COLORS } from '../constants';
import { dbService } from '../services/dbService';
import QRCode from 'qrcode';
// import { useAuth } from '../services/AuthContext';

declare const Peer: any;

const LiveGame: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  // const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const pin = searchParams.get('pin') || '000000';
  const navigate = useNavigate();

  const [course, setCourse] = useState<Course | null>(null);
  const [shuffledQuestions, setShuffledQuestions] = useState<Question[]>([]);
  const [session, setSession] = useState<GameSession>({
    pin,
    courseId: id || '',
    status: 'LOBBY',
    currentQuestionIndex: 0,
    participants: [],
    startTime: Date.now(),
    answerStats: [0, 0, 0, 0],
    timeLimitType: 'PER_QUESTION',
    mode: 'BATTLE'
  });
  const [timeLeft, setTimeLeft] = useState(0);
  const [peerStatus, setPeerStatus] = useState<'CONNECTING' | 'OPEN' | 'ERROR'>('CONNECTING');
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');
  
  const peerRef = useRef<any>(null);
  const connectionsRef = useRef<Map<string, any>>(new Map());
  const answersReceivedRef = useRef<Set<string>>(new Set());
  
  const timeLeftRef = useRef(0);
  const shuffledQuestionsRef = useRef<Question[]>([]);

  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  useEffect(() => {
    shuffledQuestionsRef.current = shuffledQuestions;
  }, [shuffledQuestions]);

  useEffect(() => {
    const loadCourse = async () => {
      const userId = localStorage.getItem('quiz_ai_user_session') || 'local_guest';
      const found = await dbService.getQuizById(userId, id || '');
      if (found) {
        setCourse(found);
        setSession(prev => ({ ...prev, timeLimitType: found.timeLimitType, mode: found.mode }));
      }
    };
    loadCourse();
  }, [id]);

  useEffect(() => {
    const origin = window.location.origin + window.location.pathname;
    const joinUrl = `${origin}#/play?pin=${pin}`;
    QRCode.toDataURL(joinUrl, {
      width: 400,
      margin: 1,
      color: {
        dark: '#1e1b4b',
        light: '#ffffff',
      },
    })
      .then((url) => setQrCodeUrl(url))
      .catch((err) => console.error('Failed to generate QR code:', err));
  }, [pin]);

  const isTotalDurationMode = course?.timeLimitType === 'TOTAL_DURATION';

  useEffect(() => {
    const peerId = `quizai-master-${pin}`;
    peerRef.current = new Peer(peerId);

    peerRef.current.on('open', () => setPeerStatus('OPEN'));
    peerRef.current.on('error', () => setPeerStatus('ERROR'));

    peerRef.current.on('connection', (conn: any) => {
      conn.on('open', () => {
        connectionsRef.current.set(conn.peer, conn);
        const qsToSync = shuffledQuestionsRef.current.length > 0 
          ? shuffledQuestionsRef.current 
          : course?.questions || [];

        conn.send({
          type: 'SYNC',
          session,
          questions: qsToSync.map(q => ({ 
            type: q.type, 
            question: q.question, 
            options: q.options,
            optionImages: q.optionImages,
            explanation: q.explanation,
            imageUrl: q.imageUrl
          }))
        });
      });

      conn.on('data', (data: any) => {
        if (data.type === 'JOIN') {
          setSession(prev => {
            const existingIndex = prev.participants.findIndex(p => p.name === data.nickname);
            if (existingIndex !== -1) {
              const updatedParticipants = [...prev.participants];
              updatedParticipants[existingIndex] = { ...updatedParticipants[existingIndex], id: conn.peer };
              return { ...prev, participants: updatedParticipants };
            }
            const qCount = shuffledQuestionsRef.current.length || (course?.questions.length ?? 0);
            const newPlayer: GameParticipant = { 
              id: conn.peer, 
              name: data.nickname, 
              avatar: data.avatar, 
              score: 0, 
              streak: 0, 
              lastAnswerCorrect: null, 
              answersHistory: new Array(qCount).fill(null) 
            };
            return { ...prev, participants: [...prev.participants, newPlayer] };
          });
        }
        if (data.type === 'ANSWER') {
          if (answersReceivedRef.current.has(conn.peer)) return;
          
          setSession(prev => {
            if (prev.status !== 'QUESTION') return prev;
            const currentQ = shuffledQuestionsRef.current[prev.currentQuestionIndex];
            if (!currentQ) return prev;
            
            answersReceivedRef.current.add(conn.peer);
            const isCorrect = currentQ.options?.[data.optionIndex]?.trim() === currentQ.correctAnswer?.trim();
            
            // Handle points calculation for infinite time
            let pointsGained = 0;
            if (isCorrect) {
              if (isTotalDurationMode) {
                pointsGained = 1000; // Fixed points for exam mode
              } else if (currentQ.timeLimit > 0) {
                const timeRatio = timeLeftRef.current / currentQ.timeLimit;
                pointsGained = Math.floor(500 + (timeRatio * 500));
              } else {
                pointsGained = 1000; // Max points if no time limit
              }
            }
            
            const newStats = [...(prev.answerStats || [0, 0, 0, 0])];
            newStats[data.optionIndex] = (newStats[data.optionIndex] || 0) + 1;
            
            const updatedParticipants = prev.participants.map(p => {
              if (p.id === conn.peer) {
                const newHistory = [...(p.answersHistory || [])];
                newHistory[prev.currentQuestionIndex] = isCorrect;
                return { 
                  ...p, 
                  score: p.score + pointsGained, 
                  streak: isCorrect ? p.streak + 1 : 0, 
                  lastAnswerCorrect: isCorrect, 
                  answersHistory: newHistory 
                };
              }
              return p;
            });
            
            if (answersReceivedRef.current.size >= updatedParticipants.length && updatedParticipants.length > 0) {
              setTimeout(() => handleTimeUp(), 800);
            }
            
            return { ...prev, participants: updatedParticipants, answerStats: newStats };
          });
        }
        if (data.type === 'SUBMIT_EXAM') {
          setSession(prev => {
            const updatedParticipants = prev.participants.map(p => {
              if (p.id === conn.peer) {
                let totalScore = 0;
                const newHistory = data.answers.map((ans: any, idx: number) => {
                  const q = shuffledQuestionsRef.current[idx];
                  if (!q) return false;
                  const isCorrect = q.options?.[ans.optionIndex]?.trim() === q.correctAnswer?.trim();
                  if (isCorrect) totalScore += 1000;
                  return isCorrect;
                });
                return {
                  ...p,
                  score: totalScore,
                  answersHistory: newHistory,
                  finished: true
                };
              }
              return p;
            });
            
            // If everyone is finished, maybe auto-end? 
            // For now let the host decide or wait for timer.
            
            return { ...prev, participants: updatedParticipants };
          });
        }
      });
    });

    return () => { if (peerRef.current) peerRef.current.destroy(); };
  }, [pin, course]);

  // Handle broadcasts in an effect to ensure state is settled
  useEffect(() => {
    const msg: any = { type: 'STATE_UPDATE', session };
    // If we've finished the game, send the full question data so clients can review correctly
    if (session.status === 'FINISHED' || session.status === 'REPORT') {
      msg.questions = shuffledQuestions;
    }
    broadcast(msg);
  }, [session, shuffledQuestions]);

  const broadcast = (data: any) => connectionsRef.current.forEach(conn => { if (conn.open) conn.send(data); });

  useEffect(() => {
    if (session.status === 'QUESTION') {
      const currentQ = shuffledQuestionsRef.current[session.currentQuestionIndex];
      const isInfinite = !isTotalDurationMode && currentQ && currentQ.timeLimit === 0;

      if ((isTotalDurationMode || !isInfinite) && timeLeft > 0) {
        const timer = setInterval(() => { 
          setTimeLeft(prev => { 
            const next = prev - 1; 
            broadcast({ type: 'TIMER_TICK', timeLeft: next }); 
            return next; 
          }); 
        }, 1000);
        return () => clearInterval(timer);
      } else if ((isTotalDurationMode || !isInfinite) && timeLeft === 0) { 
        if (isTotalDurationMode) {
          setSession(prev => ({ ...prev, status: 'FINISHED' as const }));
        } else {
          handleTimeUp(); 
        }
      }
    }
  }, [session.status, timeLeft, session.currentQuestionIndex, isTotalDurationMode]);

  const handleStartGame = async () => {
    if (!course || course.questions.length === 0) return;
    
    /* Record play for public quizzes hidden
    if (course.isPublic) {
      dbService.recordPlay(course.id);
    }
    */

    const shuffled = [...course.questions].sort(() => Math.random() - 0.5);
    setShuffledQuestions(shuffled);
    answersReceivedRef.current.clear();
    setSession(prev => {
      const nextSession = { 
        ...prev, 
        status: 'QUESTION' as const, 
        currentQuestionIndex: 0, 
        answerStats: [0, 0, 0, 0],
        participants: prev.participants.map(p => ({ 
          ...p, 
          score: 0, 
          streak: 0, 
          lastAnswerCorrect: null, 
          answersHistory: new Array(shuffled.length).fill(null) 
        }))
      };
      if (isTotalDurationMode) {
        setTimeLeft(course.totalDuration || 3600);
      } else {
        setTimeLeft(shuffled[0].timeLimit);
      }
      // We don't send answers yet to prevent cheating
      broadcast({ type: 'SYNC', session: nextSession, questions: shuffled.map(q => ({ 
        type: q.type, 
        question: q.question, 
        options: q.options, 
        optionImages: q.optionImages, 
        explanation: q.explanation, 
        imageUrl: q.imageUrl 
      })) });
      return nextSession;
    });
  };

  const handleTimeUp = () => setSession(prev => {
    const updatedParticipants = prev.participants.map(p => {
      const history = [...(p.answersHistory || [])];
      // If player didn't answer, record as false
      if (history[prev.currentQuestionIndex] === null) {
        history[prev.currentQuestionIndex] = false;
      }
      return { 
        ...p, 
        answersHistory: history,
        // If they missed it, explicit false so client doesn't show "Correct" from previous state
        lastAnswerCorrect: p.lastAnswerCorrect === null ? false : p.lastAnswerCorrect
      };
    });
    return { ...prev, status: 'RESULTS' as const, participants: updatedParticipants };
  });

  const handleNextQuestion = () => {
    setSession(prev => {
      const nextIndex = prev.currentQuestionIndex + 1;
      if (nextIndex < shuffledQuestionsRef.current.length) {
        answersReceivedRef.current.clear();
        if (!isTotalDurationMode) {
          setTimeLeft(shuffledQuestionsRef.current[nextIndex].timeLimit);
        }
        return { 
          ...prev, 
          status: 'QUESTION' as const, 
          currentQuestionIndex: nextIndex, 
          answerStats: [0, 0, 0, 0],
          participants: prev.participants.map(p => ({ ...p, lastAnswerCorrect: null }))
        };
      } else {
        /* Public leaderboard update hidden
        if (course?.isPublic) {
          ...
        }
        */
        return { ...prev, status: 'FINISHED' as const };
      }
    });
  };

  if (!course) return <div className="p-10 text-center font-outfit">Loading game...</div>;

  if (session.status === 'LOBBY') {
    return (
      <div className={`min-h-screen ${COLORS.purple} text-white flex flex-col p-8 font-outfit relative overflow-hidden`}>
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-white/5 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl"></div>

        <div className="flex-grow flex flex-col items-center justify-center relative z-10">
            <div className="flex flex-col md:flex-row items-center gap-12 mb-16">
              <div className="bg-white text-slate-900 px-12 py-10 rounded-[3rem] shadow-2xl text-center">
                  <p className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4">JOIN THE BATTLE</p>
                  <p className="text-3xl font-black mb-6 tracking-tight text-indigo-900">Scan QR or enter PIN</p>
                  <div className="h-px bg-slate-100 w-full mb-8"></div>
                  <div className="mb-8">
                    <span className="bg-indigo-100 text-indigo-600 px-4 py-2 rounded-full text-xs font-black uppercase tracking-widest">
                      {session.mode} MODE
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">GAME PIN</p>
                  <p className="text-9xl font-black tracking-tighter text-indigo-600 tabular-nums">{pin}</p>
              </div>

              <div className="flex flex-col items-center">
                  <div className="bg-white p-4 rounded-[2.5rem] shadow-2xl shadow-black/30 transform rotate-1 transition-transform hover:rotate-0 duration-500">
                    {qrCodeUrl ? (
                      <img src={qrCodeUrl} alt="Join QR Code" className="w-72 h-72 rounded-3xl" />
                    ) : (
                      <div className="w-72 h-72 rounded-3xl bg-slate-100 flex items-center justify-center text-slate-400 font-bold text-sm">
                        Generating QR...
                      </div>
                    )}
                  </div>
                  <p className="mt-6 text-white/60 font-black text-sm uppercase tracking-widest animate-pulse">Join via Mobile</p>
              </div>
            </div>

            <div className="w-full max-w-6xl">
                <div className="flex justify-between items-end mb-10">
                    <div className="flex items-center gap-4">
                      <h2 className="text-5xl font-black tracking-tight">{session.participants.length} Players joined</h2>
                    </div>
                    <button 
                      onClick={handleStartGame} 
                      disabled={session.participants.length === 0 || peerStatus !== 'OPEN'} 
                      className="bg-white text-indigo-700 px-16 py-6 rounded-[2rem] font-black text-4xl shadow-2xl hover:bg-slate-50 hover:scale-105 active:scale-95 transition-all disabled:opacity-50"
                    >
                      START
                    </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-6">
                    {session.participants.map((p, idx) => (
                      <div key={p.id} className="bg-white/10 backdrop-blur-xl border border-white/10 p-8 rounded-3xl text-center animate-in zoom-in duration-500" style={{ animationDelay: `${idx * 50}ms` }}>
                        <span className="text-6xl block mb-4 drop-shadow-md">{p.avatar}</span>
                        <span className="font-black text-xl truncate block">{p.name}</span>
                      </div>
                    ))}
                    {session.participants.length === 0 && (
                      <div className="col-span-full py-12 text-center text-white/30 italic text-2xl font-bold">
                        Waiting for challengers...
                      </div>
                    )}
                </div>
            </div>
        </div>

        <div className="fixed bottom-10 left-10 flex items-center gap-4 text-white/40">
           <div className={`w-3 h-3 rounded-full ${peerStatus === 'OPEN' ? 'bg-green-400' : 'bg-red-400'}`}></div>
           <span className="text-xs font-black uppercase tracking-widest">Master Server: {peerStatus}</span>
        </div>
      </div>
    );
  }

  if (session.status === 'QUESTION') {
    if (session.mode === 'EXAM') {
      const finishedCount = session.participants.filter(p => p.finished).length;
      return (
        <div className="min-h-screen bg-slate-50 flex flex-col p-8 font-outfit overflow-hidden">
          <div className="flex justify-between items-center mb-12 shrink-0">
            <div className="bg-indigo-600 text-white px-8 py-3 rounded-2xl font-black shadow-lg">EXAM MODE ACTIVE</div>
            <div className="flex items-center gap-6">
               <div className="bg-white px-6 py-3 rounded-2xl shadow-sm border border-slate-200 flex items-center">
                  <span className="text-slate-400 font-black mr-2 uppercase text-xs">Submissions</span>
                  <span className="text-indigo-600 font-black text-3xl">{finishedCount} / {session.participants.length}</span>
               </div>
               <div className="text-5xl font-black text-indigo-600 border-4 border-indigo-600 rounded-full w-24 h-24 flex items-center justify-center bg-white shadow-xl">
                 {timeLeft}
               </div>
            </div>
          </div>

          <div className="flex-grow flex flex-col items-center justify-center max-w-4xl mx-auto w-full text-center space-y-8">
            <div className="bg-white p-12 rounded-[3rem] shadow-xl border border-slate-100 w-full">
              <h2 className="text-5xl font-black text-slate-900 mb-4">Exam in Progress</h2>
              <p className="text-xl text-slate-500 font-medium">Participants are answering all {shuffledQuestions.length} questions on their devices.</p>
            </div>

            <div className="w-full bg-white/50 backdrop-blur-sm rounded-[2.5rem] p-8 border border-slate-200">
               <div className="flex justify-between items-center mb-6">
                  <h3 className="text-xl font-black text-slate-800">Live Progress</h3>
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">{Math.round((finishedCount / (session.participants.length || 1)) * 100)}% Complete</span>
               </div>
               <div className="w-full h-4 bg-slate-200 rounded-full overflow-hidden mb-8">
                  <div className="h-full bg-indigo-600 transition-all duration-1000" style={{ width: `${(finishedCount / (session.participants.length || 1)) * 100}%` }}></div>
               </div>
               
               <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-h-[30vh] overflow-y-auto p-2">
                  {session.participants.map(p => (
                    <div key={p.id} className={`p-4 rounded-2xl border transition-all flex items-center gap-3 ${p.finished ? 'bg-green-50 border-green-200' : 'bg-white border-slate-100 opacity-60'}`}>
                      <span className="text-2xl">{p.avatar}</span>
                      <div className="text-left overflow-hidden">
                        <p className="font-black text-xs truncate">{p.name}</p>
                        <p className={`text-[10px] font-bold uppercase ${p.finished ? 'text-green-600' : 'text-slate-400'}`}>{p.finished ? 'Finished' : 'Answering...'}</p>
                      </div>
                    </div>
                  ))}
               </div>
            </div>

            <button 
              onClick={() => setSession(prev => ({ ...prev, status: 'FINISHED' as const }))}
              className="bg-indigo-600 text-white px-12 py-6 rounded-[2rem] font-black text-2xl shadow-2xl hover:bg-indigo-700 transition-all active:scale-95"
            >
              END EXAM & VIEW PODIUM
            </button>
          </div>
        </div>
      );
    }

    const q = shuffledQuestions[session.currentQuestionIndex];
    if (!q) return null;
    
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col p-6 font-outfit overflow-hidden">
        <div className="flex justify-between items-center mb-8 shrink-0">
            <div className="bg-indigo-600 text-white px-8 py-3 rounded-2xl font-black shadow-lg">Q{session.currentQuestionIndex + 1} / {shuffledQuestions.length}</div>
            <div className="flex items-center gap-6">
               <div className="bg-white px-6 py-3 rounded-2xl shadow-sm border border-slate-200 flex items-center">
                  <span className="text-slate-400 font-black mr-2 uppercase text-xs">Joined</span>
                  <span className="text-indigo-600 font-black text-3xl">{answersReceivedRef.current.size} / {session.participants.length}</span>
               </div>
               <div className="text-5xl font-black text-indigo-600 border-4 border-indigo-600 rounded-full w-24 h-24 flex items-center justify-center bg-white shadow-xl">
                 {q.timeLimit > 0 ? timeLeft : '∞'}
               </div>
            </div>
        </div>

        <div className="flex-grow flex flex-col items-center justify-center max-w-7xl mx-auto w-full">
            <div className={`grid grid-cols-1 ${q.imageUrl ? 'lg:grid-cols-2' : ''} gap-12 w-full items-center mb-12`}>
                <div className="bg-white p-12 rounded-[3rem] shadow-xl border border-slate-100 relative group">
                  <div className="absolute top-6 right-8">
                    {q.source === 'ai' ? (
                      <span className="text-[10px] font-black uppercase text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full flex items-center gap-1 shadow-sm">✨ AI Generated</span>
                    ) : (
                      <span title="Human Edited Content" className="text-[10px] font-black uppercase text-amber-600 bg-amber-50 px-3 py-1 rounded-full flex items-center gap-1 shadow-sm">🧙 QuizMaster Content</span>
                    )}
                  </div>
                  <h2 className="text-4xl font-black text-slate-900 leading-tight">{q.question}</h2>
                </div>
                {q.imageUrl && (
                  <div className="bg-white p-6 rounded-[3rem] shadow-2xl flex items-center justify-center max-h-[45vh] overflow-hidden border-4 border-white">
                    <img src={q.imageUrl} className="max-w-full max-h-full object-contain rounded-2xl" alt="Diagram" />
                  </div>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
                {q.options?.map((opt, i) => {
                    const colors = [COLORS.red, COLORS.blue, COLORS.yellow, COLORS.green];
                    const icons = [
                        <svg className="w-10 h-10" fill="currentColor" viewBox="0 0 20 20"><path d="M10 2l-8 14h16l-8-14z"/></svg>,
                        <svg className="w-10 h-10" fill="currentColor" viewBox="0 0 20 20"><path d="M10 2L2 10l8 8 8-8-8-8z"/></svg>,
                        <svg className="w-10 h-10" fill="currentColor" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8"/></svg>,
                        <svg className="w-10 h-10" fill="currentColor" viewBox="0 0 20 20"><rect x="3" y="3" width="14" height="14" rx="2"/></svg>,
                    ];
                    const hasImg = q.optionImages?.[i];
                    return (
                        <div key={i} className={`${colors[i]} rounded-[2.5rem] flex items-center p-8 text-white text-2xl font-black shadow-xl overflow-hidden min-h-[120px]`}>
                           {hasImg ? (
                             <div className="w-24 h-24 bg-white/20 rounded-2xl mr-8 flex items-center justify-center overflow-hidden shrink-0 shadow-inner">
                                <img src={hasImg} className="w-full h-full object-contain" />
                             </div>
                           ) : (
                             <div className="mr-8 opacity-40 shrink-0">{icons[i]}</div>
                           )}
                           <span className="flex-grow drop-shadow-sm">{opt}</span>
                        </div>
                    );
                })}
            </div>
        </div>
      </div>
    );
  }

  if (session.status === 'RESULTS') {
    const q = shuffledQuestions[session.currentQuestionIndex];
    const stats = session.answerStats || [0, 0, 0, 0];
    const maxAnswers = Math.max(...stats, 1);
    
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col p-8 font-outfit overflow-hidden">
        <div className="flex flex-col lg:flex-row items-center gap-10 mb-8 shrink-0 max-w-7xl mx-auto w-full">
            <h2 className="text-3xl font-black text-slate-900 text-center lg:text-left flex-grow leading-tight">{q.question}</h2>
            {q.imageUrl && <div className="w-40 h-40 bg-white p-3 rounded-3xl shadow-xl shrink-0"><img src={q.imageUrl} className="w-full h-full object-contain rounded-xl" /></div>}
        </div>
        
        <div className="flex-grow flex items-end justify-center gap-4 md:gap-8 max-w-6xl mx-auto w-full mb-8 min-h-[30vh]">
          {q.options?.map((opt, i) => {
            const isCorrect = opt.trim() === q.correctAnswer.trim();
            const colors = [COLORS.red, COLORS.blue, COLORS.yellow, COLORS.green];
            const barHeight = (stats[i] / maxAnswers) * 100;
            return (
              <div key={opt} className="flex flex-col items-center flex-1 h-full justify-end">
                <div className="font-black text-4xl mb-4 text-slate-900 tabular-nums">{stats[i]}</div>
                <div className={`${colors[i]} w-full max-w-[140px] rounded-t-[2rem] transition-all duration-1000 ease-out flex flex-col items-center justify-end pb-6 shadow-2xl relative`} style={{ height: `${Math.max(barHeight, 8)}%`, minHeight: '60px' }}>
                  {isCorrect && <div className="absolute -top-12 bg-green-500 text-white rounded-full p-2 shadow-2xl animate-bounce z-10"><svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" d="M5 13l4 4L19 7" /></svg></div>}
                </div>
                <div className={`${colors[i]} w-full max-w-[180px] p-4 mt-6 rounded-[1.2rem] text-white font-black text-lg text-center shadow-lg ${isCorrect ? 'ring-6 ring-green-400/30' : 'opacity-40'}`}>{opt}</div>
              </div>
            );
          })}
        </div>
        
        <div className="w-full max-w-7xl mx-auto pb-6">
          <div className="flex flex-col lg:flex-row gap-6 items-stretch">
             <div className="flex-grow">
               {q.explanation ? (
                 <div className="bg-white p-8 rounded-[2.5rem] shadow-xl border border-indigo-50 flex items-start gap-6 h-full animate-in fade-in slide-in-from-bottom duration-700">
                    <div className="bg-yellow-400 text-white w-16 h-16 rounded-2xl shadow-lg flex items-center justify-center text-3xl shrink-0">💡</div>
                    <div className="overflow-y-auto max-h-[150px]">
                      <h4 className="font-black text-indigo-900 text-xl mb-1 tracking-tight">Expert Insight</h4>
                      <p className="text-slate-600 text-lg font-medium leading-relaxed italic">{q.explanation}</p>
                    </div>
                 </div>
               ) : (
                 <div className="h-full min-h-[100px] flex items-center justify-center bg-slate-100/50 rounded-[2.5rem] border-2 border-dashed border-slate-200">
                    <span className="text-slate-400 font-bold uppercase tracking-widest text-xs">No extra insight provided</span>
                 </div>
               )}
             </div>

             <div className="lg:w-72 shrink-0 flex items-center justify-center">
                <button 
                  onClick={() => { 
                    setSession(prev => ({ ...prev, status: 'LEADERBOARD' as const })); 
                  }} 
                  className="w-full bg-indigo-600 text-white px-10 py-10 rounded-[2.5rem] font-black text-3xl hover:bg-indigo-700 shadow-2xl transition-all active:scale-95 flex items-center justify-center gap-3 group"
                >
                  NEXT
                  <svg className="w-8 h-8 transition-transform group-hover:translate-x-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
                </button>
             </div>
          </div>
        </div>
      </div>
    );
  }

  if (session.status === 'LEADERBOARD') {
    const sorted = [...session.participants].sort((a, b) => b.score - a.score);
    const isLastQuestion = session.currentQuestionIndex >= shuffledQuestionsRef.current.length - 1;
    return (
      <div className={`min-h-screen ${COLORS.blue} text-white p-6 sm:p-8 flex flex-col items-center font-outfit relative overflow-x-clip`}>
        <h2 className="text-5xl sm:text-7xl font-black mb-10 sm:mb-14 tracking-tighter text-center">Scoreboard</h2>
        <div className="w-full max-w-7xl grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-8 lg:gap-12 items-start">
          <div className="w-full bg-white/10 backdrop-blur-2xl rounded-[3rem] p-6 sm:p-10 space-y-4 sm:space-y-6 shadow-2xl border border-white/10">
            {sorted.map((p, i) => (
              <div key={p.id} className="flex items-center justify-between gap-4 bg-white/20 p-5 sm:p-8 rounded-[2rem] border border-white/10 shadow-lg">
                <div className="flex items-center min-w-0 flex-1">
                  <span className="w-12 sm:w-16 shrink-0 text-3xl sm:text-5xl font-black text-white/30">{i + 1}</span>
                  <span className="text-4xl sm:text-6xl mr-4 sm:mr-8 bg-white/20 p-3 sm:p-5 rounded-3xl block shadow-inner shrink-0">{p.avatar}</span>
                  <span className="text-2xl sm:text-4xl font-black truncate">{p.name}</span>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-4xl sm:text-6xl font-black block leading-none tabular-nums">{p.score}</span>
                  <span className="text-xs font-bold text-white/40 uppercase mt-2 tracking-widest">Points</span>
                </div>
              </div>
            ))}
          </div>

          <div className="fixed bottom-6 left-6 right-6 lg:bottom-auto lg:left-auto lg:top-1/2 lg:-translate-y-1/2 lg:right-[max(2rem,calc((100vw-80rem)/2+2rem))] lg:w-[360px] flex flex-col items-center justify-center z-20">
            <div className="w-full bg-white/10 backdrop-blur-xl rounded-[2.5rem] p-6 border border-white/15 shadow-2xl flex flex-col items-center text-center gap-4">
              <p className="text-xs font-black uppercase tracking-[0.2em] text-blue-100/80">
                Question {session.currentQuestionIndex + 1} of {shuffledQuestionsRef.current.length}
              </p>
              <button
                onClick={handleNextQuestion}
                className="w-full bg-white text-blue-600 px-10 py-8 rounded-[2rem] font-black text-2xl sm:text-3xl hover:bg-slate-50 shadow-2xl transition-all active:scale-95"
              >
                {isLastQuestion ? 'FINAL PODIUM' : 'NEXT QUESTION'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (session.status === 'FINISHED') {
     const winners = [...session.participants].sort((a, b) => b.score - a.score);
     return (
        <div className={`min-h-screen ${COLORS.darkPurple} text-white flex flex-col items-center justify-center p-8 font-outfit overflow-hidden`}>
            <div className="text-center mb-20">
              <p className="text-9xl mb-6">🏆</p>
              <h1 className="text-8xl font-black tracking-tighter drop-shadow-2xl">The Podium</h1>
            </div>

            <div className="flex items-end justify-center h-[50vh] space-x-6 max-w-5xl w-full relative z-10">
                <div className="flex flex-col items-center w-56 animate-in slide-in-from-bottom duration-1000">
                    <span className="text-5xl mb-4">{winners[1]?.avatar || '🥈'}</span>
                    <span className="font-black text-2xl mb-4 truncate max-w-full text-indigo-200">{winners[1]?.name || '---'}</span>
                    <div className="w-full bg-indigo-500/40 backdrop-blur-md rounded-t-[2.5rem] h-48 flex flex-col items-center justify-center border-t-8 border-slate-400">
                        <span className="text-8xl font-black opacity-50">2</span>
                    </div>
                </div>

                <div className="flex flex-col items-center w-72 animate-in slide-in-from-bottom duration-700">
                    <div className="relative mb-6">
                      <span className="text-9xl block drop-shadow-2xl">{winners[0]?.avatar || '👑'}</span>
                    </div>
                    <span className="font-black text-4xl mb-6 truncate max-w-full text-yellow-400 drop-shadow-lg">{winners[0]?.name || 'Champion'}</span>
                    <div className="w-full bg-indigo-600 rounded-t-[3rem] h-72 flex flex-col items-center justify-center border-t-[12px] border-yellow-400">
                        <span className="text-9xl font-black">1</span>
                    </div>
                </div>

                <div className="flex flex-col items-center w-56 animate-in slide-in-from-bottom duration-1000">
                    <span className="text-5xl mb-4">{winners[2]?.avatar || '🥉'}</span>
                    <span className="font-black text-2xl mb-4 truncate max-w-full text-indigo-300">{winners[2]?.name || '---'}</span>
                    <div className="w-full bg-indigo-700/40 backdrop-blur-md rounded-t-[2.5rem] h-32 flex flex-col items-center justify-center border-t-8 border-orange-600">
                        <span className="text-7xl font-black opacity-40">3</span>
                    </div>
                </div>
            </div>

            <div className="flex gap-6 mt-20">
              <button 
                onClick={() => setSession(prev => ({ ...prev, status: 'REPORT' as const }))} 
                className="bg-indigo-500 text-white px-10 py-5 rounded-2xl font-black text-xl hover:bg-indigo-400 shadow-xl transition-all"
              >
                VIEW FULL REPORT
              </button>
              <button 
                onClick={() => navigate('/')} 
                className="bg-white text-indigo-900 px-10 py-5 rounded-2xl font-black text-xl hover:bg-slate-100 shadow-xl transition-all"
              >
                DASHBOARD
              </button>
            </div>
        </div>
     );
  }

  if (session.status === 'REPORT') {
    const totalPossibleAnswers = session.participants.length * shuffledQuestionsRef.current.length;
    const totalCorrectAnswers = session.participants.reduce((sum, p) => 
      sum + (p.answersHistory?.filter(a => a === true).length || 0), 0
    );
    const classAccuracy = totalPossibleAnswers > 0 ? Math.round((totalCorrectAnswers / totalPossibleAnswers) * 100) : 0;

    return (
      <div className="min-h-screen bg-slate-50 flex flex-col p-8 font-outfit overflow-y-auto">
        <div className="max-w-5xl mx-auto w-full space-y-12 pb-20">
          <div className="flex justify-between items-center">
            <h2 className="text-5xl font-black text-slate-900 tracking-tight">Game Analytics</h2>
            <button onClick={() => navigate('/')} className="px-6 py-3 bg-white border-2 border-slate-200 text-slate-600 font-black rounded-2xl hover:bg-slate-50 transition-all">Exit to Dashboard</button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-slate-200 text-center">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Class Accuracy</p>
              <div className="text-6xl font-black text-indigo-600 mb-2">{classAccuracy}%</div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-indigo-600 transition-all duration-1000" style={{ width: `${classAccuracy}%` }}></div>
              </div>
            </div>
            <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-slate-200 text-center">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Total Participants</p>
              <div className="text-6xl font-black text-slate-900 mb-2">{session.participants.length}</div>
              <div className="flex justify-center -space-x-2">
                {(session.participants || []).slice(0, 5).map((p, i) => (
                  <div key={i} className="w-8 h-8 rounded-full bg-indigo-50 border-2 border-white flex items-center justify-center text-sm shadow-sm">{p.avatar}</div>
                ))}
              </div>
            </div>
            <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-slate-200 text-center">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Total Questions</p>
              <div className="text-6xl font-black text-slate-900">{shuffledQuestionsRef.current.length}</div>
            </div>
          </div>

          <div className="space-y-6">
            <h3 className="text-2xl font-black text-slate-900 ml-2">Question Breakdown</h3>
            <div className="space-y-4">
              {shuffledQuestionsRef.current.map((q, idx) => {
                const correctCount = session.participants.filter(p => p.answersHistory?.[idx] === true).length;
                const accuracy = session.participants.length > 0 ? Math.round((correctCount / session.participants.length) * 100) : 0;
                
                return (
                  <div key={idx} className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200 flex flex-col md:flex-row gap-6 items-center relative overflow-hidden">
                    {q.source === 'ai' ? (
                      <div className="absolute top-0 right-0 px-3 py-1 bg-indigo-50 text-indigo-600 text-[8px] font-black uppercase rounded-bl-xl border-l border-b border-indigo-100">✨ AI</div>
                    ) : (
                      <div title="Human Edited Content" className="absolute top-0 right-0 px-3 py-1 bg-amber-50 text-amber-600 text-[8px] font-black uppercase rounded-bl-xl border-l border-b border-amber-100">🧙 QuizMaster</div>
                    )}
                    <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center font-black text-2xl text-slate-400 shrink-0 border border-slate-100">{idx + 1}</div>
                    <div className="flex-grow">
                      <h4 className="font-bold text-slate-900 mb-1 leading-tight">{q.question}</h4>
                      <div className="flex flex-wrap gap-3">
                         <span className="text-[10px] font-black uppercase bg-green-50 text-green-600 px-3 py-1 rounded-full border border-green-100">Correct: {q.correctAnswer}</span>
                         {accuracy < 50 && <span className="text-[10px] font-black uppercase bg-red-50 text-red-600 px-3 py-1 rounded-full border border-red-100">Hardest Question</span>}
                      </div>
                    </div>
                    <div className="shrink-0 text-center md:text-right">
                       <div className={`text-2xl font-black ${accuracy >= 70 ? 'text-green-600' : accuracy >= 40 ? 'text-orange-500' : 'text-red-500'}`}>{accuracy}%</div>
                       <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Success Rate</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

export default LiveGame;
