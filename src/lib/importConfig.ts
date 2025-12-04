// src/lib/importConfig.ts
import { STORAGE_KEYS } from './localStorage';

// --- 1. CSV Header Mapping ---
export const IMPORT_CSV_HEADERS = {
  routeNumber: 'Route #',
  bookedBy: 'Booked By',
  dateBooked: 'Date Booked',
  firstName: 'First Name',
  lastName: 'Last Name',
  houseNumber: 'House Number',
  streetName: 'Street Name',
  phone: 'Phone Number',
  phoneType: 'Phone Type',
  email: 'Email Address',
  service: 'Service',       // Column K: The key driver for logic
  price: 'Price',
  serviceType: 'Service Type', // FO, BO, etc.
  prepaid: 'Prepaid',
  notes: 'Notes',           // Contains flags like MBH, LG, SS, CF
};

// --- 2. Note Flags Mapping ---
export const NOTE_FLAGS: Record<string, string> = {
  'SS': 'Sprinkler',
  'LG': 'Gate', 
  'Gate': 'Gate',
  'MBH': 'Must be home',
  'CF': 'Call First',
  '2nd': 'Second Run',
  '2nd Round': 'Second Run'
};

// --- 3. Logic Rules Definitions ---

export interface ImportAction {
  targetKey: string;      // Which database to save to
  pricePrefix?: string;   // e.g. "SP" to prepend to price
  noteMarkers?: string[]; // e.g. "F", "S", "L" to add to notes for badge detection
  priceMultiplier?: number; // For splitting price across multiple DBs
}

export interface ServiceRule {
  actions: ImportAction[];
}

// --- 4. Region-Specific Recipes ---

export const REGION_IMPORT_RULES: Record<string, Record<string, ServiceRule>> = {
  West: {
    // --- Aeration Season ---
    'A': { 
      // Removed prefix 'A' so it pays commission
      actions: [{ targetKey: STORAGE_KEYS.BOOKINGS_WEST_AERATION, noteMarkers: ['A'] }] 
    },

    // --- Packages (Split across seasons) ---
    
    // "SP" - Star Plan Pro
    'SP': {
      actions: [
        // 1. Aeration Season (Base) -> Flat Rate
        { targetKey: STORAGE_KEYS.BOOKINGS_WEST_AERATION, pricePrefix: 'SP', noteMarkers: ['A'] },
        
        // 2. Spring Rejuv Season (Fert, Seed, Lime) -> Flat Rate FSL
        { targetKey: STORAGE_KEYS.BOOKINGS_WEST_SPRING_REJUV, pricePrefix: 'FSL', noteMarkers: ['F', 'S', 'L'] },
        
        // 3. Service Season (Fertilizer) -> Standard Commission (No Prefix)
        { targetKey: STORAGE_KEYS.BOOKINGS_WEST_SERVICE, noteMarkers: ['F'] },
        
        // 4. Fall Rejuv Season (Aeration, Fert, Seed, Lime) -> Flat Rate AFSL
        { targetKey: STORAGE_KEYS.BOOKINGS_WEST_FALL_REJUV, pricePrefix: 'AFSL', noteMarkers: ['A', 'F', 'S', 'L'] }
      ]
    },

    // "RJ" - Lawn Rejuvenation
    'RJ': {
      actions: [
        // 1. Aeration Season (Base) -> Flat Rate
        { targetKey: STORAGE_KEYS.BOOKINGS_WEST_AERATION, pricePrefix: 'RJ', noteMarkers: ['A'] },
        
        // 2. Spring Rejuv Season (Dethatch, Fert, Seed, Lime) -> Flat Rate FSL (Standardized)
        { targetKey: STORAGE_KEYS.BOOKINGS_WEST_SPRING_REJUV, pricePrefix: 'FSL', noteMarkers: ['D', 'F', 'S', 'L'] }
      ]
    },

    // "AC" - Rejuv After Care
    'AC': {
      actions: [
        // 1. Service Season (Fertilizer) -> Standard Commission
        { targetKey: STORAGE_KEYS.BOOKINGS_WEST_SERVICE, noteMarkers: ['F'] },
        
        // 2. Fall Rejuv Season (Aeration, Fert, Seed, Lime) -> Flat Rate AFSL
        { targetKey: STORAGE_KEYS.BOOKINGS_WEST_FALL_REJUV, pricePrefix: 'AFSL', noteMarkers: ['A', 'F', 'S', 'L'] }
      ]
    },

    // --- Individual Services ---

    // "SGR" - Spring Grub -> Standard Commission
    'SGR': { 
      actions: [{ targetKey: STORAGE_KEYS.BOOKINGS_WEST_SERVICE, noteMarkers: ['SG'] }] 
    },

    // "FGR" - Fall Grub -> Standard Commission
    'FGR': { 
      actions: [{ targetKey: STORAGE_KEYS.BOOKINGS_WEST_SERVICE, noteMarkers: ['FG'] }] 
    },

    // "D" - Dethatching (Spring Rejuv Season) -> Standard Commission
    'D': { 
      actions: [{ targetKey: STORAGE_KEYS.BOOKINGS_WEST_SPRING_REJUV, noteMarkers: ['D'] }] 
    },
  },

  East: {
    // --- Aeration Season ---
    'A': { 
      actions: [{ targetKey: STORAGE_KEYS.BOOKINGS_EAST_AERATION, noteMarkers: ['A'] }] 
    },

    // --- Sealing Season ---
    // Map CSV code "DW" or "DWS" to Driveway Sealing
    'DW': { 
      actions: [{ targetKey: STORAGE_KEYS.BOOKINGS_EAST_SEALING, noteMarkers: ['DW'] }] 
    },
    'DWS': { 
      actions: [{ targetKey: STORAGE_KEYS.BOOKINGS_EAST_SEALING, noteMarkers: ['DW'] }] 
    },
    
    // Map CSV code "R" to Hot Asphalt Ramp
    'R': { 
      actions: [{ targetKey: STORAGE_KEYS.BOOKINGS_EAST_SEALING, noteMarkers: ['R'] }] 
    }
  },

  Central: {
    // --- Aeration Season ---
    'A': { 
      actions: [{ targetKey: STORAGE_KEYS.BOOKINGS_CENTRAL_AERATION, noteMarkers: ['A'] }] 
    },

    // --- Cleaning Season ---
    // Map CSV code "W" or "WW" to Window Washing
    'W': { 
      actions: [{ targetKey: STORAGE_KEYS.BOOKINGS_CENTRAL_CLEANING, noteMarkers: ['W'] }] 
    },
    'WW': { 
      actions: [{ targetKey: STORAGE_KEYS.BOOKINGS_CENTRAL_CLEANING, noteMarkers: ['W'] }] 
    }
  }
};