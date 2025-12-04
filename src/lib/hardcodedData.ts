// src/lib/hardcodedData.ts

import { PayoutLogicSettings, STORAGE_KEYS, ConfiguredUpsell, UpsellRef } from '../types';

// --- Interfaces ---

export interface BaseServiceOption {
  id: string;
  name: string;
  defaultPrice?: number;
}

export interface BaseService {
  id: string;
  name: string;
  options?: BaseServiceOption[];
  defaultPrice?: number;
  allowMultiple?: boolean;
}

export interface HardcodedSeason {
  id: string;
  name: string;
  type: 'Individual' | 'Team' | 'Service';
  storageKey: keyof typeof STORAGE_KEYS;
  doorServices: BaseService[];
  availableUpsellIds: string[];
  hasPayoutLogic: boolean;
  defaultPayoutLogic?: PayoutLogicSettings; 
  defaultUpsellConfig?: ConfiguredUpsell[];
  serviceTypes: string[]; 
}

export interface Region {
  id: 'West' | 'Central' | 'East';
  name: string;
  seasons: HardcodedSeason[];
}

// --- Default Payout Logic (Standard / East) ---
export const defaultPayoutLogicSettings: PayoutLogicSettings = {
  taxRate: 13,
  productCost: 0,
  baseCommissionRate: 8.0,
  soloBaseCommissionRate: 6.0,
  teamBaseCommissionRate: 8.0,
  applySilverRaises: true,
  applyAlumniRaises: true,
  paymentMethodPercentages: {
    Cash: { percentage: 100, applyTaxes: true },
    Cheque: { percentage: 100, applyTaxes: true },
    'E-Transfer': { percentage: 100, applyTaxes: true },
    'Credit Card': { percentage: 100, applyTaxes: true },
    Prepaid: { percentage: 100, applyTaxes: true },
    Billed: { percentage: 100, applyTaxes: true },
    // IOS Removed
    Custom: { percentage: 100, applyTaxes: true },
  },
  credits: {}, 
  upgradeSplitStrategy: 'Standard',
};

// --- Regional Logic Overrides ---

// West Aeration: 50% on Pre/Bill, West Split Strategy
// **FIXED**: Only SP and RJ have fixed value rules here.
const WEST_AERATION_LOGIC: PayoutLogicSettings = {
  ...defaultPayoutLogicSettings,
  taxRate: 5,
  upgradeSplitStrategy: 'WestSplit',
  paymentMethodPercentages: {
    ...defaultPayoutLogicSettings.paymentMethodPercentages,
    Prepaid: { percentage: 50, applyTaxes: true },
    Billed: { percentage: 50, applyTaxes: true },
  },
  credits: {
      'PRE_CONTRACT': 50.00, 
  },
  fixedValueRules: {
      'SP': 50.00, // Star Plan Flat Credit
      'RJ': 50.00  // Rejuv Flat Credit
  }
};

// West Spring Rejuv: 60% Payable
// **FIXED**: FSL is now a Fixed Value Rule, not a Credit.
const WEST_SPRING_REJUV_LOGIC: PayoutLogicSettings = {
    ...defaultPayoutLogicSettings,
    taxRate: 5,
    paymentMethodPercentages: {
      ...defaultPayoutLogicSettings.paymentMethodPercentages,
      Prepaid: { percentage: 60, applyTaxes: true },
      Billed: { percentage: 60, applyTaxes: true },
    },
    credits: {}, // Cleared credits
    fixedValueRules: {
        'FSL': 150.00 // Flat Rate for Spring Package Visit (Covers SP and RJ)
    }
};

// West Fall Rejuv: AFSL Credit ($200), 60% Payable
// **FIXED**: AFSL is now a Fixed Value Rule.
const WEST_FALL_REJUV_LOGIC: PayoutLogicSettings = {
    ...WEST_SPRING_REJUV_LOGIC,
    credits: {},
    fixedValueRules: {
        'AFSL': 200.00 // Flat Rate for Fall Package Visit
    }
};

// East Sealing: Product Cost, Standard %
const EAST_SEALING_LOGIC: PayoutLogicSettings = {
    ...defaultPayoutLogicSettings,
    taxRate: 13,
    productCost: 20,
};

// --- Base Services ---

const aerationService: BaseService = { id: 'aeration', name: 'Aeration', defaultPrice: 59.99 };
const dethatchingService: BaseService = { id: 'dethatching', name: 'Dethatching', defaultPrice: 150, allowMultiple: true };
const seedingService: BaseService = { id: 'seeding', name: 'Seeding', defaultPrice: 100, allowMultiple: true };
const fertilizingService: BaseService = { id: 'fertilizing', name: 'Fertilizing', defaultPrice: 80, allowMultiple: true };
const limeService: BaseService = { id: 'lime', name: 'Lime', defaultPrice: 70, allowMultiple: true };
const fallGrubService: BaseService = { id: 'fall-grub', name: 'Fall Grub', defaultPrice: 100, allowMultiple: true };

// East Services
const drivewaySealingService: BaseService = { id: 'driveway-sealing', name: 'Driveway Sealing', defaultPrice: 249.99 };
const rampCrewService: BaseService = { id: 'ramp-crew', name: 'Ramp Crew', defaultPrice: 99.99 };

// Central Services
const windowWashingService: BaseService = { id: 'window-washing', name: 'Window Washing', defaultPrice: 199.99 };


