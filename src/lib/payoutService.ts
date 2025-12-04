// src/lib/payoutService.ts
import { 
  Worker, 
  MasterBooking, 
  PayoutLogicSettings, 
  HardcodedSeason, 
  Deduction, 
  Bonus,
  ConfiguredUpsell
} from '../types';
import { ALL_UPSELLS } from './hardcodedData';

// --- Payout Result Interface ---
export interface PayoutResult {
  grossSales: number; 
  netSales: number; 
  jobCount: number; 
  productionEq: number;         
  payableNetPrepay: number;     
  prebookCount: number;         
  
  // Detailed Breakdown
  baseCommission: number;       
  commissionablePay: number; 
  flatPay: number;           
  effectiveRate: number;     

  prepayCommission: number;     
  prebookCommission: number;    
  totalDeductions: number;
  totalBonuses: number;
  machineRentalCost: number;
  finalPayout: number;

  // Stats
  officeFlatCount: number;
  upgradeCount: number;
  addonCount: number;

  // Value Buckets
  math: {
      aerationBilled_OfficePP: number;
      aerationPaidToday: number;
      upgradeProduction: number;
      officeFlatNet: number;
      grossPrepay: number;
      taxRate: number;
  };

  breakdown: {
      production: Record<string, number>; 
      upsell: Record<string, number>;
  };
}

// --- Shortage/Surplus Distribution Helper ---
export interface DistributedShortage {
    adjustedProduction: number;
    adjustedUpsell: number;
    shortageAmount: number;
}

export const calculateShortageDistribution = (
    expectedProduction: number, 
    expectedUpsell: number, 
    actualReceived: number
): DistributedShortage => {
    const totalExpected = expectedProduction + expectedUpsell;
    const difference = actualReceived - totalExpected; // Negative = Shortage, Positive = Surplus

    // Requirement: Shortage/Surplus is taken/added to Aeration/Production bucket.
    // Upsell bucket remains untouched unless the shortage is so massive it consumes all production (edge case).
    
    let adjustedProduction = expectedProduction + difference;
    let adjustedUpsell = expectedUpsell;

    // Edge case: If production becomes negative due to massive shortage, 
    // strictly speaking, we shouldn't dip into Upsell based on "protect upsell" rule,
    // but mathematically the money simply isn't there. 
    // For now, we allow production to go negative to reflect the debt, protecting the upsell commission calc.
    
    return {
        adjustedProduction,
        adjustedUpsell,
        shortageAmount: difference
    };
};

const parsePrice = (priceStr?: string): number => {
  if (!priceStr) return 0;
  const numeric = priceStr.replace(/[^0-9.-]/g, '');
  return parseFloat(numeric) || 0;
};

export const calculateRaise = (worker: Worker, seasonId: string, settings: PayoutLogicSettings): number => {
  let raise = 0;
  if (settings.applySilverRaises) {
    let silvers = 0;
    if (seasonId.includes('aeration')) silvers = parseInt(worker.aerationSilversPreviousYears || '0');
    else if (seasonId.includes('rejuv')) silvers = parseInt(worker.rejuvSilversPreviousYears || '0');
    else if (seasonId.includes('sealing')) silvers = parseInt(worker.sealingSilversPreviousYears || '0');
    else if (seasonId.includes('cleaning')) silvers = parseInt(worker.cleaningSilversPreviousYears || '0');

    if (silvers >= 8) raise += 1.0;
    else if (silvers >= 6) raise += 0.75;
    else if (silvers >= 4) raise += 0.5;
    else if (silvers >= 2) raise += 0.25;
  }

  if (settings.applyAlumniRaises) {
    const days = parseInt(worker.daysWorkedPreviousYears || '0') + (worker.daysWorked || 0);
    if (days >= 200) raise += 0.5;
    else if (days >= 50) raise += 0.25;
  }
  return raise;
};

