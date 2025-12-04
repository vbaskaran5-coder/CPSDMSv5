// src/lib/userService.ts
import { getStorageItem, setStorageItem, STORAGE_KEYS } from './localStorage';
import { ManagementUser, UserPermissions, ConsolePermissionLink, ConsoleProfile } from '../types';

class UserService {
  private static instance: UserService;

  private constructor() {}

  public static getInstance(): UserService {
    if (!UserService.instance) {
      UserService.instance = new UserService();
    }
    return UserService.instance;
  }

  // --- READ ---
  public getAllUsers(): ManagementUser[] {
    return getStorageItem<ManagementUser[]>(STORAGE_KEYS.MANAGEMENT_USERS, []);
  }

  public getUserById(userId: number): ManagementUser | undefined {
    const users = this.getAllUsers();
    return users.find(u => u.userId === userId);
  }

  public getAllPermissions(): UserPermissions[] {
    return getStorageItem<UserPermissions[]>(STORAGE_KEYS.USER_PERMISSIONS, []);
  }

  public getPermissionsForUser(userId: number): UserPermissions | undefined {
    const allPerms = this.getAllPermissions();
    return allPerms.find(p => p.userId === userId);
  }

  public getAllConsoles(): ConsoleProfile[] {
    return getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
  }

  // --- WRITE ---
  
  /**
   * Creates a new user, generating a username/password automatically.
   * Also initializes default empty permissions.
   */
  public createUser(name: string, title: string): ManagementUser {
    const users = this.getAllUsers();
    
    // Generate username logic
    const nameParts = name.split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts[nameParts.length - 1] || '';

    if (firstName.length < 2 || lastName.length < 3) {
      throw new Error('Name must be valid (e.g., "John Doe") to generate a username.');
    }

    const username = (lastName.substring(0, 3) + firstName.substring(0, 2)).toLowerCase();
    
    if (users.some(u => u.username === username)) {
      throw new Error(`A user with the username "${username}" already exists.`);
    }

    const newUserId = Date.now();
    const newUser: ManagementUser = {
      userId: newUserId,
      name,
      title,
      username,
      password: username, // Default password = username
    };

    const newPerms: UserPermissions = {
      userId: newUserId,
      canAccessAdminPanel: false,
      routeManagerForConsoleId: null,
      admin: {
        canManageConsoles: false,
        canManageUsers: false,
        canManageTerritoryAndBookings: false,
        canResetApp: false,
      },
      consoleProfileLinks: [],
    };

    // Save User
    const updatedUsers = [...users, newUser];
    setStorageItem(STORAGE_KEYS.MANAGEMENT_USERS, updatedUsers);

    // Save Permissions
    const allPerms = this.getAllPermissions();
    const updatedPerms = [...allPerms, newPerms];
    setStorageItem(STORAGE_KEYS.USER_PERMISSIONS, updatedPerms);

    return newUser;
  }

  public deleteUser(userId: number): void {
    if (userId === 1) throw new Error('The master user cannot be deleted.');

    // Remove User
    const users = this.getAllUsers().filter(u => u.userId !== userId);
    setStorageItem(STORAGE_KEYS.MANAGEMENT_USERS, users);

    // Remove Permissions
    const perms = this.getAllPermissions().filter(p => p.userId !== userId);
    setStorageItem(STORAGE_KEYS.USER_PERMISSIONS, perms);
  }

  public updatePermissions(userId: number, updates: UserPermissions): void {
    const allPerms = this.getAllPermissions();
    const index = allPerms.findIndex(p => p.userId === userId);
    
    if (index !== -1) {
      allPerms[index] = updates;
      setStorageItem(STORAGE_KEYS.USER_PERMISSIONS, allPerms);
    }
  }

  public updatePassword(userId: number, newPassword: string): void {
    const users = this.getAllUsers();
    const index = users.findIndex(u => u.userId === userId);
    
    if (index !== -1) {
      users[index] = { ...users[index], password: newPassword };
      setStorageItem(STORAGE_KEYS.MANAGEMENT_USERS, users);
      
      // Also update active session if it matches
      const activeUser = getStorageItem<ManagementUser | null>(STORAGE_KEYS.ACTIVE_MANAGEMENT_USER, null);
      if (activeUser && activeUser.userId === userId) {
        setStorageItem(STORAGE_KEYS.ACTIVE_MANAGEMENT_USER, users[index]);
      }
    }
  }
}

export const userService = UserService.getInstance();