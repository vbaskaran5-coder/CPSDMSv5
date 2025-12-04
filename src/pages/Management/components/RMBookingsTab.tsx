// src/pages/Management/components/RMBookingsTab.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { Loader, X, Phone, Mail, Check, User, AlertCircle } from 'lucide-react';
import {
  getStorageItem,
  STORAGE_KEYS,
  getSeasonConfigById,
} from '../../../lib/localStorage';
import { MasterBooking, Worker, ConsoleProfile } from '../../../types';
import { bookingService } from '../../../lib/bookingService';
import { workerService } from '../../../lib/workerService';
import { TabStats } from '../RMLogbook';

interface RMBookingsTabProps {
  managerId: string;
  managerName: string;
  consoleProfileId: number;
  onStatsUpdate: (stats: TabStats) => void;
}

// --- Helper: Service Badge Logic ---
const getServiceBadges = (booking: MasterBooking, region: string, seasonName: string = ''): string[] => {
  const badges = new Set<string>();
  const price = (booking.Price || '').toUpperCase();
  const notes = (booking['Log Sheet Notes'] || '').toUpperCase();
  const regionUpper = region.toUpperCase();
  
  const bracketMatch = notes.match(/\[(.*?)\]/);
  const noteMarkers = bracketMatch ? bracketMatch[1].split(',').map(s => s.trim()) : [];
  const hasMarker = (code: string) => noteMarkers.includes(code);

  if (regionUpper.includes('WEST')) {
    if (seasonName.includes('Aeration')) badges.add('A');

    // Packages
    if (price.startsWith('AFSL')) { badges.add('A'); badges.add('F'); badges.add('S'); badges.add('L'); }
    else if (price.startsWith('FSL')) { badges.add('F'); badges.add('S'); badges.add('L'); }
    else if (price.startsWith('SP')) { badges.add('SP'); }
    else if (price.startsWith('RJ')) { badges.add('RJ'); }

    // Markers
    if (hasMarker('A')) badges.add('A');
    if (hasMarker('D')) badges.add('D');
    if (hasMarker('F')) badges.add('F');
    if (hasMarker('S')) badges.add('S');
    if (hasMarker('L')) badges.add('L');
    
    // Grub
    if (hasMarker('SGR') || hasMarker('SG') || price.startsWith('SGR')) badges.add('SG');
    if (hasMarker('FGR') || hasMarker('FG') || price.startsWith('FGR')) badges.add('FG');
  } 
  else if (regionUpper.includes('EAST')) {
    if (seasonName.includes('Aeration')) badges.add('A');
    if (price.startsWith('DWS') || hasMarker('DWS') || hasMarker('DW') || seasonName.includes('Sealing')) {
        if (!badges.has('R') && !price.startsWith('R') && !hasMarker('R')) badges.add('DW'); 
    }
    if (price.startsWith('R') || hasMarker('RAMP') || hasMarker('R')) {
        badges.add('R');
        if (badges.has('DW')) badges.delete('DW'); 
    }
  } 
  else if (regionUpper.includes('CENTRAL')) {
    if (seasonName.includes('Aeration')) badges.add('A');
    if (price.startsWith('WW') || hasMarker('WW') || hasMarker('W') || seasonName.includes('Cleaning')) {
        badges.add('W');
    }
  }

  if (badges.size === 0 && price === 'A') badges.add('A');

  const order = ['A', 'D', 'F', 'S', 'L', 'SG', 'FG', 'DW', 'R', 'W', 'SP', 'RJ'];
  return Array.from(badges).sort((a, b) => order.indexOf(a) - order.indexOf(b));
};

const getFeatureBadges = (booking: MasterBooking) => {
  const features = [];
  if (booking['Call First']?.toLowerCase() === 'x') features.push({ label: 'CF', color: 'bg-pink-600 text-white border-pink-500' });
  if (booking['Gate']?.toLowerCase() === 'x') features.push({ label: 'LG', color: 'bg-orange-600 text-white border-orange-500' }); 
  if (booking['Must be home']?.toLowerCase() === 'x') features.push({ label: 'MBH', color: 'bg-purple-600 text-white border-purple-500' });
  if (booking['Sprinkler']?.toLowerCase() === 'x') features.push({ label: 'SS', color: 'bg-blue-600 text-white border-blue-500' });
  if (booking['Second Run']?.toLowerCase() === 'x') features.push({ label: '2ND', color: 'bg-red-600 text-white border-red-500' });
  return features;
};