export const calculateWorkerPayout = (
  worker: Worker,
  bookings: MasterBooking[], 
  settings: PayoutLogicSettings,
  season: HardcodedSeason,
  deductions: Deduction[] = [],
  bonuses: Bonus[] = [],
  machineRental: boolean = false,
  eqSplit: number = 100,     
  upsellSplit: number = 100, 
  upsellConfig: ConfiguredUpsell[] = [],
  overrideProductionGross?: number // NEW: Allows passing shortage-adjusted production gross
): PayoutResult => {

  const isWestSplit = settings.upgradeSplitStrategy === 'WestSplit';
  const fixedRules = settings.fixedValueRules || {}; 
  const taxRate = settings.taxRate || 0;
  const taxDivisor = 1 + (taxRate / 100);

  // Accumulators
  let aerBilled_OfficePP = 0;
  let aerPaidToday = 0;
  let upgradeProdGross = 0; 
  let officeFlatNet = 0;    
  let grossPrepayTotal = 0; 

  let grossSales = 0;
  let stepCount = 0;

  // Counts
  let officeFlatCount = 0;
  let upgradeCount = 0;
  let addonCount = 0;

  // Breakdown Buckets
  const breakdown = {
      production: { cash: 0, cheque: 0, billed: 0, prepaid: 0, transfer: 0, credit: 0, upgrade: 0, other: 0 },
      upsell: { cash: 0, cheque: 0, billed: 0, prepaid: 0, transfer: 0, credit: 0, upgrade: 0, other: 0 }
  };

  bookings.forEach(booking => {
      const priceStr = booking.Price || '0';
      const price = parsePrice(priceStr);
      const isPrepaid = booking.Prepaid === 'x';
      const m = (booking['Payment Method'] || '').toLowerCase();
      const isBilled = m.includes('billed') || m.includes('invoice') || m.includes('ios');
      
      // Determine Bucket Key
      let bucketKey = 'other';
      if (m.includes('cash')) bucketKey = 'cash';
      else if (m.includes('cheque') || m.includes('check')) bucketKey = 'cheque';
      else if (m.includes('transfer')) bucketKey = 'transfer';
      else if (m.includes('credit')) bucketKey = 'credit';
      else if (isBilled) bucketKey = 'billed';
      else if (isPrepaid) bucketKey = 'prepaid';

      // --- NEW STATS LOGIC ---
      // Check if it's an Office SP or RJ
      const packageType = (booking.packageType || '').toUpperCase();
      const isOfficePackage = packageType === 'SP' || packageType === 'RJ';
      
      const upsellInfo = ALL_UPSELLS.find(u => u.id === booking.upsellMenuId);
      
      // It is only an upgrade/addon if it has an ID AND it is NOT an office package
      const isUpgrade = !isOfficePackage && (upsellInfo?.isUpgrade || false);
      const isAddOn = !isOfficePackage && (!!booking.upsellMenuId && !isUpgrade); 
      
      // 1. Prefix Detection (Office Flats)
      const priceCode = priceStr.toUpperCase();
      const contractTitle = (booking.contractTitle || '').toUpperCase();
      const serviceNames = (booking.services || []).map(s => s.name.toUpperCase()).join(' ');
      const rawService = (booking.Service || booking.Item || booking.Product || '').toUpperCase();

      const matchedPrefix = Object.keys(fixedRules).find(prefix => {
          const p = prefix.toUpperCase().trim();
          return priceCode.includes(p) || 
                 contractTitle.includes(p) || 
                 serviceNames.includes(p) || 
                 rawService.includes(p);
      });

      // Stats Counting
      if (isUpgrade) upgradeCount++;
      if (isAddOn) addonCount++;
      if (matchedPrefix) officeFlatCount++;
      
      // Gross Calculation
      let effectiveGross = price;
      if (matchedPrefix) {
           effectiveGross = fixedRules[matchedPrefix];
      }
      grossSales += effectiveGross;

      // 2. Step Counting (Exclude add-ons from step count)
      if (!isAddOn) stepCount++;

      // --- SPLIT & BUCKET LOGIC ---
      if (matchedPrefix) {
          // == OFFICE FLAT ==
          const fixedValue = fixedRules[matchedPrefix];
          officeFlatNet += fixedValue;
          
          breakdown.production['prepaid'] += fixedValue; 

          const remainder = price - fixedValue;
          if (remainder > 0 && booking.upsellMenuId) {
             breakdown.upsell[bucketKey] += remainder;
          }
      } 
      else if (isAddOn) {
          // == ADD-ON ==
          grossPrepayTotal += price;
          breakdown.upsell[bucketKey] += price; 
      }
      else if (isUpgrade && isWestSplit) {
          // == UPGRADE (Manual West Split) ==
          const prodPortion = price * 0.20;
          const prepayPortion = price * 0.80;
          
          upgradeProdGross += prodPortion;
          grossPrepayTotal += prepayPortion;
          
          breakdown.production['upgrade'] += prodPortion; 
          breakdown.upsell[bucketKey] += prepayPortion;
      }
      else {
          // == STANDARD / UPGRADE (Standard Split) ==
          // If it's a standard upgrade (not West Split), it often counts as full production 
          // OR it might have a configured split. For now, assuming standard flow if not WestSplit.
          if (isBilled || isPrepaid) aerBilled_OfficePP += price;
          else aerPaidToday += price;
          
          const val = (isBilled || isPrepaid) ? (price / 2) : price;
          breakdown.production[bucketKey] += val;
      }
  });

  // --- FINAL CALCULATIONS ---
  
  // 1. EQ
  // If overrideProductionGross is provided (from Shortage Logic), use it.
  // Otherwise, calculate standard gross.
  let productionGrossForEq = 0;

  if (overrideProductionGross !== undefined) {
      // If override provided, we assume it REPLACES the raw production sum
      // We must still add Office Flats and Upgrades if they aren't part of the cash shortage adjustment?
      // Actually, the override comes from PayoutContractor which adjusts the TOTAL production bucket.
      productionGrossForEq = overrideProductionGross;
  } else {
      // Standard Calculation
      productionGrossForEq = (aerBilled_OfficePP / 2) + aerPaidToday + upgradeProdGross;
  }

  const netProductionSales = (productionGrossForEq / taxDivisor) + officeFlatNet;
  const totalEQ = netProductionSales > 0 ? netProductionSales / 25 : 0;
  const myEq = totalEQ * (eqSplit / 100);

  // Rate
  const baseRate = (season.type === 'Individual' 
      ? settings.baseCommissionRate 
      : (eqSplit === 100 ? settings.soloBaseCommissionRate : settings.teamBaseCommissionRate)) || 0;
  const raise = calculateRaise(worker, season.id, settings);
  const finalRate = baseRate + raise;
  
  // 2. Commissions
  const commissionPay = (myEq) * finalRate;
  const myFlatPay = 0; 
  const baseCommission = commissionPay + myFlatPay;

  // Prepay Commission (Upsell) - This bucket is PROTECTED from production shortages
  const netPrepay = grossPrepayTotal / taxDivisor;
  const myNetPrepay = netPrepay * (upsellSplit / 100);
  const prepayCommission = myNetPrepay * 0.10; 

  const prebookCommission = 0; 

  // Adjustments
  const sumDeductions = deductions.reduce((sum, d) => sum + d.amount, 0);
  const sumBonuses = bonuses.reduce((sum, b) => sum + b.amount, 0);
  const rentalCost = machineRental ? 10 : 0;

  const finalPayout = baseCommission + prepayCommission + prebookCommission + sumBonuses - sumDeductions - rentalCost;

  return {
      grossSales,
      netSales: netProductionSales,
      jobCount: stepCount,
      productionEq: myEq,
      payableNetPrepay: myNetPrepay,
      prebookCount: 0,
      
      baseCommission, 
      prepayCommission,
      prebookCommission,
      
      totalDeductions: sumDeductions,
      totalBonuses: sumBonuses,
      machineRentalCost: rentalCost,
      
      finalPayout,

      math: {
          aerationBilled_OfficePP: aerBilled_OfficePP,
          aerationPaidToday: aerPaidToday,
          upgradeProduction: upgradeProdGross,
          officeFlatNet: officeFlatNet,
          grossPrepay: grossPrepayTotal,
          taxRate: settings.taxRate || 0
      },

      commissionablePay: 0, 
      flatPay: 0,           
      effectiveRate: finalRate,         

      officeFlatCount,
      upgradeCount,
      addonCount,
      breakdown
  };
};