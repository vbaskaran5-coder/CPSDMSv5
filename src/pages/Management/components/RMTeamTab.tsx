// src/pages/Management/components/RMTeamTab.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { ChevronDown, ChevronUp, Phone, Check, Lock } from 'lucide-react';
import ContractorJobs from './ContractorJobs';
import {
  getStorageItem,
  STORAGE_KEYS,
  getSeasonConfigById, 
} from '../../../lib/localStorage';
import {
  ConsoleProfile,
  Cart,
  MasterBooking,
  Worker,
} from '../../../types';
import { defaultPayoutLogicSettings } from '../../../lib/hardcodedData';
import { TabStats } from '../RMLogbook';
import { workerService } from '../../../lib/workerService';
import { bookingService } from '../../../lib/bookingService';
import { calculateWorkerPayout } from '../../../lib/payoutService';
import { format, isSameDay } from 'date-fns';
import { getCurrentDate } from '../../../lib/date';

interface TeamMember {
  id: string;
  firstName: string;
  lastName: string;
  number: string;
  phone: string;
  steps: number;
  averagePrice: number;
  grossAeration: number; // Gross Aeration Sales
  grossUpsell: number;   // Gross Upsell Prepay
  equivalent: number;
  assignedRoutes: string[];
  cartId?: number | null;
  displayBookings: MasterBooking[]; // All bookings to show in list (Pending + Completed)
  statsBookings: MasterBooking[];   // Only completed bookings for math
  upsellCount: number;   // Count of Upgrades + Addons (No SP/RJ)
  isPayoutFinalized: boolean; // Visual indicator
}

interface TeamCart {
  id: number;
  members: TeamMember[];
  steps: number;
  averagePrice: number;
  grossAeration: number;
  grossUpsell: number;
  equivalent: number;
  assignedRoutes: string[];
  upsellCount: number;
}

interface RMTeamTabProps {
  managerName: string;
  consoleProfileId: number;
  onStatsUpdate: (stats: TabStats) => void;
  selectedDate?: Date; // Optional date, defaults to Today if missing
}

