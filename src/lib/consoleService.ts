// src/lib/consoleService.ts
import { getStorageItem, setStorageItem, STORAGE_KEYS } from './localStorage';
import { ConsoleProfile, ConfiguredSeason, UserPermissions } from '../types';
import { getRegionById, defaultPayoutLogicSettings } from './hardcodedData';

class ConsoleService {
  private static instance: ConsoleService;

  private constructor() {}

  public static getInstance(): ConsoleService {
    if (!ConsoleService.instance) {
      ConsoleService.instance = new ConsoleService();
    }
    return ConsoleService.instance;
  }

  // --- READ ---
  public getAllProfiles(): ConsoleProfile[] {
    return getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
  }

  public getProfileById(id: number): ConsoleProfile | undefined {
    const profiles = this.getAllProfiles();
    return profiles.find(p => p.id === id);
  }

  // --- WRITE ---
  public createProfile(title: string, regionId: string): void {
    const regionData = getRegionById(regionId as any);
    if (!regionData) throw new Error('Invalid Region');

    const profiles = this.getAllProfiles();
    
    // Initialize seasons
    const initialSeasons: ConfiguredSeason[] = regionData.seasons.map((hs) => ({
      hardcodedId: hs.id,
      enabled: true,
      enabledUpsellIds: hs.availableUpsellIds,
      payoutLogic: hs.hasPayoutLogic ? defaultPayoutLogicSettings : undefined,
    }));

    const newProfile: ConsoleProfile = {
      id: Date.now(),
      title,
      region: regionId as any,
      seasons: initialSeasons,
      activeSeasonHardcodedId: initialSeasons[0]?.hardcodedId || null,
    };

    setStorageItem(STORAGE_KEYS.CONSOLE_PROFILES, [...profiles, newProfile]);
  }

  public updateProfile(profileId: number, updates: Partial<ConsoleProfile>): void {
    const profiles = this.getAllProfiles();
    const index = profiles.findIndex(p => p.id === profileId);
    if (index !== -1) {
      profiles[index] = { ...profiles[index], ...updates };
      setStorageItem(STORAGE_KEYS.CONSOLE_PROFILES, profiles);
    }
  }

  public updateSeasonConfig(profileId: number, seasonConfig: ConfiguredSeason): void {
    const profiles = this.getAllProfiles();
    const index = profiles.findIndex(p => p.id === profileId);
    
    if (index !== -1) {
        const profile = profiles[index];
        const seasonIndex = profile.seasons.findIndex(s => s.hardcodedId === seasonConfig.hardcodedId);
        
        if (seasonIndex !== -1) {
            profile.seasons[seasonIndex] = seasonConfig;
        } else {
            profile.seasons.push(seasonConfig);
        }
        setStorageItem(STORAGE_KEYS.CONSOLE_PROFILES, profiles);
    }
  }

  public deleteProfile(profileId: number): void {
    // 1. Remove from Profiles
    const profiles = this.getAllProfiles().filter(p => p.id !== profileId);
    setStorageItem(STORAGE_KEYS.CONSOLE_PROFILES, profiles);

    // 2. Cleanup User Permissions (Side Effect)
    const allPerms = getStorageItem<UserPermissions[]>(STORAGE_KEYS.USER_PERMISSIONS, []);
    const updatedPerms = allPerms.map(perm => ({
        ...perm,
        consoleProfileLinks: perm.consoleProfileLinks.filter(link => link.consoleProfileId !== profileId),
        // Also clear route manager role if assigned to this console
        routeManagerForConsoleId: perm.routeManagerForConsoleId === profileId ? null : perm.routeManagerForConsoleId
    }));
    setStorageItem(STORAGE_KEYS.USER_PERMISSIONS, updatedPerms);
  }
}

export const consoleService = ConsoleService.getInstance();