// src/pages/Logsheet/Dashboard.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Trophy, TrendingUp, DollarSign, Plus, Loader, Clock, LogOut,
  FileText, Calendar, User, X, CheckCircle2, AlertCircle, Briefcase
} from 'lucide-react';
import { format } from 'date-fns';
import { getCurrentDate } from '../../lib/date';
import {
  getStorageItem,
  removeStorageItem,
  setStorageItem,
  STORAGE_KEYS,
  getSeasonConfigById
} from '../../lib/localStorage';
import {
  Worker,
  ConsoleProfile,
  MasterBooking,
  HardcodedSeason,
  PayoutLogicSettings,
  ConfiguredUpsell
} from '../../types';
import { defaultPayoutLogicSettings } from '../../lib/hardcodedData';
import { calculateWorkerPayout } from '../../lib/payoutService';
import { bookingService } from '../../lib/bookingService'; 
import LogsheetJobCard from './components/LogsheetJobCard';
import AchievementWatermarks from '../../components/AchievementWatermarks';
import AddContractModal from '../../components/AddContractModal';
import CreditCardModal from '../../components/CreditCardModal';

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Data Context
  const [worker, setWorker] = useState<Worker | null>(null);
  const [consoleProfile, setConsoleProfile] = useState<ConsoleProfile | null>(null);
  const [activeSeason, setActiveSeason] = useState<HardcodedSeason | null>(null);
  const [seasonName, setSeasonName] = useState('');
  const [payoutSettings, setPayoutSettings] = useState<PayoutLogicSettings>(defaultPayoutLogicSettings);
  const [upsellConfig, setUpsellConfig] = useState<ConfiguredUpsell[]>([]);
  
  // Operational Data
  const [bookings, setBookings] = useState<MasterBooking[]>([]);

  // UI State
  const [viewFilter, setViewFilter] = useState<'pending' | 'not_done' | 'completed'>('pending');
  const [copiedState, setCopiedState] = useState<string | null>(null);

  // Modals
  const [showContractModal, setShowContractModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedJob, setSelectedJob] = useState<MasterBooking | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('Billed');
  const [isCreditPaid, setIsCreditPaid] = useState(false);
  const [showCreditModal, setShowCreditModal] = useState(false);

  const todayStr = format(getCurrentDate(), 'EEE, MMM d');
  const todayIso = format(getCurrentDate(), 'yyyy-MM-dd');

  // --- 1. INITIALIZATION ---
  useEffect(() => {
    const load = () => {
      setLoading(true);
      setError(null);
      try {
        // A. Identify Worker
        const storedWorker = getStorageItem<any>(STORAGE_KEYS.CONTRACTOR, null);
        const sessionCart = getStorageItem<any>(STORAGE_KEYS.ACTIVE_CART, null);
        const currentSession = storedWorker || sessionCart?.loggedInWorker;

        if (!currentSession) {
             navigate('/'); 
             return;
        }
        
        const workerId = currentSession.contractorId || currentSession.number;
        if (!workerId) throw new Error("Invalid worker session.");

        // Refresh worker data using Service
        const allWorkers = getStorageItem<Worker[]>(STORAGE_KEYS.CONSOLE_WORKERS, []);
        const freshWorker = allWorkers.find(w => w.contractorId === workerId) || { ...currentSession, contractorId: workerId } as Worker;
        setWorker(freshWorker);

        // B. Load Console & Season
        const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
        let profile: ConsoleProfile | undefined;

        if (freshWorker.assignedConsoleId) {
            profile = profiles.find(p => p.id === freshWorker.assignedConsoleId);
        }
        if (!profile && profiles.length > 0) profile = profiles[0];

        if (profile) {
            setConsoleProfile(profile);

            if (profile.activeSeasonHardcodedId) {
                const seasonConfig = getSeasonConfigById(profile.activeSeasonHardcodedId);
                setActiveSeason(seasonConfig || null);
                setSeasonName(seasonConfig?.name || 'Current Season');
                setStorageItem(STORAGE_KEYS.ACTIVE_SEASON_ID, profile.activeSeasonHardcodedId);
                
                const confSeason = profile.seasons.find(s => s.hardcodedId === profile?.activeSeasonHardcodedId);
                
                // Load Settings
                let finalSettings = defaultPayoutLogicSettings;
                if (confSeason?.payoutLogic) {
                    finalSettings = { ...defaultPayoutLogicSettings, ...confSeason.payoutLogic };
                } else if (seasonConfig?.defaultPayoutLogic) {
                    finalSettings = { ...defaultPayoutLogicSettings, ...seasonConfig.defaultPayoutLogic };
                }
                setPayoutSettings(finalSettings);

                if (confSeason?.upsells) setUpsellConfig(confSeason.upsells);
                else if (seasonConfig?.defaultUpsellConfig) setUpsellConfig(seasonConfig.defaultUpsellConfig);
                
                // D. Load Bookings via Service
                const myBookings = bookingService.getBookingsForWorker(workerId);
                setBookings(myBookings);
            }
        } else {
            throw new Error("No Console Profile found.");
        }

      } catch (err) {
        console.error(err);
        setError("Failed to load dashboard.");
      } finally {
        setLoading(false);
      }
    };
    load();
    
    const handleUpdate = (e: any) => {
        const k = e?.detail?.key;
        if (k?.startsWith('bookings_') || k === STORAGE_KEYS.CONSOLE_WORKERS || k === STORAGE_KEYS.ROUTE_ASSIGNMENTS) load();
    };
    window.addEventListener('storageUpdated', handleUpdate);
    return () => window.removeEventListener('storageUpdated', handleUpdate);
  }, [navigate]);

  // --- 2. ACTIONS ---

  const handleLogout = () => {
      removeStorageItem(STORAGE_KEYS.CONTRACTOR);
      removeStorageItem(STORAGE_KEYS.ACTIVE_CART);
      removeStorageItem(STORAGE_KEYS.ACTIVE_SEASON_ID);
      navigate('/');
  };

  const handleCopy = (text: string, id: string) => {
      navigator.clipboard.writeText(text);
      setCopiedState(id);
      setTimeout(() => setCopiedState(null), 1500);
  };

  const handleCardAction = (job: MasterBooking) => {
      if (job.Prepaid === 'x') {
          if (window.confirm("Mark prepaid job as complete?")) {
              completeJob(job, 'Prepaid');
          }
      } else {
          navigate(`/logsheet/job/${job['Booking ID']}`);
      }
  };

  const completeJob = (job: MasterBooking, method: string) => {
      if (!activeSeason || !worker) return;
      
      const updates: Partial<MasterBooking> = {
          Completed: 'x',
          Status: '',
          'Payment Method': method,
          'Date Completed': todayIso,
          'Contractor Number': worker.contractorId
      };

      // Use Service
      bookingService.updateBooking(activeSeason.id, job['Booking ID'], updates);
      
      setShowPaymentModal(false);
      setSelectedJob(null);
  };

  // --- 3. FILTERING & STATS ---

  const filteredBookings = useMemo(() => {
      let list = bookings;
      
      if (viewFilter === 'pending') {
          list = list.filter(b => !b.Completed && (!b.Status || b.Status === 'pending'));
      } else if (viewFilter === 'not_done') {
          list = list.filter(b => !b.Completed && b.Status && b.Status !== 'pending');
      } else {
          list = list.filter(b => b.Completed === 'x');
      }

      return list.sort((a, b) => {
          const rComp = (a['Route Number'] || '').localeCompare(b['Route Number'] || '');
          if (rComp !== 0) return rComp;
          
          if (viewFilter === 'pending') {
             const aPre = a.isPrebooked || (a.Price && a.Price.includes('P')) ? 1 : 0;
             const bPre = b.isPrebooked || (b.Price && b.Price.includes('P')) ? 1 : 0;
             if (aPre !== bPre) return bPre - aPre;
          }
          return (a['Full Address'] || '').localeCompare(b['Full Address'] || '', undefined, { numeric: true });
      });
  }, [bookings, viewFilter]);

  const stats = useMemo(() => {
      if (!worker || !activeSeason) return { pending: 0, steps: 0, eq: 0, upsellCount: 0, upsellGross: 0 };

      // Pending = Jobs not yet completed (excluding cancelled/removed)
      const pending = bookings.filter(b => !b.Completed && (!b.Status || b.Status === 'pending')).length;
      
      // Completed Today (Source of Truth for Stats)
      const completedStats = bookings.filter(b => b.Completed === 'x' && b['Date Completed'] === todayIso);
      
      const result = calculateWorkerPayout(
          worker,
          completedStats,
          payoutSettings,
          activeSeason,
          worker.deductions || [],
          worker.bonuses || [],
          activeSeason.type === 'Team',
          100, 100, 
          upsellConfig
      );

      return {
          pending,
          steps: result.jobCount,
          eq: result.productionEq, 
          upsellCount: result.upgradeCount + result.addonCount, // Excludes Office SP/RJ
          upsellGross: result.math.grossPrepay // Raw Upsell/Prepay bucket
      };
  }, [worker, bookings, activeSeason, payoutSettings, upsellConfig]);

  // Achievements Logic
  const achievements = useMemo(() => {
    return {
      silverHat: parseInt(worker?.aerationSilversPreviousYears || '0') >= 1,
      goldJersey: parseInt(worker?.rejuvSilversPreviousYears || '0') >= 1,
      greenJacket: parseInt(worker?.sealingSilversPreviousYears || '0') >= 1
    };
  }, [worker]);

  if (loading) return <div className="flex h-screen items-center justify-center bg-black"><Loader className="animate-spin text-cps-blue" /></div>;
  if (error) return <div className="h-screen bg-black flex flex-col items-center justify-center text-red-400 p-6 text-center"><AlertCircle size={32} className="mb-2"/>{error}<button onClick={handleLogout} className="mt-4 text-white underline">Back to Login</button></div>;

  return (
    <div className="min-h-screen bg-black pb-20 relative overflow-hidden flex flex-col">
      <AchievementWatermarks achievements={achievements} />

      {/* --- HEADER --- */}
      <div className="sticky top-0 z-30 bg-black/90 backdrop-blur-md border-b border-gray-800 p-4 pb-0">
        
        {/* Top Row */}
        <div className="flex justify-between items-start mb-4">
          <div>
            <div className="flex items-center gap-2 text-white font-bold text-lg">
               <Calendar size={18} className="text-cps-blue"/>
               {todayStr}
            </div>
            <div className="flex items-center gap-2 text-gray-400 text-xs mt-1">
                <User size={12}/>
                <span>{worker?.firstName} {worker?.lastName}</span>
                <span className="bg-gray-800 px-1.5 rounded border border-gray-700">#{worker?.contractorId}</span>
            </div>
          </div>
          <div className="flex gap-2">
             <button onClick={() => navigate('/logsheet/new')} className="p-2 bg-cps-blue text-white rounded-lg hover:bg-blue-600"><Plus size={20}/></button>
             <button onClick={() => setShowContractModal(true)} className="p-2 bg-purple-600 text-white rounded-lg hover:bg-purple-500"><FileText size={20}/></button>
             <button onClick={handleLogout} className="p-2 bg-gray-800 text-red-400 rounded-lg border border-gray-700"><LogOut size={20}/></button>
          </div>
        </div>

        {/* Stats Cards (Updated Grid to 5 Cols) */}
        <div className="grid grid-cols-5 gap-1.5 mb-4">
          <div className="bg-gray-900/80 p-1.5 rounded-lg border border-gray-800 backdrop-blur-sm flex flex-col items-center justify-center">
            <div className="flex items-center gap-1 text-gray-400 mb-1"><Clock size={10} /><span className="text-[9px] uppercase font-bold">Pend.</span></div>
            <p className="text-lg font-bold text-yellow-400">{stats.pending}</p>
          </div>
          <div className="bg-gray-900/80 p-1.5 rounded-lg border border-gray-800 backdrop-blur-sm flex flex-col items-center justify-center">
            <div className="flex items-center gap-1 text-gray-400 mb-1"><Trophy size={10} /><span className="text-[9px] uppercase font-bold">Steps</span></div>
            <p className="text-lg font-bold text-blue-400">{stats.steps}</p>
          </div>
          <div className="bg-gray-900/80 p-1.5 rounded-lg border border-gray-800 backdrop-blur-sm flex flex-col items-center justify-center">
            <div className="flex items-center gap-1 text-gray-400 mb-1"><Briefcase size={10} /><span className="text-[9px] uppercase font-bold">EQ</span></div>
            <p className="text-lg font-bold text-white">{stats.eq.toFixed(1)}</p>
          </div>
          <div className="bg-gray-900/80 p-1.5 rounded-lg border border-gray-800 backdrop-blur-sm flex flex-col items-center justify-center">
            <div className="flex items-center gap-1 text-gray-400 mb-1"><TrendingUp size={10} /><span className="text-[9px] uppercase font-bold">Upsells</span></div>
            <p className="text-lg font-bold text-green-400">{stats.upsellCount}</p>
          </div>
          <div className="bg-gray-900/80 p-1.5 rounded-lg border border-gray-800 backdrop-blur-sm flex flex-col items-center justify-center">
            <div className="flex items-center gap-1 text-gray-400 mb-1"><DollarSign size={10} /><span className="text-[9px] uppercase font-bold">Gross</span></div>
            <p className="text-lg font-bold text-green-400">${stats.upsellGross.toFixed(0)}</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex bg-gray-800 rounded-lg p-1 border border-gray-700 mb-2">
           <button onClick={() => setViewFilter('pending')} className={`flex-1 py-2 rounded-md text-xs font-bold transition-colors ${viewFilter === 'pending' ? 'bg-cps-blue text-white shadow' : 'text-gray-400 hover:text-white'}`}>Pending</button>
           <button onClick={() => setViewFilter('not_done')} className={`flex-1 py-2 rounded-md text-xs font-bold transition-colors ${viewFilter === 'not_done' ? 'bg-red-900/50 text-red-200 shadow' : 'text-gray-400 hover:text-white'}`}>Not Done</button>
           <button onClick={() => setViewFilter('completed')} className={`flex-1 py-2 rounded-md text-xs font-bold transition-colors ${viewFilter === 'completed' ? 'bg-green-700 text-white shadow' : 'text-gray-400 hover:text-white'}`}>Completed</button>
        </div>
      </div>

      {/* --- LIST BODY --- */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar z-10">
        {filteredBookings.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-500 min-h-[200px]">
                <CheckCircle2 size={48} className="mb-4 opacity-20"/>
                <p>{viewFilter === 'pending' ? "All caught up!" : "No jobs found."}</p>
            </div>
        ) : (
            filteredBookings.map(booking => (
                <LogsheetJobCard 
                    key={booking['Booking ID']} 
                    job={booking} 
                    region={consoleProfile?.region || ''}
                    seasonName={seasonName}
                    onComplete={() => handleCardAction(booking)}
                    onClick={() => navigate(`/logsheet/job/${booking['Booking ID']}`)}
                    onCopy={(text, type) => handleCopy(text, `${type}-${booking['Booking ID']}`)}
                    copiedState={copiedState === `${booking['Booking ID']}` ? 'copied' : null}
                />
            ))
        )}
        <div className="h-10"></div>
      </div>

      {/* --- MODALS --- */}
      {showContractModal && <AddContractModal clients={bookings} onClose={() => setShowContractModal(false)} />}

      {showPaymentModal && selectedJob && (
           <div className="fixed inset-0 bg-black/90 flex items-end sm:items-center justify-center z-50 p-4 backdrop-blur-sm animate-fade-in">
               <div className="bg-gray-800 w-full max-w-sm rounded-t-xl sm:rounded-xl p-6 border-t sm:border border-gray-700 shadow-2xl">
                   <div className="flex justify-between items-start mb-6">
                       <div><h3 className="text-xl font-bold text-white">Complete Job</h3><p className="text-gray-400 text-sm mt-1 truncate max-w-[250px]">{selectedJob['Full Address']}</p></div>
                       <button onClick={() => setShowPaymentModal(false)} className="p-1 bg-gray-700 rounded-full text-gray-400"><X size={20}/></button>
                   </div>
                   <div className="space-y-3 mb-6">
                       <p className="text-xs font-bold text-gray-500 uppercase">Payment Method</p>
                       <div className="grid grid-cols-2 gap-3">
                           {['Cash', 'Cheque', 'E-Transfer', 'Credit Card', 'Billed'].map(method => (
                               <button key={method} onClick={() => { setPaymentMethod(method); if (method === 'Credit Card') setShowCreditModal(true); }} className={`py-3 px-2 rounded-lg text-sm font-medium border transition-all ${paymentMethod === method ? 'bg-green-600 text-white border-green-500' : 'bg-gray-700 text-gray-300 border-gray-600 hover:border-gray-500'}`}>{method}</button>
                           ))}
                       </div>
                       {paymentMethod === 'Credit Card' && (
                           <div className={`p-3 rounded border flex items-center justify-between ${isCreditPaid ? 'bg-green-900/20 border-green-600 text-green-400' : 'bg-blue-900/20 border-blue-600 text-blue-300'}`}>
                               <span className="text-xs font-bold">{isCreditPaid ? "CARD APPROVED" : "PAYMENT REQUIRED"}</span>
                               {!isCreditPaid && <button onClick={() => setShowCreditModal(true)} className="underline text-xs">Open Terminal</button>}
                           </div>
                       )}
                   </div>
                   <button onClick={() => completeJob(selectedJob, paymentMethod)} disabled={paymentMethod === 'Credit Card' && !isCreditPaid} className="w-full py-4 bg-cps-blue hover:bg-blue-600 text-white rounded-xl font-bold text-lg shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                       <CheckCircle2 size={24} /> Confirm
                   </button>
               </div>
           </div>
       )}

       {showCreditModal && selectedJob && (
          <CreditCardModal 
              amount={selectedJob.Price || '0.00'}
              clientName={`${selectedJob['First Name']} ${selectedJob['Last Name']}`}
              onClose={() => setShowCreditModal(false)}
              onProcess={() => { setIsCreditPaid(true); setShowCreditModal(false); }}
          />
      )}
    </div>
  );
};

export default Dashboard;