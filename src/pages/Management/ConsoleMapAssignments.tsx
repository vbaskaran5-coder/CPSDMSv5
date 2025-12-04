// src/pages/Management/ConsoleMapAssignments.tsx
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import {
  Search,
  Loader,
  ChevronDown,
  ChevronRight,
  ArrowUpDown,
  User,
  CheckCircle,
  AlertCircle,
  History,
  X,
  Briefcase,
  Shield
} from 'lucide-react';
import { ConsoleProfile, ManagementUser, UserPermissions } from '../../types';
import {
  getStorageItem,
  setStorageItem,
  STORAGE_KEYS,
  getSeasonConfigById,
} from '../../lib/localStorage';
import * as bookingHelpers from '../../lib/bookingStoreHelpers';
import { userService } from '../../lib/userService'; // Imported centralized service

// --- Types ---

interface RouteHistoryEntry {
  assigneeName: string;
  date: string;
}

interface RouteData {
  routeName: string;
  bookingCount: number;
  prepaidCount: number;
  totalValue: number;
  assignedToId: string | null;
  assignedToName: string | null;
  lastHistory: RouteHistoryEntry | null;
}

interface MapGroupData {
  mapName: string;
  group: string; // Region
  territory: string;
  routes: RouteData[];
  totalBookings: number;
  totalValue: number;
  unassignedCount: number;
  routesWithBookingsCount: number;
}

// Generic Interface for Dropdown Options
interface Assignee {
  id: string;       // User ID (as string)
  name: string;     // Full Name
  role: string;     // Title/Role
  initials: string;
  isAdmin: boolean;
}

type SortOption = 'alpha' | 'count' | 'region';

const ConsoleMapAssignments: React.FC = () => {
  const { consoleProfileId } = useParams<{ consoleProfileId: string }>();
  const numConsoleId = parseInt(consoleProfileId || '0', 10);

  // --- State ---
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seasonName, setSeasonName] = useState('');
  
  const [mapGroups, setMapGroups] = useState<MapGroupData[]>([]);
  
  // Holds Management Users
  const [potentialAssignees, setPotentialAssignees] = useState<Assignee[]>([]);
  
  // UI State
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<SortOption>('region'); 
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  
  // Modal State
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [targetName, setTargetName] = useState<string | null>(null); 
  const [targetType, setTargetType] = useState<'map' | 'route'>('map'); 
  const [targetIds, setTargetIds] = useState<string[]>([]); 
  const [assignSearchTerm, setAssignSearchTerm] = useState('');

  // --- Data Loading ---
  const loadData = useCallback(() => {
    setLoading(true);
    try {
      if (!numConsoleId) throw new Error("Invalid Profile ID");

      // 1. Load Profile & Season
      const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
      const profile = profiles.find(p => p.id === numConsoleId);
      
      if (!profile || !profile.activeSeasonHardcodedId) {
          throw new Error("No active season configured.");
      }
      
      const hcSeason = getSeasonConfigById(profile.activeSeasonHardcodedId);
      setSeasonName(hcSeason?.name || '');

      // 2. Load Territory Structure
      let regionPrefix = 'EAST';
      if (profile.region?.toUpperCase().includes('WEST')) regionPrefix = 'WEST';
      else if (profile.region?.toUpperCase().includes('CENTRAL')) regionPrefix = 'CENTRAL';

      const structureStr = localStorage.getItem(`${regionPrefix}_TERRITORY_STRUCTURE`);
      const metadataStr = localStorage.getItem(`${regionPrefix}_TERRITORY_METADATA`);
      
      if (!structureStr) throw new Error(`Territory structure not found for ${profile.region}.`);

      const structure = JSON.parse(structureStr);
      const metadata = metadataStr ? JSON.parse(metadataStr) : {};

      // 3. Load Data Sources
      const seasonBookings = bookingHelpers.getBookingsForConsoleSeason(numConsoleId, profile.activeSeasonHardcodedId);
      const routeAssignments = getStorageItem<Record<string, string>>(STORAGE_KEYS.ROUTE_ASSIGNMENTS, {}); 
      const routeHistory = getStorageItem<Record<string, RouteHistoryEntry>>('route_assignment_history', {}); 

      // 4. Load Management Users using Centralized Service
      const users = userService.getAllUsers();
      const permissions = userService.getAllPermissions();

      // Filter Users who have access to this console (or are Admins)
      const validAssignees: Assignee[] = [];
      users.forEach(u => {
          const perm = permissions.find(p => p.userId === u.userId);
          if (!perm) return;

          // Check if Admin or Linked to this Console
          const isLinked = perm.consoleProfileLinks.some(link => link.consoleProfileId === numConsoleId);
          const isAdmin = perm.admin.canManageTerritoryAndBookings || perm.admin.canManageConsoles; 

          // Include if they are an admin OR if they are linked to this console
          if (isLinked || isAdmin) {
              // Generate Initials safely
              const nameParts = u.name.trim().split(' ');
              const first = nameParts[0] ? nameParts[0][0] : '';
              const last = nameParts.length > 1 ? nameParts[nameParts.length - 1][0] : '';
              const initials = (first + last).toUpperCase() || u.name.substring(0, 2).toUpperCase();

              validAssignees.push({
                  id: u.userId.toString(), // Use ID as string for consistency
                  name: u.name,
                  role: u.title || 'Manager',
                  initials: initials,
                  isAdmin: isAdmin
              });
          }
      });
      setPotentialAssignees(validAssignees);

      // 5. Build Groups (Master Maps) -> Routes
      const groups: MapGroupData[] = [];
      const terrAssignments = getStorageItem<Record<string, number[]>>(STORAGE_KEYS.TERRITORY_ASSIGNMENTS, {});

      Object.keys(structure).forEach(groupName => {
          const maps = structure[groupName];
          Object.keys(maps).forEach(mapName => {
              // Only show maps assigned to THIS console
              const assignedProfileIds = terrAssignments[mapName];
              if (Array.isArray(assignedProfileIds) && assignedProfileIds.includes(numConsoleId)) {
                  
                  const routeNames: string[] = maps[mapName] || [];
                  const routesData: RouteData[] = [];
                  let mapTotalBookings = 0;
                  let mapTotalValue = 0;
                  let unassignedRoutes = 0;
                  let routesWithBookingsCount = 0;

                  routeNames.forEach(route => {
                      const routeBookings = seasonBookings.filter(b => b['Route Number'] === route && b.Status !== 'cancelled' && !b.Completed);
                      
                      let rVal = 0;
                      let rPre = 0;
                      
                      routeBookings.forEach(b => {
                          const price = parseFloat((b.Price || '0').replace(/[^0-9.]/g, '')) || 0;
                          rVal += price;
                          if (b.Prepaid === 'x') rPre++;
                      });

                      const assigneeId = routeAssignments[route] || null;
                      let assigneeName = null;

                      // Lookup Name from Management Users List
                      if (assigneeId) {
                          const assignee = validAssignees.find(u => u.id === assigneeId);
                          if (assignee) {
                              assigneeName = assignee.name;
                          } else {
                              assigneeName = 'Unknown User'; // Fallback if user deleted
                          }
                      } else {
                          unassignedRoutes++;
                      }

                      if (routeBookings.length > 0) {
                          routesWithBookingsCount++;
                      }

                      routesData.push({
                          routeName: route,
                          bookingCount: routeBookings.length,
                          prepaidCount: rPre,
                          totalValue: rVal,
                          assignedToId: assigneeId,
                          assignedToName: assigneeName,
                          lastHistory: routeHistory[route] || null
                      });

                      mapTotalBookings += routeBookings.length;
                      mapTotalValue += rVal;
                  });

                  if (routesData.length > 0) {
                      groups.push({
                          mapName: mapName,
                          group: groupName,
                          territory: metadata[mapName]?.territory || 'Unassigned',
                          routes: routesData.sort((a, b) => a.routeName.localeCompare(b.routeName)),
                          totalBookings: mapTotalBookings,
                          totalValue: mapTotalValue,
                          unassignedCount: unassignedRoutes,
                          routesWithBookingsCount: routesWithBookingsCount
                      });
                  }
              }
          });
      });

      setMapGroups(groups);

    } catch (err) {
      console.error("Load Error:", err);
      setError(err instanceof Error ? err.message : "Failed to load data.");
    } finally {
      setLoading(false);
    }
  }, [numConsoleId]);

  useEffect(() => {
    loadData();
    const handleUpdate = (e: any) => {
       if (e.detail?.key === STORAGE_KEYS.ROUTE_ASSIGNMENTS || e.detail?.key?.startsWith('bookings_')) {
           loadData();
       }
    };
    window.addEventListener('storageUpdated', handleUpdate);
    return () => window.removeEventListener('storageUpdated', handleUpdate);
  }, [loadData]);


  // --- Filtering & Sorting ---
  const filteredGroups = useMemo(() => {
      let filtered = mapGroups;

      if (searchTerm) {
          const lower = searchTerm.toLowerCase();
          filtered = filtered.filter(g => 
             g.mapName.toLowerCase().includes(lower) || 
             g.routes.some(r => r.routeName.toLowerCase().includes(lower))
          );
      }

      return filtered.sort((a, b) => {
          if (sortOption === 'count') return b.totalBookings - a.totalBookings;
          if (sortOption === 'region') {
              if (a.group !== b.group) return a.group.localeCompare(b.group);
              if (a.territory !== b.territory) return a.territory.localeCompare(b.territory);
              return a.mapName.localeCompare(b.mapName);
          }
          return a.mapName.localeCompare(b.mapName);
      });
  }, [mapGroups, searchTerm, sortOption]);
  
  // --- Filtered Users for Modal ---
  const filteredAssignees = useMemo(() => {
      if (!assignSearchTerm) return potentialAssignees;
      const lower = assignSearchTerm.toLowerCase();
      return potentialAssignees.filter(u => 
         u.name.toLowerCase().includes(lower) ||
         u.role.toLowerCase().includes(lower)
      );
  }, [potentialAssignees, assignSearchTerm]);


  // --- Handlers ---
  const toggleGroup = (mapName: string) => {
      const newExpanded = new Set(expandedGroups);
      if (newExpanded.has(mapName)) newExpanded.delete(mapName);
      else newExpanded.add(mapName);
      setExpandedGroups(newExpanded);
  };

  const openAssignModal = (type: 'map' | 'route', name: string, ids: string[]) => {
      setTargetType(type);
      setTargetName(name);
      setTargetIds(ids);
      setAssignSearchTerm(''); 
      setShowAssignModal(true);
  };

  const handleAssignConfirm = (userId: string | null) => {
      const currentAssignments = getStorageItem<Record<string, string>>(STORAGE_KEYS.ROUTE_ASSIGNMENTS, {});
      const historyLog = getStorageItem<Record<string, RouteHistoryEntry>>('route_assignment_history', {});
      const date = new Date().toISOString().split('T')[0];

      // Look up user details for history
      let assigneeName = '';
      if (userId) {
          const user = potentialAssignees.find(u => u.id === userId);
          if (user) {
              assigneeName = user.name;
          }
      }
      
      targetIds.forEach(route => {
          if (userId) {
              currentAssignments[route] = userId;
              // Update history
              historyLog[route] = {
                  assigneeName: assigneeName,
                  date: date
              };
          } else {
              delete currentAssignments[route];
          }
      });

      setStorageItem(STORAGE_KEYS.ROUTE_ASSIGNMENTS, currentAssignments);
      setStorageItem('route_assignment_history', historyLog);
      setShowAssignModal(false);
  };

  // --- Render ---
  if (loading) return <div className="flex justify-center items-center h-64"><Loader className="animate-spin text-cps-blue" /></div>;
  if (error) return <div className="p-6 text-center text-red-400">{error}</div>;

  return (
    <div className="h-full flex flex-col bg-gray-900 text-gray-100 overflow-hidden">
        
        {/* --- Header --- */}
        <div className="flex-none bg-gray-900 border-b border-gray-800 z-20 shadow-md p-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-4 gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-white">Map Assignments</h1>
                    <p className="text-xs text-gray-400 mt-0.5">Route Management for {seasonName}</p>
                </div>
                
                <div className="flex items-center gap-3">
                    {/* Sort */}
                    <div className="flex items-center gap-2 bg-gray-800 px-3 py-1.5 rounded-lg border border-gray-700">
                        <ArrowUpDown size={14} className="text-gray-400" />
                        <select 
                            value={sortOption} 
                            onChange={(e) => setSortOption(e.target.value as SortOption)}
                            className="bg-transparent text-xs text-gray-300 focus:outline-none"
                        >
                            <option value="alpha">Alphabetical</option>
                            <option value="region">Region / Territory</option>
                            <option value="count">Highest Bookings</option>
                        </select>
                    </div>

                    {/* Search */}
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                        <input
                            type="text"
                            placeholder="Search maps or routes..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="bg-gray-800 border border-gray-700 rounded-lg pl-9 pr-4 py-1.5 text-sm text-white focus:ring-1 focus:ring-cps-blue focus:border-cps-blue transition-colors w-64"
                        />
                    </div>
                </div>
            </div>
        </div>

        {/* --- Body --- */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar">
            {filteredGroups.length === 0 ? (
                <div className="text-center text-gray-500 py-20">No maps found.</div>
            ) : (
                filteredGroups.map(group => {
                    const isOpen = expandedGroups.has(group.mapName);
                    const isFullyAssigned = group.unassignedCount === 0 && group.routes.length > 0;
                    const isPartiallyAssigned = group.unassignedCount < group.routes.length && group.unassignedCount > 0;

                    return (
                        <div key={group.mapName} className="bg-gray-800 border border-gray-700 rounded-lg overflow-hidden shadow-sm transition-all">
                            
                            {/* Group Header */}
                            <div 
                                onClick={() => toggleGroup(group.mapName)}
                                className="flex items-center justify-between p-3 bg-gray-800 hover:bg-gray-750 cursor-pointer border-b border-gray-700/50 select-none"
                            >
                                <div className="flex items-center gap-3 flex-1">
                                    {isOpen ? <ChevronDown size={18} className="text-gray-400"/> : <ChevronRight size={18} className="text-gray-400"/>}
                                    
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h3 className="font-bold text-gray-200 text-sm">{group.mapName}</h3>
                                            {isFullyAssigned && <CheckCircle size={14} className="text-green-500"/>}
                                            {isPartiallyAssigned && <AlertCircle size={14} className="text-yellow-500"/>}
                                        </div>
                                        <p className="text-[10px] text-gray-500">{group.territory} &gt; {group.group}</p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-6">
                                    <div className="text-right text-xs">
                                        <div className="flex items-center justify-end gap-2">
                                            <span className="text-white font-medium">{group.totalBookings} Bookings</span>
                                            {group.routesWithBookingsCount > 0 && (
                                                <span className="text-[10px] text-blue-400 bg-blue-900/30 px-1.5 rounded">
                                                    on {group.routesWithBookingsCount} Rts
                                                </span>
                                            )}
                                        </div>
                                        <span className="text-gray-500 text-[10px] block mt-0.5">{group.routes.length} Total Routes</span>
                                    </div>

                                    <button 
                                        onClick={(e) => { 
                                            e.stopPropagation(); 
                                            openAssignModal('map', group.mapName, group.routes.map(r => r.routeName));
                                        }}
                                        className="px-3 py-1.5 bg-gray-700 hover:bg-blue-900/50 hover:text-blue-200 hover:border-blue-700 border border-gray-600 text-gray-300 rounded text-xs font-medium transition-all"
                                    >
                                        Assign All
                                    </button>
                                </div>
                            </div>

                            {/* Route List (Expanded) */}
                            {isOpen && (
                                <div className="bg-gray-900/30 divide-y divide-gray-700/50">
                                    {group.routes.map(route => {
                                        const hasBookings = route.bookingCount > 0;

                                        return (
                                            <div 
                                                key={route.routeName} 
                                                className={`flex items-center justify-between py-2 px-4 transition-colors text-xs 
                                                    ${hasBookings ? 'bg-blue-900/10 hover:bg-blue-900/20' : 'hover:bg-gray-800/50'}
                                                `}
                                            >
                                                {/* Col 1: Route Badge */}
                                                <div className="w-24 shrink-0">
                                                    <span className={`inline-block px-2 py-0.5 rounded font-mono text-[11px] border font-bold
                                                        ${hasBookings 
                                                            ? 'bg-blue-600 text-white border-blue-500' 
                                                            : 'bg-gray-700 text-gray-400 border-gray-600'}
                                                    `}>
                                                        {route.routeName}
                                                    </span>
                                                </div>

                                                {/* Col 2: Stats */}
                                                <div className="flex-1 flex items-center gap-4">
                                                    <div className="flex items-center gap-2">
                                                        <span className={`font-medium ${hasBookings ? 'text-white' : 'text-gray-500'}`}>
                                                            {route.bookingCount} Bookings
                                                        </span>
                                                        {route.prepaidCount > 0 && <span className="text-green-500 text-[10px]">({route.prepaidCount} PP)</span>}
                                                    </div>
                                                </div>

                                                {/* Col 3: Assignment & History */}
                                                <div className="w-64 shrink-0 flex flex-col justify-center text-[11px]">
                                                    {route.assignedToId ? (
                                                        <div className="flex items-center gap-2 text-green-400">
                                                            <User size={12} />
                                                            <span className="font-medium">{route.assignedToName}</span>
                                                        </div>
                                                    ) : route.lastHistory ? (
                                                        <div className="flex items-center gap-1 text-gray-500" title={`Last assigned on ${route.lastHistory.date}`}>
                                                            <History size={10} />
                                                            <span>Last: {route.lastHistory.assigneeName}</span>
                                                        </div>
                                                    ) : (
                                                        <span className="text-gray-600 italic flex items-center gap-1">
                                                            <AlertCircle size={10}/> Unassigned
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Col 4: Action */}
                                                <div className="w-24 shrink-0 text-right">
                                                    <button 
                                                        onClick={() => openAssignModal('route', route.routeName, [route.routeName])}
                                                        className="text-blue-400 hover:text-white hover:underline font-medium"
                                                    >
                                                        {route.assignedToId ? 'Reassign' : 'Assign'}
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                    {group.routes.length === 0 && (
                                        <div className="p-3 text-center text-gray-500 italic text-xs">No routes defined.</div>
                                    )}
                                </div>
                            )}
                        </div>
                    );
             })
         )}
        </div>

        {/* Assign Modal */}
        {showAssignModal && (
            <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4 backdrop-blur-sm animate-fade-in">
                <div className="bg-gray-800 rounded-lg border border-gray-700 shadow-2xl w-full max-w-md flex flex-col max-h-[80vh]">
                    <div className="p-4 border-b border-gray-700 flex justify-between items-center">
                        <div>
                            <h3 className="text-lg font-bold text-white">Assign {targetType === 'map' ? 'Map' : 'Route'}</h3>
                            <p className="text-xs text-gray-400 mt-0.5">{targetName}</p>
                        </div>
                        <button onClick={() => setShowAssignModal(false)}><X size={20} className="text-gray-400 hover:text-white"/></button>
                    </div>
                    
                    {/* Search Bar */}
                    <div className="p-3 border-b border-gray-700">
                        <div className="relative">
                             <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                             <input 
                                 type="text" 
                                 placeholder="Search manager..." 
                                 value={assignSearchTerm}
                                 onChange={(e) => setAssignSearchTerm(e.target.value)}
                                 className="w-full bg-gray-900 border border-gray-600 rounded px-9 py-2 text-sm text-white focus:border-cps-blue focus:ring-1 focus:ring-cps-blue"
                             />
                        </div>
                    </div>
                    
                    <div className="p-2 overflow-y-auto custom-scrollbar flex-1">
                        <button 
                            onClick={() => handleAssignConfirm(null)}
                            className="w-full text-left px-4 py-3 text-red-400 hover:bg-red-900/20 rounded transition-colors mb-2 flex items-center gap-2"
                        >
                            <X size={16}/> Unassign {targetType === 'map' ? 'All Routes' : 'Route'}
                        </button>
                        
                        {filteredAssignees.map(user => (
                            <button
                                key={user.id}
                                onClick={() => handleAssignConfirm(user.id)}
                                className="w-full text-left px-4 py-3 text-gray-300 hover:bg-gray-700 rounded transition-colors border-b border-gray-700/50 last:border-0 flex justify-between items-center group"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-full bg-gray-600 flex items-center justify-center text-xs font-bold text-white">
                                        {user.initials}
                                    </div>
                                    <div>
                                        <p className="font-medium text-gray-200">{user.name}</p>
                                        <p className="text-[10px] text-gray-500 flex items-center gap-1">
                                            {user.isAdmin ? <Shield size={10} className="text-yellow-500"/> : <Briefcase size={10} />} 
                                            {user.role}
                                        </p>
                                    </div>
                                </div>
                                <span className="text-xs text-cps-blue opacity-0 group-hover:opacity-100 transition-opacity font-bold">Select</span>
                            </button>
                        ))}
                        {filteredAssignees.length === 0 && (
                            <p className="text-center text-gray-500 py-4">No matching managers found.</p>
                        )}
                    </div>
                </div>
            </div>
        )}
    </div>
  );
};

export default ConsoleMapAssignments;