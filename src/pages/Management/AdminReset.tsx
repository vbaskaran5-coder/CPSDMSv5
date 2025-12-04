// src/pages/Management/AdminReset.tsx
import React, { useState } from 'react';
import { Trash2, AlertTriangle, CheckCircle } from 'lucide-react';
import { STORAGE_KEYS, removeStorageItem } from '../../lib/localStorage';

const AdminReset: React.FC = () => {
  const [confirmText, setConfirmText] = useState('');
  const [isResetting, setIsResetting] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleReset = () => {
    if (confirmText !== 'DELETE ALL') return;
    
    if (!window.confirm("FINAL WARNING: This will wipe all data including users, workers, and bookings. Are you sure?")) return;

    setIsResetting(true);

    // 1. Get all keys
    const allKeys = Object.values(STORAGE_KEYS);
    
    // 2. Wipe known keys
    allKeys.forEach(key => removeStorageItem(key));
    
    // 3. Wipe dynamic keys (bookings_*, routeAssignments_*, etc)
    // We iterate localStorage directly to catch everything
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (
            key.startsWith('bookings_') || 
            key.startsWith('routeAssignments_') || 
            key.startsWith('mapAssignments_') ||
            key.startsWith('consoleCarts_')
        )) {
            keysToRemove.push(key);
        }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));

    setTimeout(() => {
        setIsResetting(false);
        setSuccess(true);
        // Force reload to reset app state completely
        setTimeout(() => window.location.href = '/', 2000);
    }, 1000);
  };

  return (
    <div className="max-w-2xl mx-auto p-6 animate-fade-in text-center">
      <div className="mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-red-900/30 text-red-500 mb-4 border border-red-500/50">
              <AlertTriangle size={40} />
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">Factory Reset</h1>
          <p className="text-gray-400">
              This action is <strong className="text-red-400">irreversible</strong>. It will wipe all data from this device's local storage.
          </p>
      </div>

      {success ? (
          <div className="bg-green-900/20 border border-green-500/50 rounded-xl p-8 animate-scale-in">
              <CheckCircle size={48} className="text-green-500 mx-auto mb-4"/>
              <h2 className="text-xl font-bold text-green-400">Reset Complete</h2>
              <p className="text-gray-400 mt-2">Redirecting to login...</p>
          </div>
      ) : (
          <div className="bg-gray-800 rounded-xl p-8 border border-gray-700 shadow-2xl">
              <label className="block text-sm text-gray-400 mb-2 text-left">
                  Type <span className="text-white font-mono font-bold">DELETE ALL</span> to confirm:
              </label>
              <input 
                  type="text" 
                  value={confirmText} 
                  onChange={(e) => setConfirmText(e.target.value)}
                  className="w-full bg-gray-900 border border-gray-600 rounded-lg p-4 text-center text-xl font-bold text-red-500 tracking-widest focus:border-red-500 focus:ring-1 focus:ring-red-500 outline-none mb-6"
                  placeholder="DELETE ALL"
              />
              
              <button 
                  onClick={handleReset}
                  disabled={confirmText !== 'DELETE ALL' || isResetting}
                  className="w-full py-4 rounded-lg font-bold text-lg flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed bg-red-600 hover:bg-red-700 text-white shadow-lg hover:shadow-red-900/20"
              >
                  {isResetting ? 'Wiping Data...' : <> <Trash2 size={24}/> RESET APPLICATION </>}
              </button>
          </div>
      )}
    </div>
  );
};

export default AdminReset;