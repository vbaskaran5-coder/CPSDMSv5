// src/lib/bookingStoreHelpers.ts
import { MasterBooking } from '../types';
import { bookingService } from './bookingService';
import { getStorageItem, setStorageItem, STORAGE_KEYS } from './localStorage';
import { REGION_IMPORT_RULES } from './importConfig';

// --- WRAPPERS FOR BACKWARD COMPATIBILITY ---

export const getStorageKeyForSeason = (seasonId: string): string => {
    const service: any = bookingService; 
    return service.getStorageKeyForSeason(seasonId) || '';
};

export const getBookingsForConsoleSeason = (
  consoleProfileId: number,
  seasonHardcodedId: string | null
): MasterBooking[] => {
  return bookingService.getBookingsForConsole(consoleProfileId, seasonHardcodedId);
};

export const getBookingsForWorker = (workerId: string): MasterBooking[] => {
    return bookingService.getBookingsForWorker(workerId);
};

export const updateBooking = (
  seasonHardcodedId: string,
  bookingId: string,
  updates: Partial<MasterBooking>
): void => {
  bookingService.updateBooking(seasonHardcodedId, bookingId, updates);
};

export const addBooking = (
    seasonId: string,
    booking: Partial<MasterBooking>
): void => {
    bookingService.addBooking(seasonId, booking);
};

// --- RESTORED HELPER FOR HOMEPAGE LOGIN ---
export const findConsoleProfileIdForWorker = (workerId: string): number | undefined => {
    const workers = getStorageItem<any[]>(STORAGE_KEYS.CONSOLE_WORKERS, []);
    const worker = workers.find(w => w.contractorId === workerId);
    return worker?.assignedConsoleId;
};

// --- Create Smart Booking (Door Sale Logic) ---
export const createSmartBooking = (
  baseBooking: MasterBooking,
  region: string, 
  serviceCode: string 
): void => {
  
  const regionRules = REGION_IMPORT_RULES[region];
  if (!regionRules) {
      console.error(`No import rules found for region: ${region}`);
      return;
  }

  const rule = regionRules[serviceCode];
  if (!rule) {
      console.error(`No rule found for service code: ${serviceCode} in ${region}`);
      return; 
  }

  // Detect if this is a Manual Sale (Worker generated) vs Office Import
  // If upsellMenuId is present, it means the worker selected it in NewJob/AddContract
  const isManualSale = !!baseBooking.upsellMenuId;

  rule.actions.forEach((action, index) => {
      const uniqueSuffix = index === 0 ? '' : `-${index}`;
      const baseRoute = baseBooking['Route Number'] || 'NOROUTE';
      const newId = `${baseRoute}-${serviceCode}-${Date.now()}${uniqueSuffix}`;
      
      const newBooking: MasterBooking = { 
          ...baseBooking, 
          'Booking ID': newId,
          created_at: new Date().toISOString(),
          'Contractor Number': baseBooking['Contractor Number']
      };
      
      // LOGIC: Future jobs (Index > 0) are just labor/flat rate slots. 
      // They should NOT carry the Sales Commission tags.
      if (index > 0) {
          newBooking.Completed = '';
          newBooking['Date Completed'] = undefined;
          newBooking['Payment Method'] = ''; 
          newBooking.isPackage = false; 
          newBooking.isContract = false; // Future job is not a contract sale
          newBooking.upsellMenuId = undefined; // No commission on future labor
      } 
      
      // LOGIC: Price & Prefix Handling
      const priceStr = (newBooking.Price || '').replace(/[^0-9.]/g, ''); // Clean price
          
      // CRITICAL: "Flat Creator" Logic
      // 1. Today's Job (Index 0): If Manual, STRIP prefix so it pays Commission.
      // 2. Future Jobs (Index > 0): ALWAYS keep prefix so they pay Flat Rate later.
      if (isManualSale && index === 0) {
           newBooking.Price = priceStr;
      } else {
           // Default behavior for Imports OR Future Manual Jobs
           if (action.pricePrefix) {
               newBooking.Price = `${action.pricePrefix}${priceStr}`;
           } else {
               newBooking.Price = priceStr;
           }
      }

      // Flag detection for Package Types (Visuals)
      const pUpper = (newBooking.Price || '').toUpperCase();
      if (serviceCode === 'SP' || pUpper.startsWith('SP')) {
           newBooking.isPackage = true; 
           newBooking.packageType = 'SP'; 
      }
      else if (serviceCode === 'RJ' || pUpper.startsWith('RJ')) {
           newBooking.isPackage = true; 
           newBooking.packageType = 'RJ'; 
      }

      // Add Note Markers (like [F, S, L])
      if (action.noteMarkers && action.noteMarkers.length > 0) {
          const markerString = `[${action.noteMarkers.join(', ')}]`;
          newBooking['Log Sheet Notes'] = `${markerString} ${newBooking['Log Sheet Notes'] || ''}`.trim();
      }

      // Distribute to correct DB
      bookingService.addBooking(action.targetKey, newBooking);
  });
};