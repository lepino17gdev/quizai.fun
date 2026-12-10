
import React, { useState } from 'react';
import { useAuth } from '../services/AuthContext';
import ApiKeyManager from '../src/components/ApiKeyManager';
import { LogOut, User, Mail, Shield, Zap, ExternalLink, Info } from 'lucide-react';
import { motion } from 'motion/react';

const Profile: React.FC = () => {
  const { user, profile, signOut, signIn } = useAuth();
  const [selectedKeyId, setSelectedKeyId] = useState<string>('');

  if (!user) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center">
        <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-6 text-indigo-600">
          <User size={40} />
        </div>
        <h1 className="text-3xl font-outfit font-bold text-slate-900 mb-4">Your Profile</h1>
        <p className="text-slate-600 mb-8 max-w-md mx-auto">
          Sign in to save your quizzes, track your progress, and manage your custom Gemini API keys.
        </p>
        <button 
          onClick={signIn}
          className="bg-indigo-600 text-white px-8 py-3 rounded-full font-bold hover:bg-indigo-700 shadow-lg shadow-indigo-100 transition-all active:scale-95"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Profile Info */}
        <div className="lg:col-span-1 space-y-6">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm"
          >
            <div className="flex flex-col items-center text-center">
              <div className="relative mb-4">
                {profile?.avatar ? (
                  <img src={profile.avatar} alt={profile.name} className="w-24 h-24 rounded-full border-4 border-white shadow-md" referrerPolicy="no-referrer" />
                ) : (
                  <div className="w-24 h-24 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-600 text-3xl font-bold uppercase shadow-md">
                    {profile?.name?.charAt(0) || user.email?.charAt(0)}
                  </div>
                )}
                <div className="absolute bottom-1 right-1 bg-green-500 w-5 h-5 rounded-full border-4 border-white"></div>
              </div>
              <h2 className="text-xl font-bold text-slate-900">{profile?.name || 'Anonymous User'}</h2>
              <p className="text-slate-500 text-sm mb-4">{user.email}</p>
              
              <div className="flex items-center gap-2 mb-6">
                 <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${profile?.role === 'pro' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>
                  {profile?.role === 'pro' ? 'Pro Member' : 'Free Account'}
                </span>
              </div>

              <div className="w-full space-y-2 pt-4 border-t border-slate-100">
                <button 
                  onClick={signOut}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-red-600 font-bold text-sm bg-red-50 hover:bg-red-100 rounded-xl transition-colors"
                >
                  <LogOut size={16} /> Sign Out
                </button>
              </div>
            </div>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-indigo-600 text-white p-6 rounded-3xl shadow-lg shadow-indigo-100 relative overflow-hidden"
          >
            <div className="relative z-10">
              <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center mb-4">
                <Zap size={20} />
              </div>
              <h3 className="font-bold text-lg mb-2">Upgrade to Pro</h3>
              <p className="text-indigo-100 text-sm mb-4">Get unlimited quiz generations, public hosting, and advanced AI models.</p>
              <button className="w-full bg-white text-indigo-600 font-bold py-2 rounded-xl text-sm hover:bg-indigo-50 transition-colors">
                Learn More
              </button>
            </div>
            {/* Background elements */}
            <div className="absolute -top-12 -right-12 w-32 h-32 bg-indigo-500 rounded-full blur-3xl opacity-50"></div>
          </motion.div>
        </div>

        {/* Content Area */}
        <div className="lg:col-span-2 space-y-8">
          
          {/* API Key Management */}
          <motion.section 
             initial={{ opacity: 0, x: 20 }}
             animate={{ opacity: 1, x: 0 }}
             className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm"
          >
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                <Shield size={24} />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900">Custom API Keys</h3>
                <p className="text-slate-500 text-sm">Manage your personal Gemini API keys for higher limits.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div>
                <ApiKeyManager 
                  userId={user.uid} 
                  onSelect={setSelectedKeyId} 
                  selectedId={selectedKeyId} 
                />
              </div>

              <div className="space-y-6">
                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
                  <div className="flex items-center gap-2 mb-3 text-slate-900">
                    <Info size={18} className="text-indigo-600" />
                    <h4 className="font-bold text-sm">How to get a Gemini API Key?</h4>
                  </div>
                  <ol className="text-xs text-slate-600 space-y-3 list-decimal list-inside">
                    <li>
                      Visit the <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="text-indigo-600 font-bold hover:underline">Google AI Studio <ExternalLink size={10} className="inline" /></a> portal.
                    </li>
                    <li>Sign in with your Google Account.</li>
                    <li>Click on <span className="font-bold text-slate-800">"Create API key"</span> button.</li>
                    <li>Copy the generated key and paste it here.</li>
                    <li>Give it a nickname to keep track!</li>
                  </ol>
                  <div className="mt-6 pt-4 border-t border-slate-200">
                    <p className="text-[10px] text-slate-400 font-medium">
                      Note: Your keys are stored securely. We recommend using keys with restricted scopes if possible.
                    </p>
                  </div>
                </div>

                <div className="bg-amber-50 p-4 rounded-xl border border-amber-100">
                  <p className="text-xs text-amber-700 leading-relaxed font-medium">
                    <span className="font-bold">Why use a custom key?</span> Default keys are shared and have strict rate limits. Your own key ensures reliable quiz generation even during peak times.
                  </p>
                </div>
              </div>
            </div>
          </motion.section>

          {/* Stats / Activity Overview (Mock for now) */}
          <motion.section 
             initial={{ opacity: 0, x: 20 }}
             animate={{ opacity: 1, x: 0 }}
             transition={{ delay: 0.1 }}
             className="grid grid-cols-1 md:grid-cols-3 gap-4"
          >
            {[
              { label: 'Quizzes Created', value: '12', color: 'indigo' },
              { label: 'Public Games', value: '3', color: 'emerald' },
              { label: 'Total Players', value: '1,240', color: 'amber' }
            ].map((stat, i) => (
              <div key={i} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm text-center">
                <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mb-1">{stat.label}</p>
                <p className={`text-2xl font-bold text-${stat.color}-600`}>{stat.value}</p>
              </div>
            ))}
          </motion.section>

        </div>
      </div>
    </div>
  );
};

export default Profile;
