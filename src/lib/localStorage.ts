// src/lib/localStorage.ts
import { HardcodedSeason, REGIONS, getSeasonConfigById } from './hardcodedData'; 
import { SessionStatus } from '../types';

// Define STORAGE_KEYS enum/object
export const STORAGE_KEYS = {
  // --- Data Stores ---
  CONSOLE_WORKERS: 'console_workers',
  CONSOLE_CARTS: 'console_carts',
  TERRITORY_ASSIGNMENTS: 'territory_assignments', 
  EAST_TERRITORY_STRUCTURE: 'east_territory_structure', 

  // *** FIX: Added Definitive Key for Route Assignments ***
  CONTRACTOR_ROUTE_ASSIGNMENTS: 'contractor_route_assignments',

  // --- Master Booking Databases ---
  BOOKINGS_WEST_AERATION: 'bookings_west_aeration',
  BOOKINGS_WEST_SPRING_REJUV: 'bookings_west_spring_rejuv',
  BOOKINGS_WEST_FALL_REJUV: 'bookings_west_fall_rejuv',
  BOOKINGS_WEST_SERVICE: 'bookings_west_service',
  BOOKINGS_CENTRAL_AERATION: 'bookings_central_aeration',
  BOOKINGS_CENTRAL_CLEANING: 'bookings_central_cleaning',
  BOOKINGS_EAST_AERATION: 'bookings_east_aeration',
  BOOKINGS_EAST_SEALING: 'bookings_east_sealing',

  // --- Configuration / Profiles ---
  CONSOLE_PROFILES: 'console_profiles', 

  // --- NEW Management User System ---
  MANAGEMENT_USERS: 'management_users', 
  USER_PERMISSIONS: 'user_permissions', 
  ACTIVE_MANAGEMENT_USER: 'active_management_user', 
  ACTIVE_SEASON_ID: 'active_season_id', 
  ADMIN: 'admin', // Added for legacy admin title storage if needed

  // --- Staff (Logsheet) Session ---
  CONTRACTOR: 'contractor', 
  ACTIVE_CART: 'active_cart', 
  
  // *** FIX: Added missing key to prevent PayoutToday crash ***
  ROUTE_MANAGER: 'route_manager',

  // --- Daily/Operational State ---
  ROUTE_ASSIGNMENTS: 'routeAssignments', // Deprecated in favor of CONTRACTOR_ROUTE_ASSIGNMENTS, kept for legacy safety
  MAP_ASSIGNMENTS: 'mapAssignments',
  ATTENDANCE_FINALIZED: 'attendanceFinalized', 
  LAST_APP_DATE: 'lastAppDate', 
} as const; 

// Ensure STORAGE_KEYS values are unique (for safety)
const values = Object.values(STORAGE_KEYS);
const uniqueValues = new Set(values);
if (values.length !== uniqueValues.size) {
  console.error('Duplicate values found in STORAGE_KEYS!');
}

// --- Helper Functions ---

export const getStorageItem = <T>(key: string, defaultValue: T): T => {
  if (typeof localStorage === 'undefined') {
    console.warn('localStorage is not available.');
    return defaultValue;
  }
  const savedItem = localStorage.getItem(key);

  if (
    savedItem === null ||
    savedItem === 'undefined' ||
    savedItem === 'null'
  ) {
    return defaultValue;
  }
  
  try {
    return JSON.parse(savedItem) ?? defaultValue;
  } catch (e) {
    console.error(
      `Error parsing localStorage item "${key}":`,
      e,
      ` | Value: ${savedItem}`
    );
    if (typeof defaultValue === 'string') {
      return savedItem as unknown as T;
    }
    return defaultValue;
  }
};

export const setStorageItem = <T>(key: string, value: T): void => {
  if (!key) {
      console.error("setStorageItem called with empty key");
      return;
  }
  
  const allowedDynamicPrefixes = [
    'bookings_',
    'routeAssignments_',
    'mapAssignments_',
    'attendanceFinalized_',
    'session_status_', // *** ADDED: Allow new session keys ***
    'contractor_route_assignments', // Explicit allow for raw string usage if any remains
  ];
  const allowedSingletons = ['lastSynced', 'cps_settings']; 

  const isValidKey =
    Object.values(STORAGE_KEYS).includes(key as any) || 
    allowedDynamicPrefixes.some((prefix) => key.startsWith(prefix)) ||
    allowedSingletons.includes(key);

  if (!isValidKey) {
    console.warn(
      `Attempted to use unrecognized storage key: "${key}".`
    );
  }

  if (typeof localStorage === 'undefined') {
    console.warn('localStorage is not available. Cannot save item.');
    return;
  }
  try {
    if (value === undefined) {
      removeStorageItem(key); 
      return;
    }

    const valueToStore = JSON.stringify(value);
    localStorage.setItem(key, valueToStore);

    window.dispatchEvent(
      new CustomEvent('storageUpdated', { detail: { key, value } }) 
    );
  } catch (e) {
    console.error(`Error saving localStorage item "${key}":`, e);
    if (
      e instanceof DOMException &&
      (e.name === 'QuotaExceededError' ||
        e.name === 'NS_ERROR_DOM_QUOTA_REACHED')
    ) {
      alert(
        'Error: Local storage is full. Please clear some data or contact support.'
      );
    }
  }
};

export const removeStorageItem = (key: string): void => {
  // *** FIX: Add safety check for undefined key ***
  if (!key) {
      console.warn("removeStorageItem called with undefined/null key");
      return;
  }

  const allowedDynamicPrefixes = [
    'bookings_',
    'routeAssignments_',
    'mapAssignments_',
    'attendanceFinalized_',
    'session_status_', // *** ADDED ***
    'contractor_route_assignments',
  ];
  const allowedSingletons = ['lastSynced', 'cps_settings'];

  const isValidKey =
    Object.values(STORAGE_KEYS).includes(key as any) || 
    allowedDynamicPrefixes.some((prefix) => key.startsWith(prefix)) ||
    allowedSingletons.includes(key);

  if (!isValidKey) {
     console.warn(
      `Attempted to remove unrecognized storage key: "${key}".`
    );
  }

  if (typeof localStorage === 'undefined') {
    console.warn('localStorage is not available. Cannot remove item.');
    return;
  }
  try {
    localStorage.removeItem(key);
    window.dispatchEvent(
      new CustomEvent('storageUpdated', { detail: { key, value: null } })
    );
  } catch (e) {
    console.error(`Error removing localStorage item "${key}":`, e);
  }
};

// --- NEW: Session Status Helpers ---

export const getSessionStatusKey = (consoleId: number, date: string) => 
  `session_status_${consoleId}_${date}`;

export const getSessionStatus = (consoleId: number, date: string): SessionStatus => {
  const key = getSessionStatusKey(consoleId, date);
  // Legacy Fallback: Check attendanceFinalized if no session status exists
  const status = getStorageItem<SessionStatus | null>(key, null);
  
  if (status) return status;

  // Fallback logic for migration
  const legacyFinalized = getStorageItem(`attendanceFinalized_${consoleId}_${date}`, 'false') === 'true';
  return legacyFinalized ? 'IN' : 'PRE';
};

export const setSessionStatus = (consoleId: number, date: string, status: SessionStatus) => {
  const key = getSessionStatusKey(consoleId, date);
  setStorageItem(key, status);
  
  // Keep legacy key in sync for now (optional, but safer for mixed versions)
  if (status !== 'PRE') {
    setStorageItem(`attendanceFinalized_${consoleId}_${date}`, 'true');
  }
};

export { getSeasonConfigById };