// src/lib/routeManagers.ts
import { getStorageItem, STORAGE_KEYS } from './localStorage';
import { ManagementUser, UserPermissions } from '../types';

export interface RouteManager {
  name: string;
  initials: string;
}

/**
 * Gets a list of all Management Users who are designated
 * as Route Managers for a *specific* Console Profile.
 * @param consoleProfileId The ID of the console profile to check against.
 * @returns An array of RouteManager objects.
 */
export const getAssignableRouteManagers = (
  consoleProfileId: number
): RouteManager[] => {
  // 1. Safety Check: If no ID, return generic list
  if (!consoleProfileId) {
    return [{ name: 'Unassigned', initials: '' }];
  }

  try {
    // 2. Get all users and all permissions safely
    const allUsers =
      getStorageItem<ManagementUser[]>(STORAGE_KEYS.MANAGEMENT_USERS, []) || [];
    const allPermissions =
      getStorageItem<UserPermissions[]>(STORAGE_KEYS.USER_PERMISSIONS, []) || [];

    // 3. Find IDs: Add checks to ensure 'perm' exists before reading it
    const managerUserIds = new Set<number>();
    
    if (Array.isArray(allPermissions)) {
      allPermissions.forEach((perm) => {
        // *** SAFETY CHECK: Ensure perm is not null/undefined ***
        if (perm && perm.routeManagerForConsoleId === consoleProfileId) {
          managerUserIds.add(perm.userId);
        }
      });
    }

    // 4. Get the user objects for those IDs
    const managers = allUsers.filter((user) => user && managerUserIds.has(user.userId));

    // 5. Format the data for the UI
    const formattedManagers: RouteManager[] = managers.map((user) => {
      // Safety check for user name
      const nameSafe = user.name || 'Unknown User';
      const nameParts = nameSafe.split(' ');
      const firstName = nameParts[0] || '';
      const lastName = nameParts[nameParts.length - 1] || '';
      
      return {
        name: nameSafe,
        initials: `${firstName[0] || ''}${lastName[0] || ''}`.toUpperCase(),
      };
    });

    // 6. Add "Unassigned" and return
    return [{ name: 'Unassigned', initials: '' }, ...formattedManagers];
    
  } catch (err) {
    console.error("CRASH PREVENTION: Error in getAssignableRouteManagers", err);
    // Return a safe fallback so the app doesn't crash
    return [{ name: 'Unassigned', initials: '' }];
  }
};