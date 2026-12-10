
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { extractTextFromFile, fileToBase64 } from '../services/fileService';
import { generateQuizQuestions, GeminiErrorDetails } from '../services/geminiService';
import { DIFFICULTY_LEVELS, QUESTION_TYPES, GEMINI_MODELS } from '../constants';
import { QuestionType, Course, TimeLimitType, GameMode } from '../types';
import { dbService } from '../services/dbService';
// import { useAuth } from '../services/AuthContext';
import { Sparkles, Settings, Check } from 'lucide-react';
import ApiKeyManager from '../src/components/ApiKeyManager';

type InputMethod = 'upload' | 'text' | 'topic';

const CreateCourse: React.FC = () => {
  // const { user, profile } = useAuth();
  const [step, setStep] = useState(1);
  const [inputMethod, setInputMethod] = useState<InputMethod>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [topics, setTopics] = useState<{ name: string; count: number }[]>([{ name: '', count: 5 }]);
  const [userPrompt, setUserPrompt] = useState('');
  const [isUnlimited, setIsUnlimited] = useState(() => localStorage.getItem('quiz_ai_voucher_active') === 'true');
  const [hasTimeLimit, setHasTimeLimit] = useState(true);
  
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<GeminiErrorDetails | null>(null);
  const navigate = useNavigate();

  const userId = localStorage.getItem('quiz_ai_user_session') || 'local_guest';
  const MAX_QUIZZES_FREE = 5;
  const MAX_QUESTIONS_FREE = 10;
  const MAX_QUESTIONS_PRO = 1000;

  useEffect(() => {
    const voucherActive = localStorage.getItem('quiz_ai_voucher_active') === 'true';
    setIsUnlimited(voucherActive);

    const checkLimit = async () => {
      if (voucherActive) return; 
      const saved = await dbService.getQuizzesByUserId(userId);
      if (saved.length >= MAX_QUIZZES_FREE) {
        navigate('/');
      }
    };
    checkLimit();
  }, [userId, navigate]);

  const [config, setConfig] = useState({
    count: 5,
    types: ['MULTIPLE_CHOICE'] as QuestionType[],
    difficulty: 'Intermediate',
    focus: '',
    timeLimit: 30,
    timeLimitType: 'PER_QUESTION' as TimeLimitType,
    totalDuration: 3600,
    mode: 'BATTLE' as GameMode,
    model: 'gemini-4-hydrogen',
    selectedApiKeyId: '',
    isPublic: false
  });

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
    }
  };

  const handleNextFromInput = () => {
    if (inputMethod === 'text' && pastedText.length < 50) {
      setError("Please paste a bit more text (at least 50 characters).");
      return;
    }
    if (inputMethod === 'topic') {
      const validTopics = topics.filter(t => t.name.trim().length >= 3);
      if (validTopics.length === 0) {
        setError("Please enter at least one valid topic.");
        return;
      }
      // Sync total count if topic method is used
      const totalCount = validTopics.reduce((sum, t) => sum + t.count, 0);
      setConfig(prev => ({ ...prev, count: totalCount }));
    }
    if (inputMethod === 'upload' && !file) {
      setError("Please select a file first.");
      return;
    }
    setError(null);
    setStep(2);
  };

  const addTopic = () => {
    setTopics([...topics, { name: '', count: 5 }]);
  };

  const removeTopic = (index: number) => {
    if (topics.length > 1) {
      setTopics(topics.filter((_, i) => i !== index));
    }
  };

  const updateTopic = (index: number, field: 'name' | 'count', value: string | number) => {
    const newTopics = [...topics];
    if (field === 'name') newTopics[index].name = value as string;
    if (field === 'count') newTopics[index].count = value as number;
    setTopics(newTopics);
  };

  const handleGenerate = async () => {
    if (!isUnlimited) {
      const saved = await dbService.getQuizzesByUserId(userId);
      if (saved.length >= MAX_QUIZZES_FREE) {
        setError("You've reached the free tier limit of 5 quizzes.");
        return;
      }
    }

    setIsProcessing(true);
    setError(null);
    setErrorDetails(null);
    try {
      let content = '';
      let isTopicOnly = false;
      let imagePart = undefined;

      if (inputMethod === 'upload' && file) {
        const isImage = file.type.startsWith('image/');
        if (isImage) {
          const base64 = await fileToBase64(file);
          imagePart = { data: base64, mimeType: file.type };
          content = "Image content analysis"; 
        } else {
          content = await extractTextFromFile(file);
        }
      } else if (inputMethod === 'text') {
        content = pastedText;
      } else if (inputMethod === 'topic') {
        content = JSON.stringify(topics.filter(t => t.name.trim().length >= 3));
        isTopicOnly = true;
      }

      const effectiveMaxQuestions = isUnlimited ? MAX_QUESTIONS_PRO : MAX_QUESTIONS_FREE;

      let customApiKey: string | undefined = undefined;
      if (config.selectedApiKeyId) {
        const keys = await dbService.getApiKeysByUserId(userId);
        const selected = keys.find(k => k.id === config.selectedApiKeyId);
        if (selected) customApiKey = selected.key;
      }

      const finalConfig = { 
        ...config, 
        count: Math.min(config.count, effectiveMaxQuestions),
        isTopicOnly,
        userPrompt,
        imagePart,
        timeLimit: hasTimeLimit ? config.timeLimit : 0,
        topics: inputMethod === 'topic' ? topics.filter(t => t.name.trim().length >= 3) : undefined,
        apiKey: customApiKey
      };

      const quizData = await generateQuizQuestions(content, finalConfig);
      
      const newCourse: Course = {
        id: Math.random().toString(36).substr(2, 9),
        title: quizData.title || (inputMethod === 'topic' ? topics[0].name : (file?.name.split('.')[0] || 'My Quiz')),
        description: quizData.description || 'AI-generated quiz.',
        createdAt: Date.now(),
        tags: [config.difficulty, 'AI Generated'],
        questions: (quizData.questions || []).slice(0, effectiveMaxQuestions),
        sourcePdfName: file?.name,
        userId: userId,
        timeLimitType: config.timeLimitType,
        totalDuration: config.timeLimitType === 'TOTAL_DURATION' ? config.totalDuration : undefined,
        mode: config.mode,
        // isPublic: config.isPublic
      };

      await dbService.saveQuiz(newCourse);
      navigate('/');
    } catch (err: any) {
      setError(err?.message || "Failed to generate quiz. Please try again.");
      setErrorDetails(err?.details || null);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-12 font-outfit">
      <div className="mb-10 text-center">
        <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight">Create with AI</h1>
        <p className="text-slate-500 mt-3 text-lg">Combine files, images, and custom prompts for a hallucination-free experience.</p>
        
        <div className="mt-4 inline-flex items-center gap-2 px-4 py-1.5 bg-indigo-50 text-indigo-700 rounded-full text-xs font-black uppercase tracking-widest border border-indigo-100">
          <span className="flex h-2 w-2 rounded-full bg-indigo-600 animate-pulse"></span>
          {isUnlimited ? 'Pro Tier: Up to 50 Questions' : 'Free Tier: Max 10 Questions'}
        </div>

        <div className="flex items-center justify-center mt-8 space-x-4">
          {[1, 2, 3].map((s) => (
            <React.Fragment key={s}>
              <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold border-2 transition-all ${
                step === s ? 'bg-indigo-600 border-indigo-600 text-white scale-110' : 
                step > s ? 'bg-indigo-100 border-indigo-100 text-indigo-600' : 'bg-white border-slate-200 text-slate-400'
              }`}>
                {step > s ? '✓' : s}
              </div>
              {s < 3 && <div className={`w-12 h-0.5 ${step > s ? 'bg-indigo-100' : 'bg-slate-200'}`}></div>}
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-[2.5rem] shadow-2xl border border-slate-100 p-8 md:p-12">
        {step === 1 && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-8">
            <div className="flex bg-slate-100 p-1.5 rounded-2xl mb-10 w-full md:w-fit mx-auto">
                <button onClick={() => setInputMethod('upload')} className={`flex-1 md:flex-none px-6 py-3 rounded-xl font-bold transition-all ${inputMethod === 'upload' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>File/Image</button>
                <button onClick={() => setInputMethod('text')} className={`flex-1 md:flex-none px-6 py-3 rounded-xl font-bold transition-all ${inputMethod === 'text' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Paste Text</button>
                <button onClick={() => setInputMethod('topic')} className={`flex-1 md:flex-none px-6 py-3 rounded-xl font-bold transition-all ${inputMethod === 'topic' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Enter Topic</button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="space-y-4">
                <label className="block text-sm font-bold text-slate-700">Primary Source</label>
                {inputMethod === 'upload' && (
                  <div className={`border-4 border-dashed rounded-3xl py-12 px-4 transition-colors text-center ${file ? 'bg-green-50 border-green-200' : 'bg-slate-50/50 border-slate-100 hover:bg-slate-50'}`}>
                    <input type="file" id="file-upload" className="hidden" accept=".pdf,.docx,.txt,image/*" onChange={handleFileUpload} />
                    <label htmlFor="file-upload" className="cursor-pointer">
                      <div className="bg-white w-16 h-16 rounded-2xl shadow-sm flex items-center justify-center mx-auto mb-4">
                        {file ? (
                          <svg className="w-8 h-8 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" /></svg>
                        ) : (
                          <svg className="w-8 h-8 text-indigo-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">{file ? file.name : 'Choose File or Image'}</h3>
                      <p className="text-[10px] text-slate-400 mt-1 uppercase tracking-widest">PDF, Docx, or Jpeg/Png</p>
                    </label>
                  </div>
                )}
                {inputMethod === 'text' && (
                  <textarea placeholder="Paste content here..." className="w-full px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl h-44 focus:ring-2 focus:ring-indigo-500 outline-none" value={pastedText} onChange={(e) => setPastedText(e.target.value)} />
                )}
                {inputMethod === 'topic' && (
                  <div className="space-y-4">
                    {topics.map((t, index) => (
                      <div key={index} className="flex gap-2 items-start">
                        <div className="flex-1">
                          <input 
                            type="text" 
                            placeholder="e.g. History of Rome" 
                            className="w-full px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold" 
                            value={t.name} 
                            onChange={(e) => updateTopic(index, 'name', e.target.value)} 
                          />
                        </div>
                        <div className="w-24">
                          <input 
                            type="number" 
                            min="1"
                            max={isUnlimited ? 20 : 5}
                            className="w-full px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-center" 
                            value={t.count} 
                            onChange={(e) => updateTopic(index, 'count', parseInt(e.target.value) || 1)} 
                          />
                          <p className="text-[8px] text-center mt-1 text-slate-400 font-bold uppercase">Questions</p>
                        </div>
                        {topics.length > 1 && (
                          <button 
                            onClick={() => removeTopic(index)}
                            className="p-4 text-red-500 hover:bg-red-50 rounded-2xl transition-colors"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    ))}
                    <button 
                      onClick={addTopic}
                      className="w-full py-3 border-2 border-dashed border-slate-200 rounded-2xl text-slate-400 font-bold hover:border-indigo-300 hover:text-indigo-500 transition-all"
                    >
                      + Add Another Topic
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <label className="block text-sm font-bold text-slate-700 flex justify-between items-center">
                  <span>Additional Guidance (Optional)</span>
                  <span className="text-[10px] bg-indigo-100 text-indigo-600 px-2 py-0.5 rounded-full uppercase tracking-widest">AI Context</span>
                </label>
                <textarea 
                  placeholder="Tell the AI what to focus on, specific chapters to ignore, or custom constraints to avoid hallucinations..." 
                  className="w-full px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl h-44 focus:ring-2 focus:ring-indigo-500 outline-none resize-none text-sm leading-relaxed" 
                  value={userPrompt} 
                  onChange={(e) => setUserPrompt(e.target.value)} 
                />
              </div>
            </div>

            {error && <p className="text-red-500 text-sm font-bold text-center">{error}</p>}
            <button onClick={handleNextFromInput} className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-black text-xl shadow-lg hover:bg-indigo-700 transition-all">
              Next Step
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
             <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Generation Package</p>
                <div className="flex flex-wrap gap-2">
                   <div className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-600 flex items-center gap-2">
                      <span className="text-lg">{inputMethod === 'upload' ? '📄' : inputMethod === 'text' ? '✍️' : '🔍'}</span>
                      {inputMethod === 'upload' ? file?.name : inputMethod === 'text' ? 'Pasted Text' : topics[0]?.name || 'Topics'}
                   </div>
                   {userPrompt && (
                     <div className="px-3 py-1.5 bg-indigo-50 border border-indigo-100 rounded-xl text-xs font-bold text-indigo-600 flex items-center gap-2">
                        <span>💡</span>
                        Custom Guidance Included
                     </div>
                   )}
                </div>
             </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Questions ({isUnlimited ? 'No Limit' : `Max ${MAX_QUESTIONS_FREE}`})</label>
                <input 
                  type="number" 
                  min="1" 
                  max={isUnlimited ? undefined : MAX_QUESTIONS_FREE} 
                  value={config.count} 
                  disabled={inputMethod === 'topic'}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 1;
                    setConfig({...config, count: isUnlimited ? val : Math.min(val, MAX_QUESTIONS_FREE)});
                  }} 
                  className={`w-full px-4 py-3 border border-slate-200 rounded-xl font-bold ${inputMethod === 'topic' ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-slate-50'}`} 
                />
                {inputMethod === 'topic' && <p className="text-[10px] text-indigo-500 mt-1 font-bold">Calculated from topics</p>}
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Difficulty</label>
                <select value={config.difficulty} onChange={(e) => setConfig({...config, difficulty: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold">
                  {DIFFICULTY_LEVELS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div className="md:col-span-2">
                <div className="flex justify-between items-center mb-4">
                  <label className="block text-sm font-bold text-slate-700">Game Mode</label>
                  <div className="flex bg-slate-100 p-1 rounded-xl">
                    <button 
                      onClick={() => setConfig({...config, mode: 'BATTLE'})}
                      className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${config.mode === 'BATTLE' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}
                    >
                      Battle Mode
                    </button>
                    <button 
                      onClick={() => setConfig({...config, mode: 'EXAM'})}
                      className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${config.mode === 'EXAM' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}
                    >
                      Exam Mode
                    </button>
                  </div>
                </div>

                <div className="flex justify-between items-center mb-4">
                  <label className="block text-sm font-bold text-slate-700">Time Limit Mode</label>
                  <div className="flex bg-slate-100 p-1 rounded-xl">
                    <button 
                      onClick={() => setConfig({...config, timeLimitType: 'PER_QUESTION'})}
                      className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${config.timeLimitType === 'PER_QUESTION' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}
                    >
                      Per Question
                    </button>
                    <button 
                      onClick={() => setConfig({...config, timeLimitType: 'TOTAL_DURATION'})}
                      className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${config.timeLimitType === 'TOTAL_DURATION' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}
                    >
                      Total Exam
                    </button>
                  </div>
                </div>

                {config.timeLimitType === 'PER_QUESTION' ? (
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-bold text-slate-500">Enable timer for each question</span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input type="checkbox" checked={hasTimeLimit} onChange={(e) => setHasTimeLimit(e.target.checked)} className="sr-only peer" />
                        <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                      </label>
                    </div>
                    {hasTimeLimit ? (
                      <div className="flex items-center gap-3">
                        <input 
                          type="number" 
                          min="5"
                          value={config.timeLimit} 
                          onChange={(e) => setConfig({...config, timeLimit: parseInt(e.target.value) || 0})} 
                          className="flex-grow px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                          placeholder="Seconds"
                        />
                        <span className="text-sm font-bold text-slate-400">Seconds</span>
                      </div>
                    ) : (
                      <div className="w-full px-4 py-3 bg-slate-100 border border-slate-200 rounded-xl font-bold text-slate-400">
                        No time limit per question
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <label className="block text-xs font-bold text-slate-500">Total Exam Duration (Minutes)</label>
                    <div className="flex items-center gap-3">
                      <input 
                        type="number" 
                        min="1"
                        value={Math.floor(config.totalDuration / 60)} 
                        onChange={(e) => setConfig({...config, totalDuration: (parseInt(e.target.value) || 1) * 60})} 
                        className="flex-grow px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                        placeholder="Minutes"
                      />
                      <span className="text-sm font-bold text-slate-400">Minutes</span>
                    </div>
                  </div>
                )}
                <p className="text-[10px] text-slate-400 mt-2 font-bold uppercase tracking-widest">
                  {config.timeLimitType === 'PER_QUESTION' ? 'Each question has its own timer' : 'One timer for the entire quiz'}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-3">Question Types</label>
              <div className="flex flex-wrap gap-3">
                {QUESTION_TYPES.map(type => (
                  <button key={type.value} onClick={() => {
                    const next = config.types.includes(type.value as QuestionType) ? config.types.filter(t => t !== type.value) : [...config.types, type.value as QuestionType];
                    if (next.length > 0) setConfig({...config, types: next});
                  }} className={`px-5 py-2.5 rounded-xl font-bold text-sm transition-all ${config.types.includes(type.value as QuestionType) ? 'bg-indigo-600 text-white shadow-lg' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{type.label}</button>
                ))}
              </div>
            </div>

            {/* Privacy & Visibility hidden
            <div className="pt-6 border-t border-slate-100">
               <label className="block text-sm font-bold text-slate-700 mb-4">Privacy & Visibility</label>
               ...
            </div>
            */}

            {isUnlimited && (
              <div className="pt-8 border-t border-slate-100 space-y-8">
                <div className="flex items-center gap-2 text-indigo-600">
                  <Sparkles size={20} />
                  <h3 className="font-black uppercase tracking-widest text-sm">Pro Settings</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-2">
                        <Settings size={16} /> Gemini Model Code
                      </label>
                      <input
                        type="text"
                        value={config.model}
                        onChange={(e) => setConfig({ ...config, model: e.target.value })}
                        placeholder="e.g. gemini-4-hydrogen or gemini-2.5-flash"
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-800 outline-none focus:border-indigo-500"
                      />
                      <p className="text-[10px] text-slate-400 font-medium mt-1.5">
                        Type any Gemini model ID or pick a preset below.
                      </p>
                    </div>
                    <div className="space-y-2">
                      {GEMINI_MODELS.map(m => (
                        <div 
                          key={m.id}
                          onClick={() => setConfig({...config, model: m.id})}
                          className={`p-3 rounded-xl border cursor-pointer transition-all ${config.model === m.id ? 'bg-indigo-50 border-indigo-200' : 'bg-white border-slate-100 hover:border-slate-200'}`}
                        >
                          <div className="flex items-center justify-between">
                            <div>
                               <p className="text-sm font-bold text-slate-800">{m.label}</p>
                               <p className="text-[10px] text-slate-400 font-mono">{m.id}</p>
                               <p className="text-[10px] text-slate-400 font-medium">{m.description}</p>
                            </div>
                            {config.model === m.id && <Check size={16} className="text-indigo-600" />}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100">
                    <ApiKeyManager 
                      userId={userId} 
                      selectedId={config.selectedApiKeyId} 
                      onSelect={(id) => setConfig({...config, selectedApiKeyId: id})} 
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="pt-6 flex gap-4">
              <button onClick={() => setStep(1)} className="flex-1 px-8 py-4 bg-slate-100 text-slate-600 rounded-2xl font-bold">Back</button>
              <button onClick={() => setStep(3)} className="flex-[2] px-8 py-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-xl">Review & Finish</button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="text-center animate-in fade-in zoom-in duration-500 py-8">
            {isProcessing ? (
              <div className="py-4">
                <div className="relative w-28 h-28 mx-auto mb-8">
                   <div className="absolute inset-0 border-4 border-indigo-100 rounded-full"></div>
                   <div className="absolute inset-0 border-4 border-indigo-600 rounded-full border-t-transparent animate-spin"></div>
                   <div className="absolute inset-0 flex items-center justify-center text-3xl animate-pulse">✨</div>
                </div>
                <h3 className="text-2xl font-black text-slate-900 mb-2">Engaging Gemini AI...</h3>
                <p className="text-slate-500 max-w-sm mx-auto">Processing your materials and instructions to build a custom quiz.</p>
              </div>
            ) : (
              <div className="py-4">
                <div className="bg-green-50 text-green-500 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner">
                  <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" /></svg>
                </div>
                <h3 className="text-3xl font-black text-slate-900 mb-2">Ready to Build!</h3>
                <p className="text-slate-500 mb-6">AI is ready to generate your {config.count} questions based on your provided material.</p>
                
                {isUnlimited && (
                  <div className="flex flex-wrap justify-center gap-3 mb-10">
                    <div className="bg-indigo-50 text-indigo-600 px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border border-indigo-100 flex items-center gap-2">
                       <Sparkles size={12} /> Model: {GEMINI_MODELS.find(m => m.id === config.model)?.label || config.model || 'gemini-4-hydrogen'}
                    </div>
                    <div className="bg-slate-50 text-slate-600 px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border border-slate-100 flex items-center gap-2">
                       <Settings size={12} /> Key: {config.selectedApiKeyId ? 'Custom' : 'Default'}
                    </div>
                  </div>
                )}

                {error && (
                  <div className="mb-8 p-5 bg-red-50 text-red-700 rounded-2xl text-sm border border-red-200 text-left max-w-xl mx-auto space-y-2">
                    <p className="font-bold">{error}</p>
                    {errorDetails?.hint && (
                      <p className="text-xs text-red-600 font-medium">{errorDetails.hint}</p>
                    )}
                    {errorDetails && (
                      <div className="pt-2 border-t border-red-200/70 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-red-600/90">
                        {errorDetails.status && <span>HTTP {errorDetails.status}</span>}
                        {errorDetails.code && <span>Code: {errorDetails.code}</span>}
                        {errorDetails.model && <span>Model: {errorDetails.model}</span>}
                        {errorDetails.finishReason && <span>Finish: {errorDetails.finishReason}</span>}
                        {errorDetails.blockReason && <span>Block: {errorDetails.blockReason}</span>}
                      </div>
                    )}
                    {errorDetails?.raw && (
                      <p className="text-[11px] font-mono text-red-500 break-all bg-white/60 p-2 rounded-lg border border-red-100">
                        {errorDetails.raw}
                      </p>
                    )}
                  </div>
                )}
                <div className="flex gap-4 max-w-md mx-auto">
                  <button onClick={() => setStep(2)} className="flex-1 px-8 py-4 bg-slate-100 text-slate-600 rounded-2xl font-bold">Review Settings</button>
                  <button onClick={handleGenerate} className="flex-[2] px-8 py-4 bg-indigo-600 text-white rounded-2xl font-black text-xl shadow-xl shadow-indigo-100 active:scale-95 transition-transform">Start Generation</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default CreateCourse;
