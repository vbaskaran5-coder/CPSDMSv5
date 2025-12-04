// src/pages/Management/PayoutToday.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle, AlertCircle, ChevronRight, Loader, DollarSign, Trophy, TrendingUp, Plus } from 'lucide-react';
import { 
    Worker, 
    MasterBooking, 
    PayoutLogicSettings, 
    HardcodedSeason, 
    Bonus, 
    SortOption,
    ConfiguredUpsell 
} from '../../types';
import { 
    getSeasonConfigById, 
    STORAGE_KEYS, 
    getStorageItem 
} from '../../lib/localStorage';
import { defaultPayoutLogicSettings } from '../../lib/hardcodedData';
import { calculateWorkerPayout, PayoutResult } from '../../lib/payoutService';
import { bookingService } from '../../lib/bookingService';
import { workerService } from '../../lib/workerService';
import { consoleService } from '../../lib/consoleService';
import { format } from 'date-fns';
import { getCurrentDate } from '../../lib/date';

interface PayoutTodayProps {
  consoleProfileId: number;
  date: string;
  sortOption: SortOption;
  searchTerm: string;
  bookings?: MasterBooking[];
  workers?: Worker[];
}

interface EnrichedWorker extends Worker {
  result: PayoutResult;
}

const PayoutToday: React.FC<PayoutTodayProps> = ({ 
    consoleProfileId, 
    date, 
    sortOption, 
    searchTerm,
    bookings: propBookings,
    workers: propWorkers
}) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [enrichedWorkers, setEnrichedWorkers] = useState<EnrichedWorker[]>([]);
  
  const [payoutSettings, setPayoutSettings] = useState<PayoutLogicSettings>(defaultPayoutLogicSettings);
  const [activeSeason, setActiveSeason] = useState<HardcodedSeason | null>(null);
  const [upsells, setUpsells] = useState<ConfiguredUpsell[]>([]);
  const [isHistorical, setIsHistorical] = useState(false);
  const [archivedAssignments, setArchivedAssignments] = useState<Record<string, string> | null>(null);
  
  const [showBonusModal, setShowBonusModal] = useState(false);
  const [bonusWorkerId, setBonusWorkerId] = useState<string | null>(null);
  const [bonusAmount, setBonusAmount] = useState('');
  const [bonusType, setBonusType] = useState('Performance');

  useEffect(() => {
      const loadData = () => {
          setLoading(true);
          try {
              const todayStr = format(getCurrentDate(), 'yyyy-MM-dd');
              const isPast = date < todayStr;
              setIsHistorical(isPast);

              const profile = consoleService.getProfileById(consoleProfileId);
              if (!profile || !profile.activeSeasonHardcodedId) throw new Error("Console/Season not configured.");

              const seasonConfig = getSeasonConfigById(profile.activeSeasonHardcodedId);
              setActiveSeason(seasonConfig || null);

              const confSeason = profile.seasons.find(s => s.hardcodedId === profile.activeSeasonHardcodedId);
              let logic = defaultPayoutLogicSettings;
              
              if (confSeason?.payoutLogic) logic = confSeason.payoutLogic;
              else if (seasonConfig?.defaultPayoutLogic) logic = seasonConfig.defaultPayoutLogic;

              // *** FIX: FORCE MERGE FRESH RULES & STRATEGY ***
              if (seasonConfig?.defaultPayoutLogic) {
                  logic = {
                      ...logic,
                      upgradeSplitStrategy: seasonConfig.defaultPayoutLogic.upgradeSplitStrategy || logic.upgradeSplitStrategy,
                      fixedValueRules: {
                          ...logic.fixedValueRules,
                          ...(seasonConfig.defaultPayoutLogic.fixedValueRules || {})
                      }
                  };
              }
              
              setPayoutSettings(logic);

              let currentUpsells: ConfiguredUpsell[] = [];
              if (confSeason?.upsells && confSeason.upsells.length > 0) {
                  currentUpsells = confSeason.upsells;
              } else if (seasonConfig?.defaultUpsellConfig) {
                  currentUpsells = seasonConfig.defaultUpsellConfig;
              }
              setUpsells(currentUpsells);

              if (isPast) {
                 setArchivedAssignments(getStorageItem<Record<string, string>>(`routeAssignments_${date}`, {}));
              }

              const bookingsList = propBookings || bookingService.getBookingsForConsole(consoleProfileId, profile.activeSeasonHardcodedId);
              
              const completedToday = bookingsList.filter(b => 
                  b.Completed === 'x' && 
                  b['Date Completed'] && 
                  b['Date Completed'].startsWith(date)
              );

              const workersList = propWorkers || workerService.getWorkersForConsole(consoleProfileId);
              const relevantWorkers = workersList.filter(w => {
                  if (w.assignedConsoleId && w.assignedConsoleId !== consoleProfileId) return false;
                  if (isPast) return w.payoutHistory?.some(p => p.date === date) || (w.showedDate === date && w.showed);
                  return w.showed && w.showedDate === date;
              });

              const enriched = relevantWorkers.map(w => {
                  const history = w.payoutHistory?.find(p => p.date === date);
                  if (history && isPast) {
                      return {
                          ...w,
                          result: {
                              grossSales: history.grossSales,
                              netSales: 0,
                              jobCount: 0,
                              productionEq: history.equivalent,
                              payableNetPrepay: 0,
                              prebookCount: 0,
                              baseCommission: 0,
                              prepayCommission: 0,
                              prebookCommission: 0,
                              totalDeductions: history.deductions.reduce((s,d)=>s+d.amount,0),
                              totalBonuses: history.bonuses.reduce((s,b)=>s+b.amount,0),
                              machineRentalCost: 0,
                              finalPayout: history.commission
                          }
                      };
                  }

                  const workerJobs = completedToday.filter(b => b['Contractor Number'] === w.contractorId);
                  
                  const result = calculateWorkerPayout(
                      w,
                      workerJobs,
                      logic, // Uses the patched logic
                      seasonConfig || ({} as HardcodedSeason),
                      w.deductions || [],
                      w.bonuses || [],
                      seasonConfig?.type === 'Team', 
                      100, 
                      100, 
                      currentUpsells
                  );

                  return { ...w, result };
              });

              setEnrichedWorkers(enriched);

          } catch (err) {
              console.error("PayoutCalc Error:", err);
          } finally {
              setLoading(false);
          }
      };

      loadData();
  }, [consoleProfileId, date, propBookings, propWorkers]);

  // --- Sorting ---
  const sortedWorkers = useMemo(() => {
      let filtered = enrichedWorkers;
      if (searchTerm) {
          const lower = searchTerm.toLowerCase();
          filtered = filtered.filter(w => w.firstName.toLowerCase().includes(lower) || w.lastName.toLowerCase().includes(lower));
      }

      return [...filtered].sort((a, b) => {
          switch (sortOption) {
              case 'alpha': return a.lastName.localeCompare(b.lastName);
              case 'steps': return b.result.jobCount - a.result.jobCount;
              case 'equiv': return b.result.productionEq - a.result.productionEq;
              case 'upsell': return (b.result.prepayCommission + b.result.prebookCommission) - (a.result.prepayCommission + a.result.prebookCommission);
              case 'commission': return b.result.finalPayout - a.result.finalPayout;
              default: return 0;
          }
      });
  }, [enrichedWorkers, searchTerm, sortOption]);

  const saveBonus = () => {
      if (!bonusWorkerId || !bonusAmount) return;
      const amt = parseFloat(bonusAmount);
      const allWorkers = workerService.getAllWorkers();
      const targetWorker = allWorkers.find(w => w.contractorId === bonusWorkerId);
      
      if (targetWorker) {
          const newBonus: Bonus = { id: Date.now(), type: bonusType, amount: amt };
          const updatedBonuses = [...(targetWorker.bonuses || []), newBonus];
          workerService.updateWorker(bonusWorkerId, { bonuses: updatedBonuses });
          
          // Force Update
          window.dispatchEvent(new CustomEvent('storageUpdated', { detail: { key: STORAGE_KEYS.CONSOLE_WORKERS } }));
          setEnrichedWorkers(prev => prev.map(w => w.contractorId === bonusWorkerId ? { ...w, bonuses: updatedBonuses } : w));
      }
      setShowBonusModal(false);
      setBonusAmount('');
  };

  if (loading) return <div className="p-10 text-center"><Loader className="inline animate-spin text-cps-blue"/> Loading Payouts...</div>;

  return (
    <>
        <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-2">
            {sortedWorkers.length === 0 && (
                <div className="text-center py-10 text-gray-500 flex flex-col items-center">
                    <AlertCircle size={32} className="mb-2 opacity-50"/>
                    <p>No workers found.</p>
                </div>
            )}
            
            {sortedWorkers.map(w => {
                const isPaid = w.payoutHistory?.some(p => p.date === date);
                const isRookieNew = w.status === 'Rookie' && (!w.daysWorked || w.daysWorked === 0);

                return (
                    <div key={w.contractorId} onClick={() => navigate(`/console/workerbook/${consoleProfileId}/payout/contractor/${w.contractorId}?date=${date}`)} className="bg-gray-800 border border-gray-700 p-3 rounded-lg flex items-center justify-between hover:bg-gray-750 transition-colors cursor-pointer group">
                        <div className="flex items-center gap-3">
                            <div className={`w-1 h-10 rounded-full ${isPaid ? 'bg-green-500' : 'bg-yellow-500'}`}></div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="font-bold text-gray-200">{w.firstName} {w.lastName}</span>
                                    {isPaid && <CheckCircle size={14} className="text-green-500" />}
                                    {isRookieNew && <span className="text-[9px] px-1.5 rounded uppercase font-bold bg-yellow-500/20 text-yellow-300 border border-yellow-500/50">New</span>}
                                </div>
                                <div className="text-xs text-gray-400 font-mono flex items-center gap-2">
                                    <span>#{w.contractorId}</span>
                                    <span className="text-gray-500">|</span>
                                    <span className="flex items-center gap-1 text-blue-400"><TrendingUp size={10}/> {w.result.productionEq.toFixed(1)} EQ</span>
                                    {archivedAssignments && archivedAssignments[w.contractorId] && <span className="ml-1 text-gray-500">({archivedAssignments[w.contractorId]})</span>}
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-4 sm:gap-6">
                            <div className="text-right hidden sm:block"><div className="text-[10px] text-gray-500 uppercase font-bold">Steps</div><div className="text-sm font-bold text-gray-300">{w.result.jobCount}</div></div>
                            <div className="text-right"><div className="text-[10px] text-gray-500 uppercase font-bold">Sales</div><div className="text-sm font-bold text-white">${w.result.grossSales.toFixed(0)}</div></div>
                            <div className="text-right min-w-[60px]"><div className="text-[10px] text-gray-500 uppercase font-bold">Comm</div><div className="text-sm font-mono font-bold text-green-400">${w.result.finalPayout.toFixed(0)}</div></div>
                            {!isPaid && !isHistorical && (
                                <button onClick={(e) => { e.stopPropagation(); setBonusWorkerId(w.contractorId); setBonusAmount(''); setShowBonusModal(true); }} className="px-2 py-1 bg-blue-900/30 text-blue-400 border border-blue-800 rounded text-xs hover:bg-blue-900/50 transition-colors z-10"><Plus size={12}/> Bonus</button>
                            )}
                            <ChevronRight size={18} className="text-gray-600 group-hover:text-white transition-colors" />
                        </div>
                    </div>
                );
            })}
        </div>

        {showBonusModal && (
            <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50 animate-fade-in">
                <div className="bg-gray-800 p-6 rounded-lg shadow-xl max-w-sm w-full border border-gray-700">
                    <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2"><Trophy size={20} className="text-yellow-400"/> Add Bonus</h3>
                    <div className="space-y-4">
                        <div><label className="text-xs text-gray-400 block mb-1">Amount ($)</label><div className="relative"><DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"/><input type="number" value={bonusAmount} onChange={e => setBonusAmount(e.target.value)} className="w-full bg-gray-900 border border-gray-600 rounded p-2 pl-8 text-white focus:ring-2 focus:ring-green-500 outline-none" placeholder="0.00"/></div></div>
                        <div><label className="text-xs text-gray-400 block mb-1">Type</label><select value={bonusType} onChange={e => setBonusType(e.target.value)} className="w-full bg-gray-900 border border-gray-600 rounded p-2 text-white focus:ring-2 focus:ring-green-500 outline-none"><option>Performance</option><option>Rookie of Day</option><option>Top Sales</option><option>Other</option></select></div>
                        <div className="flex gap-3 pt-2"><button onClick={() => setShowBonusModal(false)} className="flex-1 py-2 text-gray-400 hover:text-white transition-colors">Cancel</button><button onClick={saveBonus} className="flex-1 py-2 bg-green-600 hover:bg-green-500 text-white rounded font-bold shadow-lg transition-transform transform hover:scale-105">Add Bonus</button></div>
                    </div>
                </div>
            </div>
        )}
    </>
  );
};

export default PayoutToday;