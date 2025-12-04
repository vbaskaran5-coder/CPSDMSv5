// src/pages/Management/RMLogbook.tsx
import React, { useState, useEffect } from 'react';
import {
  Users,
  Map,
  BookOpen,
  AlertCircle,
  Loader,
  TrendingUp,
  CheckCircle,
  Briefcase,
  AlertTriangle,
  Calendar
} from 'lucide-react';
import { format, parseISO, subDays, addDays, isSameDay } from 'date-fns';
import { getStorageItem, STORAGE_KEYS } from '../../lib/localStorage';
import { ManagementUser, UserPermissions, ConsoleProfile } from '../../types';
import { getCurrentDate } from '../../lib/date';

// Import Tab Components
import RMTeamTab from './components/RMTeamTab';
import RMRoutesTab from './components/RMRoutesTab';
import RMBookingsTab from './components/RMBookingsTab';

type ActiveTab = 'team' | 'routes' | 'bookings';

// Interface for the stats passed up from children
export interface TabStats {
  // Team Stats
  totalCompleted?: number;
  totalUpsells?: number;
  avgEquiv?: number;
  // Route Stats
  unassignedRoutes?: number;
  totalRoutes?: number;
  // Booking Stats
  unassignedBookings?: number;
  totalBookings?: number;
}

const RMLogbook: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('team');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Context Data
  const [currentUser, setCurrentUser] = useState<ManagementUser | null>(null);
  const [consoleProfileId, setConsoleProfileId] = useState<number | null>(null);

  // Date State
  const [selectedDate, setSelectedDate] = useState<Date>(getCurrentDate());
  const isToday = isSameDay(selectedDate, getCurrentDate());

  // Dynamic Stats State
  const [stats, setStats] = useState<TabStats>({});
  
  // Historical Data State
  const [historicalMaps, setHistoricalMaps] = useState<string[]>([]);

  useEffect(() => {
    const loadUserContext = () => {
      try {
        setLoading(true);
        // 1. Get Current Management User
        const user = getStorageItem<ManagementUser | null>(
          STORAGE_KEYS.ACTIVE_MANAGEMENT_USER,
          null
        );
        
        if (!user) throw new Error('No active management user found.');
        setCurrentUser(user);

        // 2. Get Permissions
        const allPermissions = getStorageItem<UserPermissions[]>(
          STORAGE_KEYS.USER_PERMISSIONS, 
          []
        );
        
        const userPerms = allPermissions.find(p => p.userId === user.userId);
        
        // 3. Determine Console Context
        let targetConsoleId: number | null = null;

        if (userPerms?.routeManagerForConsoleId) {
             targetConsoleId = userPerms.routeManagerForConsoleId;
        } 
        else if (userPerms?.consoleProfileLinks && userPerms.consoleProfileLinks.length > 0) {
             targetConsoleId = userPerms.consoleProfileLinks[0].consoleProfileId;
        }
        else if (userPerms?.admin.canManageConsoles) {
             // Fallback for Global Admins
             const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
             if (profiles.length > 0) targetConsoleId = profiles[0].id;
        }

        if (!targetConsoleId) {
          throw new Error('You are not designated as a Route Manager for any Console Profile.');
        }

        setConsoleProfileId(targetConsoleId);
        setError(null);
      } catch (err) {
        console.error("RMLogbook Load Error:", err);
        setError(err instanceof Error ? err.message : "Failed to load user context.");
      } finally {
        setLoading(false);
      }
    };

    loadUserContext();
  }, []);

  // Effect: Load Map Assignments for Selected Date
  useEffect(() => {
      if (!currentUser || !consoleProfileId) return;

      const dateKey = format(selectedDate, 'yyyy-MM-dd');
      let mapData: Record<string, any> = {};

      if (isToday) {
          // Load live maps
          mapData = getStorageItem(STORAGE_KEYS.MAP_ASSIGNMENTS, {});
      } else {
          // Load historical snapshot
          mapData = getStorageItem(`mapAssignments_${dateKey}`, {});
      }

      // Filter maps assigned to THIS manager
      const myMaps: string[] = [];
      Object.entries(mapData).forEach(([mapName, assignment]: [string, any]) => {
          if (assignment?.manager?.name === currentUser.name) {
              myMaps.push(mapName);
          }
      });
      
      setHistoricalMaps(myMaps);
      
      // Force tab to 'team' if viewing history
      if (!isToday) {
          setActiveTab('team');
      }

  }, [selectedDate, currentUser, consoleProfileId, isToday]);

  // Callback for children to update header stats
  const handleStatsUpdate = (newStats: TabStats) => {
    setStats(prev => ({ ...prev, ...newStats }));
  };

  const changeDate = (days: number) => {
      const newDate = addDays(selectedDate, days);
      if (newDate > getCurrentDate()) return; // Cannot go to future
      setSelectedDate(newDate);
  };

  if (loading) return <div className="flex justify-center items-center h-[100dvh] bg-gray-900"><Loader className="w-8 h-8 text-cps-blue animate-spin" /></div>;

  if (error || !currentUser || !consoleProfileId) {
    return (
      <div className="p-6 bg-gray-900 h-[100dvh]">
        <div className="bg-red-900/20 border border-red-700/50 p-4 rounded-lg text-red-200 flex items-center gap-3">
          <AlertCircle size={24} />
          <div>
            <h3 className="font-bold">Access Error</h3>
            <p>{error || "Unable to determine Route Manager context."}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] flex flex-col bg-gray-900 overflow-hidden">
      {/* --- COMMAND CENTER HEADER --- */}
      <div className="flex-none bg-gray-900 border-b border-gray-800 z-20 shadow-md">
        <div className="p-4 pb-0">
          {/* Top Row: Title, User, Date */}
          <div className="flex flex-col md:flex-row md:items-center justify-between mb-4 gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                <BookOpen className="text-cps-blue" /> 
                RM Logbook
              </h1>
              <p className="text-gray-400 text-xs mt-1">
                Managing as: <span className="text-white font-medium">{currentUser.name}</span>
              </p>
            </div>

            {/* Date Navigator */}
            <div className="flex items-center bg-gray-800 rounded-lg p-1 border border-gray-700">
                <button 
                    onClick={() => changeDate(-1)}
                    className="p-2 hover:bg-gray-700 rounded-md text-gray-400 hover:text-white"
                >
                    <TrendingUp className="rotate-180" size={16} /> {/* Left Arrowish */}
                </button>
                <div className="px-4 text-center">
                    <div className="text-xs text-gray-400 uppercase font-bold tracking-wider">Logbook Date</div>
                    <div className={`font-bold ${isToday ? 'text-green-400' : 'text-white'}`}>
                        {format(selectedDate, 'EEE, MMM do')}
                        {isToday && <span className="ml-2 text-[10px] bg-green-900/30 text-green-400 px-1.5 rounded border border-green-800">TODAY</span>}
                    </div>
                </div>
                <button 
                    onClick={() => changeDate(1)}
                    disabled={isToday}
                    className="p-2 hover:bg-gray-700 rounded-md text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
                >
                    <TrendingUp size={16} /> {/* Right Arrowish */}
                </button>
            </div>

            {/* Tabs (Hidden if History Mode) */}
            <div className="flex bg-gray-800 p-1 rounded-lg overflow-x-auto scrollbar-hide">
               <button onClick={() => setActiveTab('team')} className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap ${activeTab === 'team' ? 'bg-gray-700 text-white shadow-sm' : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'}`}>
                  <Users size={16} /> Team
               </button>
               {isToday && (
                   <>
                       <button onClick={() => setActiveTab('routes')} className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap ${activeTab === 'routes' ? 'bg-gray-700 text-white shadow-sm' : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'}`}>
                          <Map size={16} /> Routes
                       </button>
                       <button onClick={() => setActiveTab('bookings')} className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap ${activeTab === 'bookings' ? 'bg-gray-700 text-white shadow-sm' : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'}`}>
                          <BookOpen size={16} /> Bookings
                       </button>
                   </>
               )}
            </div>
          </div>

          {/* --- INFO & STATS BAR --- */}
          <div className="flex flex-col md:flex-row items-start md:items-center gap-4 mb-4">
              
              {/* Historical Context: Maps Assigned */}
              {!isToday && historicalMaps.length > 0 && (
                  <div className="flex items-center gap-2 text-xs bg-blue-900/20 text-blue-200 px-3 py-1.5 rounded border border-blue-800/50">
                      <Map size={14} className="text-blue-400" />
                      <span className="font-medium text-gray-400">Maps Assigned on {format(selectedDate, 'MMM do')}:</span>
                      <span className="text-white">{historicalMaps.join(', ')}</span>
                  </div>
              )}

              {/* Stats Pills */}
              <div className="flex items-center gap-6 text-sm text-gray-400 bg-gray-800/30 p-2 rounded border border-gray-800 overflow-x-auto scrollbar-hide flex-1">
                 {activeTab === 'team' && (
                   <>
                     <span className="text-white font-bold whitespace-nowrap flex items-center gap-1.5">
                        <CheckCircle size={14} className="text-green-500" />
                        {stats.totalCompleted || 0} <span className="text-gray-500 font-normal">Completed</span>
                     </span>
                     <span className="text-blue-400 font-bold whitespace-nowrap flex items-center gap-1.5">
                        <TrendingUp size={14} />
                        {stats.totalUpsells || 0} <span className="text-gray-500 font-normal">Upsells</span>
                     </span>
                     <span className="text-yellow-400 font-bold whitespace-nowrap flex items-center gap-1.5">
                        <Briefcase size={14} />
                        {stats.avgEquiv?.toFixed(2) || '0.00'} <span className="text-gray-500 font-normal">Avg EQ</span>
                     </span>
                   </>
                 )}
                 
                 {activeTab === 'routes' && (
                   <>
                     <span className="text-white font-bold whitespace-nowrap">
                        {stats.totalRoutes || 0} <span className="text-gray-500 font-normal">Total Routes</span>
                     </span>
                     <span className={`font-bold whitespace-nowrap flex items-center gap-1.5 ${stats.unassignedRoutes ? 'text-orange-400' : 'text-green-400'}`}>
                        {stats.unassignedRoutes ? <AlertTriangle size={14}/> : <CheckCircle size={14}/>}
                        {stats.unassignedRoutes || 0} <span className="text-gray-500 font-normal">Unassigned</span>
                     </span>
                   </>
                 )}
                 
                 {activeTab === 'bookings' && (
                   <>
                      <span className="text-white font-bold whitespace-nowrap">
                        {stats.totalBookings || 0} <span className="text-gray-500 font-normal">Total Bookings</span>
                      </span>
                      <span className={`font-bold whitespace-nowrap flex items-center gap-1.5 ${stats.unassignedBookings ? 'text-orange-400' : 'text-green-400'}`}>
                        {stats.unassignedBookings ? <AlertTriangle size={14}/> : <CheckCircle size={14}/>}
                        {stats.unassignedBookings || 0} <span className="text-gray-500 font-normal">Unassigned</span>
                     </span>
                   </>
                 )}
              </div>
          </div>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto bg-gray-900 p-4 custom-scrollbar">
        {activeTab === 'team' && (
          <RMTeamTab 
            managerName={currentUser.name} 
            consoleProfileId={consoleProfileId}
            onStatsUpdate={handleStatsUpdate}
            selectedDate={selectedDate} // Pass the date context
          />
        )}
        {activeTab === 'routes' && isToday && (
          <RMRoutesTab 
            managerId={currentUser.userId.toString()} 
            managerName={currentUser.name}            
            consoleProfileId={consoleProfileId}
            onStatsUpdate={handleStatsUpdate}
          />
        )}
        {activeTab === 'bookings' && isToday && (
           <RMBookingsTab 
             managerId={currentUser.userId.toString()} 
             managerName={currentUser.name}
             consoleProfileId={consoleProfileId}
             onStatsUpdate={handleStatsUpdate}
           />
        )}
      </div>
    </div>
  );
};

export default RMLogbook;