// src/pages/Management/ConsoleMasterBookings.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import {
  Search, Loader, ChevronDown, ChevronRight, ChevronUp, Copy, Check,
  Clock, Edit, Ban, X, ArrowUpDown, Filter, CheckCircle2, XCircle, Plus, Phone, Mail
} from 'lucide-react';
import {
  getStorageItem,
  STORAGE_KEYS,
  getSeasonConfigById,
} from '../../lib/localStorage';
import { MasterBooking, ConsoleProfile, HardcodedSeason } from '../../types';
import { getRegionById } from '../../lib/hardcodedData';
import { bookingService } from '../../lib/bookingService';
import { getServiceBadges, getFeatureBadges, getServiceBadgeColor } from '../../lib/badgeUtils';
import EditBookingModal from '../../components/EditBookingModal';
import AddBookingModal from '../../components/AddBookingModal';

// --- Helper Types ---
interface BookingGroup {
  mapName: string;
  bookings: MasterBooking[];
  totalValue: number; 
  prepaidCount: number;
  contractCounts: Record<string, number>; 
}

const copyToClipboard = (text: string) => navigator.clipboard.writeText(text);

const parsePrice = (priceStr: string | undefined): number => {
  if (!priceStr) return 0;
  const clean = priceStr.replace(/[^0-9.-]/g, '');
  return parseFloat(clean) || 0;
};

type StatusFilter = 'active' | 'completed' | 'cancelled';
type SortOption = 'alpha' | 'count';

