
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { COLORS, AVATARS } from '../constants';
import { GameSession, GameParticipant } from '../types';

declare const Peer: any;

const JoinGame: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  
  const initialPin = searchParams.get('pin') || '';
  const [pin, setPin] = useState(initialPin);
  const [nickname, setNickname] = useState('');
  const [step, setStep] = useState(initialPin.length === 6 ? 2 : 1);
  const [avatar, setAvatar] = useState(AVATARS[0]);
  
  const [peerStatus, setPeerStatus] = useState<'IDLE' | 'CONNECTING' | 'CONNECTED' | 'ERROR'>('IDLE');
  const [gameState, setGameState] = useState<GameSession | null>(null);
  const [questionsMeta, setQuestionsMeta] = useState<any[]>([]);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [lastAnsweredIndex, setLastAnsweredIndex] = useState<number>(-1);
  const [myAnswers, setMyAnswers] = useState<(number | null)[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [viewingReview, setViewingReview] = useState(false);
  const [finishedExam, setFinishedExam] = useState(false);
  
  const peerRef = useRef<any>(null);
  const connRef = useRef<any>(null);

  const connectToHost = (nicknameVal: string, avatarVal: string) => {
    setPeerStatus('CONNECTING');
    setErrorMsg(null);
    peerRef.current = new Peer();

    peerRef.current.on('open', (id: string) => {
      const hostId = `quizai-master-${pin}`;
      const conn = peerRef.current.connect(hostId);
      connRef.current = conn;

      conn.on('open', () => {
        setPeerStatus('CONNECTED');
        setStep(3);
        conn.send({ type: 'JOIN', nickname: nicknameVal, avatar: avatarVal });
      });

      conn.on('data', (data: any) => {
        if (data.type === 'SYNC') {
          setGameState(data.session);
          if (data.questions) {
            setQuestionsMeta(data.questions);
            setMyAnswers(new Array(data.questions.length).fill(null));
          }
        }
        if (data.type === 'STATE_UPDATE') {
          setGameState(data.session);
          if (data.questions) {
            setQuestionsMeta(data.questions);
            setMyAnswers(prev => {
              if (prev.length === 0) return new Array(data.questions.length).fill(null);
              return prev;
            });
          }
        }
        if (data.type === 'TIMER_TICK') setTimeLeft(data.timeLeft);
      });

      conn.on('close', () => { 
        setPeerStatus('IDLE'); 
        setErrorMsg('Disconnected from Game Master.'); 
        setStep(2); 
      });
      conn.on('error', () => { 
        setPeerStatus('ERROR'); 
        setErrorMsg('Could not reach Game Master. Check PIN.'); 
      });
    });
  };

  const submitAnswer = (optionIndex: number) => {
    if (!gameState || gameState.status !== 'QUESTION' || lastAnsweredIndex === gameState.currentQuestionIndex) return;
    if (!connRef.current || !connRef.current.open) return;
    
    if (window.navigator.vibrate) window.navigator.vibrate(50);
    
    setLastAnsweredIndex(gameState.currentQuestionIndex);
    setMyAnswers(prev => {
      const next = [...prev];
      next[gameState.currentQuestionIndex] = optionIndex;
      return next;
    });
    connRef.current.send({ type: 'ANSWER', optionIndex: optionIndex });
  };

  const submitExam = () => {
    if (!connRef.current || !connRef.current.open) return;
    const answers = myAnswers.map((ans, idx) => ({ optionIndex: ans }));
    connRef.current.send({ type: 'SUBMIT_EXAM', answers });
    setFinishedExam(true);
  };

  if (step === 3) {
    const isQuestionActive = gameState?.status === 'QUESTION';
    const hasAnswered = lastAnsweredIndex === gameState?.currentQuestionIndex;
    const currentQIndex = gameState?.currentQuestionIndex || 0;
    const currentQMeta = questionsMeta[currentQIndex];
    const currentQType = currentQMeta?.type || 'MULTIPLE_CHOICE';
    const myPlayer = gameState?.participants.find(p => p.id === peerRef.current?.id);
    const isExamMode = gameState?.mode === 'EXAM';

    if (viewingReview) {
      // Use host's verified answer history for accuracy
      const correctCount = myPlayer?.answersHistory?.filter(a => a === true).length || 0;

      return (
        <div className={`fixed inset-0 bg-slate-50 flex flex-col font-outfit text-slate-900 overflow-hidden`}>
          <div className="bg-white px-6 py-4 border-b border-slate-200 flex justify-between items-center shrink-0">
             <h3 className="font-black text-xl">Review Results</h3>
             <button onClick={() => window.location.reload()} className="text-blue-600 font-bold text-sm">Play Again</button>
          </div>
          <div className="flex-grow overflow-y-auto p-6 space-y-8 pb-20">
             <div className="bg-indigo-600 rounded-[2.5rem] p-8 text-white text-center shadow-xl">
                <p className="text-[10px] font-black uppercase tracking-widest text-indigo-200 mb-2">Final Performance</p>
                <div className="text-6xl font-black mb-1">{correctCount} / {questionsMeta.length}</div>
                <p className="font-bold opacity-80">Questions Correct</p>
             </div>

             <div className="space-y-4">
                <h4 className="text-xs font-black uppercase tracking-widest text-slate-400 ml-2">Question-by-Question</h4>
                {questionsMeta.map((q, idx) => {
                   const myAnsIdx = myAnswers[idx];
                   const myAnsText = (myAnsIdx !== null && myAnsIdx !== undefined) ? q.options?.[myAnsIdx] : 'No answer';
                   const isCorrect = myPlayer?.answersHistory?.[idx] === true;
                   
                   return (
                     <div key={idx} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4 relative overflow-hidden">
                        <div className="absolute top-0 right-0">
                          {q.source === 'ai' ? (
                            <span className="text-[7px] font-black uppercase text-indigo-500 bg-indigo-50 px-2 py-0.5 rounded-bl-lg">✨ AI</span>
                          ) : (
                            <span title="Human Edited Content" className="text-[7px] font-black uppercase text-amber-500 bg-amber-50 px-2 py-0.5 rounded-bl-lg">🧙 QuizMaster</span>
                          )}
                        </div>
                        <div className="flex items-start gap-4">
                           <div className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center font-black ${isCorrect ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                             {idx + 1}
                           </div>
                           <p className="font-bold text-slate-800 pt-2 leading-tight">{q.question}</p>
                        </div>
                        <div className="grid grid-cols-1 gap-2 pl-14">
                           <div className={`p-3 rounded-xl border-2 flex items-center justify-between ${isCorrect ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
                              <div className="text-sm">
                                <span className="text-[10px] font-black uppercase opacity-60 block">Your Answer</span>
                                <span className="font-black">{myAnsText}</span>
                              </div>
                              <span className="text-xl">{isCorrect ? '✅' : '❌'}</span>
                           </div>
                           {!isCorrect && (
                             <div className="p-3 rounded-xl border-2 bg-slate-50 border-slate-200 text-slate-700">
                                <span className="text-[10px] font-black uppercase opacity-60 block">Correct Answer</span>
                                <span className="font-black">{q.correctAnswer}</span>
                             </div>
                           )}
                        </div>
                     </div>
                   );
                })}
             </div>
          </div>
        </div>
      );
    }

    if (isExamMode && isQuestionActive && !finishedExam) {
      return (
        <div className={`fixed inset-0 ${COLORS.blue} flex flex-col font-outfit text-white overflow-hidden`}>
          <div className="flex justify-between items-center py-2 px-4 bg-black/30 backdrop-blur-xl border-b border-white/10 shrink-0 z-10">
            <div className="flex items-center gap-2">
              <span className="text-xl">{avatar}</span>
              <span className="font-black truncate max-w-[100px] text-sm">{nickname}</span>
            </div>
            <div className="bg-white/20 px-3 py-0.5 rounded-lg font-black text-lg tabular-nums">
              {timeLeft}
            </div>
          </div>
          
          <div className="flex-grow overflow-y-auto p-4 space-y-6 pb-24">
            <div className="bg-white/10 p-6 rounded-3xl border border-white/10">
              <h2 className="text-2xl font-black mb-2">Exam Mode</h2>
              <p className="text-sm opacity-70">Answer all questions and submit when finished.</p>
            </div>

            {questionsMeta.map((q, idx) => (
              <div key={idx} className="bg-white/5 p-6 rounded-3xl border border-white/10 space-y-4 relative overflow-hidden">
                <div className="absolute top-0 right-0">
                  {q.source === 'ai' ? (
                    <span className="text-[7px] font-black uppercase text-indigo-300 bg-indigo-500/20 px-2 py-0.5 rounded-bl-lg">✨ AI</span>
                  ) : (
                    <span title="Human Edited Content" className="text-[7px] font-black uppercase text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded-bl-lg">🧙 QuizMaster</span>
                  )}
                </div>
                <div className="flex gap-3">
                  <span className="bg-white/20 w-8 h-8 rounded-lg flex items-center justify-center font-black shrink-0">{idx + 1}</span>
                  <p className="font-bold text-lg leading-tight">{q.question}</p>
                </div>
                {q.imageUrl && <img src={q.imageUrl} className="w-full rounded-2xl border border-white/10" />}
                
                        <div className="grid grid-cols-1 gap-2">
                          {q.options?.map((opt: string, optIdx: number) => {
                            const isSelected = myAnswers[idx] === optIdx;
                            return (
                              <button 
                                key={optIdx}
                                onClick={() => {
                                  setMyAnswers(prev => {
                                    const next = [...prev];
                                    next[idx] = optIdx;
                                    return next;
                                  });
                                }}
                                className={`p-4 rounded-2xl text-left font-bold transition-all border-2 ${isSelected ? 'bg-white text-blue-600 border-white shadow-lg' : 'bg-white/10 border-transparent hover:bg-white/20'}`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
              </div>
            ))}
          </div>

          <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/60 to-transparent">
            <button 
              onClick={submitExam}
              disabled={myAnswers.some(a => a === null)}
              className="w-full bg-white text-blue-600 py-4 rounded-2xl font-black text-xl shadow-2xl active:scale-95 transition-all disabled:opacity-50"
            >
              SUBMIT EXAM
            </button>
          </div>
        </div>
      );
    }

    if (isExamMode && isQuestionActive && finishedExam) {
      return (
        <div className={`fixed inset-0 ${COLORS.blue} flex flex-col items-center justify-center p-8 space-y-6 text-center font-outfit text-white`}>
          <div className="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center border-2 border-white/10 animate-bounce">
            <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" d="M5 13l4 4L19 7" /></svg>
          </div>
          <h3 className="text-3xl font-black">Exam Submitted!</h3>
          <p className="opacity-70">Waiting for the host to end the session...</p>
        </div>
      );
    }

    return (
      <div className={`fixed inset-0 ${COLORS.blue} flex flex-col font-outfit text-white overflow-hidden`}>
        <div className="flex justify-between items-center py-2 px-4 bg-black/30 backdrop-blur-xl border-b border-white/10 shrink-0 z-10">
           <div className="flex items-center gap-2">
             <span className="text-xl">{avatar}</span>
             <span className="font-black truncate max-w-[100px] text-sm">{nickname}</span>
           </div>
           <div className="flex items-center gap-3">
             <span className="text-xs font-bold text-white/60">{myPlayer?.score || 0} pts</span>
             {isQuestionActive && (
               <div className="bg-white/20 px-3 py-0.5 rounded-lg font-black text-lg tabular-nums">
                  {gameState?.timeLimitType === 'TOTAL_DURATION' ? timeLeft : (currentQMeta?.timeLimit > 0 ? timeLeft : '∞')}
               </div>
             )}
           </div>
        </div>

        <div className="flex-grow flex flex-col relative">
          {gameState?.status === 'LOBBY' && (
            <div className="flex-grow flex flex-col items-center justify-center p-8 space-y-6">
               <div className="bg-white/10 p-10 rounded-full border border-white/5 animate-pulse">
                 <span className="text-8xl">{avatar}</span>
               </div>
               <div className="text-center">
                 <h2 className="text-3xl font-black mb-1">Get Ready!</h2>
                 <div className="mb-4">
                   <span className="bg-white/20 px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                     {gameState?.mode} Mode
                   </span>
                 </div>
                 <p className="text-blue-200 font-bold uppercase tracking-widest text-xs opacity-60">Master is setting up</p>
               </div>
            </div>
          )}

          {isQuestionActive && !hasAnswered && (
             <div className="flex-grow flex flex-col w-full h-full p-1 gap-1 animate-in fade-in duration-300">
                {currentQType === 'TRUE_FALSE' ? (
                  <>
                    <button onClick={() => submitAnswer(0)} className={`${COLORS.red} flex-1 rounded-xl flex items-center justify-center shadow-lg active:scale-95 transition-transform border-b-4 border-black/20 group`}>
                      <svg className="w-24 h-24" fill="currentColor" viewBox="0 0 20 20"><path d="M10 2l-8 14h16l-8-14z"/></svg>
                    </button>
                    <button onClick={() => submitAnswer(1)} className={`${COLORS.blue} flex-1 rounded-xl flex items-center justify-center shadow-lg active:scale-95 transition-transform border-b-4 border-black/20 group`}>
                      <svg className="w-24 h-24" fill="currentColor" viewBox="0 0 20 20"><path d="M10 2L2 10l8 8 8-8-8-8z"/></svg>
                    </button>
                  </>
                ) : (
                  <div className="flex-grow grid grid-cols-2 grid-rows-2 gap-1">
                    <button onClick={() => submitAnswer(0)} className={`${COLORS.red} rounded-xl flex items-center justify-center shadow-lg active:scale-95 transition-transform border-b-4 border-black/20`}>
                      <svg className="w-20 h-20" fill="currentColor" viewBox="0 0 20 20"><path d="M10 2l-8 14h16l-8-14z"/></svg>
                    </button>
                    <button onClick={() => submitAnswer(1)} className={`${COLORS.blue} rounded-xl flex items-center justify-center shadow-lg active:scale-95 transition-transform border-b-4 border-black/20`}>
                      <svg className="w-20 h-20" fill="currentColor" viewBox="0 0 20 20"><path d="M10 2L2 10l8 8 8-8-8-8z"/></svg>
                    </button>
                    <button onClick={() => submitAnswer(2)} className={`${COLORS.yellow} rounded-xl flex items-center justify-center shadow-lg active:scale-95 transition-transform border-b-4 border-black/20`}>
                      <svg className="w-20 h-20" fill="currentColor" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8"/></svg>
                    </button>
                    <button onClick={() => submitAnswer(3)} className={`${COLORS.green} rounded-xl flex items-center justify-center shadow-lg active:scale-95 transition-transform border-b-4 border-black/20`}>
                      <svg className="w-20 h-20" fill="currentColor" viewBox="0 0 20 20"><rect x="3" y="3" width="14" height="14" rx="2"/></svg>
                    </button>
                  </div>
                )}
             </div>
          )}

          {isQuestionActive && hasAnswered && (
            <div className="flex-grow flex flex-col items-center justify-center p-8 space-y-4">
              <div className="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center border-2 border-white/10 animate-bounce">
                <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" d="M5 13l4 4L19 7" /></svg>
              </div>
              <h3 className="text-2xl font-black">Answer Sent!</h3>
            </div>
          )}

          {(gameState?.status === 'RESULTS' || gameState?.status === 'LEADERBOARD') && (
             <div className={`flex-grow flex flex-col items-center p-6 overflow-y-auto ${myPlayer?.lastAnswerCorrect === true ? 'bg-green-600' : 'bg-red-600'}`}>
                <div className="text-7xl mb-4 drop-shadow-xl">{myPlayer?.lastAnswerCorrect === true ? '🎉' : myPlayer?.lastAnswerCorrect === false ? '💤' : '⏳'}</div>
                <h3 className="text-4xl font-black italic tracking-tighter mb-6 uppercase">
                  {myPlayer?.lastAnswerCorrect === true ? 'CORRECT!' : myPlayer?.lastAnswerCorrect === false ? 'WRONG!' : "TIME'S UP!"}
                </h3>
                
                <div className="w-full max-w-sm space-y-4">
                    <div className="bg-black/20 backdrop-blur-md p-5 rounded-2xl border border-white/10 text-center">
                       <p className="text-xs font-bold opacity-60 uppercase tracking-widest mb-1">Score</p>
                       <p className="text-4xl font-black">{myPlayer?.score || 0}</p>
                    </div>

                    {currentQMeta?.explanation && (
                      <div className="bg-white/10 backdrop-blur-md p-6 rounded-2xl border border-white/10 text-left animate-in slide-in-from-bottom duration-700">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-lg">💡</span>
                          <span className="text-[10px] font-black uppercase tracking-widest text-white/60">Explanation</span>
                        </div>
                        <p className="text-sm font-medium leading-relaxed italic">{currentQMeta.explanation}</p>
                      </div>
                    )}
                </div>
             </div>
          )}

          {gameState?.status === 'FINISHED' && (
             <div className="flex-grow flex flex-col items-center justify-center p-8 space-y-6 text-center overflow-y-auto">
                {(() => {
                  const sorted = [...(gameState.participants || [])].sort((a, b) => b.score - a.score);
                  const rankIndex = sorted.findIndex(p => p.id === peerRef.current?.id);
                  const rank = rankIndex + 1;
                  const getRankSuffix = (r: number) => {
                    const lastDigit = r % 10;
                    if (r >= 11 && r <= 13) return 'TH';
                    if (lastDigit === 1) return 'ST';
                    if (lastDigit === 2) return 'ND';
                    if (lastDigit === 3) return 'RD';
                    return 'TH';
                  };
                  const isTop3 = rank <= 3 && rank > 0;
                  
                  return (
                    <>
                      <div className="text-8xl mb-2 animate-bounce">
                        {rank === 1 ? '👑' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '🏁'}
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-4xl font-black tracking-tighter uppercase leading-none">
                          {isTop3 ? 'Podium Finish!' : 'Game Over!'}
                        </h3>
                        <div className="flex items-center justify-center gap-1">
                           <span className="text-7xl font-black text-yellow-400 drop-shadow-xl">{rank}</span>
                           <span className="text-xl font-black text-white/60 uppercase">{getRankSuffix(rank)}</span>
                        </div>
                        <p className="text-blue-200 font-bold uppercase tracking-[0.2em] text-[10px] opacity-60">Final Standing</p>
                      </div>
                      <div className="bg-white/10 backdrop-blur-xl p-6 rounded-[2rem] w-full max-w-xs border border-white/10 shadow-2xl">
                        <p className="text-5xl font-black tabular-nums">{myPlayer?.score || 0}</p>
                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] opacity-50 mt-2">Total Points</p>
                      </div>
                    </>
                  );
                })()}
                <div className="flex flex-col gap-3 w-full max-w-xs">
                   <button onClick={() => setViewingReview(true)} className="w-full bg-white text-blue-600 py-4 rounded-xl font-black text-lg shadow-xl active:scale-95 transition-all hover:bg-slate-50">REVIEW QUESTIONS</button>
                   <button onClick={() => window.location.reload()} className="w-full bg-white/20 text-white py-4 rounded-xl font-black text-lg hover:bg-white/30 transition-all">EXIT GAME</button>
                </div>
             </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${COLORS.blue} flex flex-col items-center justify-center p-6 text-white font-outfit`}>
      <div className="max-w-sm w-full text-center">
        <h1 className="text-5xl font-black tracking-tighter mb-10">QuizAI <span className="text-blue-300">Master</span></h1>

        <div className="bg-white rounded-[2rem] p-8 shadow-2xl relative overflow-hidden text-slate-900">
            {peerStatus === 'CONNECTING' && (
               <div className="absolute inset-0 bg-white/95 z-50 flex flex-col items-center justify-center p-8 animate-in fade-in duration-300">
                  <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4"></div>
                  <p className="text-slate-900 font-black text-lg">Joining...</p>
               </div>
            )}
            
            {step === 1 ? (
                <form onSubmit={(e) => { e.preventDefault(); setStep(2); }} className="space-y-6">
                    <div className="text-left"><label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2">Game Pin</label></div>
                    <input type="text" placeholder="000000" maxLength={6} inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} className="w-full px-4 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl text-center text-5xl font-black text-slate-900 focus:border-blue-500 outline-none transition-all" />
                    <button type="submit" disabled={pin.length < 6} className="w-full bg-slate-900 text-white py-4 rounded-xl font-black text-xl hover:bg-slate-800 disabled:opacity-30 transition-all active:scale-95">ENTER</button>
                </form>
            ) : (
                <form onSubmit={(e) => { e.preventDefault(); connectToHost(nickname, avatar); }} className="space-y-8">
                    <div className="flex flex-col items-center">
                        <span className="text-7xl block bg-slate-50 p-6 rounded-3xl mb-4">{avatar}</span>
                        <div className="flex flex-wrap justify-center gap-2">
                            {AVATARS.slice(0, 5).map(a => (
                              <button key={a} type="button" onClick={() => setAvatar(a)} className={`text-2xl p-2 rounded-lg transition-all ${avatar === a ? 'bg-blue-600 text-white scale-110 shadow-lg' : 'bg-slate-50 opacity-40 hover:opacity-100'}`}>{a}</button>
                            ))}
                        </div>
                    </div>
                    <div className="space-y-4">
                      {errorMsg && <p className="text-red-500 text-xs font-bold bg-red-50 p-3 rounded-lg">{errorMsg}</p>}
                      <input type="text" placeholder="NICKNAME" value={nickname} autoFocus onChange={(e) => setNickname(e.target.value)} className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-xl text-center text-xl font-black focus:border-blue-500 outline-none transition-all" />
                      <button type="submit" disabled={nickname.length === 0} className="w-full bg-blue-600 text-white py-4 rounded-xl font-black text-xl hover:bg-blue-700 disabled:opacity-30 transition-all active:scale-95">JOIN GAME</button>
                      <button type="button" onClick={() => setStep(1)} className="text-slate-400 font-bold text-xs uppercase hover:text-slate-600">Change PIN</button>
                    </div>
                </form>
            )}
        </div>
      </div>
    </div>
  );
};

export default JoinGame;
