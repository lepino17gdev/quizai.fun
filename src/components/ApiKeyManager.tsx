
import React, { useState, useEffect } from 'react';
import { ApiKey } from '../../types';
import { dbService } from '../../services/dbService';
import { Plus, Trash2, Key, Check } from 'lucide-react';

interface ApiKeyManagerProps {
  userId: string;
  onSelect: (keyId: string) => void;
  selectedId: string;
}

const ApiKeyManager: React.FC<ApiKeyManagerProps> = ({ userId, onSelect, selectedId }) => {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newKey, setNewKey] = useState('');

  useEffect(() => {
    loadKeys();
  }, [userId]);

  const loadKeys = async () => {
    const userKeys = await dbService.getApiKeysByUserId(userId);
    setKeys(userKeys);
  };

  const handleAdd = async () => {
    if (!newName || !newKey) return;
    const apiKey: ApiKey = {
      id: Math.random().toString(36).substr(2, 9),
      name: newName,
      key: newKey,
      userId
    };
    await dbService.saveApiKey(apiKey);
    setNewName('');
    setNewKey('');
    setIsAdding(false);
    loadKeys();
    onSelect(apiKey.id);
  };

  const handleDelete = async (id: string) => {
    await dbService.deleteApiKey(userId, id);
    loadKeys();
    if (selectedId === id) onSelect('');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <label className="text-sm font-bold text-slate-700">Gemini API Keys (Pro)</label>
        <button 
          onClick={() => setIsAdding(!isAdding)}
          className="text-xs font-bold text-indigo-600 flex items-center gap-1 hover:underline"
        >
          <Plus size={14} /> {isAdding ? 'Cancel' : 'Add New'}
        </button>
      </div>

      {isAdding && (
        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 animate-in fade-in slide-in-from-top-2">
          <input 
            type="text" 
            placeholder="Key Name (e.g. My Project)" 
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium outline-none focus:border-indigo-500"
          />
          <input 
            type="password" 
            placeholder="API Key" 
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium outline-none focus:border-indigo-500"
          />
          <button 
            onClick={handleAdd}
            className="w-full bg-indigo-600 text-white py-2 rounded-lg font-bold text-sm hover:bg-indigo-700 transition-colors"
          >
            Save Key
          </button>
        </div>
      )}

      <div className="space-y-2">
        <div 
          onClick={() => onSelect('')}
          className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all ${selectedId === '' ? 'bg-indigo-50 border-indigo-200' : 'bg-white border-slate-100 hover:border-slate-200'}`}
        >
          <div className="flex items-center gap-3">
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${selectedId === '' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-400'}`}>
              <Key size={16} />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800">Default Key</p>
              <p className="text-[10px] text-slate-400 font-medium">System provided</p>
            </div>
          </div>
          {selectedId === '' && <Check size={16} className="text-indigo-600" />}
        </div>

        {keys.map(k => (
          <div 
            key={k.id}
            onClick={() => onSelect(k.id)}
            className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all ${selectedId === k.id ? 'bg-indigo-50 border-indigo-200' : 'bg-white border-slate-100 hover:border-slate-200'}`}
          >
            <div className="flex items-center gap-3">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${selectedId === k.id ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-400'}`}>
                <Key size={16} />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-800">{k.name}</p>
                <p className="text-[10px] text-slate-400 font-medium">••••••••{k.key?.slice(-4) || ''}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {selectedId === k.id && <Check size={16} className="text-indigo-600" />}
              <button 
                onClick={(e) => { e.stopPropagation(); handleDelete(k.id); }}
                className="p-1.5 text-slate-300 hover:text-red-500 transition-colors"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ApiKeyManager;
