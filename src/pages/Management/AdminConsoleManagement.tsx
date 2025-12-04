// src/pages/Management/AdminConsoleManagement.tsx
import React, { useState, useEffect } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { consoleService } from '../../lib/consoleService';
import { ConsoleProfile } from '../../types';
import { REGIONS } from '../../lib/hardcodedData';

const AdminConsoleManagement: React.FC = () => {
  const [profiles, setProfiles] = useState<ConsoleProfile[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [newProfile, setNewProfile] = useState({
    title: '',
    region: REGIONS[0].id,
  });
  const navigate = useNavigate();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = () => {
    setProfiles(consoleService.getAllProfiles());
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setNewProfile((prev) => ({ ...prev, [name]: value }));
  };

  const handleAddProfile = () => {
    if (!newProfile.title || !newProfile.region) {
      alert('Please fill out all fields.');
      return;
    }

    try {
        consoleService.createProfile(newProfile.title, newProfile.region);
        loadData();
        setNewProfile({ title: '', region: REGIONS[0].id });
        setIsAdding(false);
    } catch (e) {
        alert("Failed to create profile.");
    }
  };

  const handleDeleteProfile = (idToDelete: number) => {
    if (!window.confirm('Are you sure? This will remove all user permissions associated with this console.')) return;
    consoleService.deleteProfile(idToDelete);
    loadData();
  };

  return (
    <div className="animate-fade-in">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-2xl font-bold text-white">Console Profiles</h2>
        {!isAdding && (
          <button
            onClick={() => setIsAdding(true)}
            className="bg-cps-blue text-white rounded-md hover:bg-blue-700 transition-colors flex items-center justify-center gap-2 px-4 py-2"
          >
            <Plus size={16} />
            Add Profile
          </button>
        )}
      </div>
      <div className="bg-gray-800 rounded-lg p-6">
        {isAdding && (
          <div className="mb-4 pb-4 border-b border-gray-700 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <input
                type="text"
                name="title"
                value={newProfile.title}
                onChange={handleInputChange}
                placeholder="Title (e.g., Main Office)"
                className="input"
              />
              <select
                name="region"
                value={newProfile.region}
                onChange={handleInputChange}
                className="input"
              >
                {REGIONS.map((region) => (
                  <option key={region.id} value={region.id}>
                    {region.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button onClick={handleAddProfile} className="bg-cps-green text-white rounded-md hover:bg-green-700 transition-colors flex-1 py-2">
                Save
              </button>
              <button onClick={() => setIsAdding(false)} className="bg-gray-600 text-white rounded-md hover:bg-gray-500 transition-colors flex-1 py-2">
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {profiles.length > 0 ? (
            profiles.map((profile) => (
              <div key={profile.id} className="flex items-center justify-between bg-gray-700/50 p-3 rounded-md hover:bg-gray-700 transition-colors group">
                <button onClick={() => navigate(`/console/admin/consoles/${profile.id}`)} className="flex-1 text-left">
                  <p className="font-medium text-white">{profile.title}</p>
                  <p className="text-sm text-gray-400">({profile.region})</p>
                </button>
                <button onClick={() => handleDeleteProfile(profile.id)} className="p-2 text-gray-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all ml-2" title="Delete Profile">
                  <Trash2 size={16} />
                </button>
              </div>
            ))
          ) : (
            <p className="text-center text-gray-400 py-4">No console profiles created yet.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminConsoleManagement;