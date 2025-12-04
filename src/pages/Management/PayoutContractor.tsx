import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Save, Trash2, Plus, Loader, Info, AlertTriangle, X } from 'lucide-react';
import { format, isSameDay, parseISO } from 'date-fns';
import { getCurrentDate } from '../../lib/date';
import { bookingStore } from '../../stores/AdminBookingStore';
import { 
    MasterBooking, 
    PayoutRecord, 
    Worker, 
    Deduction, 
    Bonus, 
    PayoutLogicSettings, 
    HardcodedSeason, 
    ConfiguredUpsell,
    BaseService,
    BaseServiceOption,
    SoldService,
    ConsoleProfile
} from '../../types';
import { defaultPayoutLogicSettings, getRegionById } from '../../lib/hardcodedData';
import { getSeasonConfigById, STORAGE_KEYS, getStorageItem, setStorageItem } from '../../lib/localStorage';
import { calculateWorkerPayout, calculateShortageDistribution } from '../../lib/payoutService';

// Services
import { bookingService } from '../../lib/bookingService';
import { workerService } from '../../lib/workerService';
import { consoleService } from '../../lib/consoleService'; // Kept for types, logic replaced manually
import ServiceSelector from '../../components/ServiceSelector';

// --- INTERNAL MODAL COMPONENT ---
interface PayoutEditModalProps {
  booking: MasterBooking;
  season: HardcodedSeason;
  onSave: (id: string, updates: Partial<MasterBooking>) => void;
  onClose: () => void;
}

const PayoutEditModal: React.FC<PayoutEditModalProps> = ({ booking, season, onSave, onClose }) => {
    const [formData, setFormData] = useState({
        firstName: booking['First Name'] || '',
        lastName: booking['Last Name'] || '',
        address: booking['Full Address'] || '',
        price: booking.Price || '0.00',
        method: booking['Payment Method'] || '',
        prepaid: booking.Prepaid === 'x',
        notes: booking['Log Sheet Notes'] || '',
        foBoFp: booking['FO/BO/FP'] || 'FP'
    });
    
    const [selectedServices, setSelectedServices] = useState<SoldService[]>(booking.services || []);

    // Service Handlers
    const handleSingleSelect = (service: BaseService, option?: BaseServiceOption) => {
        const price = option?.defaultPrice ?? service.defaultPrice ?? 0;
        setSelectedServices([{
            hardcodedId: service.id,
            name: service.name,
            optionId: option?.id,
            optionName: option?.name,
            price: price,
        }]);
    };

    const handleMultiToggle = (service: BaseService, option?: BaseServiceOption) => {
        const idToCheck = option ? option.id : service.id;
        const exists = selectedServices.some(s => (s.optionId || s.hardcodedId) === idToCheck);
        if (exists) {
            setSelectedServices(prev => prev.filter(s => (s.optionId || s.hardcodedId) !== idToCheck));
        } else {
            const price = option?.defaultPrice ?? service.defaultPrice ?? 0;
            const newItem: SoldService = { hardcodedId: service.id, name: service.name, optionId: option?.id, optionName: option?.name, price };
            setSelectedServices(prev => [...prev, newItem]);
        }
    };

    const handleSave = () => {
        onSave(booking['Booking ID'], {
            'First Name': formData.firstName,
            'Last Name': formData.lastName,
            'Full Address': formData.address,
            'Price': formData.price,
            'Payment Method': formData.method,
            'Prepaid': formData.prepaid ? 'x' : '',
            'Log Sheet Notes': formData.notes,
            'FO/BO/FP': formData.foBoFp,
            services: selectedServices
        });
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
            <div className="bg-gray-800 border border-gray-700 rounded-lg shadow-2xl w-full max-w-2xl flex flex-col max-h-[90vh]">
                <div className="flex justify-between items-center p-4 border-b border-gray-700 bg-gray-900/50 rounded-t-lg">
                    <h2 className="text-lg font-bold text-white">Edit Job Details</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white"><X size={20}/></button>
                </div>
                <div className="p-6 overflow-y-auto custom-scrollbar space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div><label className="label">First Name</label><input type="text" value={formData.firstName} onChange={e=>setFormData({...formData, firstName: e.target.value})} className="input"/></div>
                        <div><label className="label">Last Name</label><input type="text" value={formData.lastName} onChange={e=>setFormData({...formData, lastName: e.target.value})} className="input"/></div>
                        <div className="md:col-span-2"><label className="label">Address</label><input type="text" value={formData.address} onChange={e=>setFormData({...formData, address: e.target.value})} className="input"/></div>
                    </div>
                    <div className="bg-gray-900/30 p-4 rounded-lg border border-gray-700/50 grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="md:col-span-1"><label className="label">Price ($)</label><input type="number" value={formData.price} onChange={e=>setFormData({...formData, price: e.target.value})} className="input font-mono text-green-400"/></div>
                        <div className="md:col-span-2"><label className="label">Payment Method</label><select value={formData.method} onChange={e=>setFormData({...formData, method: e.target.value})} className="input"><option value="Cash">Cash</option><option value="Cheque">Cheque</option><option value="E-Transfer">E-Transfer</option><option value="Credit Card">Credit Card</option><option value="Billed">Billed</option><option value="Prepaid">Prepaid (Legacy)</option></select></div>
                         <div className="md:col-span-1 flex items-end pb-2"><label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={formData.prepaid} onChange={e=>setFormData({...formData, prepaid: e.target.checked})} className="rounded bg-gray-700 border-gray-500 text-green-500"/><span className="text-sm text-gray-300">Prepaid?</span></label></div>
                    </div>
                    <div><label className="label mb-2">Services</label><ServiceSelector season={season} selectedServices={selectedServices} onToggle={handleMultiToggle} onSingleSelect={handleSingleSelect}/></div>
                    <div><label className="label">Notes</label><textarea value={formData.notes} onChange={e=>setFormData({...formData, notes: e.target.value})} className="input h-20 resize-none"/></div>
                </div>
                <div className="p-4 border-t border-gray-700 bg-gray-900/50 rounded-b-lg flex justify-end gap-3">
                    <button onClick={onClose} className="px-4 py-2 text-gray-400 hover:text-white">Cancel</button>
                    <button onClick={handleSave} className="px-6 py-2 bg-green-600 hover:bg-green-500 text-white rounded font-bold flex items-center gap-2"><Save size={16}/> Save Changes</button>
                </div>
            </div>
        </div>
    );
};

// --- MAIN COMPONENT ---

const PayoutContractor: React.FC = () => {
  const { consoleProfileId, contractorId, cartId } = useParams<{ consoleProfileId: string; contractorId?: string; cartId?: string; }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  
  // Date Logic: Check URL first, then fallback to today
  const queryDate = searchParams.get('date');
  const payoutDate = queryDate || format(getCurrentDate(), 'yyyy-MM-dd');
  const isTodayView = isSameDay(parseISO(payoutDate), getCurrentDate());

  // State
  const [team, setTeam] = useState<Worker[]>([]);
  const [bookings, setBookings] = useState<MasterBooking[]>([]);
  const [deductions, setDeductions] = useState<Record<string, Deduction[]>>({});
  const [bonuses, setBonuses] = useState<Record<string, Bonus[]>>({});
  const [verifiedCash, setVerifiedCash] = useState(''); 
  const [verifiedCheque, setVerifiedCheque] = useState(''); 
  const [actualChangeReceived, setActualChangeReceived] = useState(''); 
  const [payoutSettings, setPayoutSettings] = useState<PayoutLogicSettings>(defaultPayoutLogicSettings);
  const [activeHardcodedSeason, setActiveHardcodedSeason] = useState<HardcodedSeason | null>(null);
  const [editingBooking, setEditingBooking] = useState<MasterBooking | null>(null);
  const [machineRental, setMachineRental] = useState<Record<string, boolean>>({});
  const [equivSplits, setEquivSplits] = useState<Record<string, number>>({});
  const [upsellSplits, setUpsellSplits] = useState<Record<string, number>>({});
  const [configuredSeasonUpsells, setConfiguredSeasonUpsells] = useState<ConfiguredUpsell[]>([]);
  const [routeAssignments, setRouteAssignments] = useState<Record<string, string>>({}); // *** NEW: Route Map ***
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    try {
      // 1. Robust Profile Lookup (Fixing the crash)
      const adminTitle = getStorageItem(STORAGE_KEYS.ADMIN, '');
      const allProfiles: ConsoleProfile[] = getStorageItem(STORAGE_KEYS.CONSOLE_PROFILES, []);
      
      let currentProfile = allProfiles.find((p) => p.title === adminTitle);
      if (!currentProfile && allProfiles.length === 1) {
          currentProfile = allProfiles[0];
      }
      
      if (!currentProfile) {
        console.error("PayoutContractor: Could not identify context.", { adminTitle, profilesFound: allProfiles.length });
        throw new Error('Cannot find current console profile. Please ensure you are logged in to a valid Console.');
      }

      // 2. Robust Season Lookup
      const globalActiveId = getStorageItem<string | null>(STORAGE_KEYS.ACTIVE_SEASON_ID, null);
      let targetSeasonId = currentProfile.activeSeasonHardcodedId;

      if (!targetSeasonId && globalActiveId) {
          const regionData = getRegionById(currentProfile.region);
          if (regionData?.seasons.some(s => s.id === globalActiveId)) {
              targetSeasonId = globalActiveId;
          }
      }

      let configuredSeason = currentProfile.seasons.find(
        (cs) => cs.hardcodedId === targetSeasonId && cs.enabled
      );

      // Fallback: First enabled
      if (!configuredSeason) {
          configuredSeason = currentProfile.seasons.find(cs => cs.enabled);
      }

      if (!configuredSeason) throw new Error(`No active/enabled season found for profile: ${currentProfile.title}.`);

      // Sync global if needed
      if (configuredSeason.hardcodedId && configuredSeason.hardcodedId !== globalActiveId) {
          setStorageItem(STORAGE_KEYS.ACTIVE_SEASON_ID, configuredSeason.hardcodedId);
      }

      const regionData = getRegionById(currentProfile.region);
      const hcSeasonData = regionData?.seasons.find(
        (hs) => hs.id === configuredSeason.hardcodedId
      );

      if (!hcSeasonData) throw new Error('Could not load hardcoded season data.');

      setActiveHardcodedSeason(hcSeasonData);
      
      // Load Settings & Upsells
      let logic = configuredSeason?.payoutLogic || defaultPayoutLogicSettings;
      if (hcSeasonData.defaultPayoutLogic?.fixedValueRules) {
          logic = {
              ...logic,
              upgradeSplitStrategy: hcSeasonData.defaultPayoutLogic.upgradeSplitStrategy || logic.upgradeSplitStrategy,
              fixedValueRules: { ...logic.fixedValueRules, ...hcSeasonData.defaultPayoutLogic.fixedValueRules }
          };
      }
      setPayoutSettings(logic);

      const upsells = configuredSeason?.upsells && configuredSeason.upsells.length > 0
          ? configuredSeason.upsells
          : hcSeasonData.defaultUpsellConfig || [];
      setConfiguredSeasonUpsells(upsells);

      // 3. Determine Team
      const allWorkers: Worker[] = getStorageItem(STORAGE_KEYS.CONSOLE_WORKERS, []);
      let currentTeam: Worker[];

      // Support finding by Cart ID OR Contractor ID
      if (cartId) {
        const cartNum = parseInt(cartId, 10);
        // Note: For history, we ideally check historical cart assignments, but fallback to current logic is standard unless a snapshot exists
        currentTeam = allWorkers.filter(w => w.cartId === cartNum && (w.showedDate === payoutDate || w.payoutHistory?.some(p => p.date === payoutDate)));
      } else if (contractorId) {
        currentTeam = allWorkers.filter(w => w.contractorId === contractorId);
      } else {
        throw new Error('No contractor or cart ID provided.');
      }

      if (currentTeam.length === 0) throw new Error('No workers found for this selection.');
      setTeam(currentTeam);

      // 4. Initialize Splits & History
      if (currentTeam.length > 0) {
        const initialSplit = 100 / currentTeam.length; 
        const iEq: any = {}, iUp: any = {}, iDed: any = {}, iBon: any = {}, iRent: any = {};
        currentTeam.forEach((member) => {
          iEq[member.contractorId] = initialSplit;
          iUp[member.contractorId] = initialSplit;
          
          // Load existing saved data if re-visiting
          const hist = member.payoutHistory?.find(p => p.date === payoutDate);
          
          iDed[member.contractorId] = hist ? hist.deductions : (member.deductions || []);
          iBon[member.contractorId] = hist ? hist.bonuses : (member.bonuses || []);
          iRent[member.contractorId] = true; 
        });
        setEquivSplits(iEq);
        setUpsellSplits(iUp);
        setDeductions(iDed);
        setBonuses(iBon);
        setMachineRental(iRent);
      }

      // 5. Load Route Assignments (*** NEW: Fix for Route-Based Stats ***)
      let loadedRouteAssignments: Record<string, string> = {};
      if (isTodayView) {
          loadedRouteAssignments = getStorageItem<Record<string, string>>(STORAGE_KEYS.CONTRACTOR_ROUTE_ASSIGNMENTS, {});
      } else {
          // Attempt to load history snapshot
          loadedRouteAssignments = getStorageItem<Record<string, string>>(`routeAssignments_${payoutDate}`, {});
      }
      setRouteAssignments(loadedRouteAssignments);

      // 6. Load & Filter Bookings (*** NEW: Hybrid ID + Route Filtering ***)
      const allBookings = bookingStore.getAllBookings(); 
      const teamIds = new Set(currentTeam.map(w => w.contractorId));

      const todaysCompletedBookings = allBookings.filter(b => {
          const isCompletedToday = b.Completed === 'x' && b['Date Completed'] && b['Date Completed'].startsWith(payoutDate);
          if (!isCompletedToday) return false;

          // MATCH LOGIC:
          // 1. Direct Assignment (Contractor Number matches)
          if (teamIds.has(b['Contractor Number'] || '')) return true;

          // 2. Route Assignment (Route Number matches a route assigned to this team member)
          if (b['Route Number']) {
              const assignedWorkerId = loadedRouteAssignments[b['Route Number']];
              if (assignedWorkerId && teamIds.has(assignedWorkerId)) return true;
          }

          return false;
      });
      
      setBookings(todaysCompletedBookings);

    } catch (err) {
      console.error('Error loading payout data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load data.');
    } finally {
      setLoading(false);
    }
  }, [contractorId, cartId, payoutDate, isTodayView]);

  // --- Helper Functions ---
  const addDeduction = (id: string) => setDeductions(p => ({...p, [id]: [...(p[id]||[]), {id:Date.now(),name:'',amount:0}]}));
  const removeDeduction = (wid: string, did: number) => setDeductions(p => ({...p, [wid]: (p[wid]||[]).filter(d=>d.id!==did)}));
  const handleDeductionChange = (wid: string, did: number, f: string, v: string) => setDeductions(p=>({...p, [wid]: (p[wid]||[]).map(d=>d.id===did?{...d,[f]:f==='amount'?parseFloat(v)||0:v}:d)}));
  
  const addBonus = (id: string) => setBonuses(p => ({...p, [id]: [...(p[id]||[]), {id:Date.now(),type:'',amount:0}]}));
  const removeBonus = (wid: string, bid: number) => setBonuses(p => ({...p, [wid]: (p[wid]||[]).filter(b=>b.id!==bid)}));
  const handleBonusChange = (wid: string, bid: number, f: string, v: string) => setBonuses(p=>({...p, [wid]: (p[wid]||[]).map(b=>b.id===bid?{...b,[f]:f==='amount'?parseFloat(v)||0:v}:b)}));

  const handleUpdateBooking = (id: string, updates: Partial<MasterBooking>) => {
      if (!activeHardcodedSeason) return;
      if (updates.Price && typeof updates.Price === 'number') updates.Price = updates.Price.toFixed(2);
      
      bookingStore.updateBooking(id, updates);
      setBookings(prev => prev.map(b => b['Booking ID'] === id ? { ...b, ...updates } : b));
      setEditingBooking(null);
  };

  // --- MAIN CALCULATION LOGIC ---
  const calculatedPayouts = useMemo(() => {
    if (!activeHardcodedSeason || loading) return { teamGross: 0, teamTotalEq: 0, workerResults: {}, shortageAmount: 0, totalSteps: 0, totalGrossPrepay: 0, totalAerationGross: 0, teamTotalPay: 0 };

    const isTeamSeason = activeHardcodedSeason.type === 'Team';
    const workerResults: Record<string, any> = {};
    let totalTeamGross = 0;
    let totalTeamEQ = 0;
    let shortageAmount = 0;
    let totalSteps = 0;
    let totalGrossPrepay = 0;
    let teamTotalPay = 0;

    // Filter helper: Matches bookings to a worker via ID OR Route
    const getWorkerBookings = (wid: string) => bookings.filter(b => 
        b['Contractor Number'] === wid || 
        (b['Route Number'] && routeAssignments[b['Route Number']] === wid)
    );

    // --- SCENARIO A: TEAM SEASON (Pool & Split) ---
    if (isTeamSeason) {
        let expectedProductionCashCheque = 0;
        let expectedUpsellCashCheque = 0;
        let otherCollectedProduction = 0;
        
        team.forEach(worker => {
            const workerBookings = getWorkerBookings(worker.contractorId);
            const dryRun = calculateWorkerPayout(worker, workerBookings, payoutSettings, activeHardcodedSeason);
            expectedProductionCashCheque += dryRun.breakdown.production.cash + dryRun.breakdown.production.cheque;
            expectedUpsellCashCheque += dryRun.breakdown.upsell.cash + dryRun.breakdown.upsell.cheque;
            otherCollectedProduction += dryRun.breakdown.production.billed + dryRun.breakdown.production.prepaid + dryRun.breakdown.production.transfer + dryRun.breakdown.production.credit + dryRun.breakdown.production.upgrade + dryRun.breakdown.production.other;
            
            // Stats Accumulation
            totalSteps += dryRun.jobCount;
            totalGrossPrepay += dryRun.math.grossPrepay;
        });

        const actualCashChequeReceived = (parseFloat(verifiedCash)||0) + (parseFloat(verifiedCheque)||0) + (parseFloat(actualChangeReceived)||0); 
        const distribution = calculateShortageDistribution(expectedProductionCashCheque, expectedUpsellCashCheque, actualCashChequeReceived);
        shortageAmount = distribution.shortageAmount;

        const finalTeamProductionGross = distribution.adjustedProduction + otherCollectedProduction;
        const taxRate = payoutSettings.taxRate || 0;
        const taxDivisor = 1 + (taxRate / 100);

        const totalTeamOfficeFlatNet = team.reduce((sum, w) => {
            const wb = getWorkerBookings(w.contractorId);
            return sum + calculateWorkerPayout(w, wb, payoutSettings, activeHardcodedSeason).math.officeFlatNet;
        }, 0);
        
        const teamNetProductionSales = (finalTeamProductionGross / taxDivisor) + totalTeamOfficeFlatNet;
        totalTeamEQ = teamNetProductionSales > 0 ? teamNetProductionSales / 25 : 0;
        totalTeamGross = actualCashChequeReceived + otherCollectedProduction;

        const teamTotalUpsellCommission = team.reduce((sum, w) => {
            const wb = getWorkerBookings(w.contractorId);
            const res = calculateWorkerPayout(w, wb, payoutSettings, activeHardcodedSeason, [], [], false, 100, 100);
            return sum + ((res.math.grossPrepay / taxDivisor) * 0.10);
        }, 0);

        team.forEach(worker => {
            const eqSplitPercent = equivSplits[worker.contractorId] || 0;
            const upsellSplitPercent = upsellSplits[worker.contractorId] || 0;
            
            const individualEq = totalTeamEQ * (eqSplitPercent / 100);
            const individualUpsellComm = teamTotalUpsellCommission * (upsellSplitPercent / 100);
            
            const rateResult = calculateWorkerPayout(worker, [], payoutSettings, activeHardcodedSeason, [], [], false, 100, 100);
            const finalRate = rateResult.effectiveRate;
            const baseCommission = individualEq * finalRate;
            
            const myDeductions = (deductions[worker.contractorId] || []).reduce((s, d) => s + d.amount, 0);
            const myBonuses = (bonuses[worker.contractorId] || []).reduce((s, b) => s + b.amount, 0);
            const myRental = machineRental[worker.contractorId] ? 10 : 0;
            
            const finalPayout = baseCommission + individualUpsellComm + myBonuses - myDeductions - myRental;
            teamTotalPay += finalPayout;

            // Generate breakdown for UI
            const dryRun = calculateWorkerPayout(worker, getWorkerBookings(worker.contractorId), payoutSettings, activeHardcodedSeason);

            workerResults[worker.contractorId] = {
                commissionRate: finalRate,
                finalPayout: finalPayout,
                productionEq: individualEq, 
                baseCommission: baseCommission,
                prepayCommission: individualUpsellComm, 
                totalDeductions: myDeductions,
                totalBonuses: myBonuses,
                machineRentalCost: myRental,
                grossSales: totalTeamGross / team.length,
                
                // UI Stats
                officeFlatCount: dryRun.officeFlatCount,
                upgradeCount: dryRun.upgradeCount,
                addonCount: dryRun.addonCount,
                prebookCommission: dryRun.prebookCommission,
                breakdown: dryRun.breakdown 
            };
        });
    } 
    // --- SCENARIO B: INDIVIDUAL SEASON ---
    else {
        team.forEach(worker => {
            const workerBookings = getWorkerBookings(worker.contractorId);
            
            const res = calculateWorkerPayout(
                worker, 
                workerBookings, 
                payoutSettings, 
                activeHardcodedSeason,
                deductions[worker.contractorId] || [],
                bonuses[worker.contractorId] || [],
                machineRental[worker.contractorId] ?? true,
                100, 100, // 100% Split
                configuredSeasonUpsells
            );

            totalTeamGross += res.grossSales;
            totalTeamEQ += res.productionEq;
            totalSteps += res.jobCount;
            totalGrossPrepay += res.math.grossPrepay;
            teamTotalPay += res.finalPayout;

            workerResults[worker.contractorId] = {
                commissionRate: res.effectiveRate,
                finalPayout: res.finalPayout,
                productionEq: res.productionEq,
                baseCommission: res.baseCommission,
                prepayCommission: res.prepayCommission,
                totalDeductions: res.totalDeductions,
                totalBonuses: res.totalBonuses,
                machineRentalCost: res.machineRentalCost,
                grossSales: res.grossSales,
                
                // UI Stats
                officeFlatCount: res.officeFlatCount,
                upgradeCount: res.upgradeCount,
                addonCount: res.addonCount,
                prebookCommission: res.prebookCommission,
                breakdown: res.breakdown
            };
        });
    }

    return {
      teamGross: totalTeamGross,
      teamTotalEq: totalTeamEQ,
      workerResults,
      shortageAmount,
      totalSteps,
      totalGrossPrepay,
      totalAerationGross: totalTeamGross - totalGrossPrepay,
      teamTotalPay
    };
  }, [
    activeHardcodedSeason,
    loading,
    bookings,
    team,
    payoutSettings,
    equivSplits, 
    upsellSplits, 
    deductions,
    bonuses,
    machineRental,
    verifiedCash,
    verifiedCheque,
    actualChangeReceived,
    configuredSeasonUpsells,
    routeAssignments // Added dependency
  ]);

  const parseVal = (s: string|undefined) => parseFloat((s||'').replace(/[^0-9.]/g,''))||0;
  
  const expectedTotals = useMemo(() => {
      const cash = bookings.filter(b => b['Payment Method']?.toLowerCase().includes('cash')).reduce((s, b) => s + parseVal(b.Price), 0);
      const cheque = bookings.filter(b => b['Payment Method']?.toLowerCase().includes('cheque')).reduce((s, b) => s + parseVal(b.Price), 0);
      return { cash, cheque };
  }, [bookings]);

  const cashDiscrepancy = (parseFloat(verifiedCash)||0) + (parseFloat(actualChangeReceived)||0) - expectedTotals.cash;
  const chequeDiscrepancy = (parseFloat(verifiedCheque)||0) - expectedTotals.cheque;

  const handleFinalize = () => {
    if (team.length === 0 || loading || !calculatedPayouts.workerResults) return;
    setError(null);

    if (activeHardcodedSeason?.type === 'Team') {
        const totalEqSplit = Object.values(equivSplits).reduce((sum, val) => sum + val, 0);
        const totalUpsellSplit = Object.values(upsellSplits).reduce((sum, val) => sum + val, 0);
        if (Math.abs(totalEqSplit - 100) > 0.1 || Math.abs(totalUpsellSplit - 100) > 0.1) {
          setError('Error: EQ Splits and Upsell Splits must each total 100%.');
          return;
        }
    }

    try {
      const currentConsoleId = parseInt(consoleProfileId || '0', 10); // Ensure we go back to correct ID
      const allWorkers = getStorageItem<Worker[]>(STORAGE_KEYS.CONSOLE_WORKERS, []);
      const updatedWorkers = allWorkers.map((w) => {
        const payoutResult = calculatedPayouts.workerResults[w.contractorId];
        if (payoutResult) {
          const newPayoutRecord: PayoutRecord = {
            date: payoutDate,
            grossSales: payoutResult.grossSales,
            equivalent: payoutResult.productionEq,
            commission: payoutResult.finalPayout,
            deductions: deductions[w.contractorId] || [],
            bonuses: bonuses[w.contractorId] || [],
          };

          const history = w.payoutHistory || [];
          const existingRecordIndex = history.findIndex((p) => p.date === payoutDate);
          let updatedHistory: PayoutRecord[];
          if (existingRecordIndex > -1) {
            updatedHistory = [...history];
            updatedHistory[existingRecordIndex] = newPayoutRecord;
          } else {
            updatedHistory = [newPayoutRecord, ...history].sort((a, b) =>
              b.date.localeCompare(a.date)
            );
          }

          return {
            ...w,
            payoutCompleted: true,
            commission: newPayoutRecord.commission,
            grossSales: newPayoutRecord.grossSales,
            equivalent: newPayoutRecord.equivalent,
            deductions: newPayoutRecord.deductions,
            bonuses: newPayoutRecord.bonuses,
            payoutHistory: updatedHistory,
          };
        }
        return w;
      });

      setStorageItem(STORAGE_KEYS.CONSOLE_WORKERS, updatedWorkers);
      // *** FIX: Navigate back to the CONSOLE, not just /console/workerbook ***
      navigate(currentConsoleId ? `/console/workerbook/${currentConsoleId}` : '/console/workerbook');
    } catch (error) {
      console.error('Error during payout submission:', error);
      setError(`Payout failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const renderBreakdownLines = (buckets: Record<string, number>) => {
      const items = Object.entries(buckets).filter(([_, val]) => val > 0);
      if (items.length === 0) return null;
      return (
          <div className="flex flex-wrap gap-2 mt-1">
              {items.map(([key, val]) => {
                  let label = key.toUpperCase();
                  if (key === 'upgrade') label = 'UPGRADE';
                  if (key === 'prepaid') label = 'OFFICE PRE';
                  
                  return (
                      <span key={key} className="text-[9px] text-gray-500 bg-gray-800 px-1.5 rounded uppercase border border-gray-700">
                          {label}: ${val.toFixed(0)}
                      </span>
                  );
              })}
          </div>
      );
  };

  if (loading) return <div className="p-6 text-center text-gray-400">Loading Payout Data... <Loader className="inline animate-spin ml-2" /></div>;
  if (error) return <div className="p-6 text-center text-red-400">{error}</div>;
  if (team.length === 0 || !activeHardcodedSeason) return <div className="p-6 text-center text-gray-500">No workers or season data available.</div>;

  const isTeamSeason = activeHardcodedSeason.type === 'Team';

  return (
    <div className="space-y-6 animate-fade-in p-4 md:p-6">
      <div className="flex items-center gap-4">
        <button onClick={() => navigate(-1)} className="p-2 hover:bg-gray-700 rounded-full transition-colors"><ArrowLeft className="text-gray-400" /></button>
        <div>
          <h2 className="text-lg font-medium text-white">{team.length > 1 ? `Team Payout (Cart #${cartId})` : `${team[0].firstName} ${team[0].lastName}`}</h2>
          <p className="text-sm text-gray-400">{activeHardcodedSeason.name} Payout ({activeHardcodedSeason.type}) for {format(parseISO(payoutDate), 'MMMM d, yyyy')}</p>
        </div>
      </div>

      <div className="bg-gray-800 rounded-lg p-4 md:p-6 space-y-6 max-w-5xl mx-auto">
        
        {/* TOP SUMMARY STATS */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-center bg-gray-900/50 p-4 rounded-lg border border-gray-700/50">
            <div>
                <p className="text-[10px] text-gray-400 uppercase font-bold mb-1">Step Count</p>
                <p className="text-xl font-bold text-blue-400">{calculatedPayouts.totalSteps}</p>
            </div>
            <div>
                <p className="text-[10px] text-gray-400 uppercase font-bold mb-1">Gross Aeration Sales</p>
                <p className="text-xl font-bold text-white">${calculatedPayouts.totalAerationGross.toFixed(2)}</p>
            </div>
            <div>
                <p className="text-[10px] text-gray-400 uppercase font-bold mb-1">Gross Upsell & Prepay</p>
                <p className="text-xl font-bold text-green-400">${calculatedPayouts.totalGrossPrepay.toFixed(2)}</p>
            </div>
            <div>
                <p className="text-[10px] text-gray-400 uppercase font-bold mb-1">Aeration EQ</p>
                <p className="text-xl font-bold text-yellow-400">{calculatedPayouts.teamTotalEq.toFixed(2)}</p>
            </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-2">
          
          {/* JOB LIST */}
          <div className="space-y-2">
              <h3 className="text-xs font-bold text-gray-500 uppercase">Completed Jobs</h3>
              <div className="bg-gray-900/50 p-2 rounded-md border border-gray-700/50 max-h-60 overflow-y-auto custom-scrollbar">
                {bookings.map((booking) => (
                  <div key={booking['Booking ID']} onClick={() => setEditingBooking(booking)} className={`flex justify-between items-center p-2 rounded hover:bg-gray-700/50 cursor-pointer mb-1 text-xs group transition-colors ${booking.isContract ? 'border-l-2 border-orange-500 pl-2' : ''}`}>
                    <div className="flex flex-col min-w-0 pr-2">
                        <div className="flex items-center gap-2">
                            <span className="text-gray-300 truncate font-medium">{booking['Full Address']}</span>
                            {booking.isPrebooked && <span className="text-[9px] bg-yellow-900/30 text-yellow-500 px-1 rounded border border-yellow-800">PRE</span>}
                            {booking.isContract && <span className="text-[9px] bg-orange-900/30 text-orange-500 px-1 rounded border border-orange-800">PKG</span>}
                            <span className="text-[9px] bg-gray-700 text-gray-400 px-1 rounded border border-gray-600">{booking['FO/BO/FP'] || 'FP'}</span>
                        </div>
                        <div className="text-[10px] text-gray-500 flex gap-2">
                            <span>{booking['First Name']} {booking['Last Name']}</span>
                            <span className="text-gray-600">•</span>
                            <span className="uppercase">{booking['Payment Method'] || 'Unpaid'}</span>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="font-mono text-gray-400 group-hover:text-white transition-colors font-bold">${parseFloat(booking.Price || '0').toFixed(2)}</span>
                      <Info size={12} className="text-gray-600 group-hover:text-cps-blue transition-colors" />
                    </div>
                  </div>
                ))}
              </div>
          </div>

          {/* VERIFICATION */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-gray-300">Verify Payments</h3>
            <div className="bg-gray-900/50 p-3 rounded-md space-y-3 border border-gray-700/50">
              <div className="flex justify-between items-center text-xs text-gray-500 mb-2">
                <span>Expected Cash: ${expectedTotals.cash.toFixed(2)}</span>
                <span>Expected Cheques: ${expectedTotals.cheque.toFixed(2)}</span>
              </div>
              <div className="flex items-center gap-2"><label className="text-sm text-gray-400 w-32 shrink-0">Cash Rec'd:</label><input type="number" value={verifiedCash} onChange={(e) => setVerifiedCash(e.target.value)} placeholder="0.00" className="input flex-1 text-right" step="0.01" /></div>
              <div className="flex items-center gap-2"><label className="text-sm text-gray-400 w-32 shrink-0">Cheques Rec'd:</label><input type="number" value={verifiedCheque} onChange={(e) => setVerifiedCheque(e.target.value)} placeholder="0.00" className="input flex-1 text-right" step="0.01" /></div>
              <div className="flex items-center gap-2"><label className="text-sm text-gray-400 w-32 shrink-0">Change Ret'd:</label><input type="number" value={actualChangeReceived} onChange={(e) => setActualChangeReceived(e.target.value)} placeholder="0.00" className="input flex-1 text-right" step="0.01" /></div>
              
              <div className="border-t border-gray-700 pt-3 mt-2 space-y-1">
                <div className={`flex justify-between items-center text-sm ${Math.abs(cashDiscrepancy) < 0.01 ? 'text-gray-400' : cashDiscrepancy > 0 ? 'text-green-400' : 'text-red-400'}`}><span>Cash Discrepancy:</span><span className="font-bold">{cashDiscrepancy.toFixed(2)}</span></div>
                <div className={`flex justify-between items-center text-sm ${Math.abs(chequeDiscrepancy) < 0.01 ? 'text-gray-400' : chequeDiscrepancy > 0 ? 'text-green-400' : 'text-red-400'}`}><span>Cheque Discrepancy:</span><span className="font-bold">{chequeDiscrepancy.toFixed(2)}</span></div>
                {(cashDiscrepancy < -0.01 || chequeDiscrepancy < -0.01) && (
                   <p className="text-[10px] text-orange-400 text-center mt-2 flex items-center gap-1 bg-orange-900/20 p-1.5 rounded"><AlertTriangle size={10}/> Shortage applied to Production Bucket (Upsell protected).</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* WORKER CARDS */}
        <div className="border-t border-gray-700 pt-6">
            <h3 className="text-md font-bold text-white mb-4">Payout Breakdown</h3>
            <div className="space-y-4">
              {team.map((member) => {
                const res = calculatedPayouts.workerResults[member.contractorId];
                if (!res) return null;

                return (
                  <div key={member.contractorId} className="bg-gray-900/30 p-4 rounded-lg border border-gray-700/50">
                    <div className="flex justify-between items-start mb-4">
                        <div>
                            <h4 className="font-bold text-white text-lg">{member.firstName} {member.lastName}</h4>
                            <div className="flex gap-3 text-[10px] text-gray-400 mt-1 mb-2 font-mono">
                                <span className="bg-gray-800 px-1.5 rounded border border-gray-700">Office: {res.officeFlatCount}</span>
                                <span className="bg-gray-800 px-1.5 rounded border border-gray-700">Upgrade: {res.upgradeCount}</span>
                                <span className="bg-gray-800 px-1.5 rounded border border-gray-700">Addon: {res.addonCount}</span>
                            </div>

                            <div className="mt-3 space-y-3">
                                <div>
                                    <div className="text-xs flex justify-between w-64 text-gray-300 font-bold border-b border-gray-700 pb-1">
                                        <span>Production Commission</span>
                                        <span className="text-white">${res.baseCommission.toFixed(2)}</span>
                                    </div>
                                    <div className="text-[10px] text-gray-500 mt-1">{res.productionEq.toFixed(2)} EQ * ${res.commissionRate.toFixed(2)} Rate</div>
                                    {renderBreakdownLines(res.breakdown.production)}
                                </div>

                                {res.prepayCommission > 0 && (
                                    <div>
                                        <div className="text-xs flex justify-between w-64 text-gray-300 font-bold border-b border-gray-700 pb-1">
                                            <span>Upsell Commission</span>
                                            <span className="text-green-400">+${res.prepayCommission.toFixed(2)}</span>
                                        </div>
                                        <div className="text-[10px] text-gray-500 mt-1">10% of Net Upsell Value</div>
                                        {renderBreakdownLines(res.breakdown.upsell)}
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="text-2xl font-bold text-green-400">${res.finalPayout.toFixed(2)}</p>
                            <p className="text-[10px] text-gray-500 uppercase font-bold tracking-wider">Total Payout</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4 pt-4 border-t border-gray-700/50">
                        {isTeamSeason && (
                            <div className="space-y-3 bg-gray-800/50 p-3 rounded border border-gray-700/30">
                                <label className="text-xs text-gray-500 uppercase font-bold block">Split Configuration</label>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs text-gray-400 w-20">EQ Split %</span>
                                    <input type="number" value={equivSplits[member.contractorId]} onChange={(e) => setEquivSplits({ ...equivSplits, [member.contractorId]: parseFloat(e.target.value) || 0 })} className="input w-20 text-center text-sm bg-gray-900" />
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs text-gray-400 w-20">Upsell %</span>
                                    <input type="number" value={upsellSplits[member.contractorId]} onChange={(e) => setUpsellSplits({ ...upsellSplits, [member.contractorId]: parseFloat(e.target.value) || 0 })} className="input w-20 text-center text-sm bg-gray-900" />
                                </div>
                            </div>
                        )}

                        <div className="space-y-3">
                            <div>
                                <div className="flex justify-between text-xs text-gray-500 mb-1"><span className="uppercase font-bold">Bonuses</span><button onClick={() => addBonus(member.contractorId)} className="text-blue-400 hover:text-blue-300 flex items-center gap-1 font-bold"><Plus size={12} /> Add</button></div>
                                {bonuses[member.contractorId]?.map((b) => (
                                    <div key={b.id} className="flex gap-1 mb-1"><input className="input text-xs flex-1 bg-gray-800" placeholder="Desc" value={b.type} onChange={(e) => handleBonusChange(member.contractorId, b.id, 'type', e.target.value)} /><input className="input text-xs w-20 text-right bg-gray-800" type="number" placeholder="$" value={b.amount} onChange={(e) => handleBonusChange(member.contractorId, b.id, 'amount', e.target.value)} /><button onClick={() => removeBonus(member.contractorId, b.id)} className="text-red-500 px-1 hover:text-red-400"><Trash2 size={14} /></button></div>
                                ))}
                            </div>
                            <div>
                                <div className="flex justify-between text-xs text-gray-500 mb-1"><span className="uppercase font-bold">Deductions</span><button onClick={() => addDeduction(member.contractorId)} className="text-blue-400 hover:text-blue-300 flex items-center gap-1 font-bold"><Plus size={12} /> Add</button></div>
                                {deductions[member.contractorId]?.map((d) => (
                                    <div key={d.id} className="flex gap-1 mb-1"><input className="input text-xs flex-1 bg-gray-800" placeholder="Desc" value={d.name} onChange={(e) => handleDeductionChange(member.contractorId, d.id, 'name', e.target.value)} /><input className="input text-xs w-20 text-right bg-gray-800" type="number" placeholder="$" value={d.amount} onChange={(e) => handleDeductionChange(member.contractorId, d.id, 'amount', e.target.value)} /><button onClick={() => removeDeduction(member.contractorId, d.id)} className="text-red-500 px-1 hover:text-red-400"><Trash2 size={14} /></button></div>
                                ))}
                            </div>
                            <div className="mt-3 border-t border-gray-700 pt-2"><label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={machineRental[member.contractorId] ?? true} onChange={(e) => setMachineRental({ ...machineRental, [member.contractorId]: e.target.checked })} className="h-4 w-4 rounded border-gray-600 bg-gray-900 text-cps-red focus:ring-cps-red" /><span className="text-sm text-gray-300">Machine Rental (-$10.00)</span></label></div>
                        </div>
                    </div>
                  </div>
                );
              })}
            </div>
        </div>

        {/* Final Actions */}
        <div className="pt-6 flex justify-between items-center border-t border-gray-700 mt-4 sticky bottom-0 bg-gray-800 pb-2">
          <div className="text-gray-400 text-sm">Total Team Pay: <span className="text-white font-bold text-lg ml-1">${calculatedPayouts.teamTotalPay.toFixed(2)}</span></div>
          <button onClick={handleFinalize} disabled={loading} className="bg-cps-green text-white px-8 py-3 rounded-lg font-bold shadow-lg flex items-center gap-2 transition-transform transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed">
            <Save size={16} /><span>Save & Finalize Payout</span>
          </button>
        </div>
      </div>

      {/* Edit Booking Modal */}
      {editingBooking && activeHardcodedSeason && (
        <PayoutEditModal
          booking={editingBooking}
          season={activeHardcodedSeason}
          onSave={handleUpdateBooking}
          onClose={() => setEditingBooking(null)}
        />
      )}
    </div>
  );
};

export default PayoutContractor;