const ConsoleMasterBookings: React.FC = () => {
  const { consoleProfileId } = useParams<{ consoleProfileId: string }>();
  
  // Data State
  const [bookings, setBookings] = useState<MasterBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentProfile, setCurrentProfile] = useState<ConsoleProfile | null>(null);
  
  // Navigation State
  const [availableSeasons, setAvailableSeasons] = useState<HardcodedSeason[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string | null>(null);
  const [seasonCounts, setSeasonCounts] = useState<Record<string, number>>({});
  
  // UI State
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set()); 
  const [copiedState, setCopiedState] = useState<string | null>(null);
  const [sortOption, setSortOption] = useState<SortOption>('alpha');
  const [activeFilters, setActiveFilters] = useState<Set<string>>(new Set());

  // Booking Expansion State
  const [expandedBookingId, setExpandedBookingId] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>('Billed');

  // Modals
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedBookingForEdit, setSelectedBookingForEdit] = useState<MasterBooking | null>(null);
  const [availableRoutes, setAvailableRoutes] = useState<string[]>([]);

  // --- Initialization ---
  useEffect(() => {
    const init = async () => {
      setLoading(true);
      try {
        const profileId = parseInt(consoleProfileId || '0', 10);
        if (!profileId) return;

        const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
        const profile = profiles.find((p) => p.id === profileId);
        if (!profile) return;
        setCurrentProfile(profile);

        const regionData = getRegionById(profile.region);
        if (regionData) {
           setAvailableSeasons(regionData.seasons);
           
           // Calc counts for badge
           const counts: Record<string, number> = {};
           regionData.seasons.forEach(season => {
              const seasonBookings = bookingService.getBookingsForSeason(season.id);
              counts[season.id] = seasonBookings.filter(b => !b.Completed && b.Status !== 'cancelled').length;
           });
           setSeasonCounts(counts);

           if (!selectedSeasonId) {
              setSelectedSeasonId(profile.activeSeasonHardcodedId || regionData.seasons[0].id);
           }
        }

        // Load Routes for Manual Add
        let regionPrefix = 'EAST'; 
        if (profile.region?.toUpperCase().includes('WEST')) regionPrefix = 'WEST';
        else if (profile.region?.toUpperCase().includes('CENTRAL')) regionPrefix = 'CENTRAL';

        const structureStr = localStorage.getItem(`${regionPrefix}_TERRITORY_STRUCTURE`);
        const structure = structureStr ? JSON.parse(structureStr) : {};
        const assignments = getStorageItem(STORAGE_KEYS.TERRITORY_ASSIGNMENTS, {});
        
        const routesSet = new Set<string>();
        Object.keys(assignments).forEach(mapName => {
            const assignedIds = assignments[mapName];
            if (Array.isArray(assignedIds) && assignedIds.includes(profileId)) {
                 Object.values(structure).forEach((group: any) => {
                    if (group[mapName]) {
                        group[mapName].forEach((r: string) => routesSet.add(r));
                    }
                 });
            }
        });
        setAvailableRoutes(Array.from(routesSet).sort());

      } catch (error) {
        console.error("Init Error:", error);
      } finally {
        setLoading(false);
      }
    };

    init();
  }, [consoleProfileId]);

  // --- Fetch Bookings ---
  useEffect(() => {
    if (!selectedSeasonId || !consoleProfileId) return;

    const fetchBookings = () => {
      const profileId = parseInt(consoleProfileId, 10);
      const loadedBookings = bookingService.getBookingsForConsole(profileId, selectedSeasonId);
      setBookings(loadedBookings);
      setActiveFilters(new Set());
    };

    fetchBookings();

    const handleStorageUpdate = (e: any) => {
      const config = getSeasonConfigById(selectedSeasonId);
      // Refresh if the specific DB changed
      if (config && e.detail?.key === STORAGE_KEYS[config.storageKey]) {
         fetchBookings();
      }
    };
    window.addEventListener('storageUpdated', handleStorageUpdate);
    return () => window.removeEventListener('storageUpdated', handleStorageUpdate);
  }, [selectedSeasonId, consoleProfileId]);

  // --- Available Filters ---
  const availableFilters = useMemo(() => {
      if (!currentProfile || !selectedSeasonId) return [];
      const seasonConfig = getSeasonConfigById(selectedSeasonId);
      const region = currentProfile.region.toUpperCase();
      const seasonName = seasonConfig?.name || '';

      if (region.includes('EAST')) {
          if (seasonName.includes('Sealing')) return ['Driveway Sealing', 'Ramp'];
      } 
      else if (region.includes('WEST')) {
          if (seasonName.includes('Rejuv')) return ['Aeration', 'Dethatch', 'FSL', 'AFSL'];
          if (seasonName.includes('Service')) return ['Aeration', 'Dethatch', 'FSL', 'AFSL', 'Spring Grub', 'Fall Grub'];
      }
      return [];
  }, [currentProfile, selectedSeasonId]);

  const matchesFilter = (booking: MasterBooking, filter: string) => {
      const badges = getServiceBadges(booking, currentProfile?.region || '', getSeasonConfigById(selectedSeasonId));
      switch (filter) {
          case 'Driveway Sealing': return badges.includes('DW');
          case 'Ramp': return badges.includes('R');
          case 'Aeration': return badges.includes('A');
          case 'Dethatch': return badges.includes('D');
          case 'FSL': return badges.includes('FSL') || (badges.includes('F') && badges.includes('S') && badges.includes('L'));
          case 'AFSL': return badges.includes('AFSL');
          case 'Spring Grub': return badges.includes('SG');
          case 'Fall Grub': return badges.includes('FG');
          default: return true;
      }
  };

  const getAllowedServiceFlags = () => {
      if (!currentProfile || !selectedSeasonId) return [];
      const region = currentProfile.region.toUpperCase();
      const seasonConfig = getSeasonConfigById(selectedSeasonId);
      const seasonName = seasonConfig?.name || '';

      if (region.includes('WEST')) {
          if (seasonName.includes('Aeration')) return ['A'];
          if (seasonName.includes('Spring Rejuv')) return ['A', 'D', 'F', 'S', 'L', 'FSL'];
          if (seasonName.includes('Fall Rejuv')) return ['A', 'D', 'F', 'S', 'L', 'AFSL'];
          if (seasonName.includes('Service')) return ['A', 'D', 'F', 'S', 'L', 'SG', 'FG'];
      }
      if (region.includes('EAST')) {
          if (seasonName.includes('Aeration')) return ['A'];
          if (seasonName.includes('Sealing')) return ['DW', 'R'];
      }
      if (region.includes('CENTRAL')) {
          if (seasonName.includes('Aeration')) return ['A'];
          if (seasonName.includes('Cleaning')) return ['W'];
      }
      return [];
  };

  // --- Derived State ---
  const statusCounts = useMemo(() => {
    return {
      active: bookings.filter(b => !b.Completed && b.Status !== 'cancelled').length,
      completed: bookings.filter(b => b.Completed === 'x').length,
      cancelled: bookings.filter(b => b.Status === 'cancelled').length
    };
  }, [bookings]);

  const groupedBookings = useMemo(() => {
      let filtered = bookings.filter(b => {
          if (statusFilter === 'active' && (b.Completed === 'x' || b.Status === 'cancelled')) return false;
          if (statusFilter === 'completed' && b.Completed !== 'x') return false;
          if (statusFilter === 'cancelled' && b.Status !== 'cancelled') return false;

          if (searchTerm) {
              const lower = searchTerm.toLowerCase();
              if (!((b['Full Address'] || '').toLowerCase().includes(lower) ||
                    (b['Last Name'] || '').toLowerCase().includes(lower) ||
                    (b['Route Number'] || '').toLowerCase().includes(lower))) return false;
          }
          
          if (activeFilters.size > 0) {
              let matchFound = false;
              activeFilters.forEach(filter => { if (matchesFilter(b, filter)) matchFound = true; });
              if (!matchFound) return false;
          }
          return true;
      });
      
      const groups: Record<string, BookingGroup> = {};
      filtered.forEach(b => {
          const map = b['Master Map'] || 'Unassigned';
          if (!groups[map]) groups[map] = { mapName: map, bookings: [], totalValue: 0, prepaidCount: 0, contractCounts: {} };
          groups[map].bookings.push(b);
          
          const priceStr = b.Price || '';
          const match = priceStr.match(/^([A-Z]+)/);
          if (match && match[1]) {
              const code = match[1];
              groups[map].contractCounts[code] = (groups[map].contractCounts[code] || 0) + 1;
          } else {
              groups[map].totalValue += parsePrice(b.Price);
          }
          if (b.Prepaid === 'x') groups[map].prepaidCount++;
      });

      const groupArray = Object.values(groups).sort((a, b) => {
          if (sortOption === 'count') return b.bookings.length - a.bookings.length;
          return a.mapName.localeCompare(b.mapName);
      });
      
      groupArray.forEach(g => g.bookings.sort((a, b) => (a['Route Number'] || '').localeCompare(b['Route Number'] || '')));
      return groupArray;
  }, [bookings, searchTerm, statusFilter, sortOption, activeFilters, currentProfile]);

  // --- Handlers ---
  const toggleFilter = (filter: string) => {
      const newSet = new Set(activeFilters);
      if (newSet.has(filter)) newSet.delete(filter); else newSet.add(filter);
      setActiveFilters(newSet);
  };
  const toggleGroup = (mapName: string) => {
      const newExpanded = new Set(expandedGroups);
      if (newExpanded.has(mapName)) newExpanded.delete(mapName); else newExpanded.add(mapName);
      setExpandedGroups(newExpanded);
  };
  const toggleBooking = (id: string) => {
      if (expandedBookingId === id) { setExpandedBookingId(null); setCompletingId(null); }
      else { setExpandedBookingId(id); setCompletingId(null); }
  };
  const handleCopy = (text: string, id: string) => {
      copyToClipboard(text);
      setCopiedState(id);
      setTimeout(() => setCopiedState(null), 1500);
  };
  const handleCopyGroupEmails = (e: React.MouseEvent, group: BookingGroup) => {
      e.stopPropagation();
      const emails = group.bookings.map(b => b['Email Address']).filter(email => email && email.includes('@')).join(', ');
      if (emails) handleCopy(emails, `group-${group.mapName}`);
      else alert("No valid emails in this group.");
  };
  const handleEditClick = (e: React.MouseEvent, booking: MasterBooking) => {
      e.stopPropagation();
      setSelectedBookingForEdit(booking);
      setIsEditModalOpen(true);
  };
  const handleCancelJob = (e: React.MouseEvent, booking: MasterBooking) => {
      e.stopPropagation();
      if (window.confirm('Cancel job?')) {
          bookingService.updateBooking(selectedSeasonId!, booking['Booking ID'], { Status: 'cancelled', Completed: '' });
      }
  };
  const initiateCompletion = (e: React.MouseEvent, booking: MasterBooking) => {
      e.stopPropagation();
      setCompletingId(booking['Booking ID']);
      setSelectedPaymentMethod(booking.Prepaid === 'x' ? 'Prepaid' : 'Billed');
  };
  const confirmCompletion = (e: React.MouseEvent, booking: MasterBooking) => {
      e.stopPropagation();
      bookingService.updateBooking(selectedSeasonId!, booking['Booking ID'], { Completed: 'x', Status: '', 'Payment Method': selectedPaymentMethod, 'Date Completed': new Date().toISOString().split('T')[0] });
      setCompletingId(null);
      setExpandedBookingId(null);
  };
  const handleSaveEdit = (bookingId: string, updates: Partial<MasterBooking>) => {
      bookingService.updateBooking(selectedSeasonId!, bookingId, updates);
      setIsEditModalOpen(false);
      setSelectedBookingForEdit(null);
  };
  const handleSaveNew = (newBooking: Partial<MasterBooking>) => {
      if (!selectedSeasonId) return;
      bookingService.addBooking(selectedSeasonId, newBooking);
      setIsAddModalOpen(false);
  };

  return (
    <div className="h-[100dvh] flex flex-col bg-gray-900 text-gray-100 overflow-hidden">
      {/* Header */}
      <div className="flex-none bg-gray-900 border-b border-gray-800 z-20 shadow-md">
        <div className="p-4 pb-0">
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-4 gap-4">
                <div><h1 className="text-2xl font-bold text-white">Master Bookings</h1><p className="text-xs text-gray-400 mt-0.5">{currentProfile?.title || 'Console'}</p></div>
                <div className="flex bg-gray-800 p-1 rounded-lg overflow-x-auto scrollbar-hide">
                    {availableSeasons.map(season => (
                    <button key={season.id} onClick={() => setSelectedSeasonId(season.id)} className={`px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2 ${selectedSeasonId === season.id ? 'bg-gray-700 text-white shadow-sm' : 'text-gray-400 hover:text-gray-200'}`}>{season.name}<span className={`text-xs py-0.5 px-1.5 rounded-full ${selectedSeasonId === season.id ? 'bg-gray-600' : 'bg-gray-800'}`}>{seasonCounts[season.id] || 0}</span></button>
                    ))}
                </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 mb-4 items-center">
                <div className="relative flex-grow w-full sm:w-auto"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" /><input type="text" placeholder="Search..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full bg-gray-800 border border-gray-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white focus:ring-1 focus:ring-cps-blue"/></div>
                <div className="flex bg-gray-800 p-1 rounded-lg border border-gray-700">
                    <button onClick={() => setStatusFilter('active')} className={`px-3 py-1.5 text-xs font-medium rounded flex items-center gap-1.5 ${statusFilter === 'active' ? 'bg-cps-blue text-white' : 'text-gray-400 hover:text-white'}`}><Clock size={12} /> Active ({statusCounts.active})</button>
                    <button onClick={() => setStatusFilter('completed')} className={`px-3 py-1.5 text-xs font-medium rounded flex items-center gap-1.5 ${statusFilter === 'completed' ? 'bg-green-700 text-white' : 'text-gray-400 hover:text-white'}`}><CheckCircle2 size={12} /> Done ({statusCounts.completed})</button>
                    <button onClick={() => setStatusFilter('cancelled')} className={`px-3 py-1.5 text-xs font-medium rounded flex items-center gap-1.5 ${statusFilter === 'cancelled' ? 'bg-red-900/60 text-white' : 'text-gray-400 hover:text-white'}`}><XCircle size={12} /> Cancel ({statusCounts.cancelled})</button>
                </div>
                <button onClick={() => setIsAddModalOpen(true)} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg text-xs font-medium flex items-center gap-2 border border-gray-600"><Plus size={14} /> Manual</button>
            </div>
            <div className="flex flex-wrap items-center gap-4 pb-4 border-t border-gray-800 pt-4">
                <div className="flex items-center gap-2 bg-gray-800 px-3 py-1.5 rounded-lg border border-gray-700">
                    <ArrowUpDown size={14} className="text-gray-400" />
                    <select value={sortOption} onChange={(e) => setSortOption(e.target.value as SortOption)} className="bg-transparent text-xs text-gray-300 focus:outline-none">
                        <option value="alpha">Alphabetical (A-Z)</option>
                        <option value="count">Highest Prebooks</option>
                    </select>
                </div>
                {availableFilters.length > 0 && (
                    <>
                        <div className="w-px h-6 bg-gray-700 hidden sm:block"></div>
                        <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide">
                            <span className="text-xs text-gray-500 font-medium uppercase flex items-center gap-1"><Filter size={10}/> Filters:</span>
                            {availableFilters.map(filter => (
                                <button key={filter} onClick={() => toggleFilter(filter)} className={`px-3 py-1 rounded-full text-xs font-medium border whitespace-nowrap ${activeFilters.has(filter) ? 'bg-blue-900/40 text-blue-300 border-blue-500/50' : 'bg-gray-800 text-gray-400 border-gray-700 hover:border-gray-600'}`}>{filter}</button>
                            ))}
                        </div>
                    </>
                )}
            </div>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-1 custom-scrollbar min-h-0">
         {loading ? <div className="flex justify-center h-64"><Loader className="animate-spin text-cps-blue" /></div> : groupedBookings.length === 0 ? <div className="text-center text-gray-500 py-10">No bookings found.</div> : (
             groupedBookings.map(group => {
                 const isGroupOpen = expandedGroups.has(group.mapName);
                 return (
                    <div key={group.mapName} className="bg-gray-800 border border-gray-700 rounded-lg overflow-hidden shadow-sm transition-all">
                        <div onClick={() => toggleGroup(group.mapName)} className="flex items-center justify-between p-3 bg-gray-800 hover:bg-gray-750 cursor-pointer border-b border-gray-700/50 select-none">
                            <div className="flex items-center gap-3">
                                {isGroupOpen ? <ChevronDown size={18} className="text-gray-400"/> : <ChevronRight size={18} className="text-gray-400"/>}
                                <h3 className="font-bold text-gray-200 text-sm">{group.mapName}</h3>
                                <button onClick={(e) => handleCopyGroupEmails(e, group)} className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium border transition-all ${copiedState === `group-${group.mapName}` ? 'bg-green-900/30 text-green-400 border-green-800' : 'bg-gray-700 text-gray-300 border-gray-600 hover:border-gray-500'}`}>{copiedState === `group-${group.mapName}` ? <Check size={12}/> : <Copy size={12}/>} {copiedState === `group-${group.mapName}` ? 'Copied' : 'Emails'}</button>
                            </div>
                            <div className="flex items-center gap-4 text-xs text-gray-400">
                                <span>{group.bookings.length} Jobs</span>
                                {group.prepaidCount > 0 && <span className="text-green-400 font-medium">{group.prepaidCount} PP</span>}
                                {group.totalValue > 0 && <span className="text-gray-300 font-mono">${group.totalValue.toFixed(2)}</span>}
                                {Object.entries(group.contractCounts).map(([code, count]) => <span key={code} className="text-purple-300 font-bold">{count}{code}</span>)}
                            </div>
                        </div>
                        {isGroupOpen && (
                            <div className="divide-y divide-gray-700/50 bg-gray-900/30">
                                {group.bookings.map(booking => {
                                    const isPrepaid = booking.Prepaid === 'x';
                                    const priceStr = booking.Price || '';
                                    const displayPrice = /^[A-Z]/.test(priceStr) ? priceStr : `$${parsePrice(priceStr).toFixed(2)}`;
                                    const isExpanded = expandedBookingId === booking['Booking ID'];
                                    const serviceBadges = getServiceBadges(booking, currentProfile?.region || '', getSeasonConfigById(selectedSeasonId));
                                    const featureBadges = getFeatureBadges(booking);
                                    const displayNotes = (booking['Log Sheet Notes'] || '').replace(/\[.*?\]/g, '').trim() || 'None';

                                    return (
                                        <div key={booking['Booking ID']} className="group">
                                            <div onClick={() => toggleBooking(booking['Booking ID'])} className={`flex items-center py-2 px-4 hover:bg-gray-800/80 transition-colors cursor-pointer text-xs ${isExpanded ? 'bg-gray-800/80' : ''}`}>
                                                <div className="w-16 shrink-0 text-center"><span className="inline-block bg-gray-700 text-gray-300 px-1.5 py-0.5 rounded font-mono text-[10px] border border-gray-600">{booking['Route Number'] || '--'}</span></div>
                                                <div className="w-56 shrink-0 flex flex-col truncate pr-4"><span className="font-bold text-gray-200 truncate">{booking['First Name']} {booking['Last Name']}</span><span className="text-gray-500 truncate">{booking['Full Address']}</span></div>
                                                <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
                                                    <div className="flex items-center gap-4">
                                                        {(booking['Home Phone'] || booking['Cell Phone']) ? <button onClick={(e) => { e.stopPropagation(); handleCopy(booking['Home Phone'] || booking['Cell Phone'] || '', `phone-${booking['Booking ID']}`); }} className="flex items-center gap-1.5 text-blue-400 hover:text-blue-300 truncate hover:bg-blue-900/10 px-1 rounded"><Phone size={10} /><span>{booking['Home Phone'] || booking['Cell Phone']}</span></button> : <span className="text-gray-600">-</span>}
                                                        {booking['Email Address'] ? <button onClick={(e) => { e.stopPropagation(); handleCopy(booking['Email Address'] || '', `email-${booking['Booking ID']}`); }} className="flex items-center gap-1.5 text-blue-400 hover:text-blue-300 truncate hover:bg-blue-900/10 px-1 rounded"><Mail size={10} /><span className="truncate">{booking['Email Address']}</span></button> : <span className="text-gray-600">-</span>}
                                                    </div>
                                                    {featureBadges.length > 0 && <div className="flex flex-wrap gap-1">{featureBadges.map((b, i) => <span key={i} className={`text-[9px] px-1 rounded font-bold border border-opacity-50 ${b.color}`}>{b.label}</span>)}</div>}
                                                </div>
                                                <div className="w-48 shrink-0 flex flex-col items-end justify-center gap-1 pr-4">
                                                    <div className="flex items-center gap-2">{isPrepaid && <span className="bg-green-900/40 text-green-400 border border-green-800 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider">PP</span>}<span className={`font-mono font-medium text-right min-w-[3rem] ${isPrepaid ? 'text-green-300' : 'text-gray-300'}`}>{displayPrice}</span></div>
                                                    <div className="flex flex-wrap justify-end gap-1">{serviceBadges.map(code => <span key={code} className={`text-[9px] px-1 rounded font-bold border ${getServiceBadgeColor(code)}`}>{code}</span>)}</div>
                                                </div>
                                                <div className="w-40 shrink-0 flex flex-col items-end justify-center text-[10px]"><span className="text-gray-500 truncate max-w-full text-right">{booking['Date/Time Booked'] || '--'}</span><div className="flex gap-2 mt-0.5">{isExpanded ? <ChevronUp size={14} className="text-gray-400"/> : <ChevronDown size={14} className="text-gray-400"/>}</div></div>
                                            </div>
                                            {isExpanded && (
                                                <div className="bg-gray-900/80 border-t border-gray-800 p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pl-20">
                                                    <div className="flex-1"><span className="text-xs text-yellow-500/80 font-medium italic">Notes: {displayNotes}</span></div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <button onClick={(e) => handleEditClick(e, booking)} className="flex items-center gap-1 px-3 py-1.5 bg-gray-700 text-gray-200 rounded hover:bg-gray-600 text-xs border border-gray-600"><Edit size={12} /> Edit</button>
                                                        {statusFilter === 'active' && (
                                                            <>
                                                                <button onClick={(e) => handleCancelJob(e, booking)} className="flex items-center gap-1 px-3 py-1.5 bg-red-900/20 text-red-300 border border-red-900/50 rounded hover:bg-red-900/40 text-xs"><Ban size={12} /> Cancel</button>
                                                                {completingId === booking['Booking ID'] ? (
                                                                    <div className="flex items-center gap-2 bg-gray-800 p-1 rounded border border-gray-600" onClick={e => e.stopPropagation()}>
                                                                        <select value={selectedPaymentMethod} onChange={(e) => setSelectedPaymentMethod(e.target.value)} className="bg-gray-700 text-white text-xs rounded border-none py-1 pl-2 pr-6 focus:ring-0"><option value="Billed">Billed</option><option value="Cash">Cash</option><option value="Cheque">Cheque</option><option value="Credit">Credit</option><option value="E-Transfer">E-Trans</option><option value="Prepaid">Prepaid</option></select>
                                                                        <button onClick={(e) => confirmCompletion(e, booking)} className="p-1 bg-green-600 text-white rounded hover:bg-green-500"><Check size={14} /></button>
                                                                        <button onClick={(e) => { e.stopPropagation(); setCompletingId(null); }} className="p-1 bg-gray-600 text-gray-300 rounded hover:bg-gray-500"><X size={14} /></button>
                                                                    </div>
                                                                ) : <button onClick={(e) => initiateCompletion(e, booking)} className="flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white rounded hover:bg-green-500 text-xs shadow-sm"><CheckCircle2 size={12} /> Complete</button>}
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                 );
             })
         )}
      </div>

      {isEditModalOpen && selectedBookingForEdit && (
        <EditBookingModal booking={selectedBookingForEdit} allowedFlags={getAllowedServiceFlags()} onSave={handleSaveEdit} onClose={() => setIsEditModalOpen(false)} />
      )}
      {isAddModalOpen && (
        <AddBookingModal availableRoutes={availableRoutes} onSave={handleSaveNew} onClose={() => setIsAddModalOpen(false)} />
      )}
    </div>
  );
};

export default ConsoleMasterBookings;