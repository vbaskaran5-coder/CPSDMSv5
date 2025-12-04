// src/pages/Management/ConsoleWorkerbook.tsx
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Loader, AlertCircle, Clock, XCircle, UserX, Search, Briefcase, CheckCircle,
  Phone, Play, Lock, Unlock, Check, ArrowUpDown, DollarSign, X,
  ArrowRightLeft, Move, Download, ChevronLeft, ChevronRight, Calendar
} from 'lucide-react';
import { format, addDays, isSameDay, isAfter, isBefore, startOfDay, subMonths, addMonths, parseISO, setYear, setMonth, setDate } from 'date-fns';
import { getCurrentDate } from '../../lib/date';
import { RouteManager, getAssignableRouteManagers } from '../../lib/routeManagers';
import * as bookingHelpers from '../../lib/bookingStoreHelpers';
import {
  ConsoleProfile, Worker, Cart, HardcodedSeason,
  SessionStatus, MasterBooking
} from '../../types';
import {
  getStorageItem, setStorageItem, STORAGE_KEYS, getSeasonConfigById,
  getSessionStatus, setSessionStatus
} from '../../lib/localStorage';
import { workerService } from '../../lib/workerService';
import { bookingService } from '../../lib/bookingService';
import { consoleService } from '../../lib/consoleService';

import AssignRouteManager from '../../components/AssignRouteManager';
import PayoutToday from './PayoutToday';
import DateNavigator from '../../components/DateNavigator';
import FloatingCalendarModal from '../../components/FloatingCalendarModal';
import WorkerList from './components/WorkerList';

type WorkerbookTab = 'Active' | 'No Shows' | 'WDR/TNB' | 'Quit/Fired';
export type SortOption = 'alpha' | 'steps' | 'equiv' | 'upsell' | 'commission' | 'shuttle' | 'days_worked';

const TABS: { id: WorkerbookTab; label: string; icon: React.ElementType }[] = [
  { id: 'Active', label: 'Active', icon: Clock },
  { id: 'No Shows', label: 'No Shows', icon: AlertCircle },
  { id: 'WDR/TNB', label: 'WDR/TNB', icon: XCircle },
  { id: 'Quit/Fired', label: 'Quit/Fired', icon: UserX },
];

const SHUTTLE_NAMES: Record<string, string> = { R: 'Red Line', G: 'Green Line', B: 'Blue Line', Y: 'Yellow Line', O: 'Orange Line' };
const getShuttleFullName = (code: string) => SHUTTLE_NAMES[code.charAt(0).toUpperCase()] || `${code} Line`;
const getShuttleColor = (shuttle?: string) => {
  if (!shuttle) return 'text-gray-500';
  const letter = shuttle.charAt(0).toUpperCase();
  switch (letter) {
    case 'R': return 'text-red-400';
    case 'G': return 'text-green-400';
    case 'B': return 'text-blue-400';
    case 'Y': return 'text-yellow-400';
    case 'O': return 'text-orange-400';
    default: return 'text-gray-400';
  }
};
const copyToClipboard = (text: string) => navigator.clipboard.writeText(text);

const ConsoleWorkerbook: React.FC = () => {
  const { consoleProfileId } = useParams<{ consoleProfileId: string }>();
  const navigate = useNavigate();
  const numConsoleId = parseInt(consoleProfileId || '0', 10);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // State
  const [activeTab, setActiveTab] = useState<WorkerbookTab>('Active');
  const [currentDate, setCurrentDate] = useState(getCurrentDate());
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [sessionStatus, setSessionStatusState] = useState<SessionStatus>('PRE');
  
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [consoleProfile, setConsoleProfile] = useState<ConsoleProfile | null>(null);
  const [activeSeason, setActiveSeason] = useState<HardcodedSeason | null>(null);
  const [carts, setCarts] = useState<Cart[]>([]);
  const [cartCount, setCartCount] = useState(0);
  const [bookings, setBookings] = useState<MasterBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assignableManagers, setAssignableManagers] = useState<RouteManager[]>([]);
  
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<SortOption>('alpha');
  const [copiedState, setCopiedState] = useState<string | null>(null);
  
  const [selectedWorkers, setSelectedWorkers] = useState<Set<string>>(new Set());
  const [selectedWorkerForAssignment, setSelectedWorkerForAssignment] = useState<string | null>(null);
  const [cartToAssign, setCartToAssign] = useState<number | null>(null);
  
  // Modals
  const [showRebookModal, setShowRebookModal] = useState(false);
  const [workerToRebook, setWorkerToRebook] = useState<string | null>(null);
  const [rebookCalendarDate, setRebookCalendarDate] = useState(addDays(new Date(), 1));
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [targetTransferConsoleId, setTargetTransferConsoleId] = useState<string>('');
  const [showMoveWorkersModal, setShowMoveWorkersModal] = useState(false);

  // Payment Reporting Modal State
  const [showReportModal, setShowReportModal] = useState(false);

  // Dates
  const today = startOfDay(getCurrentDate());
  const displayDateStr = format(currentDate, 'yyyy-MM-dd');
  const isToday = isSameDay(currentDate, today);
  const isTomorrow = isSameDay(currentDate, addDays(today, 1));
  const isFuture = isAfter(currentDate, today) && !isTomorrow;
  const isPast = isBefore(currentDate, today);

  // --- Data Loading ---
  const loadData = useCallback(() => {
    try {
      const profile = consoleService.getProfileById(numConsoleId);
      if (!profile) throw new Error('Profile not found.');
      setConsoleProfile(profile);

      // Use Service to get workers
      const relevantWorkers = workerService.getWorkersForConsole(numConsoleId);
      setWorkers(relevantWorkers);

      const activeSeasonId = profile.activeSeasonHardcodedId;
      const hcSeason = getSeasonConfigById(activeSeasonId);
      setActiveSeason(hcSeason || null);

      const allCarts = getStorageItem<Cart[]>(STORAGE_KEYS.CONSOLE_CARTS, []) || [];
      setCarts(allCarts);
      setCartCount(allCarts.length);
      setAssignableManagers(getAssignableRouteManagers(numConsoleId));

      const currentStatus = getSessionStatus(numConsoleId, displayDateStr);
      setSessionStatusState(currentStatus);

      // Load Bookings using Service
      if (currentStatus === 'IN' || currentStatus === 'COMPLETE' || isPast) {
          const seasonBookings = bookingService.getBookingsForConsole(numConsoleId, activeSeasonId);
          // Filter for this specific day
          const dayBookings = seasonBookings.filter(b => b['Date Completed'] === displayDateStr && b.Completed === 'x');
          setBookings(dayBookings);
      } else {
          setBookings([]);
      }
    } catch (err) { 
        setError(err instanceof Error ? err.message : 'Failed'); 
    } finally { 
        setLoading(false); 
    }
  }, [numConsoleId, displayDateStr, isPast]);

  useEffect(() => {
    loadData();
    const handleUpdate = (e: any) => { 
        const k = e?.detail?.key; 
        if (k === STORAGE_KEYS.CONSOLE_WORKERS || k === STORAGE_KEYS.CONSOLE_CARTS || k?.startsWith('session_status_') || k?.startsWith('bookings_')) {
            loadData();
        }
    };
    window.addEventListener('storageUpdated', handleUpdate);
    return () => window.removeEventListener('storageUpdated', handleUpdate);
  }, [loadData]);

  // --- Filtering & Sorting ---
  const matchesSearch = useCallback((w: Worker) => {
      if (!searchTerm) return true;
      const lower = searchTerm.toLowerCase();
      return w.firstName.toLowerCase().includes(lower) || w.lastName.toLowerCase().includes(lower) || w.contractorId.includes(lower);
  }, [searchTerm]);

  const applySort = useCallback((list: Worker[]) => {
      return [...list].sort((a, b) => {
          switch (sortOption) {
              case 'alpha': return a.lastName.localeCompare(b.lastName);
              case 'shuttle': return (a.shuttleLine || '').localeCompare(b.shuttleLine || '');
              case 'days_worked': return (b.daysWorked || 0) - (a.daysWorked || 0);
              default: return 0;
          }
      });
  }, [sortOption]);

  const activeWorkers = useMemo(() => {
      let list: Worker[] = [];
      if (isToday) {
          list = workers.filter(w => ((w.bookingStatus === 'today' || w.bookingStatus === 'calendar') && w.bookedDate === displayDateStr) || (w.showed && w.showedDate === displayDateStr)).filter(matchesSearch);
      } else {
          list = workers.filter(w => ((w.bookingStatus === 'next_day' || w.bookingStatus === 'calendar') && w.bookedDate === displayDateStr) || (isPast && w.showedDate === displayDateStr && w.showed)).filter(matchesSearch);
      }
      return applySort(list);
  }, [workers, displayDateStr, isToday, isPast, matchesSearch, applySort]);

  const notShowedWorkers = useMemo(() => activeWorkers.filter(w => !w.showed || w.showedDate !== displayDateStr), [activeWorkers, displayDateStr]);
  const showedWorkers = useMemo(() => activeWorkers.filter(w => w.showed && w.showedDate === displayDateStr), [activeWorkers, displayDateStr]);

  const noShowWorkers = useMemo(() => workers.filter(w => w.bookingStatus === 'no_show' && matchesSearch(w)), [workers, matchesSearch]);
  const wdrTnbWorkers = useMemo(() => workers.filter(w => w.bookingStatus === 'wdr_tnb' && matchesSearch(w)), [workers, matchesSearch]);
  const quitFiredWorkers = useMemo(() => workers.filter(w => w.bookingStatus === 'quit_fired' && matchesSearch(w)), [workers, matchesSearch]);

  // --- Stats ---
  const statsBarData = useMemo(() => {
      const countRookies = (list: Worker[]) => list.filter(w => w.status === 'Rookie' && (!w.daysWorked || w.daysWorked === 0)).length;
      
      if (sessionStatus === 'IN' || sessionStatus === 'COMPLETE') {
          let grossSales = 0, netAeration = 0, spRjSales = 0, addOnSales = 0, totalEQ = 0, paidCount = 0;
          const isWest = consoleProfile?.region === 'West';
          let relevantWorkers = isPast ? workers.filter(w => w.payoutHistory?.some(p => p.date === displayDateStr)) : workers.filter(w => w.showed && w.showedDate === displayDateStr);
          
          bookings.forEach(b => {
               const price = parseFloat(b.Price || '0');
               if (!isNaN(price)) grossSales += price;
               const isAeration = b.services?.some(s => s.name.toLowerCase().includes('aeration'));
               const isSP = b.services?.some(s => s.name.toLowerCase().includes('star plan'));
               const isRJ = b.services?.some(s => s.name.toLowerCase().includes('rejuv'));
               if (isWest && (isSP || isRJ)) spRjSales += price;
               else if (isAeration && !isSP) netAeration += price;
               else addOnSales += price;
          });
          relevantWorkers.forEach(w => {
              const workerBookings = bookings.filter(b => b['Contractor Number'] === w.contractorId);
              totalEQ += workerBookings.length; 
              if (w.payoutHistory?.some(p => p.date === displayDateStr)) paidCount++;
          });
          const cartSet = new Set(relevantWorkers.map(w => w.cartId).filter(Boolean));
          return { type: 'payout', workers: relevantWorkers.length, paidCount, carts: cartSet.size, gross: grossSales, net: netAeration, sp: spRjSales, add: addOnSales, eq: relevantWorkers.length > 0 ? (totalEQ / relevantWorkers.length).toFixed(1) : '0.0' };
      }
      
      const getShuttleCounts = (list: Worker[]) => {
          const counts: Record<string, number> = {};
          list.forEach(w => {
              if (w.shuttleLine) {
                  const line = w.shuttleLine.charAt(0).toUpperCase(); 
                  if (['R', 'G', 'B', 'Y', 'O'].includes(line)) {
                      counts[line] = (counts[line] || 0) + 1;
                  }
              }
          });
          return counts;
      };

      if (isFuture) {
          return { 
              type: 'future', 
              count: activeWorkers.length,
              rookieCount: countRookies(activeWorkers),
              shuttleCounts: getShuttleCounts(activeWorkers)
          };
      }
      if (isTomorrow) {
          const booked = activeWorkers.length;
          const confirmed = activeWorkers.filter(w => w.dailyConfirmations?.[displayDateStr]?.confirmed).length;
          
          return { 
              type: 'tomorrow', 
              booked, 
              confirmed, 
              shuttleCounts: getShuttleCounts(activeWorkers),
              rookieCount: countRookies(activeWorkers)
          };
      }
      if (isToday) {
          const totalActive = activeWorkers.length;
          const confirmed = activeWorkers.filter(w => w.dailyConfirmations?.[displayDateStr]?.confirmed).length;
          const showed = showedWorkers.length;
          
          const managerCounts: Record<string, number> = {};
          showedWorkers.forEach(w => {
              if (w.routeManager?.initials) {
                  managerCounts[w.routeManager.initials] = (managerCounts[w.routeManager.initials] || 0) + 1;
              }
          });
          return { 
              type: 'today', 
              booked: totalActive, 
              confirmed, 
              showed, 
              managerCounts,
              rookieCount: countRookies(activeWorkers) 
          };
      }
      return null;
  }, [sessionStatus, isFuture, isTomorrow, isToday, isPast, activeWorkers, showedWorkers, bookings, workers, displayDateStr, consoleProfile]);

  // --- Handlers ---
  
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
        await workerService.importWorkersFromCSV(file, numConsoleId);
        loadData();
    } catch (err) {
        setError(`Import Failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
        setLoading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFinalizeAttendance = () => {
      if (showedWorkers.some(w => !w.routeManager && !w.cartId)) { alert(`Assign all workers first.`); return; }
      setSessionStatus(numConsoleId, displayDateStr, 'IN');
      setSessionStatusState('IN'); 
      
      // Auto-mark no-shows using Service
      workers.forEach(w => {
          const booked = ((w.bookingStatus === 'today' || w.bookingStatus === 'calendar') && w.bookedDate === displayDateStr);
          if (booked && !(w.showed && w.showedDate === displayDateStr)) {
              workerService.updateWorker(w.contractorId, { 
                  bookingStatus: 'no_show', 
                  noShows: (w.noShows || 0) + 1, 
                  cartId: null, 
                  routeManager: undefined 
              });
          }
      });
      loadData();
  };

  const handleMarkShowed = (workerId: string) => {
      // 1. Mark attendance immediately
      workerService.markAttendance(workerId, displayDateStr, { showed: true });
      
      // 2. Open Modal
      setWorkerToRebook(workerId);
      setRebookCalendarDate(addDays(new Date(), 1)); 
      setShowRebookModal(true);
  };

  const handleRebook = (type: 'tomorrow' | 'calendar' | 'wdr') => {
      if (!workerToRebook) return;
      
      // Only update booking status, do NOT touch 'showed'
      if (type === 'tomorrow') {
          workerService.updateWorker(workerToRebook, { bookingStatus: 'next_day', bookedDate: format(addDays(new Date(), 1), 'yyyy-MM-dd') });
      } else if (type === 'wdr') {
          workerService.updateWorker(workerToRebook, { bookingStatus: 'wdr_tnb', subStatus: 'WDR', bookedDate: undefined });
      } else if (type === 'calendar') {
          setShowCalendarModal(true); // Open calendar logic
      }
      
      setShowRebookModal(false);
      setWorkerToRebook(null);
      
      // Force reload to ensure UI reflects both "Showed" (from step 1) and "Next Booking" (from step 2)
      setTimeout(loadData, 100);
  };

  const handleRebookDateClick = (day: number) => {
      if (!workerToRebook) return;
      const selectedDate = new Date(rebookCalendarDate.getFullYear(), rebookCalendarDate.getMonth(), day);
      const formattedDate = format(selectedDate, 'yyyy-MM-dd');
      
      workerService.updateWorker(workerToRebook, { bookingStatus: 'calendar', bookedDate: formattedDate });
      
      setShowRebookModal(false);
      setWorkerToRebook(null);
      setTimeout(loadData, 100);
  };

  const handleRebookWDRClick = () => {
      if (!workerToRebook) return;
      workerService.updateWorker(workerToRebook, { bookingStatus: 'wdr_tnb', subStatus: 'WDR', bookedDate: undefined });
      setShowRebookModal(false);
      setWorkerToRebook(null);
      setTimeout(loadData, 100);
  };

  const handleConfirmationToggle = (workerId: string, statusKey: 'confirmed' | 'leftMessage' | 'notAvailable') => {
      const w = workers.find(x => x.contractorId === workerId);
      if (!w) return;
      const daily = w.dailyConfirmations?.[displayDateStr] || { confirmed: false, leftMessage: 0, notAvailable: 0 };
      const newDaily = { ...daily };
      
      if (statusKey === 'confirmed') newDaily.confirmed = !daily.confirmed;
      if (statusKey === 'leftMessage') newDaily.leftMessage = daily.leftMessage + 1;
      if (statusKey === 'notAvailable') newDaily.notAvailable = daily.notAvailable + 1;

      workerService.updateWorker(workerId, {
          dailyConfirmations: { ...(w.dailyConfirmations || {}), [displayDateStr]: newDaily }
      });
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, workerId: string) => e.dataTransfer.setData('workerId', workerId);
  
  const handleDrop = (e: React.DragEvent<HTMLDivElement>, cartId: number | null) => {
    e.preventDefault();
    const workerId = e.dataTransfer.getData('workerId');
    workerService.assignToCart(workerId, cartId);
  };

  const createCarts = () => {
      const newCarts: Cart[] = Array.from({ length: cartCount }, (_, i) => ({ id: i + 1 }));
      setStorageItem(STORAGE_KEYS.CONSOLE_CARTS, newCarts);
      setCarts(newCarts);
  };

  const handleCartManagerAssignment = (manager: RouteManager) => {
      if (cartToAssign === null) return;
      const updatedCarts = carts.map(c => c.id === cartToAssign ? { ...c, routeManager: manager.name === 'Unassigned' ? undefined : manager } : c);
      setStorageItem(STORAGE_KEYS.CONSOLE_CARTS, updatedCarts);
      setCartToAssign(null);
  };

  const handleTransferWorkers = () => {
      if (!targetTransferConsoleId) return;
      const targetId = parseInt(targetTransferConsoleId, 10);
      selectedWorkers.forEach(id => {
          workerService.updateWorker(id, { assignedConsoleId: targetId, bookingStatus: 'wdr_tnb', subStatus: 'Transfer', bookedDate: undefined, cartId: null, routeManager: undefined });
      });
      setSelectedWorkers(new Set());
      setShowTransferModal(false);
  };

  const handleMoveWorkersToStatus = (status: any, subStatus: string) => {
      selectedWorkers.forEach(id => {
          workerService.updateWorker(id, { bookingStatus: status, subStatus, bookedDate: undefined });
      });
      setSelectedWorkers(new Set());
      setShowMoveWorkersModal(false);
  };

  // --- Render Helpers ---
  const renderMiniCalendar = (date: Date, handler: (day: number) => void, setter: (d: Date) => void) => {
    const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    const startDay = new Date(date.getFullYear(), date.getMonth(), 1).getDay();
    const weeks = [];
    let week = [];
    const todayDateStr = format(new Date(), 'yyyy-MM-dd');
    
    for (let i = 0; i < startDay; i++) week.push(<td key={`e-${i}`}></td>);
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(date.getFullYear(), date.getMonth(), day);
      const dateStr = format(d, 'yyyy-MM-dd');
      const isDisabled = dateStr <= todayDateStr; 
      week.push(
        <td key={day}>
          <button onClick={() => handler(day)} disabled={isDisabled} className={`w-10 h-10 flex items-center justify-center rounded-full text-sm ${isDisabled ? 'text-gray-600 cursor-not-allowed' : 'text-gray-300 hover:bg-gray-700'}`}>{day}</button>
        </td>
      );
      if ((startDay + day) % 7 === 0 || day === daysInMonth) { weeks.push(<tr key={day}>{week}</tr>); week = []; }
    }
    return (
      <div className="bg-gray-800 rounded-lg p-4 w-full space-y-4">
        <div className="flex items-center justify-between">
          <button onClick={() => setter(subMonths(date, 1))} className="p-1 hover:bg-gray-700 rounded-full text-gray-400"><ChevronLeft size={20} /></button>
          <h3 className="text-sm font-medium text-gray-300">{format(date, 'MMMM yyyy')}</h3>
          <button onClick={() => setter(addMonths(date, 1))} className="p-1 hover:bg-gray-700 rounded-full text-gray-400"><ChevronRight size={20} /></button>
        </div>
        <table className="w-full text-center"><thead><tr>{['S','M','T','W','T','F','S'].map(d=><th key={d} className="text-xs text-gray-500 w-10 h-10">{d}</th>)}</tr></thead><tbody>{weeks}</tbody></table>
      </div>
    );
  };

  const handleCloseSessionClick = () => setShowReportModal(true);
  const handleFinalizePayout = () => { setSessionStatus(numConsoleId, displayDateStr, 'COMPLETE'); setSessionStatusState('COMPLETE'); setShowReportModal(false); loadData(); };
  const handleReopenSession = () => { if(confirm("Re-open?")) { setSessionStatus(numConsoleId, displayDateStr, 'IN'); setSessionStatusState('IN'); loadData(); } };

  // --- RENDER ACTIVE VIEW (Restored) ---
  const renderActiveView = () => {
      if (isToday) {
          // IF SESSION IS ACTIVE/COMPLETE -> SHOW PAYOUT VIEW
          if (sessionStatus !== 'PRE') {
              return <PayoutToday consoleProfileId={numConsoleId} date={displayDateStr} sortOption={sortOption} searchTerm={searchTerm} bookings={bookings} workers={workers} />;
          }
          
          // IF SESSION IS 'PRE' -> SHOW ATTENDANCE / CARTS VIEW
          return (
              <div className="flex h-full gap-4">
                  {activeSeason?.type === 'Team' && (
                      <div className="w-1/4 bg-gray-800/50 rounded-lg border border-gray-700 flex flex-col overflow-hidden">
                          <div className="p-3 border-b border-gray-700 bg-gray-800 flex justify-between items-center">
                              <h3 className="text-sm font-bold text-white">Carts</h3>
                              <div className="flex gap-2">
                                  <input type="number" value={cartCount} onChange={e => setCartCount(parseInt(e.target.value) || 0)} className="w-10 bg-gray-700 border border-gray-600 rounded text-xs text-center text-white"/>
                                  <button onClick={createCarts} className="text-xs bg-cps-blue px-2 py-1 rounded text-white">Set</button>
                              </div>
                          </div>
                          <div className="flex-1 overflow-y-auto p-2 space-y-2 custom-scrollbar" onDrop={e => handleDrop(e, null)} onDragOver={e => e.preventDefault()}>
                              {carts.map(cart => (
                                  <div key={cart.id} onDrop={e => handleDrop(e, cart.id)} onDragOver={e => e.preventDefault()} className="bg-gray-700/30 border border-gray-600/50 rounded p-2 min-h-[80px]">
                                      <div className="flex justify-between items-center mb-2">
                                          <span className="text-xs font-bold text-gray-300">Cart #{cart.id}</span>
                                          <button onClick={() => setCartToAssign(cart.id)} className="w-6 h-6 rounded-full bg-gray-600 flex items-center justify-center text-[10px] text-white hover:bg-gray-500">
                                              {cart.routeManager?.initials || '?'}
                                          </button>
                                      </div>
                                      <div className="space-y-1">
                                          {workers.filter(w => w.cartId === cart.id).map(w => (
                                              <div key={w.contractorId} draggable onDragStart={e => handleDragStart(e, w.contractorId)} className="bg-gray-600/80 text-white text-[10px] px-2 py-1 rounded cursor-grab truncate border border-gray-500">
                                                  {w.firstName} {w.lastName}
                                              </div>
                                          ))}
                                      </div>
                                  </div>
                              ))}
                          </div>
                      </div>
                  )}

                  <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-6">
                      {notShowedWorkers.length > 0 && (
                          <div>
                              <h3 className="text-xs font-bold text-gray-400 uppercase mb-2 sticky top-0 bg-gray-900 py-1 z-10">Not Showed ({notShowedWorkers.length})</h3>
                              <WorkerList 
                                  workers={notShowedWorkers} 
                                  displayDate={displayDateStr}
                                  onDragStart={activeSeason?.type === 'Team' ? handleDragStart : undefined}
                                  onAssignRM={(id) => setSelectedWorkerForAssignment(id)}
                                  onMarkShowed={handleMarkShowed}
                                  onCopy={(text, id) => { copyToClipboard(text); setCopiedState(id); setTimeout(() => setCopiedState(null), 1500); }}
                                  copiedState={copiedState}
                              />
                          </div>
                      )}
                      {showedWorkers.length > 0 && (
                          <div>
                              <h3 className="text-xs font-bold text-green-400 uppercase mb-2 sticky top-0 bg-gray-900 py-1 z-10">Showed ({showedWorkers.length})</h3>
                              <WorkerList 
                                  workers={showedWorkers} 
                                  displayDate={displayDateStr}
                                  onDragStart={activeSeason?.type === 'Team' ? handleDragStart : undefined}
                                  onAssignRM={(id) => setSelectedWorkerForAssignment(id)}
                                  onCopy={(text, id) => { copyToClipboard(text); setCopiedState(id); setTimeout(() => setCopiedState(null), 1500); }}
                                  copiedState={copiedState}
                                  customRightSideRender={() => (
                                      <div className="text-green-500 text-xs flex items-center gap-1 font-medium bg-green-900/10 px-2 py-1 rounded border border-green-900/30">
                                          <CheckCircle size={12}/> Checked In
                                      </div>
                                  )}
                              />
                          </div>
                      )}
                  </div>
              </div>
          );
      }

      // --- SCENARIO: TOMORROW / FUTURE ---
      if (isFuture || isTomorrow) {
          return (
              <div className="h-full overflow-y-auto custom-scrollbar pr-2 space-y-2">
                  {activeWorkers.length === 0 && <p className="text-center text-gray-500 py-10">No workers booked.</p>}
                  <WorkerList 
                      workers={activeWorkers}
                      displayDate={displayDateStr}
                      showConfirmationControls={isTomorrow}
                      onConfirmationToggle={handleConfirmationToggle}
                      onCopy={(text, id) => { copyToClipboard(text); setCopiedState(id); setTimeout(() => setCopiedState(null), 1500); }}
                      copiedState={copiedState}
                  />
              </div>
          );
      }

      // --- SCENARIO: PAST ---
      return (
          <div className="h-full flex flex-col">
              <PayoutToday consoleProfileId={numConsoleId} date={displayDateStr} sortOption={sortOption} searchTerm={searchTerm} bookings={bookings} workers={workers} />
          </div>
      );
  };

  // --- Main Render ---
  if (loading) return <div className="flex justify-center items-center h-[100dvh]"><Loader className="w-8 h-8 text-cps-blue animate-spin" /></div>;
  if (error) return <div className="p-6 text-center text-red-400"><AlertCircle size={24} className="mx-auto mb-2" />{error}</div>;

  const isPayoutMode = (isToday && sessionStatus !== 'PRE') || isPast;

  return (
    <div className="h-[100dvh] flex flex-col bg-gray-900 text-gray-100 overflow-hidden">
      
      {/* --- HEADER --- */}
      <div className="flex-none bg-gray-900 border-b border-gray-800 z-20 shadow-md">
        <div className="p-4 pb-0">
           <div className="flex flex-col md:flex-row md:items-center justify-between mb-3 gap-4">
              <div>
                 <h1 className="text-2xl font-bold text-white">Workerbook</h1>
                 <p className="text-xs text-gray-400 mt-0.5">{consoleProfile?.title}</p>
              </div>
              <div className="flex bg-gray-800 p-1 rounded-lg overflow-x-auto scrollbar-hide">
                  {TABS.map(tab => (
                    <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap ${activeTab === tab.id ? 'bg-gray-700 text-white shadow-sm' : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'}`}>
                        <tab.icon size={16} /> {tab.label}
                    </button>
                  ))}
              </div>
           </div>

           {activeTab === 'Active' && (
               <div className="flex flex-col xl:flex-row gap-3 mb-3 items-start xl:items-center">
                   <DateNavigator currentDate={currentDate} onDateChange={setCurrentDate} onCalendarClick={() => setShowCalendarModal(true)} sessionStatus={sessionStatus} />
                   
                   {/* Rich Stats Bar (Restored) */}
                   {statsBarData && (
                       <div className="flex items-center gap-3 overflow-x-auto scrollbar-hide px-2 py-1 w-full xl:w-auto border-t xl:border-t-0 border-gray-800 pt-2 xl:pt-0">
                           {statsBarData.type === 'payout' ? (
                               <>
                                   <div className="flex items-center gap-1.5 bg-gray-800 px-3 py-1.5 rounded border border-gray-700 text-xs whitespace-nowrap"><span className="text-white font-bold">{statsBarData.workers}</span><span className="text-gray-500">W</span></div>
                                   {activeSeason?.type === 'Team' && <div className="flex items-center gap-1.5 bg-gray-800 px-3 py-1.5 rounded border border-gray-700 text-xs whitespace-nowrap"><span className="text-white font-bold">{statsBarData.carts}</span><span className="text-gray-500">C</span></div>}
                                   <div className="flex items-center gap-1.5 bg-gray-800 px-3 py-1.5 rounded border border-gray-700 text-xs whitespace-nowrap"><span className="text-green-400 font-bold">${statsBarData.gross.toFixed(0)}</span><span className="text-gray-500">G</span></div>
                                   <div className="flex items-center gap-1.5 bg-gray-800 px-3 py-1.5 rounded border border-gray-700 text-xs whitespace-nowrap"><span className="text-blue-300 font-bold">${statsBarData.net.toFixed(0)}</span><span className="text-gray-500">Net</span></div>
                                   {consoleProfile?.region === 'West' && <div className="flex items-center gap-1.5 bg-gray-800 px-3 py-1.5 rounded border border-gray-700 text-xs whitespace-nowrap"><span className="text-purple-300 font-bold">${statsBarData.sp.toFixed(0)}</span><span className="text-gray-500">SP</span></div>}
                                   <div className="flex items-center gap-1.5 bg-gray-800 px-3 py-1.5 rounded border border-gray-700 text-xs whitespace-nowrap"><span className="text-yellow-300 font-bold">${statsBarData.add.toFixed(0)}</span><span className="text-gray-500">Add</span></div>
                                   <div className="flex items-center gap-1.5 bg-gray-800 px-3 py-1.5 rounded border border-gray-700 text-xs whitespace-nowrap"><span className="text-white font-bold">{statsBarData.eq}</span><span className="text-gray-500">EQ</span></div>
                               </>
                           ) : (
                               <>
                                   <div className="flex items-center gap-1.5 bg-gray-800 px-3 py-1.5 rounded border border-gray-700 text-xs whitespace-nowrap"><span className="text-white font-bold">{statsBarData.booked}</span><span className="text-gray-500">Booked</span></div>
                                   {(statsBarData.type === 'tomorrow' || statsBarData.type === 'today') && <div className="flex items-center gap-1.5 bg-gray-800 px-3 py-1.5 rounded border border-gray-700 text-xs whitespace-nowrap"><span className="text-green-400 font-bold">{statsBarData.confirmed}</span><span className="text-gray-500">Confirmed</span></div>}
                                   {statsBarData.rookieCount > 0 && <div className="flex items-center gap-1.5 bg-yellow-900/20 px-3 py-1.5 rounded border border-yellow-900/50 text-xs whitespace-nowrap"><span className="text-yellow-400 font-bold">{statsBarData.rookieCount}</span><span className="text-yellow-200/70">New Rookies</span></div>}
                                   {(statsBarData.type === 'tomorrow' || statsBarData.type === 'future') && statsBarData.shuttleCounts && Object.entries(statsBarData.shuttleCounts).map(([shuttle, count]) => (
                                       <div key={shuttle} className="flex items-center gap-1 bg-gray-800 px-2 py-1.5 rounded border border-gray-700 text-xs whitespace-nowrap"><span className={`font-bold ${getShuttleColor(shuttle)}`}>{count}</span><span className="text-gray-500 text-[10px] ml-1">{getShuttleFullName(shuttle)}</span></div>
                                   ))}
                                   {statsBarData.type === 'today' && (
                                       <>
                                           <div className="flex items-center gap-1.5 bg-blue-900/20 px-3 py-1.5 rounded border border-blue-900/50 text-xs whitespace-nowrap"><span className="text-blue-400 font-bold">{statsBarData.showed}</span><span className="text-blue-200/70">Showed</span></div>
                                           {statsBarData.managerCounts && Object.entries(statsBarData.managerCounts).map(([mgr, count]) => (
                                               <div key={mgr} className="flex items-center gap-1 bg-gray-800 px-2 py-1.5 rounded border border-gray-700 text-xs whitespace-nowrap"><span className="text-white font-bold">{count}</span><span className="text-gray-500 text-[10px]">{mgr}</span></div>
                                           ))}
                                       </>
                                   )}
                               </>
                           )}
                       </div>
                   )}
                   
                   {/* Session Controls */}
                   {isToday && sessionStatus === 'PRE' && showedWorkers.length > 0 && (
                       <button onClick={handleFinalizeAttendance} className="xl:ml-auto px-4 py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg font-bold shadow-lg flex items-center gap-2 text-sm transition-all animate-pulse-soft whitespace-nowrap">
                           <Play size={16} fill="currentColor" /> Start
                       </button>
                   )}
                   {isToday && sessionStatus === 'IN' && (
                        <button onClick={handleCloseSessionClick} className="xl:ml-auto flex items-center gap-2 px-3 py-2 rounded-lg font-bold text-xs bg-green-900/40 hover:bg-green-800 text-green-300 border border-green-700 whitespace-nowrap">
                            <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div> LIVE (Close)
                        </button>
                   )}
                   {sessionStatus === 'COMPLETE' && (
                        <div className="xl:ml-auto flex items-center gap-2">
                            <div className="text-xs font-bold text-green-500 flex items-center gap-1 bg-green-900/20 px-3 py-2 rounded border border-green-900/50 whitespace-nowrap"><CheckCircle size={12}/> CLOSED</div>
                            <button onClick={handleReopenSession} className="p-2 hover:bg-gray-700 rounded text-gray-400 hover:text-white" title="Re-open"><Unlock size={14}/></button>
                        </div>
                   )}
               </div>
           )}

           {/* Search Row */}
           <div className="flex gap-2 mb-4 items-center">
                <div className="relative flex-grow">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input type="text" placeholder="Search..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full bg-gray-800 border border-gray-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white focus:ring-1 focus:ring-cps-blue focus:border-cps-blue transition-colors" />
                </div>
                
                {activeTab === 'Active' && (
                    <div className="relative min-w-[140px]">
                        <select 
                            value={sortOption} 
                            onChange={(e) => setSortOption(e.target.value as SortOption)}
                            className="bg-gray-800 border border-gray-700 text-gray-300 text-sm rounded-lg block w-full p-2 pl-3 pr-8 appearance-none h-full focus:ring-cps-blue focus:border-cps-blue"
                        >
                            {isPayoutMode ? (
                                <>
                                    <option value="alpha">Alphabetical</option>
                                    <option value="steps">Highest Steps</option>
                                    <option value="equiv">Highest Equiv</option>
                                    <option value="upsell">Highest Upsell</option>
                                    <option value="commission">Highest Comm</option>
                                </>
                            ) : (
                                <>
                                    <option value="alpha">Alphabetical</option>
                                    <option value="shuttle">Shuttle</option>
                                    <option value="days_worked">Days Worked</option>
                                </>
                            )}
                        </select>
                        <ArrowUpDown className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 w-3 h-3 pointer-events-none" />
                    </div>
                )}

                {activeTab === 'WDR/TNB' && (
                  <div className="flex items-center gap-2">
                      <input type="file" accept=".csv" ref={fileInputRef} className="hidden" onChange={handleFileUpload} />
                      <button onClick={() => setShowTransferModal(true)} disabled={selectedWorkers.size === 0} className="flex items-center gap-2 px-3 py-2 bg-purple-700 hover:bg-purple-600 text-white rounded-lg disabled:opacity-50 text-xs font-medium"><ArrowRightLeft size={14}/> Transfer</button>
                      <button onClick={() => setShowMoveWorkersModal(true)} disabled={selectedWorkers.size === 0} className="flex items-center gap-2 px-3 py-2 bg-cps-blue text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 text-xs font-medium"><Move size={14}/> Move</button>
                      <button onClick={() => fileInputRef.current?.click()} disabled={loading} className="flex items-center gap-2 px-3 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg text-xs font-medium"><Download size={14}/> Import</button>
                  </div>
               )}
           </div>
        </div>
      </div>

      {/* Content Body */}
      <div className="flex-1 overflow-y-auto p-4 custom-scrollbar min-h-0">
          {activeTab === 'Active' && renderActiveView()}
          {activeTab !== 'Active' && (
              <div className="space-y-2">
                  {activeTab === 'No Shows' && noShowWorkers.map(w => (
                     <WorkerList key={w.contractorId} workers={[w]} displayDate={displayDateStr} customRightSideRender={(w) => <span className="text-xs text-red-400 font-bold">{w.noShows}x</span>} />
                  ))}
                  {activeTab === 'WDR/TNB' && (
                      <WorkerList 
                          workers={activeTab === 'WDR/TNB' ? wdrTnbWorkers : quitFiredWorkers} 
                          displayDate={displayDateStr} 
                          isSelectable={true}
                          selectedWorkers={selectedWorkers}
                          onToggleSelect={(id) => { const newSet = new Set(selectedWorkers); if (newSet.has(id)) newSet.delete(id); else newSet.add(id); setSelectedWorkers(newSet); }}
                          customRightSideRender={(w) => <span className="text-xs bg-yellow-900/30 text-yellow-300 px-2 py-1 rounded">{w.subStatus}</span>}
                      />
                  )}
                  {activeTab === 'Quit/Fired' && (
                       <WorkerList 
                          workers={quitFiredWorkers} 
                          displayDate={displayDateStr} 
                          customRightSideRender={(w) => <span className="text-xs bg-red-900/30 text-red-300 px-2 py-1 rounded">{w.subStatus}</span>}
                      />
                  )}
              </div>
          )}
      </div>

      {/* Modals */}
      <FloatingCalendarModal isOpen={showCalendarModal} onClose={() => setShowCalendarModal(false)} currentDate={currentDate} onDateSelect={setCurrentDate} workers={workers} />
      
      {selectedWorkerForAssignment && (
          <AssignRouteManager worker={workers.find(w => w.contractorId === selectedWorkerForAssignment)} onClose={() => setSelectedWorkerForAssignment(null)} onUpdate={() => { loadData(); setSelectedWorkerForAssignment(null); }} />
      )}

      {/* Rebook Modal */}
      {showRebookModal && workerToRebook && (
        <div className="fixed inset-0 bg-black bg-opacity-80 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-gray-800 p-6 rounded-lg max-w-md w-full border border-gray-700 shadow-2xl">
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-white">Schedule Next Shift</h3>
                <button onClick={() => setShowRebookModal(false)}><X className="text-gray-400 hover:text-white"/></button>
            </div>
            <p className="text-sm text-gray-400 mb-6">
                Attendance marked for today. When is this worker's next shift?
            </p>
            <div className="space-y-3">
                <button onClick={() => handleRebook('tomorrow')} className="w-full py-3 rounded-lg bg-green-600 hover:bg-green-500 text-white font-bold flex items-center justify-center gap-2 transition-all">
                    <Clock size={18}/> Tomorrow ({format(addDays(new Date(), 1), 'EEE, MMM d')})
                </button>
                <button onClick={() => handleRebook('calendar')} className="w-full py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold flex items-center justify-center gap-2 transition-all">
                    <Calendar size={18}/> Pick Date
                </button>
                <div className="border-t border-gray-700 my-2"></div>
                <button onClick={handleRebookWDRClick} className="w-full py-3 rounded-lg bg-yellow-600/20 text-yellow-300 border border-yellow-600/50 hover:bg-yellow-600/30 font-bold transition-all">
                    Set WDR (Will Do Return)
                </button>
            </div>
          </div>
        </div>
      )}

      {cartToAssign !== null && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-lg p-4 w-full max-w-sm">
            <h2 className="text-lg font-semibold text-white mb-4">Assign Cart #{cartToAssign}</h2>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {assignableManagers.map((manager) => (
                <button key={manager.name} onClick={() => handleCartManagerAssignment(manager)} className="w-full py-2 px-4 text-left bg-gray-700 text-gray-300 rounded hover:bg-gray-600">{manager.name}</button>
              ))}
            </div>
            <button onClick={() => setCartToAssign(null)} className="w-full mt-4 py-2 text-gray-400">Cancel</button>
          </div>
        </div>
      )}

      {/* Payment Reporting Modal (Placeholder for now, reused logic later if needed) */}
      {showReportModal && (
          <div className="fixed inset-0 bg-black bg-opacity-80 flex items-center justify-center z-50">
              <div className="bg-gray-900 p-6 rounded-xl border border-gray-700 w-full max-w-md text-center">
                  <h3 className="text-xl font-bold text-white mb-4">Close Session</h3>
                  <p className="text-gray-400 mb-6">Are you sure you want to finalize today's session?</p>
                  <div className="flex gap-3">
                      <button onClick={() => setShowReportModal(false)} className="flex-1 py-3 bg-gray-700 text-white rounded-lg">Cancel</button>
                      <button onClick={handleFinalizePayout} className="flex-1 py-3 bg-green-600 text-white rounded-lg font-bold">Finalize</button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
};

export default ConsoleWorkerbook;