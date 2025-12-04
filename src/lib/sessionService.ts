// src/lib/sessionService.ts
import { format } from 'date-fns';
import { getCurrentDate } from './date';
import {
  getStorageItem,
  setStorageItem,
  removeStorageItem,
  STORAGE_KEYS,
} from './localStorage';
import { Worker, ManagementUser, UserPermissions } from '../types';
import { bookingStore } from '../stores/AdminBookingStore';

class SessionService {
  private static instance: SessionService;

  private constructor() {}

  public static getInstance(): SessionService {
    if (!SessionService.instance) {
      SessionService.instance = new SessionService();
    }
    return SessionService.instance;
  }

  public initialize(): void {
    this.ensureMasterUser();
    this.checkDailyRollover();
  }

  private ensureMasterUser(): void {
    const users = getStorageItem<ManagementUser[]>(STORAGE_KEYS.MANAGEMENT_USERS, []) || [];
    const perms = getStorageItem<UserPermissions[]>(STORAGE_KEYS.USER_PERMISSIONS, []) || [];

    const masterUserExists = users.some((u) => u.username === 'basvi');

    if (!masterUserExists) {
      const masterUser: ManagementUser = {
        userId: 1,
        name: 'Vijay Baskaran',
        title: 'Executive of Operational Efficiency',
        username: 'basvi',
        password: 'basvi',
      };

      const masterPermissions: UserPermissions = {
        userId: 1,
        canAccessAdminPanel: true,
        routeManagerForConsoleId: null,
        admin: {
          canManageConsoles: true,
          canManageUsers: true,
          canManageTerritoryAndBookings: true,
          canResetApp: true,
        },
        consoleProfileLinks: [],
      };

      users.push(masterUser);
      perms.push(masterPermissions);

      setStorageItem(STORAGE_KEYS.MANAGEMENT_USERS, users);
      setStorageItem(STORAGE_KEYS.USER_PERMISSIONS, perms);
    }
  }

  private checkDailyRollover(): void {
    const todayStr = format(getCurrentDate(), 'yyyy-MM-dd');
    const lastAppDate = getStorageItem<string | null>(STORAGE_KEYS.LAST_APP_DATE, null);

    if (lastAppDate && lastAppDate !== todayStr) {
      console.log(`SessionService: New day detected (${todayStr}). Performing daily reset.`);
      
      // 1. Archive & Clear Route Assignments (Consolidated)
      // Capture snapshot from Master Bookings (Source of Truth for assignments on bookings)
      const currentRouteAssignments = bookingStore.snapshotRouteAssignments();
      
      // Also check if there's any legacy data in the explicit storage key
      const legacyAssignments = getStorageItem(STORAGE_KEYS.CONTRACTOR_ROUTE_ASSIGNMENTS, {});
      
      // Merge them to ensure no data loss (prefer booking data)
      const mergedAssignments = { ...legacyAssignments, ...currentRouteAssignments };
      
      if (Object.keys(mergedAssignments).length > 0) {
          setStorageItem(`routeAssignments_${lastAppDate}`, mergedAssignments);
          console.log(`SessionService: Archived ${Object.keys(mergedAssignments).length} route assignments to history.`);
      }
      
      // ACTION: Clear the assignments from the bookings themselves
      bookingStore.clearAllAssignments();
      
      // Clear legacy/explicit assignment key
      removeStorageItem(STORAGE_KEYS.CONTRACTOR_ROUTE_ASSIGNMENTS);

      // 2. Archive & Clear Map Assignments
      const oldMaps = getStorageItem(STORAGE_KEYS.MAP_ASSIGNMENTS, null);
      if (oldMaps) {
        setStorageItem(`mapAssignments_${lastAppDate}`, oldMaps);
        removeStorageItem(STORAGE_KEYS.MAP_ASSIGNMENTS);
        console.log(`SessionService: Archived map assignments to history.`);
      }

      // 3. Archive & Clear Carts
      const oldCarts = getStorageItem(STORAGE_KEYS.CONSOLE_CARTS, null);
      if (oldCarts) {
        setStorageItem(`consoleCarts_${lastAppDate}`, oldCarts);
        removeStorageItem(STORAGE_KEYS.CONSOLE_CARTS);
      }

      // 4. Reset Daily Worker Flags
      this.resetWorkerDailyFlags(todayStr);
    }
    
    // Update the tracker to today
    setStorageItem(STORAGE_KEYS.LAST_APP_DATE, todayStr);
  }

  private resetWorkerDailyFlags(todayStr: string): void {
    const workers = getStorageItem<Worker[]>(STORAGE_KEYS.CONSOLE_WORKERS, []);
    if (workers.length > 0) {
      const resetWorkers = workers.map((w) => {
        if (w.bookingStatus === 'quit_fired' || w.bookingStatus === 'wdr_tnb') {
          return w;
        }

        const newWorker = { ...w };
        
        // Wipe daily transient fields
        delete newWorker.showed;
        delete newWorker.showedDate;
        delete newWorker.cartId;
        delete newWorker.routeManager;
        
        // Rollover Booking Status
        if (newWorker.bookingStatus === 'next_day') {
          newWorker.bookingStatus = 'today';
          newWorker.bookedDate = todayStr;
        } else if (newWorker.bookingStatus === 'calendar' && newWorker.bookedDate === todayStr) {
          newWorker.bookingStatus = 'today';
        } else if (newWorker.bookingStatus === 'today' || newWorker.bookingStatus === 'no_show') {
          delete newWorker.bookingStatus;
          delete newWorker.bookedDate;
        }
        
        return newWorker;
      });
      setStorageItem(STORAGE_KEYS.CONSOLE_WORKERS, resetWorkers);
      console.log("SessionService: Worker daily flags reset.");
    }
  }
}

export const sessionService = SessionService.getInstance();