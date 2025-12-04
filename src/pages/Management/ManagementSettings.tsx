// src/pages/Management/ManagementSettings.tsx
import React, { useState, useEffect } from 'react';
import { Save, User, Lock, Bell, Shield } from 'lucide-react';
import { getStorageItem, setStorageItem, STORAGE_KEYS } from '../../lib/localStorage';
import { ManagementUser, AppSettings } from '../../types';
import { userService } from '../../lib/userService';

const ManagementSettings: React.FC = () => {
  const [user, setUser] = useState<ManagementUser | null>(null);
  const [settings, setSettings] = useState<AppSettings>({
    syncFrequency: 5,
    notificationsEnabled: true,
    darkMode: true,
    defaultView: 'list',
  });
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const activeUser = getStorageItem<ManagementUser | null>(STORAGE_KEYS.ACTIVE_MANAGEMENT_USER, null);
    if (activeUser) {
        setUser(activeUser);
        const savedSettings = getStorageItem<AppSettings>('app_settings', settings);
        setSettings(savedSettings);
    }
  }, []);

  const handleSave = () => {
    setStorageItem('app_settings', settings);
    
    if (newPassword && user) {
        try {
            userService.updatePassword(user.userId, newPassword);
            setNewPassword('');
            setMessage("Settings and password updated.");
        } catch (e) {
            setMessage("Failed to update password.");
        }
    } else {
        setMessage("Settings updated.");
    }
    
    setTimeout(() => setMessage(null), 3000);
  };

  if (!user) return <div className="p-10">Loading...</div>;

  return (
    <div className="max-w-2xl mx-auto p-6 animate-fade-in">
      <h1 className="text-2xl font-bold text-white mb-6 flex items-center gap-3">
          <SettingsIcon size={24} className="text-gray-400"/> User Settings
      </h1>

      <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden mb-6">
          <div className="p-6 border-b border-gray-700">
              <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full bg-cps-blue flex items-center justify-center text-2xl font-bold text-white">
                      {user.name.charAt(0)}
                  </div>
                  <div>
                      <h2 className="text-xl font-bold text-white">{user.name}</h2>
                      <p className="text-gray-400">{user.title}</p>
                      <p className="text-gray-500 text-sm font-mono">@{user.username}</p>
                  </div>
              </div>
          </div>
          
          <div className="p-6 space-y-6">
              {/* Password Change */}
              <div>
                  <h3 className="text-sm font-bold text-gray-300 uppercase mb-3 flex items-center gap-2"><Lock size={14}/> Security</h3>
                  <div className="bg-gray-900/50 p-4 rounded border border-gray-700/50">
                      <label className="block text-sm text-gray-400 mb-1">New Password</label>
                      <input 
                        type="password" 
                        value={newPassword} 
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Enter new password to change"
                        className="w-full bg-gray-800 border border-gray-600 rounded p-2 text-white focus:ring-2 focus:ring-cps-blue outline-none"
                      />
                  </div>
              </div>

              {/* App Preferences */}
              <div>
                  <h3 className="text-sm font-bold text-gray-300 uppercase mb-3 flex items-center gap-2"><Bell size={14}/> Preferences</h3>
                  <div className="space-y-3 bg-gray-900/50 p-4 rounded border border-gray-700/50">
                      <div className="flex items-center justify-between">
                          <span className="text-gray-300 text-sm">Enable Notifications</span>
                          <input 
                            type="checkbox" 
                            checked={settings.notificationsEnabled} 
                            onChange={(e) => setSettings({...settings, notificationsEnabled: e.target.checked})}
                            className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-cps-blue focus:ring-cps-blue"
                          />
                      </div>
                      <div className="flex items-center justify-between">
                          <span className="text-gray-300 text-sm">Sync Frequency (minutes)</span>
                          <input 
                            type="number" 
                            value={settings.syncFrequency} 
                            onChange={(e) => setSettings({...settings, syncFrequency: parseInt(e.target.value) || 5})}
                            className="w-16 bg-gray-800 border border-gray-600 rounded p-1 text-center text-sm text-white"
                          />
                      </div>
                  </div>
              </div>
          </div>
      </div>

      <div className="flex items-center justify-between">
          {message && <span className="text-green-400 text-sm font-medium animate-pulse">{message}</span>}
          <button onClick={handleSave} className="ml-auto bg-cps-green hover:bg-green-600 text-white px-6 py-2 rounded-lg font-bold shadow-lg flex items-center gap-2 transition-all">
              <Save size={18}/> Save Changes
          </button>
      </div>
    </div>
  );
};

const SettingsIcon = ({ size, className }: { size: number, className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.1a2 2 0 0 1-1-1.72v-.51a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>
);

export default ManagementSettings;