const getServiceBadgeColor = (code: string) => {
  switch (code) {
    case 'A': return 'bg-blue-600 text-white border-blue-500';
    case 'D': return 'bg-orange-600 text-white border-orange-500';
    case 'F': return 'bg-green-600 text-white border-green-500';
    case 'S': return 'bg-yellow-500 text-black border-yellow-400';
    case 'L': return 'bg-stone-500 text-white border-stone-400';
    case 'SG': case 'FG': return 'bg-red-600 text-white border-red-500';
    case 'DW': return 'bg-slate-700 text-white border-slate-600';
    case 'R': return 'bg-zinc-800 text-white border-zinc-600';
    case 'W': return 'bg-cyan-600 text-white border-cyan-500';
    case 'SP': return 'bg-purple-600 text-white border-purple-500';
    case 'RJ': return 'bg-indigo-600 text-white border-indigo-500';
    default: return 'bg-gray-600 text-gray-200 border-gray-500';
  }
};

const copyToClipboard = (text: string) => {
  navigator.clipboard.writeText(text);
};

const RMBookingsTab: React.FC<RMBookingsTabProps> = ({ managerId, managerName, consoleProfileId, onStatsUpdate }) => {
  const [bookings, setBookings] = useState<MasterBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<MasterBooking | null>(null);
  const [availableWorkers, setAvailableWorkers] = useState<Worker[]>([]);
  const [currentProfile, setCurrentProfile] = useState<ConsoleProfile | null>(null);
  const [copiedState, setCopiedState] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // 1. Load Profile
      const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
      const profile = profiles.find(p => p.id === consoleProfileId);
      if (!profile || !profile.activeSeasonHardcodedId) throw new Error('Active season not configured.');
      setCurrentProfile(profile);
      
      // 2. Determine Assigned Maps/Routes for this RM
      const mapAssignments = getStorageItem(STORAGE_KEYS.MAP_ASSIGNMENTS, {});
      const routeAssignments = getStorageItem<Record<string, string>>(STORAGE_KEYS.ROUTE_ASSIGNMENTS, {});
      const assignedRoutes = new Set<string>();

      // From Map Assignments
      const mapKeys = Object.keys(mapAssignments).filter(key => {
          const assignment = mapAssignments[key] as { manager?: { name?: string } };
          return assignment?.manager?.name === managerName;
      });

      // From Direct Route Assignments
      Object.entries(routeAssignments).forEach(([route, userId]) => {
          if (userId === managerId) assignedRoutes.add(route);
      });

      // 3. Expand Maps to Routes
      let regionPrefix = 'EAST';
      if (profile.region?.toUpperCase().includes('WEST')) regionPrefix = 'WEST';
      else if (profile.region?.toUpperCase().includes('CENTRAL')) regionPrefix = 'CENTRAL';

      const structureStr = localStorage.getItem(`${regionPrefix}_TERRITORY_STRUCTURE`);
      const structure = structureStr ? JSON.parse(structureStr) : {};

      const allMaps = new Set<string>();
      Object.values(structure as Record<string, Record<string, string[]>>).forEach(group => 
          Object.keys(group).forEach(map => allMaps.add(map))
      );

      mapKeys.forEach(key => {
          if (allMaps.has(key)) {
              const groupName = Object.keys(structure).find(g => structure[g][key]);
              if (groupName) {
                  const routes = structure[groupName][key] || [];
                  routes.forEach(r => assignedRoutes.add(r));
              }
          } else {
              assignedRoutes.add(key);
          }
      });

      // 4. Load Bookings via Service
      const allConsoleBookings = bookingService.getBookingsForConsole(
        consoleProfileId,
        profile.activeSeasonHardcodedId
      );

      // 5. Filter & Sort
      const relevantBookings = allConsoleBookings.filter(b => 
        b['Route Number'] && assignedRoutes.has(b['Route Number']) && b.isPrebooked
      );

      relevantBookings.sort((a, b) => {
        const rComp = (a['Route Number'] || '').localeCompare(b['Route Number'] || '');
        if (rComp !== 0) return rComp;
        if (a['Completed'] === 'x' && b['Completed'] !== 'x') return 1;
        if (a['Completed'] !== 'x' && b['Completed'] === 'x') return -1;
        return (a['Full Address'] || '').localeCompare(b['Full Address'] || '', undefined, { numeric: true });
      });

      setBookings(relevantBookings);
      
      // Update Stats
      const unassignedCount = relevantBookings.filter(b => !b['Contractor Number']).length;
      onStatsUpdate({ unassignedBookings: unassignedCount, totalBookings: relevantBookings.length });

      // 6. Load Workers via Service
      const allWorkers = workerService.getAllWorkers();
      setAvailableWorkers(allWorkers.filter(w => w.routeManager?.name?.toLowerCase() === managerName.toLowerCase()));

    } catch (err) {
      console.error('Error loading bookings:', err);
      setError(err instanceof Error ? err.message : 'Failed to load bookings.');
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

  const handleAssignContractor = (workerId: string) => {
    if (!selectedBooking) return;
    try {
      const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
      const profile = profiles.find(p => p.id === consoleProfileId);
      
      if (profile?.activeSeasonHardcodedId) {
         bookingService.updateBooking(
            profile.activeSeasonHardcodedId, 
            selectedBooking['Booking ID'], 
            { 'Contractor Number': workerId || undefined }
         );
      }
      setSelectedBooking(null);
    } catch (e) {
      console.error("Error assigning:", e);
      setError("Failed to assign contractor.");
    }
  };

  const handleCopy = (text: string, id: string) => {
      copyToClipboard(text);
      setCopiedState(id);
      setTimeout(() => setCopiedState(null), 1500);
  };

  const getAssignedWorkerNameShort = (id: string | undefined) => {
      if (!id) return null;
      const w = availableWorkers.find(wk => wk.contractorId === id);
      if (w) {
          return `${w.firstName} ${w.lastName.charAt(0)}.`;
      }
      return id;
  };

  // Group bookings by Route
  const bookingsByRoute = React.useMemo(() => {
    return bookings.reduce((acc, booking) => {
        const route = booking['Route Number'] || 'Unassigned';
        if (!acc[route]) acc[route] = [];
        acc[route].push(booking);
        return acc;
    }, {} as Record<string, MasterBooking[]>);
  }, [bookings]);

  if (loading) return <div className="text-center text-cps-blue animate-pulse mt-8">Loading Jobs...</div>;
  if (error) return <div className="text-red-400 text-center mt-8">{error}</div>;

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
       {Object.entries(bookingsByRoute).sort(([a], [b]) => a.localeCompare(b)).map(([route, items]) => (
         <div key={route} className="space-y-1">
            <div className="flex items-baseline gap-2 mb-2 pt-4 border-b border-gray-800 pb-1">
              <h3 className="text-sm font-bold text-white bg-gray-800 px-2 py-0.5 rounded border border-gray-700">{route}</h3>
              <span className="text-xs text-gray-500">({items.length} bookings)</span>
            </div>

            {items.map(booking => {
              const isCompleted = booking['Completed'] === 'x';
              const isPrepaid = booking['Prepaid'] === 'x';
              const serviceBadges = getServiceBadges(booking, currentProfile?.region || '', getSeasonConfigById(currentProfile?.activeSeasonHardcodedId)?.name);
              const featureBadges = getFeatureBadges(booking);
              const assignedWorkerName = getAssignedWorkerNameShort(booking['Contractor Number']);

              return (
                <div 
                    key={booking['Booking ID']} 
                    className={`
                        flex items-center py-2 px-3 rounded-lg border transition-all text-xs group
                        ${isCompleted 
                            ? 'bg-green-900/10 border-green-900/30 opacity-75' 
                            : 'bg-gray-800 border-gray-700 hover:border-gray-600'}
                    `}
                >
                   {/* Col 1: Customer & Address */}
                   <div className="w-56 shrink-0 flex flex-col truncate pr-4">
                        <span className="font-bold text-gray-200 truncate">{booking['First Name']} {booking['Last Name']}</span>
                        <span className="text-gray-500 truncate">{booking['Full Address']}</span>
                   </div>

                   {/* Col 2: Contact Info & Features */}
                   <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
                        <div className="flex items-center gap-4">
                            {(booking['Home Phone'] || booking['Cell Phone']) ? (
                                <button onClick={() => handleCopy(booking['Home Phone'] || booking['Cell Phone'] || '', `ph-${booking['Booking ID']}`)} className="flex items-center gap-1 text-blue-400 hover:text-blue-300 transition-colors truncate max-w-[110px]">
                                    <Phone size={10} />
                                    <span>{booking['Home Phone'] || booking['Cell Phone']}</span>
                                    {copiedState === `ph-${booking['Booking ID']}` && <Check size={10} className="text-green-400"/>}
                                </button>
                            ) : <span className="text-gray-600">-</span>}
                            
                            {booking['Email Address'] ? (
                                <button onClick={() => handleCopy(booking['Email Address'] || '', `em-${booking['Booking ID']}`)} className="flex items-center gap-1 text-blue-400 hover:text-blue-300 transition-colors truncate max-w-[150px]">
                                    <Mail size={10} />
                                    <span className="truncate">{booking['Email Address']}</span>
                                    {copiedState === `em-${booking['Booking ID']}` && <Check size={10} className="text-green-400"/>}
                                </button>
                            ) : <span className="text-gray-600">-</span>}
                        </div>
                        
                        {/* Feature Badges */}
                        {featureBadges.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                                {featureBadges.map((b, i) => (
                                    <span key={i} className={`text-[9px] px-1 rounded font-bold border border-opacity-50 ${b.color}`}>{b.label}</span>
                                ))}
                            </div>
                        )}
                   </div>

                   {/* Col 3: Financials & Badges */}
                   <div className="w-48 shrink-0 flex flex-col items-end justify-center gap-1 pr-4">
                        <div className="flex items-center gap-2">
                            {isPrepaid && <span className="bg-green-900/40 text-green-400 border border-green-800 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase">PP</span>}
                            <span className={`font-mono font-medium text-right min-w-[3rem] ${isPrepaid ? 'text-green-300' : 'text-gray-300'}`}>
                                {booking.Price}
                            </span>
                        </div>
                        <div className="flex flex-wrap justify-end gap-1">
                            {serviceBadges.map(code => (
                                <span key={code} className={`text-[9px] px-1 rounded font-bold border ${getServiceBadgeColor(code)}`}>{code}</span>
                            ))}
                        </div>
                   </div>

                   {/* Col 4: Assignment */}
                   <div className="w-28 shrink-0 flex justify-end">
                        <button 
                            onClick={() => setSelectedBooking(booking)}
                            disabled={isCompleted}
                            className={`
                                flex items-center gap-1.5 px-2 py-1 rounded text-[10px] font-medium border transition-colors
                                ${assignedWorkerName 
                                    ? 'bg-gray-700 text-green-400 border-green-900/50 hover:bg-gray-600' 
                                    : 'bg-gray-700 text-gray-400 border-gray-600 hover:text-white hover:border-gray-500'}
                                ${isCompleted ? 'cursor-not-allowed opacity-50' : ''}
                            `}
                        >
                            <User size={10} />
                            <span className="truncate max-w-[70px]">{assignedWorkerName || 'Assign'}</span>
                        </button>
                   </div>
                </div>
              );
            })}
         </div>
       ))}
       
       {bookings.length === 0 && <div className="text-center text-gray-500 py-12">No prebooked jobs found for your routes.</div>}

       {/* Assignment Modal */}
       {selectedBooking && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 rounded-lg p-4 w-full max-w-sm border border-gray-700 shadow-2xl">
             <div className="flex justify-between items-center mb-4 border-b border-gray-700 pb-2">
               <div>
                   <h3 className="text-lg font-bold text-white">Assign Job</h3>
                   <p className="text-xs text-gray-400">{selectedBooking['Booking ID']}</p>
               </div>
               <button onClick={() => setSelectedBooking(null)}><X className="text-gray-400 hover:text-white" /></button>
             </div>
             
             <div className="mb-3 bg-gray-900/50 p-2 rounded text-xs text-gray-300">
               <p className="font-bold text-white">{selectedBooking['Full Address']}</p>
               <p className="mt-1">Route: {selectedBooking['Route Number']}</p>
             </div>

             <div className="max-h-60 overflow-y-auto space-y-1 custom-scrollbar pr-1">
                <button onClick={() => handleAssignContractor('')} className="w-full text-left px-3 py-2 text-red-300 hover:bg-red-900/20 rounded text-xs flex items-center gap-2">
                    <AlertCircle size={12}/> Unassign Current
                </button>
                {availableWorkers.map(w => (
                  <button 
                    key={w.contractorId}
                    onClick={() => handleAssignContractor(w.contractorId)}
                    className="w-full text-left px-3 py-2 text-gray-200 hover:bg-gray-700 rounded flex justify-between items-center group text-xs border border-transparent hover:border-gray-600"
                  >
                    <div className="flex items-center gap-2">
                        <div className="w-5 h-5 rounded-full bg-cps-blue flex items-center justify-center text-[9px] font-bold text-white">
                            {w.firstName[0]}{w.lastName[0]}
                        </div>
                        <span>{w.firstName} {w.lastName}</span>
                    </div>
                    {w.status === 'Alumni' && <span className="text-[9px] bg-purple-900/50 text-purple-300 px-1 rounded">ALUM</span>}
                  </button>
                ))}
                {availableWorkers.length === 0 && (
                    <p className="text-center text-gray-500 py-4 text-xs">No workers in your team.</p>
                )}
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RMBookingsTab;