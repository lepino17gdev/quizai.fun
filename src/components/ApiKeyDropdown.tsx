
import React, { useState, useEffect } from 'react';
import { ApiKey } from '../../types';
import { dbService } from '../../services/dbService';
import { Key, Check, ChevronDown } from 'lucide-react';

interface ApiKeyDropdownProps {
  userId: string;
  onSelect: (keyId: string) => void;
  selectedId: string;
}

const ApiKeyDropdown: React.FC<ApiKeyDropdownProps> = ({ userId, onSelect, selectedId }) => {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const loadKeys = async () => {
      const userKeys = await dbService.getApiKeysByUserId(userId);
      setKeys(userKeys);
    };
    loadKeys();
  }, [userId]);

  const selectedKey = keys.find(k => k.id === selectedId);

  return (
    <div className="relative">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-3 bg-white border border-slate-200 rounded-xl hover:border-indigo-300 transition-all text-left"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Key size={16} />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-800">{selectedKey?.name || 'Default Key'}</p>
            <p className="text-[10px] text-slate-400 font-medium">
              {selectedKey ? `••••••••${selectedKey.key?.slice(-4) || ''}` : 'System provided'}
            </p>
          </div>
        </div>
        <ChevronDown size={16} className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-slate-200 rounded-2xl shadow-xl z-10 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
          <div 
            onClick={() => { onSelect(''); setIsOpen(false); }}
            className={`p-3 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition-colors ${selectedId === '' ? 'bg-indigo-50' : ''}`}
          >
            <span className="text-sm font-bold text-slate-700">Default Key</span>
            {selectedId === '' && <Check size={16} className="text-indigo-600" />}
          </div>
          {keys.map(k => (
            <div 
              key={k.id}
              onClick={() => { onSelect(k.id); setIsOpen(false); }}
              className={`p-3 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition-colors ${selectedId === k.id ? 'bg-indigo-50' : ''}`}
            >
              <span className="text-sm font-bold text-slate-700">{k.name}</span>
              {selectedId === k.id && <Check size={16} className="text-indigo-600" />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ApiKeyDropdown;
