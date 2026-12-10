
import React, { useState, useEffect } from 'react';
import { dbService } from '../services/dbService';
import { useNavigate } from 'react-router-dom';
import { Search, Trophy, Play, Users, Star, Clock, Filter, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';

const Discover: React.FC = () => {
  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    loadPublicQuizzes();
  }, []);

  const loadPublicQuizzes = async () => {
    const data = await dbService.getPublicQuizzes();
    setQuizzes(data);
    setLoading(false);
  };

  const filteredQuizzes = quizzes.filter(q => 
    (q.title || '').toLowerCase().includes(search.toLowerCase()) ||
    (q.description || '').toLowerCase().includes(search.toLowerCase()) ||
    (q.tags || []).some((t: string) => t.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-12">
      <div className="text-center mb-12">
        <h1 className="text-4xl font-outfit font-black text-slate-900 mb-4 tracking-tight">Explore the <span className="text-indigo-600">Arena</span></h1>
        <p className="text-slate-500 max-w-2xl mx-auto">Discover community-created quizzes, challenge yourself, and climb the global leaderboards.</p>
      </div>

      <div className="mb-12">
        <div className="max-w-3xl mx-auto relative group">
          <div className="absolute inset-0 bg-indigo-500/5 blur-2xl group-hover:bg-indigo-500/10 transition-all rounded-full"></div>
          <div className="relative flex items-center gap-3 bg-white p-4 rounded-3xl border border-slate-200 shadow-xl shadow-slate-100 transition-all focus-within:border-indigo-300">
            <Search className="text-slate-400 ml-2" size={24} />
            <input 
              type="text" 
              placeholder="Search by topic, keyword, or user..." 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1 bg-transparent border-none outline-none text-lg font-medium text-slate-700"
            />
            <button className="bg-indigo-600 text-white px-6 py-2.5 rounded-2xl font-bold text-sm hover:bg-indigo-700 transition-all active:scale-95">
              Refine
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {[1,2,3,4,5,6].map(i => (
            <div key={i} className="bg-white rounded-3xl h-64 border border-slate-100 animate-pulse"></div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredQuizzes.length > 0 ? filteredQuizzes.map((quiz, i) => (
            <motion.div 
              key={quiz.quizId}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="group bg-white rounded-[2.5rem] p-6 border border-slate-200 hover:border-indigo-300 shadow-sm hover:shadow-xl hover:shadow-indigo-500/5 transition-all relative overflow-hidden"
            >
              <div className="relative z-10">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex flex-wrap gap-1.5">
                    {(quiz.tags || []).slice(0, 3).map((t: string) => {
                      if (t === 'AI Generated') {
                        return <span key={t} className="px-2.5 py-1 bg-indigo-50 text-indigo-600 rounded-full text-[10px] font-black flex items-center gap-1 uppercase tracking-wider"><Sparkles size={8} /> AI Generated</span>;
                      }
                      if (t === 'QuizMaster Edited') {
                        return <span key={t} title="Human Edited Content" className="px-2.5 py-1 bg-amber-50 text-amber-600 rounded-full text-[10px] font-black flex items-center gap-1 uppercase tracking-wider">QuizMaster Edited</span>;
                      }
                      if (t === 'QuizMaster Generated') {
                        return <span key={t} className="px-2.5 py-1 bg-green-50 text-green-600 rounded-full text-[10px] font-black flex items-center gap-1 uppercase tracking-wider">QuizMaster Generated</span>;
                      }
                      return <span key={t} className="px-2.5 py-1 bg-slate-50 text-slate-500 rounded-full text-[10px] font-black uppercase tracking-wider">{t}</span>;
                    })}
                  </div>
                  <div className="flex items-center gap-1 text-amber-500 font-bold text-sm">
                    <Star size={14} fill="currentColor" />
                    <span>{quiz.rating || '4.8'}</span>
                  </div>
                </div>

                <h3 className="text-xl font-bold text-slate-900 mb-2 truncate group-hover:text-indigo-600 transition-colors">{quiz.title}</h3>
                <p className="text-slate-500 text-sm mb-6 line-clamp-2 leading-relaxed">{quiz.description || 'Challenge yourself with this community quiz.'}</p>

                <div className="grid grid-cols-2 gap-4 mb-8">
                  <div className="bg-slate-50 rounded-2xl p-3 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-white shadow-sm flex items-center justify-center text-indigo-500">
                      <Users size={16} />
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase">Plays</p>
                      <p className="text-sm font-bold text-slate-700">{quiz.playCount || 0}</p>
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-2xl p-3 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-white shadow-sm flex items-center justify-center text-amber-500">
                      <Trophy size={16} />
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase">Best</p>
                      <p className="text-sm font-bold text-slate-700">{quiz.bestScore || '940'}</p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 text-[10px] font-bold">
                       {quiz.ownerName?.charAt(0) || 'U'}
                    </div>
                    <span className="text-xs font-bold text-slate-500">{quiz.ownerName || 'Explorer'}</span>
                  </div>
                  <button 
                    onClick={() => navigate(`/game/${quiz.quizId}`)}
                    className="flex items-center gap-2 bg-indigo-600 text-white px-5 py-2.5 rounded-2xl font-bold text-sm hover:bg-indigo-700 transition-all hover:translate-x-1"
                  >
                    Play <Play size={14} fill="currentColor" />
                  </button>
                </div>
              </div>

              {/* Subtle background flair */}
              <div className="absolute -bottom-12 -right-12 w-32 h-32 bg-indigo-50 rounded-full group-hover:scale-150 transition-transform duration-700"></div>
            </motion.div>
          )) : (
            <div className="col-span-full py-20 text-center">
              <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-400">
                 <Search size={32} />
              </div>
               <h3 className="text-xl font-bold text-slate-700">No quizzes found</h3>
               <p className="text-slate-500">Try searching for something else or create your own!</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Discover;
