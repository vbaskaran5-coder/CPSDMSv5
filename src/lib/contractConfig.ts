// src/lib/contractConfig.ts
import { STORAGE_KEYS } from './localStorage';

// --- Types ---

export type ContractType = 'UPGRADE' | 'ADD_ON'; // Upgrade = Modifies existing job; Add-on = New job(s)
export type PayoutRuleType = 'SPLIT_20_80' | 'STANDARD_10_PERCENT' | 'TIERED_PREPAY_PREBOOK';
export type PaymentRequirement = 'PREPAID_ONLY' | 'PREBOOK_OR_PREPAID';

export interface ContractAction {
  targetDb: string;         // Which database to save to (e.g. bookings_west_spring_rejuv)
  priceTag?: string;        // Prefix to add to price (e.g. "FSL")
  noteMarkers?: string[];   // Codes to add to notes (e.g. "F", "S", "L")
  priceMultiplier?: number; // For splitting price (e.g. 0.5 for Grub Control split)
}

export interface ContractQuestion {
  id: string;
  label: string;
  options: string[]; // e.g. ["SS", "SSP"] or ["Spring", "Fall", "Both"]
}

export interface ContractRecipe {
  id: string;               // Matches ID in hardcodedData.ts (e.g. "star-plan-pro")
  name: string;
  region: 'West' | 'Central' | 'East';
  type: ContractType;
  paymentRequirement: PaymentRequirement;
  payoutRule: PayoutRuleType;
  
  // Logic
  questions?: ContractQuestion[];
  
  // For UPGRADES: What happens to the original booking?
  upgradeAction?: {
    priceTag: string; // e.g. "SP" to prepend to the existing aeration job's price
  };

  // For NEW ENTRIES: What new bookings do we create?
  // We can use a function here to handle dynamic logic based on answers
  getActions: (totalPrice: number, answers: Record<string, string>) => ContractAction[];
}

// --- The Recipes ---

