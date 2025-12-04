// src/lib/contractUtils.ts
import { MasterBooking } from '../types';
import { getStorageItem, setStorageItem, STORAGE_KEYS } from './localStorage';
import { createSmartBooking, getStorageKeyForSeason, updateBooking } from './bookingStoreHelpers';
import { CONTRACT_RECIPES } from './contractConfig';

interface ContractSaleParams {
  recipeId: string;
  workerId: string;
  customerData: {
    firstName: string;
    lastName: string;
    address: string;
    phone: string;
    email: string;
    routeNumber: string;
    notes: string;
    propertyType: string; // *** NEW: Passed from Modal ***
  };
  paymentInfo: {
    amount: number;
    method: string;
  };
  answers: Record<string, string>;
  existingBookingId?: string;
  activeSeasonHardcodedId: string;
}

export const processContractSale = (params: ContractSaleParams): void => {
  const { recipeId, workerId, customerData, paymentInfo, answers, existingBookingId, activeSeasonHardcodedId } = params;
  
  const recipe = CONTRACT_RECIPES[recipeId];
  if (!recipe) throw new Error("Invalid contract recipe.");

  // 1. Prepare Base Data
  // If upgrading, we modify the EXISTING booking. If new, we create a base.
  let baseBooking: MasterBooking;
  
  if (existingBookingId) {
      // UPGRADE SCENARIO
      const storageKey = getStorageKeyForSeason(activeSeasonHardcodedId);
      const allBookings = getStorageItem<MasterBooking[]>(storageKey, []);
      const existing = allBookings.find(b => b['Booking ID'] === existingBookingId);
      
      if (!existing) throw new Error("Original booking not found for upgrade.");
      
      // Clone and update the existing booking with new contract details
      baseBooking = {
          ...existing,
          'First Name': customerData.firstName,
          'Last Name': customerData.lastName,
          'Home Phone': customerData.phone,
          'Email Address': customerData.email,
          'Log Sheet Notes': `${customerData.notes} ${existing['Log Sheet Notes'] || ''}`.trim(),
          'FO/BO/FP': customerData.propertyType, // Update Prop Type
          'Payment Method': paymentInfo.method,
          'Is Paid': paymentInfo.method !== 'Billed',
          'Completed': 'x', // Mark done as part of sale
          'Date Completed': new Date().toISOString(),
          'Contractor Number': workerId,
          
          // *** CRITICAL: Update Price to Package Code (e.g. SP200.00) ***
          // This triggers the Orange/Package logic in the Dashboard
          'Price': `${recipe.priceCode}${paymentInfo.amount.toFixed(2)}`, 
          
          // Contract Flags
          isContract: true,
          contractTitle: recipe.name,
          upsellMenuId: recipe.upsellMenuId
      };
      
      // Save the update to the CURRENT season DB
      updateBooking(activeSeasonHardcodedId, existingBookingId, baseBooking);
      
  } else {
      // NEW CLIENT SCENARIO
      baseBooking = {
          'Booking ID': `${customerData.routeNumber}-NEW-${Date.now()}`,
          'First Name': customerData.firstName,
          'Last Name': customerData.lastName,
          'Full Address': customerData.address,
          'Home Phone': customerData.phone,
          'Email Address': customerData.email,
          'Route Number': customerData.routeNumber,
          'Log Sheet Notes': customerData.notes, // Should contain [LG] [SS] etc if added
          'FO/BO/FP': customerData.propertyType,
          
          'Price': `${recipe.priceCode}${paymentInfo.amount.toFixed(2)}`,
          'Payment Method': paymentInfo.method,
          'Is Paid': paymentInfo.method !== 'Billed',
          'Completed': 'x',
          'Date Completed': new Date().toISOString(),
          'Contractor Number': workerId,
          'Prepaid': '', // New sales are not "Prepaid" in the legacy sense
          
          isContract: true,
          contractTitle: recipe.name,
          upsellMenuId: recipe.upsellMenuId,
          isPrebooked: false
      };
      
      // Save to Current Season
      // We use createSmartBooking logic BUT we handle the specific "Current Season" save manually here
      // to ensure the ID matches what we want.
      // Actually, let's just save it directly to the active season.
      const storageKey = getStorageKeyForSeason(activeSeasonHardcodedId);
      const currentDB = getStorageItem<MasterBooking[]>(storageKey, []);
      currentDB.push(baseBooking);
      setStorageItem(storageKey, currentDB);
  }

  // 2. Generate FUTURE Bookings (The Recipe Actions)
  // Iterate through the actions defined in the recipe (e.g. Spring Rejuv, Fall Rejuv)
  // and create those records in their respective databases.
  
  recipe.actions.forEach((action) => {
      const targetKey = action.targetKey; // e.g. BOOKINGS_WEST_SPRING_REJUV
      const targetDB = getStorageItem<MasterBooking[]>(targetKey, []);
      
      const futureBooking: MasterBooking = {
          ...baseBooking,
          'Booking ID': `${baseBooking['Route Number']}-${recipe.priceCode}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
          'Completed': '', // Future jobs are pending
          'Date Completed': undefined,
          'Payment Method': 'Prepaid', // Usually packages are prepaid for future steps? Or Billed? 
                                     // If paid today, future steps are "Prepaid".
          'Status': 'pending',
          
          // Ensure Price tag is correct for that season (e.g. FSL... vs AFSL...)
          'Price': action.pricePrefix 
              ? `${action.pricePrefix}${paymentInfo.amount.toFixed(2)}` 
              : baseBooking.Price,
              
          // Ensure Markers are present (F, S, L)
          'Log Sheet Notes': action.noteMarkers 
              ? `[${action.noteMarkers.join(', ')}] ${baseBooking['Log Sheet Notes']}` 
              : baseBooking['Log Sheet Notes']
      };
      
      targetDB.push(futureBooking);
      setStorageItem(targetKey, targetDB);
  });
};