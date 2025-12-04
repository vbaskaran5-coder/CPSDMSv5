// src/stores/AdminBookingStore.ts
import { MasterBooking, ConsoleProfile } from '../types';
import {
  getStorageItem,
  setStorageItem,
  STORAGE_KEYS,
  getSeasonConfigById, 
} from '../lib/localStorage';

class AdminBookingStore {
  private static instance: AdminBookingStore;
  // Holds raw data for the currently active season database
  private rawActiveBookings: MasterBooking[] = [];
  // Holds data filtered by territory assignment for the logged-in profile
  private filteredActiveBookings: MasterBooking[] = [];
  private activeStorageKey: string | null = null; 
  private currentConsoleProfileId: number | null = null;
  private territoryAssignments: Record<string, number[]> = {};

  private constructor() {
    this.loadAssignmentsAndProfile(); 
    this.syncBasedOnActiveSeason(); 

    window.addEventListener('storageUpdated', (event: any) => {
      const changedKey = event?.detail?.key;
      if (changedKey) {
        let needsResync = false;
        let needsRefilter = false;

        if (
          changedKey === STORAGE_KEYS.TERRITORY_ASSIGNMENTS ||
          changedKey === STORAGE_KEYS.ADMIN ||
          changedKey === STORAGE_KEYS.CONSOLE_PROFILES
        ) {
          this.loadAssignmentsAndProfile();
          needsRefilter = true; 
        }

        if (
          changedKey === STORAGE_KEYS.ACTIVE_SEASON_ID ||
          changedKey === this.activeStorageKey
        ) {
          needsResync = true; 
        }

        if (needsResync) {
          this.syncBasedOnActiveSeason(); 
        } else if (needsRefilter) {
          this.filterBookingsByTerritory(); 
          window.dispatchEvent(new Event('bookingStoreRefreshed'));
        }
      }
    });
  }

  public static getInstance(): AdminBookingStore {
    if (!AdminBookingStore.instance) {
      AdminBookingStore.instance = new AdminBookingStore();
    }
    return AdminBookingStore.instance;
  }

  private loadAssignmentsAndProfile(): void {
    this.territoryAssignments = getStorageItem(
      STORAGE_KEYS.TERRITORY_ASSIGNMENTS,
      {}
    );

    const adminTitle = getStorageItem(STORAGE_KEYS.ADMIN, null);
    if (adminTitle) {
      const profiles: ConsoleProfile[] = getStorageItem(
        STORAGE_KEYS.CONSOLE_PROFILES,
        []
      );
      const currentProfile = profiles.find((p) => p.title === adminTitle);
      this.currentConsoleProfileId = currentProfile?.id ?? null;
    } else {
      this.currentConsoleProfileId = null; 
    }
  }

  private filterBookingsByTerritory(): void {
    if (this.currentConsoleProfileId === null) {
      this.filteredActiveBookings = []; 
      return;
    }

    const assignedMaps = new Set<string>();
    for (const map in this.territoryAssignments) {
      if (
        this.territoryAssignments[map]?.includes(this.currentConsoleProfileId)
      ) {
        assignedMaps.add(map);
      }
    }

    this.filteredActiveBookings = this.rawActiveBookings.filter((booking) => {
      const map = booking['Master Map'];
      return map && assignedMaps.has(map);
    });
  }

  private syncBasedOnActiveSeason(): void {
    const activeSeasonId = getStorageItem(STORAGE_KEYS.ACTIVE_SEASON_ID, null);
    const hcSeason = getSeasonConfigById(activeSeasonId);
    const storageKeyName = hcSeason?.storageKey; 

    if (storageKeyName && storageKeyName in STORAGE_KEYS) {
      const actualKey = STORAGE_KEYS[storageKeyName]; 
      this.activeStorageKey = actualKey;
      try {
        this.rawActiveBookings = getStorageItem(this.activeStorageKey, []); 
      } catch (e) {
        console.error(`Error loading bookings:`, e);
        this.rawActiveBookings = []; 
      }
    } else {
      this.activeStorageKey = null;
      this.rawActiveBookings = [];
    }
    this.filterBookingsByTerritory();
    window.dispatchEvent(new Event('bookingStoreRefreshed'));
  }

  private saveActiveBookings(): void {
    if (!this.activeStorageKey) {
      console.error('Cannot save bookings: No active storage key set.');
      return;
    }
    setStorageItem(this.activeStorageKey, this.rawActiveBookings);
    this.filterBookingsByTerritory();
  }

  // --- PUBLIC API ---

  public getAllBookings(): MasterBooking[] {
    return this.filteredActiveBookings;
  }