export const CONTRACT_RECIPES: Record<string, ContractRecipe> = {
  // --- WEST REGION ---
  
  'star-plan-pro': {
    id: 'star-plan-pro',
    name: 'Star Plan Pro',
    region: 'West',
    type: 'UPGRADE',
    paymentRequirement: 'PREPAID_ONLY',
    payoutRule: 'SPLIT_20_80',
    upgradeAction: { priceTag: 'SP' }, // Updates the active Aeration job
    getActions: () => [
      { targetDb: STORAGE_KEYS.BOOKINGS_WEST_SPRING_REJUV, priceTag: 'FSL', noteMarkers: ['F', 'S', 'L'] },
      { targetDb: STORAGE_KEYS.BOOKINGS_WEST_SERVICE, priceTag: 'F', noteMarkers: ['F'] },
      { targetDb: STORAGE_KEYS.BOOKINGS_WEST_FALL_REJUV, priceTag: 'AFSL', noteMarkers: ['A', 'F', 'S', 'L'] },
    ]
  },

  'lawn-rejuvenation': {
    id: 'lawn-rejuvenation',
    name: 'Lawn Rejuvenation',
    region: 'West',
    type: 'UPGRADE',
    paymentRequirement: 'PREPAID_ONLY',
    payoutRule: 'SPLIT_20_80',
    upgradeAction: { priceTag: 'RJ' }, // Updates the active Aeration job
    getActions: () => [
      { targetDb: STORAGE_KEYS.BOOKINGS_WEST_SPRING_REJUV, noteMarkers: ['D', 'F', 'S', 'L'] } 
      // Note: RJ in Spring Rejuv gets the full price value but no tag, as per CSV logic
    ]
  },

  'grub-control': {
    id: 'grub-control',
    name: 'Grub Control',
    region: 'West',
    type: 'ADD_ON',
    paymentRequirement: 'PREPAID_ONLY',
    payoutRule: 'STANDARD_10_PERCENT',
    questions: [
      { id: 'season', label: 'Season', options: ['Spring', 'Fall', 'Both'] }
    ],
    getActions: (_, answers) => {
      const season = answers['season'];
      if (season === 'Spring') {
        return [{ targetDb: STORAGE_KEYS.BOOKINGS_WEST_SERVICE, noteMarkers: ['SGR'] }];
      }
      if (season === 'Fall') {
        return [{ targetDb: STORAGE_KEYS.BOOKINGS_WEST_SERVICE, noteMarkers: ['FGR'] }];
      }
      if (season === 'Both') {
        return [
          { targetDb: STORAGE_KEYS.BOOKINGS_WEST_SERVICE, noteMarkers: ['SGR'], priceMultiplier: 0.5 },
          { targetDb: STORAGE_KEYS.BOOKINGS_WEST_SERVICE, noteMarkers: ['FGR'], priceMultiplier: 0.5 }
        ];
      }
      return [];
    }
  },

  'dethatching': {
    id: 'dethatching',
    name: 'Dethatching',
    region: 'West',
    type: 'ADD_ON',
    paymentRequirement: 'PREBOOK_OR_PREPAID',
    payoutRule: 'TIERED_PREPAY_PREBOOK',
    getActions: () => [
      { targetDb: STORAGE_KEYS.BOOKINGS_WEST_SPRING_REJUV, noteMarkers: ['D'] }
    ]
  },

  'star-plan-after-care': {
    id: 'star-plan-after-care',
    name: 'Star Plan After Care',
    region: 'West',
    type: 'ADD_ON',
    paymentRequirement: 'PREPAID_ONLY',
    payoutRule: 'STANDARD_10_PERCENT',
    getActions: () => [
      { targetDb: STORAGE_KEYS.BOOKINGS_WEST_SERVICE, priceTag: 'F', noteMarkers: ['F'] },
      { targetDb: STORAGE_KEYS.BOOKINGS_WEST_FALL_REJUV, priceTag: 'AFSL', noteMarkers: ['A', 'F', 'S', 'L'] }
    ]
  },

  // --- CENTRAL REGION ---

  'window-cleaning': {
    id: 'window-cleaning', // Covers both WW and WW+ logic via question
    name: 'Window Cleaning',
    region: 'Central',
    type: 'ADD_ON',
    paymentRequirement: 'PREBOOK_OR_PREPAID',
    payoutRule: 'TIERED_PREPAY_PREBOOK',
    questions: [
      { id: 'type', label: 'Service Type', options: ['WW', 'WW+'] }
    ],
    getActions: (_, answers) => [
      { targetDb: STORAGE_KEYS.BOOKINGS_CENTRAL_CLEANING, noteMarkers: [answers['type'] || 'WW'] }
      // Note marker used here to store the type (WW/WW+) in notes or we can map to Type field later
    ]
  },

  // --- EAST REGION ---

  'driveway-sealing': {
    id: 'driveway-sealing',
    name: 'Driveway Sealing',
    region: 'East',
    type: 'ADD_ON',
    paymentRequirement: 'PREBOOK_OR_PREPAID',
    payoutRule: 'TIERED_PREPAY_PREBOOK',
    questions: [
      { id: 'type', label: 'Service Type', options: ['SS', 'SSP'] }
    ],
    getActions: (_, answers) => [
      { targetDb: STORAGE_KEYS.BOOKINGS_EAST_SEALING, noteMarkers: [answers['type'] || 'SS'] }
    ]
  },

  'hot-asphalt-ramp': {
    id: 'hot-asphalt-ramp',
    name: 'Hot Asphalt Ramp',
    region: 'East',
    type: 'ADD_ON',
    paymentRequirement: 'PREBOOK_OR_PREPAID',
    payoutRule: 'TIERED_PREPAY_PREBOOK',
    getActions: () => [
      { targetDb: STORAGE_KEYS.BOOKINGS_EAST_SEALING, noteMarkers: ['Ramp'] }
    ]
  }
};