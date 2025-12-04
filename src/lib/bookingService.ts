// src/lib/bookingService.ts
import { MasterBooking } from '../types';
import { getStorageItem, setStorageItem, STORAGE_KEYS, getSeasonConfigById } from './localStorage';
import { getRegionById } from './hardcodedData';

class BookingService {
  private static instance: BookingService;

  private constructor() {}

  public static getInstance(): BookingService {
    if (!BookingService.instance) {
      BookingService.instance = new BookingService();
    }
    return BookingService.instance;
  }

  // --- Helper to find the correct DB Key ---
  private getStorageKeyForSeason(seasonId: string): string | null {
    // *** FIX: Check if the input is ALREADY a valid storage key ***
    // createSmartBooking passes the direct storage key (e.g. 'bookings_west_aeration')
    // instead of the season ID. We must accept both.
    if (Object.values(STORAGE_KEYS).includes(seasonId as any)) {
        return seasonId;
    }

    // 1. Try direct lookup via config (Fastest)
    const config = getSeasonConfigById(seasonId);
    if (config?.storageKey && STORAGE_KEYS[config.storageKey]) {
        return STORAGE_KEYS[config.storageKey];
    }

    // 2. Fallback search (Slower)
    const regionData = [
        getRegionById('West'), 
        getRegionById('Central'), 
        getRegionById('East')
    ];

    for (const region of regionData) {
        const season = region?.seasons.find(s => s.id === seasonId);
        if (season) return STORAGE_KEYS[season.storageKey];
    }
    
    console.warn(`BookingService: Could not find storage key for season ID: ${seasonId}`);
    return null;
  }

  // --- CREATE ---
  public addBooking(seasonId: string, booking: Partial<MasterBooking>): void {
    const key = this.getStorageKeyForSeason(seasonId);
    if (!key) throw new Error(`Invalid season or storage key for adding booking: ${seasonId}`);

    const currentDB = getStorageItem<MasterBooking[]>(key, []);
    
    // Ensure ID uniqueness
    const newId = booking['Booking ID'] || `${booking['Route Number'] || 'MANUAL'}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
    
    const newBooking: MasterBooking = {
        'Booking ID': newId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        // Defaults
        'First Name': '',
        'Last Name': '',
        'Full Address': '',
        Price: '0.00',
        Status: 'pending',
        Completed: '',
        isPrebooked: false,
        ...booking
    };

    currentDB.push(newBooking);
    setStorageItem(key, currentDB);
  }

  // --- READ ---
  public getBookingsForSeason(seasonId: string): MasterBooking[] {
    const key = this.getStorageKeyForSeason(seasonId);
    if (!key) return [];
    return getStorageItem<MasterBooking[]>(key, []);
  }

  public getBookingsForConsole(consoleProfileId: number, seasonId: string | null): MasterBooking[] {
    if (!seasonId) return [];
    
    const allBookings = this.getBookingsForSeason(seasonId);
    const assignments = getStorageItem<Record<string, number[]>>(STORAGE_KEYS.TERRITORY_ASSIGNMENTS, {});

    // Filter: Only return bookings where the Master Map is assigned to this console
    return allBookings.filter(booking => {
        const mapName = booking['Master Map'];
        
        // If map is explicitly assigned to this console
        if (mapName) {
            const assignedIds = assignments[mapName];
            if (Array.isArray(assignedIds) && assignedIds.includes(consoleProfileId)) return true;
        }
        
        // If it's a manually created job (no map) or ad-hoc, we might want to show it
        // For now, if it has no map but is in the season DB, we let it through if it was created by a worker 
        // assigned to this console? This is tricky.
        // Simplest Rule: If Unassigned (no Map), show it. If Assigned, must match.
        if (!mapName) return true;

        return false;
    });
  }

  public getBookingsForWorker(workerId: string): MasterBooking[] {
    // 1. Find Worker's Context
    const workers = getStorageItem<any[]>(STORAGE_KEYS.CONSOLE_WORKERS, []);
    const worker = workers.find(w => w.contractorId === workerId);
    
    if (!worker) {
        console.warn(`BookingService: Worker ${workerId} not found.`);
        return [];
    }

    // 2. Find Worker's Console & Season
    const consoleId = worker.assignedConsoleId;
    if (!consoleId) return [];

    const profiles = getStorageItem<any[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
    const profile = profiles.find(p => p.id === consoleId);
    const seasonId = profile?.activeSeasonHardcodedId;

    if (!seasonId) return [];

    // 3. Get All Console Bookings
    const consoleBookings = this.getBookingsForConsole(consoleId, seasonId);

    // 4. Filter for Worker (Direct ID match OR Route Assignment)
    // *** FIX: Use Central Key for Assignments ***
    const routeAssignments = getStorageItem<Record<string, string>>(STORAGE_KEYS.CONTRACTOR_ROUTE_ASSIGNMENTS, {});
    const workerRoutes = new Set<string>();
    
    Object.entries(routeAssignments).forEach(([route, id]) => {
        if (id === workerId) workerRoutes.add(route);
    });

    return consoleBookings.filter(b => {
        // A: Direct ID Match
        if (b['Contractor Number'] === workerId) return true;
        // B: Route Match
        if (b['Route Number'] && workerRoutes.has(b['Route Number'])) return true;
        return false;
    });
  }

  // --- UPDATE ---
  public updateBooking(seasonId: string, bookingId: string, updates: Partial<MasterBooking>): void {
    const key = this.getStorageKeyForSeason(seasonId);
    if (!key) return;

    const currentDB = getStorageItem<MasterBooking[]>(key, []);
    const index = currentDB.findIndex(b => b['Booking ID'] === bookingId);

    if (index !== -1) {
        const original = currentDB[index];
        const updated = { 
            ...original, 
            ...updates, 
            updated_at: new Date().toISOString() 
        };

        // Logic: If marking complete, auto-detect Package Flags if missing
        if (updates.Completed === 'x' && !updated.isPackage) {
             const p = (updated.Price || '').toUpperCase();
             if (p.startsWith('SP')) { updated.isPackage = true; updated.packageType = 'SP'; }
             else if (p.startsWith('RJ')) { updated.isPackage = true; updated.packageType = 'RJ'; }
        }

        currentDB[index] = updated;
        setStorageItem(key, currentDB);

        // Side Effect: Sync Route Assignment if Contractor Number changed
        if (updates['Contractor Number'] !== undefined) {
            this.syncRouteAssignment(updated['Route Number'], updates['Contractor Number']);
        }
    }
  }

  // --- DELETE / ARCHIVE ---
  // (Not typically used, we usually just cancel)

  // --- INTERNAL HELPERS ---
  private syncRouteAssignment(routeNumber: string | undefined, contractorId: string | undefined | null) {
      if (!routeNumber) return;
      // *** FIX: Use Central Key for Assignments ***
      const assignments = getStorageItem<Record<string, string>>(STORAGE_KEYS.CONTRACTOR_ROUTE_ASSIGNMENTS, {});
      
      if (contractorId) {
          assignments[routeNumber] = contractorId;
      } else {
          delete assignments[routeNumber];
      }
      setStorageItem(STORAGE_KEYS.CONTRACTOR_ROUTE_ASSIGNMENTS, assignments);
  }
}

export const bookingService = BookingService.getInstance();