const RMTeamTab: React.FC<RMTeamTabProps> = ({ managerName, consoleProfileId, onStatsUpdate, selectedDate }) => {
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [teamCarts, setTeamCarts] = useState<TeamCart[]>([]);
  const [isTeamSeason, setIsTeamSeason] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedItem, setExpandedItem] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Use provided date or fallback to today
  const targetDate = selectedDate || getCurrentDate();
  const dateKey = format(targetDate, 'yyyy-MM-dd');
  const isTodayView = isSameDay(targetDate, getCurrentDate());

  const loadTeamData = useCallback(() => {
    try {
      setLoading(true);
      setError(null);

      // 1. Get Console Profile
      const consoleProfiles = getStorageItem<ConsoleProfile[]>(
        STORAGE_KEYS.CONSOLE_PROFILES,
        []
      );
      const consoleProfile = consoleProfiles.find(p => p.id === consoleProfileId);
      
      if (!consoleProfile) {
        throw new Error('Console Profile not found.');
      }

      // 2. Find Active Season Config
      const activeSeasonId = consoleProfile.activeSeasonHardcodedId;
      const hcSeason = getSeasonConfigById(activeSeasonId);
      
      if (!hcSeason || !hcSeason.storageKey) {
        throw new Error('Active season configuration not found.');
      }

      const configuredSeason = consoleProfile.seasons.find(
        (cs) => cs.hardcodedId === activeSeasonId
      );
      let payoutLogic = configuredSeason?.payoutLogic || defaultPayoutLogicSettings;
      
      // Merge logic if needed (e.g. from hardcoded overrides)
      if (hcSeason.defaultPayoutLogic) {
          payoutLogic = {
              ...payoutLogic,
              upgradeSplitStrategy: hcSeason.defaultPayoutLogic.upgradeSplitStrategy || payoutLogic.upgradeSplitStrategy,
              fixedValueRules: {
                  ...payoutLogic.fixedValueRules,
                  ...(hcSeason.defaultPayoutLogic.fixedValueRules || {})
              }
          };
      }
      
      const upsells = configuredSeason?.upsells && configuredSeason.upsells.length > 0
          ? configuredSeason.upsells
          : hcSeason.defaultUpsellConfig || [];

      const isTeam = hcSeason.type === 'Team';
      setIsTeamSeason(isTeam);

      // 3. Load Data
      const allBookings = bookingService.getBookingsForConsole(consoleProfileId, activeSeasonId);
      const allWorkers = workerService.getAllWorkers(); 
      
      // Load assignments based on Date (History vs Live)
      let contractorAssignments: Record<string, string> = {};
      if (isTodayView) {
          contractorAssignments = getStorageItem<Record<string, string>>(STORAGE_KEYS.CONTRACTOR_ROUTE_ASSIGNMENTS, {});
      } else {
          // Attempt to load historical assignments snapshot
          contractorAssignments = getStorageItem<Record<string, string>>(`routeAssignments_${dateKey}`, {});
      }

      // Helper to process a worker
      const processWorker = (worker: Worker): TeamMember => {
            // A. Identify Relevant Bookings (Source of Truth for "What do I have?")
            // We include bookings explicitly assigned to ID, OR bookings on a route assigned to ID
            const workerBookings = allBookings.filter(b => 
               b['Contractor Number'] === worker.contractorId || 
               (b['Route Number'] && contractorAssignments[b['Route Number']] === worker.contractorId)
            );

            // B. Identify Assigned Routes (Hybrid: Storage + "Read the Room")
            const assignedRoutesSet = new Set<string>();
            
            // 1. From Storage
            Object.entries(contractorAssignments).forEach(([route, id]) => {
                 if (id === worker.contractorId) assignedRoutesSet.add(route);
            });
            
            // 2. From Bookings (The "Read the Room" fix)
            // If they have bookings for 'Route 101', they effectively have that route
            workerBookings.forEach(b => {
                if (b['Route Number']) assignedRoutesSet.add(b['Route Number']);
            });

            const assignedRoutes = Array.from(assignedRoutesSet).sort();

            // C. Filter for Stats (Completed) vs Display (All)
            // For Display: If Today, show everything (Pending + Completed). If History, show what matched the date query.
            let displayBookings = [];
            let statsBookings = [];

            if (isTodayView) {
                // Today: Show all assigned work
                displayBookings = workerBookings;
                
                // Stats: Only completed today
                statsBookings = workerBookings.filter(b => 
                    b['Completed'] === 'x' && 
                    b['Date Completed'] &&
                    b['Date Completed'].startsWith(dateKey)
                );
            } else {
                // History: Show only what was completed on that day
                // (Pending jobs from the past are irrelevant or moved)
                const completedOnDate = workerBookings.filter(b => 
                    b['Completed'] === 'x' && 
                    b['Date Completed'] &&
                    b['Date Completed'].startsWith(dateKey)
                );
                displayBookings = completedOnDate;
                statsBookings = completedOnDate;
            }

            // D. Calculate Stats
            let steps = 0;
            let equivalent = 0;
            let grossAeration = 0;
            let grossUpsell = 0;
            let upsellCount = 0;
            let isFinalized = false;

            // 1. Run Live Calculation (Needed for breakdown stats)
            const calcResult = calculateWorkerPayout(
                worker,
                statsBookings, 
                payoutLogic,
                hcSeason,
                [], [], false, 100, 100, upsells
            );

            // Basic Stats from Calc
            steps = calcResult.jobCount;
            upsellCount = calcResult.upgradeCount + calcResult.addonCount; 
            grossUpsell = calcResult.math.grossPrepay;

            // 2. Check Payout History (The "Frozen" Truth for Financials)
            const historyRecord = worker.payoutHistory?.find(h => h.date === dateKey);

            if (historyRecord) {
                // If finalized, use the stored financials
                equivalent = historyRecord.equivalent;
                grossAeration = historyRecord.grossSales; 
                isFinalized = true;
            } else {
                // If pending, use the live calculation
                equivalent = calcResult.productionEq;
                grossAeration = calcResult.grossSales; 
            }

            return {
              id: worker.contractorId,
              firstName: worker.firstName,
              lastName: worker.lastName,
              number: worker.contractorId,
              phone: worker.cellPhone || worker.homePhone || 'No phone',
              steps,
              averagePrice: steps > 0 ? grossAeration / steps : 0,
              grossAeration,
              grossUpsell,
              equivalent,
              assignedRoutes,
              cartId: worker.cartId,
              displayBookings, // FIX: Used for list
              statsBookings,   // FIX: Used for math
              upsellCount,
              isPayoutFinalized: isFinalized
            };
      };

      // Stats Accumulators
      let totalCompleted = 0;
      let totalUpsells = 0;
      let totalEquiv = 0;
      let workerCount = 0;

      if (isTeam) {
        // For Teams, we group by Cart
        let cartsToUse: Cart[] = [];
        if (isTodayView) {
            cartsToUse = getStorageItem<Cart[]>(STORAGE_KEYS.CONSOLE_CARTS, []);
        } else {
            cartsToUse = getStorageItem<Cart[]>(`consoleCarts_${dateKey}`, []);
            if (cartsToUse.length === 0) {
                 cartsToUse = getStorageItem<Cart[]>(STORAGE_KEYS.CONSOLE_CARTS, []);
            }
        }

        const assignedCarts = cartsToUse.filter(
          (c) => c.routeManager?.name.toLowerCase() === managerName.toLowerCase()
        );

        const cartsData: TeamCart[] = assignedCarts.map((cart) => {
          const membersInCart = allWorkers.filter((w) => w.cartId === cart.id);
          const memberDetails = membersInCart.map(processWorker);

          // Update Aggregate Stats
          memberDetails.forEach(m => {
              totalCompleted += m.steps;
              totalUpsells += m.upsellCount;
              totalEquiv += m.equivalent;
              workerCount++;
          });

          // Cart Aggregates
          const cartSteps = memberDetails.reduce((sum, m) => sum + m.steps, 0);
          const cartGrossAeration = memberDetails.reduce((sum, m) => sum + m.grossAeration, 0);

          return {
            id: cart.id,
            members: memberDetails,
            steps: cartSteps,
            grossAeration: cartGrossAeration,
            averagePrice: cartSteps > 0 ? cartGrossAeration / cartSteps : 0,
            grossUpsell: memberDetails.reduce((sum, m) => sum + m.grossUpsell, 0),
            equivalent: memberDetails.reduce((sum, m) => sum + m.equivalent, 0),
            assignedRoutes: [...new Set(memberDetails.flatMap((m) => m.assignedRoutes))],
            upsellCount: memberDetails.reduce((sum, m) => sum + m.upsellCount, 0)
          };
        });

        setTeamCarts(cartsData.sort((a, b) => a.id - b.id));
        setTeamMembers([]);
      } else {
        // Individual Logic
        const members = allWorkers
          .filter(
            (w) => w.routeManager?.name.toLowerCase() === managerName.toLowerCase()
          )
          .map(processWorker);
          
        members.forEach(m => {
              totalCompleted += m.steps;
              totalUpsells += m.upsellCount;
              totalEquiv += m.equivalent;
              workerCount++;
        });

        setTeamMembers(members);
        setTeamCarts([]);
      }
      
      onStatsUpdate({
          totalCompleted,
          totalUpsells,
          avgEquiv: workerCount > 0 ? totalEquiv / workerCount : 0
      });

    } catch (err) {
      console.error('Error loading RM Team data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load team data');
    } finally {
      setLoading(false);
    }
  }, [managerName, consoleProfileId, onStatsUpdate, dateKey, isTodayView]);

  useEffect(() => {
    loadTeamData();
    const handleUpdate = (event: any) => {
      if (event.detail?.key) loadTeamData();
    };
    window.addEventListener('storageUpdated', handleUpdate);
    return () => window.removeEventListener('storageUpdated', handleUpdate);
  }, [loadTeamData]);

  const toggleItem = (itemId: string) => {
    setExpandedItem(expandedItem === itemId ? null : itemId);
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (loading) return <div className="text-center text-cps-blue animate-pulse mt-8">Loading Team...</div>;
  if (error) return <div className="text-red-400 text-center mt-8">{error}</div>;

  return (
    <div className="space-y-3 animate-fade-in max-w-4xl mx-auto">
      {(isTeamSeason ? teamCarts.length > 0 : teamMembers.length > 0) ? (
        isTeamSeason ? (
          teamCarts.map((cart) => (
            <div key={cart.id} className="bg-gray-800 rounded-lg p-3 border border-gray-700">
              <button onClick={() => toggleItem(`cart-${cart.id}`)} className="w-full text-left">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex-1">
                    <h3 className="text-sm font-medium text-white">Cart #{cart.id}</h3>
                    <p className="text-xs text-gray-400 truncate">
                      {cart.members.map((m) => `${m.firstName}`).join(', ')}
                    </p>
                  </div>
                  <div className="flex-1 text-right">
                     {expandedItem === `cart-${cart.id}` ? <ChevronUp size={16} className="text-gray-400 ml-auto" /> : <ChevronDown size={16} className="text-gray-400 ml-auto" />}
                  </div>
                </div>
                {/* Cart Stats Row */}
                <div className="grid grid-cols-5 gap-2 text-center bg-gray-900/40 p-2 rounded text-xs">
                     <div><div className="text-gray-400">Steps</div><div className="text-white font-medium">{cart.steps}</div></div>
                     <div><div className="text-gray-400">Gross</div><div className="text-green-400 font-medium">${cart.grossAeration.toFixed(0)}</div></div>
                     <div><div className="text-gray-400">Avg</div><div className="text-white font-medium">${cart.averagePrice.toFixed(2)}</div></div>
                     <div><div className="text-gray-400">Upsell</div><div className="text-yellow-400 font-medium">${cart.grossUpsell.toFixed(0)} ({cart.upsellCount})</div></div>
                     <div><div className="text-gray-400">EQ</div><div className="text-blue-300 font-medium">{cart.equivalent.toFixed(2)}</div></div>
                </div>
              </button>
              {expandedItem === `cart-${cart.id}` && (
                <div className="mt-3 pl-2 border-l border-gray-700 space-y-3">
                  {cart.members.map((member) => (
                    <div key={member.id} className="bg-gray-900/30 p-2 rounded">
                        <div className="flex justify-between items-center mb-2">
                            <div className="flex items-center gap-2">
                                <span className="text-sm font-bold text-white">{member.firstName}</span>
                                {member.isPayoutFinalized && <Lock size={12} className="text-green-500" title="Payout Finalized"/>}
                                {member.assignedRoutes.length > 0 && (
                                    <div className="flex flex-wrap gap-1">
                                      {member.assignedRoutes.map(r => (
                                        <span key={r} className="text-[10px] bg-cps-blue text-white px-1.5 py-0.5 rounded">{r}</span>
                                      ))}
                                    </div>
                                )}
                            </div>
                            <button 
                                onClick={(e) => { e.stopPropagation(); handleCopy(member.phone, member.id); }}
                                className="flex items-center gap-1 text-blue-400 bg-blue-900/20 px-2 py-0.5 rounded text-[10px]"
                            >
                                <Phone size={10} />
                                {member.phone}
                                {copiedId === member.id && <Check size={10} className="text-green-400" />}
                            </button>
                        </div>
                        {/* Member Stats Row */}
                        <div className="grid grid-cols-5 gap-2 text-center text-[10px] mb-2">
                            <div><div className="text-gray-500">Steps</div><div className="text-gray-200">{member.steps}</div></div>
                            <div><div className="text-gray-500">Gross</div><div className="text-green-500/80">${member.grossAeration.toFixed(0)}</div></div>
                            <div><div className="text-gray-500">Avg</div><div className="text-gray-200">${member.averagePrice.toFixed(2)}</div></div>
                            <div><div className="text-gray-500">Upsell</div><div className="text-yellow-500/80">${member.grossUpsell.toFixed(0)} ({member.upsellCount})</div></div>
                            <div><div className="text-gray-500">EQ</div><div className="text-blue-300/80">{member.equivalent.toFixed(2)}</div></div>
                        </div>
                        <ContractorJobs bookings={member.displayBookings} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        ) : (
          teamMembers.map((member) => (
            <div key={member.id} className="bg-gray-800 rounded-lg p-3 border border-gray-700">
              <button onClick={() => toggleItem(member.id)} className="w-full text-left">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                     <h3 className="text-sm font-medium text-white">{member.firstName} {member.lastName}</h3>
                     {member.isPayoutFinalized && <Lock size={12} className="text-green-500" title="Payout Finalized"/>}
                     
                     {/* Phone Button (Collapsed View) */}
                     <div 
                        onClick={(e) => { e.stopPropagation(); handleCopy(member.phone, member.id); }}
                        className="flex items-center gap-1 text-blue-400 bg-blue-900/20 px-2 py-0.5 rounded text-[10px] border border-blue-800/30 hover:bg-blue-900/40"
                    >
                        <Phone size={10} />
                        {member.phone}
                        {copiedId === member.id && <Check size={10} className="text-green-400" />}
                    </div>

                     {/* Routes (Collapsed View) */}
                     {member.assignedRoutes.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {member.assignedRoutes.map(r => (
                            <span key={r} className="text-[10px] bg-cps-blue text-white px-1.5 py-0.5 rounded">{r}</span>
                          ))}
                        </div>
                    )}
                  </div>
                  {expandedItem === member.id ? <ChevronUp size={16} className="text-gray-400" /> : <ChevronDown size={16} className="text-gray-400" />}
                </div>
                
                {/* Individual Stats Row */}
                <div className="grid grid-cols-5 gap-2 text-center bg-gray-900/40 p-2 rounded text-xs">
                     <div><div className="text-gray-400">Steps</div><div className="text-white font-medium">{member.steps}</div></div>
                     <div><div className="text-gray-400">Gross</div><div className="text-green-400 font-medium">${member.grossAeration.toFixed(0)}</div></div>
                     <div><div className="text-gray-400">Avg</div><div className="text-white font-medium">${member.averagePrice.toFixed(2)}</div></div>
                     <div><div className="text-gray-400">Upsell</div><div className="text-yellow-400 font-medium">${member.grossUpsell.toFixed(0)} ({member.upsellCount})</div></div>
                     <div><div className="text-gray-400">EQ</div><div className="text-blue-300 font-medium">{member.equivalent.toFixed(2)}</div></div>
                </div>
              </button>
              {expandedItem === member.id && (
                <div className="mt-3">
                   {/* Pass ALL display bookings (Pending + Completed) */}
                   <ContractorJobs bookings={member.displayBookings} />
                </div>
              )}
            </div>
          ))
        )
      ) : (
        <div className="text-center text-gray-500 py-12 bg-gray-800/50 rounded-lg">
          {isTodayView ? "No team members assigned today." : `No history found for ${format(targetDate, 'MMM do')}.`}
        </div>
      )}
    </div>
  );
};

export default RMTeamTab;