  public getBookingsForContractor(contractorNumber: string): MasterBooking[] {
    if (!contractorNumber || contractorNumber.trim() === '') return [];
    
    // Route assignments from storage (legacy/manual override)
    const routeAssignments = getStorageItem(STORAGE_KEYS.ROUTE_ASSIGNMENTS, {});

    return this.filteredActiveBookings.filter((booking) => {
      if (booking['Contractor Number'] === contractorNumber) return true;
      if (
        booking['Route Number'] &&
        (!booking['Contractor Number'])
      ) {
        return routeAssignments[booking['Route Number']] === contractorNumber;
      }
      return false;
    });
  }

  public getBookingById(bookingId: string): MasterBooking | undefined {
    return this.filteredActiveBookings.find(
      (booking) => booking['Booking ID'] === bookingId
    );
  }

  public updateBooking(
    bookingId: string,
    updates: Partial<MasterBooking>
  ): void {
    let bookingFound = false;
    this.rawActiveBookings = this.rawActiveBookings.map((booking) => {
      if (booking['Booking ID'] === bookingId) {
        bookingFound = true;
        if (updates.Price && typeof updates.Price === 'number') {
          updates.Price = updates.Price.toFixed(2);
        }
        return {
          ...booking,
          ...updates,
          updated_at: new Date().toISOString(),
        };
      }
      return booking;
    });

    if (bookingFound) {
      this.saveActiveBookings(); 
    }
  }

  public addBooking(bookingData: Partial<MasterBooking>): void {
    if (!this.activeStorageKey) {
      throw new Error('Cannot add booking: No active booking database selected.');
    }

    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 9);
    const keyPrefix = this.activeStorageKey.replace('bookings_', '');
    const bookingId = bookingData['Route Number']
      ? `${bookingData['Route Number']}-${keyPrefix}-${timestamp}-${random}` 
      : `${keyPrefix}-nobooking-${timestamp}-${random}`;

    const newBooking: MasterBooking = {
      'Booking ID': bookingId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      isPrebooked: bookingData.isPrebooked ?? false,
      Completed: bookingData.Completed || '',
      Status: bookingData.Status || 'pending',
      Price: bookingData.Price?.toString() || '0.00',
      'First Name': bookingData['First Name'] || '',
      'Last Name': bookingData['Last Name'] || '',
      'Full Address': bookingData['Full Address'] || '',
      'Master Map': bookingData['Master Map'] || 'Unknown',
      Group: bookingData['Group'] || 'Unknown',
      ...bookingData,
    };

    this.rawActiveBookings.push(newBooking);
    this.saveActiveBookings(); 
  }

  public completeBooking(
    bookingId: string,
    paymentMethod: string,
    isPaid: boolean
  ): void {
    this.updateBooking(bookingId, {
      Completed: 'x',
      Status: '', 
      'Payment Method': paymentMethod,
      'Is Paid': isPaid,
      'Date Completed': new Date().toISOString(),
    }); 
  }

  public cancelBooking(bookingId: string): void {
    this.updateBooking(bookingId, {
      Status: 'cancelled',
      Completed: '', 
      'Date Completed': new Date().toISOString(), 
    }); 
  }

  public replaceAllBookingsForKey(
    bookings: MasterBooking[],
    storageKey: string
  ): void {
    if (
      !storageKey ||
      !Object.values(STORAGE_KEYS).includes(storageKey as any)
    ) {
      throw new Error(`Invalid storage key: ${storageKey}`);
    }
    setStorageItem(storageKey, bookings);

    if (storageKey === this.activeStorageKey) {
      this.rawActiveBookings = bookings;
      this.filterBookingsByTerritory(); 
      window.dispatchEvent(new Event('bookingStoreRefreshed'));
    }
  }

  // --- NEW: History & Reset Logic ---

  /**
   * Generates a snapshot of current Route -> Contractor assignments.
   * Used by SessionService during daily rollover to archive history.
   */
  public snapshotRouteAssignments(): Record<string, string> {
    const assignments: Record<string, string> = {};
    this.rawActiveBookings.forEach(b => {
      const route = b['Route Number'];
      const contractor = b['Contractor Number'];
      if (route && contractor) {
        assignments[route] = contractor;
      }
    });
    return assignments;
  }

  /**
   * Clears 'Contractor Number' from ALL bookings in the active season.
   * Used by SessionService during daily rollover to reset the board.
   */
  public clearAllAssignments(): void {
    let changed = false;
    this.rawActiveBookings = this.rawActiveBookings.map(b => {
      if (b['Contractor Number']) {
        changed = true;
        return { ...b, 'Contractor Number': undefined };
      }
      return b;
    });

    if (changed) {
      this.saveActiveBookings();
      console.log('AdminBookingStore: Daily reset - All contractor assignments cleared.');
    }
  }
}

export const bookingStore = AdminBookingStore.getInstance();