// --- Upsells ---
// isUpgrade: TRUE for SP/RJ (Counts as a Job Step). FALSE for everything else (Add-on).
const upsells: UpsellRef[] = [
  { id: 'star-plan-pro', name: 'Star Plan Pro', isUpgrade: true }, 
  { id: 'lawn-rejuvenation', name: 'Lawn Rejuvenation', isUpgrade: true },
  { id: 'grub-control', name: 'Grub Control' },
  { id: 'dethatching', name: 'Dethatching' },
  { id: 'star-plan-after-care', name: 'Star Plan After Care' },
  { id: 'window-cleaning', name: 'Window Cleaning Upsell' },
  { id: 'driveway-sealing', name: 'Driveway Sealing' },
  { id: 'hot-asphalt-ramp', name: 'Hot Asphalt Ramp' },
];

export const ALL_UPSELLS: ReadonlyArray<UpsellRef> = upsells;

// --- Regions ---

const regions: Region[] = [
  {
    id: 'West',
    name: 'West (BC)',
    seasons: [
      {
        id: 'west-aeration',
        name: 'Aeration',
        type: 'Individual',
        storageKey: 'BOOKINGS_WEST_AERATION',
        doorServices: [aerationService],
        serviceTypes: ['FP', 'FO', 'BO'],
        availableUpsellIds: ['star-plan-pro', 'lawn-rejuvenation', 'grub-control', 'dethatching'],
        hasPayoutLogic: true,
        defaultPayoutLogic: WEST_AERATION_LOGIC,
        defaultUpsellConfig: [
          { id: 'star-plan-pro', eqPercentage: 20, prePayCommissionPercentage: 10 }, 
          { id: 'lawn-rejuvenation', eqPercentage: 20, prePayCommissionPercentage: 10 },
        ]
      },
      {
        id: 'west-spring-rejuv',
        name: 'Spring Rejuv',
        type: 'Team',
        storageKey: 'BOOKINGS_WEST_SPRING_REJUV',
        doorServices: [aerationService, dethatchingService, seedingService, fertilizingService, limeService],
        serviceTypes: ['FP', 'FO', 'BO'],
        availableUpsellIds: ['grub-control', 'star-plan-after-care'],
        hasPayoutLogic: true,
        defaultPayoutLogic: WEST_SPRING_REJUV_LOGIC,
        defaultUpsellConfig: []
      },
      {
        id: 'west-fall-rejuv',
        name: 'Fall Rejuv',
        type: 'Team',
        storageKey: 'BOOKINGS_WEST_FALL_REJUV',
        doorServices: [aerationService, dethatchingService, seedingService, fertilizingService, limeService, fallGrubService],
        serviceTypes: ['FP', 'FO', 'BO'],
        availableUpsellIds: ['grub-control', 'star-plan-after-care'],
        hasPayoutLogic: true,
        defaultPayoutLogic: WEST_FALL_REJUV_LOGIC, 
        defaultUpsellConfig: []
      },
      {
        id: 'west-service',
        name: 'Service',
        type: 'Service',
        storageKey: 'BOOKINGS_WEST_SERVICE',
        doorServices: [],
        serviceTypes: [], 
        availableUpsellIds: [], // No upsells
        hasPayoutLogic: false,  // No payout logic
        defaultPayoutLogic: undefined, 
        defaultUpsellConfig: []
      },
    ],
  },
  {
    id: 'Central',
    name: 'Central (AB/SK)',
    seasons: [
      {
        id: 'central-aeration',
        name: 'Aeration',
        type: 'Individual',
        storageKey: 'BOOKINGS_CENTRAL_AERATION',
        doorServices: [aerationService],
        serviceTypes: ['FP', 'FO', 'BO'],
        availableUpsellIds: ['window-cleaning'],
        hasPayoutLogic: true,
        defaultPayoutLogic: defaultPayoutLogicSettings,
        defaultUpsellConfig: []
      },
      {
        id: 'central-cleaning',
        name: 'Summer Cleaning',
        type: 'Team',
        storageKey: 'BOOKINGS_CENTRAL_CLEANING',
        doorServices: [windowWashingService],
        serviceTypes: ['WW', 'WWP'],
        availableUpsellIds: ['window-cleaning'],
        hasPayoutLogic: true,
        defaultPayoutLogic: { ...defaultPayoutLogicSettings, teamBaseCommissionRate: 8.0, productCost: 0 },
        defaultUpsellConfig: []
      },
    ],
  },
  {
    id: 'East',
    name: 'East (ON)',
    seasons: [
      {
        id: 'east-aeration',
        name: 'Aeration',
        type: 'Individual',
        storageKey: 'BOOKINGS_EAST_AERATION',
        doorServices: [aerationService],
        serviceTypes: ['FP', 'FO', 'BO'],
        availableUpsellIds: ['driveway-sealing', 'hot-asphalt-ramp'],
        hasPayoutLogic: true,
        defaultPayoutLogic: defaultPayoutLogicSettings,
        defaultUpsellConfig: []
      },
      {
        id: 'east-sealing',
        name: 'Summer Sealing',
        type: 'Team',
        storageKey: 'BOOKINGS_EAST_SEALING',
        doorServices: [drivewaySealingService, rampCrewService],
        serviceTypes: ['SS', 'SSP'],
        availableUpsellIds: ['driveway-sealing', 'hot-asphalt-ramp'],
        hasPayoutLogic: true,
        defaultPayoutLogic: EAST_SEALING_LOGIC,
        defaultUpsellConfig: []
      },
    ],
  },
];

export const REGIONS: ReadonlyArray<Region> = regions;

// --- Helpers ---

export const getRegionById = (
  regionId: 'West' | 'Central' | 'East' | undefined
): Region | undefined => {
  return REGIONS.find((r) => r.id === regionId);
};

export const getSeasonConfigById = (
  seasonHardcodedId: string | null | undefined
): HardcodedSeason | undefined => {
  if (!seasonHardcodedId) return undefined;
  for (const region of REGIONS) {
    const season = region.seasons.find((s) => s.id === seasonHardcodedId);
    if (season) return season;
  }
  return undefined;
};