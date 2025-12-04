// src/pages/Management/AdminUserPermissions.tsx
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Save, Shield, Building, AlertCircle, BookOpen, Check } from 'lucide-react';
import { userService } from '../../lib/userService';
import {
  ManagementUser,
  UserPermissions,
  ConsoleProfile,
  ConsolePermissionLink,
} from '../../types';

const AdminUserPermissions: React.FC = () => {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();

  const [user, setUser] = useState<ManagementUser | null>(null);
  const [permissions, setPermissions] = useState<UserPermissions | null>(null);
  const [allConsoles, setAllConsoles] = useState<ConsoleProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!userId) { navigate('/console/admin/users'); return; }
    
    try {
      const numUserId = parseInt(userId, 10);
      const foundUser = userService.getUserById(numUserId);
      const foundPerms = userService.getPermissionsForUser(numUserId);
      const consoles = userService.getAllConsoles();

      if (!foundUser || !foundPerms) {
        setError('User or permissions not found.');
      } else {
        setUser(foundUser);
        setPermissions(foundPerms);
        setAllConsoles(consoles);
      }
    } catch (err) {
      setError('Failed to load user data.');
    } finally {
      setLoading(false);
    }
  }, [userId, navigate]);

  const handleAdminPermissionChange = (field: keyof UserPermissions['admin'], value: boolean) => {
    if (!permissions) return;
    setPermissions({ ...permissions, admin: { ...permissions.admin, [field]: value } });
  };

  const handleConsolePermissionChange = (consoleId: number, field: keyof Omit<ConsolePermissionLink, 'consoleProfileId'>, value: boolean) => {
    if (!permissions) return;

    const existingLink = permissions.consoleProfileLinks.find(l => l.consoleProfileId === consoleId);
    let newLinks: ConsolePermissionLink[];

    if (existingLink) {
      newLinks = permissions.consoleProfileLinks.map(link =>
        link.consoleProfileId === consoleId ? { ...link, [field]: value } : link
      );
    } else {
      newLinks = [...permissions.consoleProfileLinks, {
          consoleProfileId: consoleId,
          canAccessWorkerBook: field === 'canAccessWorkerBook' ? value : false,
          canAccessMasterBookings: field === 'canAccessMasterBookings' ? value : false,
          canAccessMapAssignments: field === 'canAccessMapAssignments' ? value : false,
      }];
    }

    // Cleanup empty links
    newLinks = newLinks.filter(l => l.canAccessWorkerBook || l.canAccessMasterBookings || l.canAccessMapAssignments);
    setPermissions({ ...permissions, consoleProfileLinks: newLinks });
  };

  const handleSave = () => {
    if (!permissions || !user) return;
    userService.updatePermissions(user.userId, permissions);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  if (loading) return <div className="flex justify-center items-center h-64 text-gray-500">Loading...</div>;
  if (error) return <div className="p-6 text-center text-red-400"><AlertCircle className="inline mr-2"/>{error}</div>;
  if (!user || !permissions) return null;

  const isMasterUser = user.userId === 1;

  return (
    <div className="animate-fade-in max-w-4xl mx-auto pb-20">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 sticky top-0 bg-gray-900 z-10 py-4 border-b border-gray-800">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/console/admin/users')} className="p-2 hover:bg-gray-800 rounded-full transition-colors text-gray-400 hover:text-white">
            <ArrowLeft size={24} />
          </button>
          <div>
            <h2 className="text-2xl font-bold text-white">{user.name}</h2>
            <p className="text-sm text-gray-400">{user.title} <span className="mx-2">•</span> <span className="font-mono text-gray-500">@{user.username}</span></p>
          </div>
        </div>
        <button onClick={handleSave} disabled={saved} className={`flex items-center gap-2 px-6 py-2 rounded-lg font-bold shadow-lg transition-all ${saved ? 'bg-green-600 text-white' : 'bg-cps-blue hover:bg-blue-600 text-white'}`}>
          {saved ? <Check size={18} /> : <Save size={18} />}
          {saved ? 'Saved!' : 'Save Changes'}
        </button>
      </div>

      <div className="space-y-6">
        
        {/* Section 1: Role Assignment */}
        <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
            <div className="p-4 border-b border-gray-700 bg-gray-800/50 flex items-center gap-2">
                <BookOpen size={20} className="text-cps-blue"/>
                <h3 className="font-bold text-white">Role Assignment</h3>
            </div>
            <div className="p-6">
                <label className="block text-sm text-gray-400 mb-2">Primary Role (Route Manager)</label>
                <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center bg-gray-700/30 p-4 rounded-lg border border-gray-700/50">
                    <p className="text-sm text-gray-300 flex-1">
                        Assigning a Route Manager role grants access to the <strong>RM Logbook</strong> for a specific console.
                    </p>
                    <select 
                        value={permissions.routeManagerForConsoleId || 'null'}
                        onChange={(e) => setPermissions({ ...permissions, routeManagerForConsoleId: e.target.value === 'null' ? null : parseInt(e.target.value, 10) })}
                        className="bg-gray-900 border border-gray-600 rounded-md px-3 py-2 text-white focus:ring-2 focus:ring-cps-blue outline-none min-w-[200px]"
                    >
                        <option value="null">No RM Role</option>
                        {allConsoles.map(c => <option key={c.id} value={c.id}>{c.title} ({c.region})</option>)}
                    </select>
                </div>
            </div>
        </div>

        {/* Section 2: Admin Access */}
        <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
            <div className="p-4 border-b border-gray-700 bg-gray-800/50 flex items-center gap-2">
                <Shield size={20} className="text-cps-yellow"/>
                <h3 className="font-bold text-white">Admin Panel Access</h3>
            </div>
            <div className="p-6">
                <label className={`flex items-center gap-3 p-4 rounded-lg border mb-4 transition-all ${permissions.canAccessAdminPanel ? 'bg-gray-700/50 border-cps-blue/50' : 'bg-gray-900/30 border-gray-700'}`}>
                    <input type="checkbox" checked={permissions.canAccessAdminPanel} disabled={isMasterUser} onChange={(e) => setPermissions({...permissions, canAccessAdminPanel: e.target.checked})} className="h-5 w-5 rounded bg-gray-800 border-gray-600 text-cps-blue focus:ring-cps-blue"/>
                    <div>
                        <span className="block text-white font-medium">Enable Admin Access</span>
                        <span className="block text-xs text-gray-400">Allows access to global configuration settings.</span>
                    </div>
                </label>

                {permissions.canAccessAdminPanel && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pl-2">
                        {[
                            { key: 'canManageConsoles', label: 'Manage Consoles' },
                            { key: 'canManageUsers', label: 'Manage Users' },
                            { key: 'canManageTerritoryAndBookings', label: 'Manage Territory & Bookings' },
                            { key: 'canResetApp', label: 'Reset App Data' }
                        ].map((perm) => (
                            <label key={perm.key} className="flex items-center gap-3 p-3 rounded hover:bg-gray-700/50 cursor-pointer">
                                <input type="checkbox" checked={permissions.admin[perm.key as keyof UserPermissions['admin']]} disabled={isMasterUser} onChange={(e) => handleAdminPermissionChange(perm.key as keyof UserPermissions['admin'], e.target.checked)} className="h-4 w-4 rounded border-gray-600 bg-gray-900 text-cps-blue"/>
                                <span className="text-gray-300 text-sm">{perm.label}</span>
                            </label>
                        ))}
                    </div>
                )}
            </div>
        </div>

        {/* Section 3: Console Access */}
        <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
            <div className="p-4 border-b border-gray-700 bg-gray-800/50 flex items-center gap-2">
                <Building size={20} className="text-green-400"/>
                <h3 className="font-bold text-white">Console Specific Permissions</h3>
            </div>
            <div className="p-6 space-y-4">
                {allConsoles.length === 0 && <p className="text-gray-500 italic">No consoles available.</p>}
                {allConsoles.map(console => {
                    const link = permissions.consoleProfileLinks.find(l => l.consoleProfileId === console.id) || { consoleProfileId: console.id };
                    const isActive = link.canAccessWorkerBook || link.canAccessMasterBookings || link.canAccessMapAssignments;

                    return (
                        <div key={console.id} className={`rounded-lg border p-4 transition-all ${isActive ? 'bg-gray-700/30 border-gray-600' : 'bg-gray-900/30 border-gray-800 opacity-75 hover:opacity-100'}`}>
                            <h4 className="font-bold text-white mb-3 flex items-center gap-2">
                                {console.title} <span className="text-xs font-normal text-gray-500 bg-gray-800 px-2 py-0.5 rounded">{console.region}</span>
                            </h4>
                            <div className="flex flex-wrap gap-4">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={!!link.canAccessWorkerBook} onChange={(e) => handleConsolePermissionChange(console.id, 'canAccessWorkerBook', e.target.checked)} className="h-4 w-4 rounded bg-gray-800 border-gray-600 text-cps-blue"/>
                                    <span className="text-sm text-gray-300">Worker-Book</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={!!link.canAccessMasterBookings} onChange={(e) => handleConsolePermissionChange(console.id, 'canAccessMasterBookings', e.target.checked)} className="h-4 w-4 rounded bg-gray-800 border-gray-600 text-cps-blue"/>
                                    <span className="text-sm text-gray-300">Master-Bookings</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={!!link.canAccessMapAssignments} onChange={(e) => handleConsolePermissionChange(console.id, 'canAccessMapAssignments', e.target.checked)} className="h-4 w-4 rounded bg-gray-800 border-gray-600 text-cps-blue"/>
                                    <span className="text-sm text-gray-300">Map Assignments</span>
                                </label>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>

      </div>
    </div>
  );
};

export default AdminUserPermissions;