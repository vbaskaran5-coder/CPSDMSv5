// src/types/index.ts

// --- Hardcoded Data Reference Types ---
export interface HardcodedSeason {
  id: string;
  name: string;
  type: 'Individual' | 'Team' | 'Service';
  hasPayoutLogic: boolean;
  availableUpsellIds: string[];
  storageKey: string;
  defaultPayoutLogic?: PayoutLogicSettings; 
  defaultUpsellConfig?: ConfiguredUpsell[];
  serviceTypes: string[];
}

export interface UpsellRef {
  id: string;
  name: string;
  isUpgrade?: boolean; // Distinguishes SP/RJ upgrades from standard Add-ons
}

export interface ConfiguredUpsell {
  id: string;
  eqPercentage: number;
  prePayCommissionPercentage: number;
}

// --- NEW Management User & Permissions ---
export interface ManagementUser {
  userId: number;
  name: string;
  title: string;
  username: string;
  password?: string;
}

export interface UserPermissions {
  userId: number;
  canAccessAdminPanel: boolean;
  routeManagerForConsoleId: number | null;
  admin: {
    canManageConsoles: boolean;
    canManageUsers: boolean;
    canManageTerritoryAndBookings: boolean;
    canResetApp: boolean;
  };
  consoleProfileLinks: ConsolePermissionLink[];
}

export interface ConsolePermissionLink {
  consoleProfileId: number;
  canAccessWorkerBook: boolean;
  canAccessMasterBookings: boolean;
  canAccessMapAssignments: boolean;
}

// --- Console Profile ---
export interface ConsoleProfile {
  id: number;
  title: string;
  region: 'West' | 'Central' | 'East';
  seasons: ConfiguredSeason[];
  activeSeasonHardcodedId: string | null;
}

export interface ConfiguredSeason {
  hardcodedId: string;
  enabled: boolean;
  enabledUpsellIds: string[];
  payoutLogic?: PayoutLogicSettings;
  upsells?: ConfiguredUpsell[];
}

// --- Payout Logic ---
export interface PayoutLogicSettings {
  taxRate: number;
  productCost?: number;
  baseCommissionRate?: number;
  soloBaseCommissionRate?: number;
  teamBaseCommissionRate?: number;
  applySilverRaises: boolean;
  applyAlumniRaises: boolean;
  paymentMethodPercentages: {
    [key: string]: {
      percentage: number;
      applyTaxes: boolean;
    };
  };
  credits?: Record<string, number>; 
  upgradeSplitStrategy?: 'Standard' | 'WestSplit';
  fixedValueRules?: Record<string, number>; // Legacy support
}

// --- Bookings ---
export interface MasterBooking {
  [key: string]: any; // Allow indexing for legacy bracket notation
  'Booking ID': string;
  'Route Number'?: string;
  'Contractor Number'?: string;
  'First Name'?: string;
  'Last Name'?: string;
  'Full Address'?: string;
  'Home Phone'?: string;
  'Cell Phone'?: string;
  'Email Address'?: string;
  Price?: string;
  'FO/BO/FP'?: 'FP' | 'FO' | 'BO' | string;
  'Log Sheet Notes'?: string;
  services?: SoldService[];
  Completed?: 'x' | '' | undefined | null;
  'Date Completed'?: string;
  Status?: 'cancelled' | 'next_time' | 'pending' | 'contract' | 'redo' | 'ref/dnb' | string;
  Prepaid?: 'x' | '' | undefined | null;
  'Payment Method'?: string;
  'Is Paid'?: boolean;
  'Invoice Number'?: string;
  
  // Flags
  isPrebooked?: boolean;
  isContract?: boolean;
  
  // ** NEW: Explicit Package Flags to replace string parsing **
  isPackage?: boolean;
  packageType?: 'SP' | 'RJ' | null; 

  contractTitle?: string;
  upsellMenuId?: string;
  created_at?: string;
  updated_at?: string;
  
  'Booked By'?: string;
  'Date/Time Booked'?: string;
  'Master Map'?: string;
  Group?: string;
  
  // Property Features
  Sprinkler?: string;
  Gate?: string;
  'Must be home'?: string;
  'Call First'?: string;
  'Second Run'?: string;
}

export interface SoldService {
  hardcodedId: string;
  name: string;
  optionId?: string;
  optionName?: string;
  price: number;
}

// --- Session Status ---
export type SessionStatus = 'PRE' | 'IN' | 'COMPLETE';

// --- Sort Option (Global) ---
export type SortOption = 'alpha' | 'steps' | 'equiv' | 'upsell' | 'commission';

// --- Workers ---
export interface Worker {
  contractorId: string;
  firstName: string;
  lastName: string;
  cellPhone?: string;
  homePhone?: string;
  email?: string;
  address?: string;
  city?: string;
  status: 'Rookie' | 'Alumni' | string;
  daysWorked?: number;
  daysWorkedPreviousYears?: string;
  aerationSilversPreviousYears?: string;
  rejuvSilversPreviousYears?: string;
  sealingSilversPreviousYears?: string;
  cleaningSilversPreviousYears?: string;
  showed?: boolean;
  showedDate?: string;
  bookingStatus?: 'today' | 'next_day' | 'calendar' | 'wdr_tnb' | 'quit_fired' | 'no_show' | string;
  bookedDate?: string;
  subStatus?: 'WDR' | 'TNB' | 'Quit' | 'Fired' | 'Transfer' | string;
  noShows?: number;
  routeManager?: {
    name: string;
    initials: string;
  };
  cartId?: number | null;
  shuttleLine?: string;
  payoutCompleted?: boolean;
  commission?: number;
  grossSales?: number;
  equivalent?: number;
  deductions?: Deduction[];
  bonuses?: Bonus[];
  payoutHistory?: PayoutRecord[];
  confirmationStatus?: {
    confirmed?: boolean;
    leftMessage?: number;
    notAvailable?: number;
  };
  dailyConfirmations?: {
    [date: string]: {
      confirmed: boolean;
      leftMessage: number;
      notAvailable: number;
    };
  };
  assignedConsoleId?: number;
}

export interface PayoutRecord {
  date: string;
  grossSales: number;
  equivalent: number;
  commission: number;
  deductions: Deduction[];
  bonuses: Bonus[];
}

export interface Deduction {
  id: number;
  name: string;
  amount: number;
}

export interface Bonus {
  id: number;
  type: string;
  amount: number;
}

export interface Cart {
  id: number;
  routeManager?: {
    name: string;
    initials: string;
  };
}

export interface AppSettings {
  syncFrequency: number;
  notificationsEnabled: boolean;
  darkMode: boolean;
  defaultView: 'list' | 'map';
}