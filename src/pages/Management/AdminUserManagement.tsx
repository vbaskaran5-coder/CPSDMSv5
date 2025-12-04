// src/pages/Management/AdminUserManagement.tsx
import React, { useState, useEffect } from 'react';
import { Plus, Trash2, X, User, Briefcase } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { userService } from '../../lib/userService';
import { ManagementUser } from '../../types';

const AdminUserManagement: React.FC = () => {
  const [users, setUsers] = useState<ManagementUser[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', title: '' });
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = () => {
    const savedUsers = userService.getAllUsers();
    setUsers(savedUsers);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setNewUser((prev) => ({ ...prev, [name]: value }));
  };

  const handleAddUser = () => {
    setError(null);
    if (!newUser.name || !newUser.title) {
      setError('Please fill out both Name and Title.');
      return;
    }

    try {
      userService.createUser(newUser.name, newUser.title);
      loadUsers();
      setNewUser({ name: '', title: '' });
      setIsAdding(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user.');
    }
  };

  const handleDeleteUser = (userIdToDelete: number) => {
    if (!window.confirm('Are you sure you want to delete this user? This cannot be undone.')) return;

    try {
      userService.deleteUser(userIdToDelete);
      loadUsers();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete user.');
    }
  };

  return (
    <div className="animate-fade-in max-w-4xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <div>
            <h2 className="text-2xl font-bold text-white">User Management</h2>
            <p className="text-gray-400 text-sm">Manage access and roles for the Management Portal</p>
        </div>
        {!isAdding && (
          <button
            onClick={() => setIsAdding(true)}
            className="bg-cps-blue hover:bg-blue-600 text-white rounded-lg transition-colors flex items-center gap-2 px-4 py-2 shadow-lg"
          >
            <Plus size={18} />
            Add User
          </button>
        )}
      </div>

      <div className="bg-gray-800 rounded-lg border border-gray-700 shadow-xl overflow-hidden">
        {isAdding && (
          <div className="p-6 border-b border-gray-700 bg-gray-800/50 animate-slide-down">
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-white font-semibold">New User Details</h3>
                <button onClick={() => setIsAdding(false)}><X size={20} className="text-gray-400 hover:text-white"/></button>
            </div>
            
            {error && <div className="mb-4 p-3 bg-red-900/20 text-red-300 border border-red-800 rounded text-sm">{error}</div>}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div>
                  <label className="block text-xs text-gray-400 uppercase font-bold mb-1">Full Name</label>
                  <div className="relative">
                      <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"/>
                      <input
                        type="text"
                        name="name"
                        value={newUser.name}
                        onChange={handleInputChange}
                        placeholder="e.g. John Doe"
                        className="w-full bg-gray-900 border border-gray-600 rounded-md py-2 pl-9 pr-4 text-white focus:ring-2 focus:ring-cps-blue focus:outline-none"
                      />
                  </div>
              </div>
              <div>
                  <label className="block text-xs text-gray-400 uppercase font-bold mb-1">Job Title</label>
                  <div className="relative">
                      <Briefcase size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"/>
                      <input
                        type="text"
                        name="title"
                        value={newUser.title}
                        onChange={handleInputChange}
                        placeholder="e.g. Route Manager"
                        className="w-full bg-gray-900 border border-gray-600 rounded-md py-2 pl-9 pr-4 text-white focus:ring-2 focus:ring-cps-blue focus:outline-none"
                      />
                  </div>
              </div>
            </div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setIsAdding(false)} className="px-4 py-2 text-gray-300 hover:text-white hover:bg-gray-700 rounded-md transition-colors">Cancel</button>
              <button onClick={handleAddUser} className="px-6 py-2 bg-cps-green hover:bg-green-600 text-white rounded-md font-bold transition-colors">Create User</button>
            </div>
          </div>
        )}

        {/* User List */}
        <div className="divide-y divide-gray-700">
          {users.length > 0 ? (
            users.map((user) => (
              <div
                key={user.userId}
                className="flex items-center justify-between p-4 hover:bg-gray-750 transition-colors group"
              >
                <div className="flex items-center gap-4 cursor-pointer flex-1" onClick={() => navigate(`/console/admin/users/${user.userId}`)}>
                    <div className="w-10 h-10 rounded-full bg-gray-700 flex items-center justify-center text-cps-blue font-bold text-sm border border-gray-600">
                        {user.name.charAt(0)}
                    </div>
                    <div>
                        <h4 className="font-bold text-white text-sm group-hover:text-cps-blue transition-colors">{user.name}</h4>
                        <div className="flex items-center gap-2 text-xs text-gray-400 mt-0.5">
                            <span>{user.title}</span>
                            <span className="w-1 h-1 bg-gray-600 rounded-full"></span>
                            <span className="font-mono text-gray-500">@{user.username}</span>
                        </div>
                    </div>
                </div>
                
                <div className="flex items-center gap-4">
                    <button 
                        onClick={() => navigate(`/console/admin/users/${user.userId}`)}
                        className="text-xs font-medium text-gray-400 hover:text-white bg-gray-700 hover:bg-gray-600 px-3 py-1.5 rounded-md transition-colors"
                    >
                        Permissions
                    </button>
                    {user.userId !== 1 && (
                        <button
                            onClick={() => handleDeleteUser(user.userId)}
                            className="p-2 text-gray-600 hover:text-red-400 hover:bg-red-900/20 rounded-md transition-all"
                            title="Delete User"
                        >
                            <Trash2 size={16} />
                        </button>
                    )}
                </div>
              </div>
            ))
          ) : (
            <div className="p-8 text-center text-gray-500">
              No users found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminUserManagement;