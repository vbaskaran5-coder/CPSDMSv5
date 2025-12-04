// src/pages/Management/components/RMRoutesTab.tsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AlertCircle, X, CheckCircle, Clock } from 'lucide-react';
import { getStorageItem, STORAGE_KEYS } from '../../../lib/localStorage';
import { ConsoleProfile, Worker } from '../../../types';
import { TabStats } from '../RMLogbook';
import { bookingService } from '../../../lib/bookingService';
import { workerService } from '../../../lib/workerService';

// Key for Route -> Contractor assignments (Now synced via BookingService side-effects)
const CONTRACTOR_ASSIGNMENTS_KEY = 'contractor_route_assignments';

interface Route {
  routeNumber: string;
  totalBookings: number;
  prepaidBookings: number;
  totalValue: number;
  contractCounts: Record<string, number>;
  assignedTo: string | null;
  status: 'in-progress' | 'completed';
}

interface RMRoutesTabProps {
  managerId: string;
  managerName: string;
  consoleProfileId: number;
  onStatsUpdate: (stats: TabStats) => void;
}

const RMRoutesTab: React.FC<RMRoutesTabProps> = ({ managerId, managerName, consoleProfileId, onStatsUpdate }) => {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [contractors, setContractors] = useState<Worker[]>([]); // List of my workers
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);

      const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
      const profile = profiles.find(p => p.id === consoleProfileId);
      if (!profile || !profile.activeSeasonHardcodedId) throw new Error('Active season not configured.');

      // 1. Identify My Routes (Assigned to Me as Manager)
      const routeAssignments = getStorageItem<Record<string, string>>(STORAGE_KEYS.ROUTE_ASSIGNMENTS, {});
      const mapAssignments = getStorageItem(STORAGE_KEYS.MAP_ASSIGNMENTS, {});
      const myRoutes = new Set<string>();

      // From Map Assignments
      Object.keys(mapAssignments).forEach(key => {
          const assignment = mapAssignments[key] as { manager?: { name?: string } };
          if (assignment?.manager?.name === managerName) {
             // Expand map to routes
             let regionPrefix = 'EAST';
             if (profile.region?.toUpperCase().includes('WEST')) regionPrefix = 'WEST';
             else if (profile.region?.toUpperCase().includes('CENTRAL')) regionPrefix = 'CENTRAL';
             const structureStr = localStorage.getItem(`${regionPrefix}_TERRITORY_STRUCTURE`);
             const structure = structureStr ? JSON.parse(structureStr) : {};

             const groupName = Object.keys(structure).find(g => structure[g][key]);
             if (groupName) {
                 const routes = structure[groupName][key] || [];
                 routes.forEach((r: string) => myRoutes.add(r));
             }
          }
      });

      // From Direct Route Assignments
      Object.entries(routeAssignments).forEach(([route, userId]) => {
          if (userId === managerId) myRoutes.add(route);
      });

      // 2. Load Contractor Assignments (Route -> Worker)
      const contractorAssignments = getStorageItem<Record<string, string>>(CONTRACTOR_ASSIGNMENTS_KEY, {});

      // 3. Load Bookings via Service
      const allBookings = bookingService.getBookingsForConsole(consoleProfileId, profile.activeSeasonHardcodedId);
      const relevantBookings = allBookings.filter(b => b['Route Number'] && myRoutes.has(b['Route Number']));

      const parsePrice = (p: string | undefined) => {
        if (!p) return 0;
        const clean = p.replace(/[^0-9.-]/g, '');
        return parseFloat(clean) || 0;
      };

      // 4. Build Route Data
      const routesData: Route[] = Array.from(myRoutes).map(routeNumber => {
          const routeBookings = relevantBookings.filter(b => b['Route Number'] === routeNumber);
          const completed = routeBookings.filter(b => b['Completed'] === 'x');
          const prepaid = routeBookings.filter(b => b['Prepaid'] === 'x');
          
          let totalValue = 0;
          const contractCounts: Record<string, number> = {};

          routeBookings.forEach(b => {
               const priceStr = b.Price || '';
               const match = priceStr.match(/^([A-Z]+)/);
               if (match && match[1]) {
                   const code = match[1];
                   contractCounts[code] = (contractCounts[code] || 0) + 1;
               } else {
                   totalValue += parsePrice(b['Price']);
               }
          });

          // Determine Assignment: Check persistent list first, then bookings
          let workerId = contractorAssignments[routeNumber] || null;
          if (!workerId && routeBookings.length > 0) {
              workerId = routeBookings[0]['Contractor Number'] || null;
          }

          return {
              routeNumber,
              totalBookings: routeBookings.length,
              prepaidBookings: prepaid.length,
              totalValue,
              contractCounts,
              assignedTo: workerId,
              status: (routeBookings.length > 0 && completed.length === routeBookings.length) ? 'completed' : 'in-progress'
          };
      });

      routesData.sort((a, b) => {
           // Sort unassigned to top
           if (!a.assignedTo && b.assignedTo) return -1;
           if (a.assignedTo && !b.assignedTo) return 1;
           return b.totalValue - a.totalValue;
      });

      setRoutes(routesData);

      // 5. Load My Team (Workers) via Service
      const allWorkers = workerService.getAllWorkers();
      const myTeam = allWorkers.filter(w => w.routeManager?.name?.toLowerCase() === managerName.toLowerCase());
      setContractors(myTeam);

      // Update Stats
      const unassignedCount = routesData.filter(r => !r.assignedTo).length;
      onStatsUpdate({ unassignedRoutes: unassignedCount, totalRoutes: routesData.length });

    } catch (err) {
      console.error('Error loading routes:', err);
      setError(err instanceof Error ? err.message : 'Failed to load routes.');
    } finally {
      setLoading(false);
    }
  }, [managerId, managerName, consoleProfileId, onStatsUpdate]);

  useEffect(() => {
    loadData();
    const handleUpdate = (e: any) => { if (e.detail?.key) loadData(); };
    window.addEventListener('storageUpdated', handleUpdate);
    return () => window.removeEventListener('storageUpdated', handleUpdate);
  }, [loadData]);

  const assignContractor = (routeNumber: string, contractorId: string | null) => {
    try {
      // 1. Update Bookings using Service (Which handles side-effects like persistent route map)
      const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
      const profile = profiles.find(p => p.id === consoleProfileId);
      
      if (profile?.activeSeasonHardcodedId) {
         const allBookings = bookingService.getBookingsForConsole(consoleProfileId, profile.activeSeasonHardcodedId);
         const routeBookings = allBookings.filter(b => b['Route Number'] === routeNumber);
         
         // Update every booking in the route
         routeBookings.forEach(booking => {
            bookingService.updateBooking(
                profile.activeSeasonHardcodedId!,
                booking['Booking ID'],
                { 'Contractor Number': contractorId || undefined }
            );
         });
      }
      
      setSelectedRoute(null);
      loadData(); // Refresh UI
    } catch (e) {
      console.error("Assignment Error", e);
      setError("Failed to assign route.");
    }
  };

  const getContractorInitials = (id: string | null) => {
    if (!id) return '';
    const c = contractors.find(x => x.contractorId === id);
    if (!c) return '?';
    return `${c.firstName[0] || ''}${c.lastName[0] || ''}`;
  };

  const getContractorName = (id: string) => {
      const c = contractors.find(x => x.contractorId === id);
      return c ? `${c.firstName} ${c.lastName}` : 'Unknown';
  };

  // --- SORTING LOGIC ---
  const sortedContractors = useMemo(() => {
    return [...contractors].sort((a, b) => {
        // 1. Availability: Showed up today? (Priority)
        if (a.showed && !b.showed) return -1;
        if (!a.showed && b.showed) return 1;

        // 2. Workload: Least routes first
        const routesA = routes.filter(r => r.assignedTo === a.contractorId).length;
        const routesB = routes.filter(r => r.assignedTo === b.contractorId).length;
        if (routesA !== routesB) return routesA - routesB;

        // 3. Alphabetical
        return a.firstName.localeCompare(b.firstName);
    });
  }, [contractors, routes]);

  const getContractorRouteCount = (contractorId: string) => {
      return routes.filter(r => r.assignedTo === contractorId).length;
  };

  if (loading) return <div className="text-center text-cps-blue animate-pulse mt-8">Loading Routes...</div>;
  if (error) return <div className="text-red-400 text-center mt-8">{error}</div>;

  return (
    <div className="max-w-6xl mx-auto pb-12">
       {routes.length === 0 ? <div className="text-center text-gray-500 py-10">No routes assigned to you.</div> : (
         <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
             {routes.map(route => (
                 <div key={route.routeNumber} className={`bg-gray-800 p-4 rounded-lg border cursor-pointer hover:bg-gray-700 transition-colors ${route.assignedTo ? 'border-cps-blue/30' : 'border-gray-700'}`} onClick={() => setSelectedRoute(route.routeNumber)}>
                     <div className="flex justify-between items-start mb-3">
                        <h3 className="text-xl font-bold text-white">{route.routeNumber}</h3>
                        <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${route.assignedTo ? 'bg-cps-blue text-white' : 'bg-gray-700 text-gray-500'}`}>
                            {getContractorInitials(route.assignedTo)}
                        </div>
                     </div>
                     
                     <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs text-gray-400">
                           <span>{route.totalBookings} Bookings</span>
                           {route.prepaidBookings > 0 && <span className="text-green-500 font-medium">{route.prepaidBookings} PP</span>}
                        </div>

                        {/* Contract Badges */}
                        <div className="flex flex-wrap gap-1 mt-2">
                           {route.totalValue > 0 && <span className="text-[10px] bg-gray-700 text-cps-yellow px-1.5 py-0.5 rounded font-mono">${route.totalValue.toFixed(0)}</span>}
                           {Object.entries(route.contractCounts).map(([code, count]) => (
                               <span key={code} className="text-[10px] bg-purple-900/30 text-purple-300 px-1.5 py-0.5 rounded">{count}{code}</span>
                           ))}
                        </div>
                        
                        {route.assignedTo ? (
                             <div className="mt-2 text-xs text-green-400 truncate">
                                {getContractorName(route.assignedTo)}
                             </div>
                        ) : (
                             <div className="mt-2 text-xs text-red-400 italic">Unassigned</div>
                        )}
                     </div>
                 </div>
             ))}
         </div>
       )}

       {selectedRoute && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 rounded-lg p-4 w-full max-w-sm animate-fade-in border border-gray-700 shadow-xl">
             <div className="flex justify-between items-center mb-4 border-b border-gray-700 pb-2">
               <h3 className="text-lg font-bold text-white">Assign {selectedRoute}</h3>
               <button onClick={() => setSelectedRoute(null)}><X className="text-gray-400 hover:text-white" /></button>
             </div>
             <div className="max-h-64 overflow-y-auto space-y-1 custom-scrollbar pr-1">
                <button onClick={() => assignContractor(selectedRoute, null)} className="w-full text-left px-3 py-2 text-red-300 hover:bg-red-900/20 rounded text-xs flex items-center gap-2 mb-2">
                   <AlertCircle size={14}/> Unassign Current
                </button>
                {sortedContractors.map(c => {
                  const currentRoutes = getContractorRouteCount(c.contractorId);
                  const isAvailable = c.showed;
                  
                  return (
                    <button 
                      key={c.contractorId}
                      onClick={() => assignContractor(selectedRoute, c.contractorId)}
                      className={`w-full text-left px-3 py-2 rounded flex justify-between items-center text-xs border border-transparent 
                        ${isAvailable ? 'text-gray-200 hover:bg-gray-700 hover:border-gray-600' : 'text-gray-500 hover:bg-gray-800'}`}
                    >
                      <div className="flex items-center gap-2">
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white ${isAvailable ? 'bg-gray-600' : 'bg-gray-800 border border-gray-700'}`}>
                              {c.firstName[0]}{c.lastName[0]}
                          </div>
                          <div>
                            <span>{c.firstName} {c.lastName}</span>
                            {!isAvailable && <span className="ml-2 text-[9px] text-red-500">(Absent)</span>}
                          </div>
                      </div>
                      <div className="flex items-center gap-2">
                          {c.status === 'Alumni' && <span className="text-[9px] bg-purple-900/50 text-purple-300 px-1 rounded">ALUM</span>}
                          {currentRoutes > 0 && (
                              <span className="text-[9px] bg-blue-900/40 text-blue-300 px-1.5 py-0.5 rounded-full">
                                  {currentRoutes} Route{currentRoutes !== 1 ? 's' : ''}
                              </span>
                          )}
                          {currentRoutes === 0 && isAvailable && (
                              <span className="text-[9px] text-green-400 flex items-center gap-1">
                                  <CheckCircle size={10} /> Free
                              </span>
                          )}
                      </div>
                    </button>
                  );
                })}
                {contractors.length === 0 && <p className="text-center text-gray-500 py-4 text-xs">No workers in your team.</p>}
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RMRoutesTab;