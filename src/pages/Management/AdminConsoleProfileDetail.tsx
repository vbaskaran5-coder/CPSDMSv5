// src/pages/Management/AdminConsoleProfileDetail.tsx
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, ToggleLeft, ToggleRight, Settings } from 'lucide-react';
import { consoleService } from '../../lib/consoleService';
import { ConsoleProfile } from '../../types';
import { getRegionById, defaultPayoutLogicSettings } from '../../lib/hardcodedData';

const AdminConsoleProfileDetail: React.FC = () => {
  const { profileId } = useParams<{ profileId: string }>();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<ConsoleProfile | null>(null);

  useEffect(() => {
    loadProfile();
  }, [profileId]);

  const loadProfile = () => {
    if (!profileId) return;
    const currentProfile = consoleService.getProfileById(parseInt(profileId, 10));

    if (currentProfile) {
      // Self-healing: Ensure seasons exist based on region
      const regionData = getRegionById(currentProfile.region);
      if (regionData) {
        let profileUpdated = false;
        const updatedSeasons = [...currentProfile.seasons];
        const currentSeasonIds = new Set(updatedSeasons.map((s) => s.hardcodedId));

        regionData.seasons.forEach((hardcodedSeason) => {
          if (!currentSeasonIds.has(hardcodedSeason.id)) {
            updatedSeasons.push({
              hardcodedId: hardcodedSeason.id,
              enabled: true,
              enabledUpsellIds: hardcodedSeason.availableUpsellIds,
              payoutLogic: hardcodedSeason.hasPayoutLogic ? defaultPayoutLogicSettings : undefined,
            });
            profileUpdated = true;
          }
        });

        // Ensure Active Season
        const enabledSeasons = updatedSeasons.filter(s => s.enabled);
        let activeSeasonId = currentProfile.activeSeasonHardcodedId;
        if (!activeSeasonId || !enabledSeasons.some(s => s.hardcodedId === activeSeasonId)) {
          activeSeasonId = enabledSeasons[0]?.hardcodedId || null;
          profileUpdated = true;
        }

        if (profileUpdated) {
            consoleService.updateProfile(currentProfile.id, { seasons: updatedSeasons, activeSeasonHardcodedId: activeSeasonId });
            setProfile({ ...currentProfile, seasons: updatedSeasons, activeSeasonHardcodedId: activeSeasonId });
        } else {
            setProfile(currentProfile);
        }
      }
    }
  };

  const handleSeasonToggle = (hardcodedId: string) => {
    if (!profile) return;
    const updatedSeasons = profile.seasons.map((s) =>
        s.hardcodedId === hardcodedId ? { ...s, enabled: !s.enabled } : s
    );
    consoleService.updateProfile(profile.id, { seasons: updatedSeasons });
    loadProfile(); 
  };

  const handleSetActiveSeason = (hardcodedId: string) => {
    if (!profile) return;
    consoleService.updateProfile(profile.id, { activeSeasonHardcodedId: hardcodedId });
    setProfile({ ...profile, activeSeasonHardcodedId: hardcodedId });
  };

  if (!profile) return <div>Profile not found.</div>;

  const regionData = getRegionById(profile.region);
  const hardcodedSeasonsMap = new Map(regionData?.seasons.map((s) => [s.id, s]));

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/console/admin/consoles')} className="p-2 hover:bg-gray-700 rounded-full transition-colors">
            <ArrowLeft className="text-gray-400" />
          </button>
          <div>
            <h2 className="text-2xl font-bold text-white">{profile.title}</h2>
            <p className="text-sm text-gray-400">Region: {profile.region}</p>
          </div>
        </div>
      </div>

      <div className="bg-gray-800 rounded-lg p-6 max-w-3xl mx-auto space-y-4">
        <h3 className="text-lg font-medium text-white mb-2">Enabled Seasons</h3>
        <p className="text-sm text-gray-400 mb-4">Toggle seasons on/off. Select one enabled season to be the <b>Active Season</b>.</p>

        <div className="space-y-3">
          {profile.seasons?.map((configuredSeason) => {
            const hardcodedSeason = hardcodedSeasonsMap.get(configuredSeason.hardcodedId);
            if (!hardcodedSeason) return null;
            const isActive = profile.activeSeasonHardcodedId === configuredSeason.hardcodedId;

            return (
              <div key={configuredSeason.hardcodedId} className={`p-4 rounded-md transition-all border ${isActive ? 'bg-cps-blue/10 border-cps-blue' : configuredSeason.enabled ? 'bg-gray-700/50 border-gray-700' : 'bg-gray-800 border-gray-700 opacity-60'}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <input type="radio" name="activeSeason" checked={isActive} onChange={() => handleSetActiveSeason(configuredSeason.hardcodedId)} disabled={!configuredSeason.enabled} className={`form-radio h-5 w-5 ${configuredSeason.enabled ? 'text-cps-blue focus:ring-cps-blue cursor-pointer' : 'text-gray-600 cursor-not-allowed'}`}/>
                    <div>
                      <p className={`font-medium ${configuredSeason.enabled ? 'text-white' : 'text-gray-500 line-through'}`}>{hardcodedSeason.name}</p>
                      <p className="text-sm text-gray-400">{hardcodedSeason.type}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {hardcodedSeason.hasPayoutLogic && configuredSeason.enabled && (
                        <button onClick={() => navigate(`/console/admin/consoles/${profileId}/edit-season/${configuredSeason.hardcodedId}`)} className="p-2 text-gray-400 hover:text-cps-blue rounded-full hover:bg-gray-600 transition-colors"><Settings size={18} /></button>
                    )}
                    <button onClick={() => handleSeasonToggle(configuredSeason.hardcodedId)} className={`p-1 rounded-full ${configuredSeason.enabled ? 'text-green-400 hover:text-green-300' : 'text-gray-500 hover:text-gray-400'}`}>
                      {configuredSeason.enabled ? <ToggleRight size={24} /> : <ToggleLeft size={24} />}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default AdminConsoleProfileDetail;