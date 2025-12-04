// src/pages/Management/AdminBookingsAndTerritory.tsx
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Upload, AlertCircle, CheckCircle, Clock, XCircle, Loader, X, Users, Package, AlertTriangle
} from 'lucide-react';
import { MasterBooking, ConsoleProfile } from '../../types';
import {
  setStorageItem,
  getStorageItem,
  STORAGE_KEYS,
} from '../../lib/localStorage';
import { REGIONS, HardcodedSeason } from '../../lib/hardcodedData';
import { processAndSaveTerritoryCSV, processBookingCSV, MapMetadata } from '../../lib/territoryUtils';

// --- CONFIGURATION ---
const SEASON_ABBREVIATIONS: Record<string, string> = {
  'Aeration': 'AER', 'Spring Rejuv': 'SRJ', 'Service': 'SER', 'Fall Rejuv': 'FRJ',
  'Summer Sealing': 'DWS', 'Summer Cleaning': 'WC',
};
const getSeasonAbbr = (name: string) => SEASON_ABBREVIATIONS[name] || name.substring(0, 3).toUpperCase();

interface BookingDatabaseInfo {
  key: keyof typeof STORAGE_KEYS;
  name: string;
  region: 'West' | 'Central' | 'East';
  seasonName: string;
  hardcodedId: string;
  hcSeason: HardcodedSeason;
}

const generateDatabaseInfoList = (): BookingDatabaseInfo[] => {
  const dbList: BookingDatabaseInfo[] = [];
  REGIONS.forEach((region) => {
    region.seasons.forEach((season) => {
      if (season.storageKey && season.storageKey in STORAGE_KEYS) {
        dbList.push({
          key: season.storageKey as keyof typeof STORAGE_KEYS,
          name: `${region.id} - ${season.name}`,
          region: region.id,
          seasonName: season.name,
          hardcodedId: season.id,
          hcSeason: season,
        });
      }
    });
  });
  return dbList;
};

const DATABASES = generateDatabaseInfoList();

interface BookingCounts {
  total: number; active: number; completed: number; cancelled: number; redo: number; billed: number; refdnb: number;
}

interface MapDisplayData {
  map: string;
  group: string;
  territory: string;
  bookingCount: number;
  assignedProfileIds: number[];
  routeCount: number;
  routeLabel: string;
  serviceBreakdown: Record<string, number>;
}

type RegionTab = 'East' | 'Central' | 'West';

const AdminBookingsAndTerritory: React.FC = () => {
  const [activeView, setActiveView] = useState<'bookings' | 'territory' | 'import'>('bookings');
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [loadingImport, setLoadingImport] = useState<Record<string, boolean>>({});
  const [bookingCounts, setBookingCounts] = useState<Record<string, BookingCounts>>({});
  const [activeRegionTab, setActiveRegionTab] = useState<RegionTab>('East');
  const [mapList, setMapList] = useState<MapDisplayData[]>([]);
  const [consoleProfiles, setConsoleProfiles] = useState<ConsoleProfile[]>([]);
  const [loadingTerritory, setLoadingTerritory] = useState(true);
  const [selectedMaps, setSelectedMaps] = useState<Set<string>>(new Set());
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [territoryAssignments, setTerritoryAssignments] = useState<Record<string, number[]>>(() => getStorageItem(STORAGE_KEYS.TERRITORY_ASSIGNMENTS, {}));
  const [importTargetRegion, setImportTargetRegion] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const clearMessages = () => { setError(null); setSuccessMessage(null); };

  const groupedMaps = useMemo(() => {
      const groups: Record<string, Record<string, MapDisplayData[]>> = {};
      mapList.forEach(map => {
          const terr = map.territory || 'Unassigned';
          if (!groups[terr]) groups[terr] = {};
          if (!groups[terr][map.group]) groups[terr][map.group] = [];
          groups[terr][map.group].push(map);
      });
      return groups;
  }, [mapList]);

  const mapsWithBookingsUnassigned = useMemo(() => mapList.filter(m => m.bookingCount > 0 && (!m.assignedProfileIds || m.assignedProfileIds.length === 0)).length, [mapList]);

  const calculateCountsForKey = (storageKey: string): BookingCounts => {
    const bookings = getStorageItem<MasterBooking[]>(storageKey, []);
    const active = bookings.filter(b => !b.Completed && (!b.Status || b.Status === 'pending' || b.Status === 'contract')).length;
    const completed = bookings.filter(b => b.Completed === 'x' && (b['Payment Method'] || '').toLowerCase() !== 'billed').length;
    const cancelled = bookings.filter(b => b.Status === 'cancelled').length;
    const redo = bookings.filter(b => b.Status === 'redo').length;
    const billed = bookings.filter(b => b.Completed === 'x' && (b['Payment Method'] || '').toLowerCase() === 'billed').length;
    const refdnb = bookings.filter(b => b.Status === 'ref/dnb').length;
    return { total: bookings.length, active, completed, cancelled, redo, billed, refdnb };
  };

  const calculateAllBookingCounts = useCallback(() => {
    const newCounts: Record<string, BookingCounts> = {};
    DATABASES.forEach((dbInfo) => {
      const keyString = STORAGE_KEYS[dbInfo.key];
      newCounts[dbInfo.key] = calculateCountsForKey(keyString);
    });
    setBookingCounts(newCounts);
  }, []);

  const handleGenericImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !importTargetRegion) return;
    const regionPrefix = importTargetRegion.toUpperCase();
    setLoadingImport((prev) => ({ ...prev, [importTargetRegion]: true }));
    clearMessages();

    try {
      const structureStr = localStorage.getItem(`${regionPrefix}_TERRITORY_STRUCTURE`);
      if (!structureStr) throw new Error(`No territory structure found for ${importTargetRegion}. Please upload Territory CSV first.`);
      const structure = JSON.parse(structureStr);
      const { results, skippedCount } = await processBookingCSV(file, importTargetRegion, structure);
      let totalImported = 0;
      const keysUpdated: string[] = [];

      Object.entries(results).forEach(([key, newBookings]) => {
        if (newBookings.length > 0) {
          setStorageItem(key, newBookings);
          totalImported += newBookings.length;
          keysUpdated.push(key);
        }
      });

      if (totalImported === 0) throw new Error("No valid bookings found in CSV based on region rules.");
      setSuccessMessage(`Successfully processed CSV. Created ${totalImported} bookings across ${keysUpdated.length} databases. (${skippedCount} rows skipped)`);
      calculateAllBookingCounts();
    } catch (err) {
      console.error("Import Error", err);
      setError(err instanceof Error ? err.message : "Failed to import bookings.");
    } finally {
      setLoadingImport((prev) => ({ ...prev, [importTargetRegion]: false }));
      if (importInputRef.current) importInputRef.current.value = '';
      setImportTargetRegion(null);
    }
  };

  const triggerImport = (region: string) => { setImportTargetRegion(region); setTimeout(() => importInputRef.current?.click(), 0); };

  const loadTerritoryData = useCallback(async () => {
    setLoadingTerritory(true);
    clearMessages();
    
    try {
      const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
      setConsoleProfiles(profiles);
      const assignments = getStorageItem(STORAGE_KEYS.TERRITORY_ASSIGNMENTS, {});
      setTerritoryAssignments(assignments);

      const prefix = activeRegionTab.toUpperCase();
      const localStructureStr = localStorage.getItem(`${prefix}_TERRITORY_STRUCTURE`);
      const localMetadataStr = localStorage.getItem(`${prefix}_TERRITORY_METADATA`);
      
      if (!localStructureStr) { setMapList([]); setLoadingTerritory(false); return; }

      const structure = JSON.parse(localStructureStr);
      const metadata: MapMetadata = localMetadataStr ? JSON.parse(localMetadataStr) : {};
      const mapStats: Record<string, { total: number, breakdown: Record<string, number> }> = {};
      
      DATABASES.filter(db => db.region === activeRegionTab).forEach(dbInfo => {
          const key = STORAGE_KEYS[dbInfo.key];
          const bookings = getStorageItem<MasterBooking[]>(key, []);
          bookings.forEach(b => {
             const map = b['Master Map'];
             if (!map) return;
             if (!mapStats[map]) mapStats[map] = { total: 0, breakdown: {} };
             mapStats[map].total++;
             mapStats[map].breakdown[dbInfo.seasonName] = (mapStats[map].breakdown[dbInfo.seasonName] || 0) + 1;
          });
      });

      const flattenedMaps: MapDisplayData[] = [];
      Object.keys(structure).forEach(group => {
         const mapsInGroup = structure[group];
         Object.keys(mapsInGroup).forEach(mapName => {
             const routes: string[] = mapsInGroup[mapName] || [];
             const territory = metadata[mapName]?.territory || 'Unassigned';
             let routeLabel = `${routes.length} Rts`;
             if (routes.length > 0) {
                 const numbers = routes.map(r => parseInt(r.replace(/\D/g, ''), 10)).filter(n => !isNaN(n));
                 if (numbers.length > 0) {
                     const min = Math.min(...numbers);
                     const max = Math.max(...numbers);
                     const prefix = routes[0].match(/^([A-Za-z]+)/)?.[1] || '';
                     routeLabel = min === max ? `${prefix}${min}` : `${prefix}${min}-${max}`;
                 }
             }
             flattenedMaps.push({
                 map: mapName, group, territory, bookingCount: mapStats[mapName]?.total || 0,
                 serviceBreakdown: mapStats[mapName]?.breakdown || {},
                 assignedProfileIds: assignments[mapName] || [],
                 routeCount: routes.length, routeLabel
             });
         });
      });

      flattenedMaps.sort((a, b) => {
          if (a.territory !== b.territory) return a.territory.localeCompare(b.territory);
          if (a.group !== b.group) return a.group.localeCompare(b.group);
          return a.map.localeCompare(b.map, undefined, { numeric: true });
      });
      setMapList(flattenedMaps);
    } catch (err) {
      console.error('Error loading territory data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load territory data');
      setMapList([]);
    } finally {
      setLoadingTerritory(false);
    }
  }, [activeRegionTab]);

  const handleTerritoryFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const prefix = activeRegionTab.toUpperCase() as 'WEST' | 'CENTRAL' | 'EAST';
    try {
      setLoadingTerritory(true);
      await processAndSaveTerritoryCSV(file, prefix);
      setSuccessMessage(`Successfully imported ${activeRegionTab} territory data.`);
      loadTerritoryData();
    } catch (err) {
      setError(`Failed to import CSV: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setLoadingTerritory(false);
      if (fileInputRef.current) fileInputRef.current.value = ''; 
    }
  };

  const handleMapSelect = (mapName: string, isSelected: boolean) => {
    const newSelectedMaps = new Set(selectedMaps);
    if (isSelected) newSelectedMaps.add(mapName); else newSelectedMaps.delete(mapName);
    setSelectedMaps(newSelectedMaps);
  };

  const handleBulkSelect = (items: MapDisplayData[], isSelected: boolean) => {
      const newSelectedMaps = new Set(selectedMaps);
      items.forEach(item => { if (isSelected) newSelectedMaps.add(item.map); else newSelectedMaps.delete(item.map); });
      setSelectedMaps(newSelectedMaps);
  };

  const handleAssignToProfile = (profileId: number | null) => {
    clearMessages();
    const newAssignments = { ...territoryAssignments };
    let changed = false;
    let assignmentCount = 0;

    if (profileId === null) {
      selectedMaps.forEach((map) => {
        if (newAssignments[map] && newAssignments[map].length > 0) { delete newAssignments[map]; changed = true; assignmentCount++; }
      });
      if (changed) setSuccessMessage(`Unassigned ${assignmentCount} selected map(s).`);
    } else {
      const profile = consoleProfiles.find((p) => p.id === profileId);
      if (!profile) { setError(`Profile not found.`); setShowAssignModal(false); return; }
      selectedMaps.forEach((map) => {
        if (!newAssignments[map]) newAssignments[map] = [];
        if (!newAssignments[map].includes(profileId)) { newAssignments[map].push(profileId); changed = true; assignmentCount++; }
      });
      if (changed) setSuccessMessage(`Assigned ${assignmentCount} map(s) to ${profile.title}.`);
    }

    if (changed) {
      setTerritoryAssignments(newAssignments);
      setStorageItem(STORAGE_KEYS.TERRITORY_ASSIGNMENTS, newAssignments);
      setSelectedMaps(new Set());
      setMapList(prev => prev.map(m => ({ ...m, assignedProfileIds: newAssignments[m.map] || [] })));
      setTimeout(() => setSuccessMessage(null), 3000);
    }
    setShowAssignModal(false);
  };

  const getProfileTitles = (profileIds: number[]): string[] => {
    if (!profileIds || profileIds.length === 0) return ['Unassigned'];
    return profileIds.map((id) => consoleProfiles.find((p) => p.id === id)?.title).filter((title): title is string => !!title);
  };

  useEffect(() => {
    if (activeView === 'bookings') calculateAllBookingCounts();
    else if (activeView === 'territory') loadTerritoryData();
  }, [activeView, calculateAllBookingCounts, loadTerritoryData]);

  useEffect(() => { if (activeView === 'territory') loadTerritoryData(); }, [activeRegionTab, activeView, loadTerritoryData]);

  const renderAggregatedStats = (maps: MapDisplayData[]) => {
     const stats = maps.reduce((acc, item) => {
        acc.total += item.bookingCount;
        Object.entries(item.serviceBreakdown).forEach(([season, count]) => { acc.breakdown[season] = (acc.breakdown[season] || 0) + count; });
        return acc;
     }, { total: 0, breakdown: {} as Record<string, number> });

     if (stats.total === 0) return <span className="text-xs text-gray-500 font-normal ml-2">(0 bookings)</span>;
     const parts = Object.entries(stats.breakdown).sort((a, b) => b[1] - a[1]).map(([season, count]) => `${count} ${getSeasonAbbr(season)}`);
     return <span className="text-xs text-gray-400 font-normal ml-2">({stats.total} Bookings: <span className="text-gray-300">{parts.join(', ')}</span>)</span>;
  };

  return (
    <div className="animate-fade-in">
      <div className="flex justify-between items-center mb-5"><h2 className="text-2xl font-bold text-white flex items-center gap-2"><Package size={24} /> Bookings & Territory</h2></div>
      <div className="flex border-b border-gray-700 mb-6">
        <button onClick={() => setActiveView('bookings')} className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors duration-150 focus:outline-none ${activeView === 'bookings' ? 'border-cps-blue text-white' : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-500'}`}>Booking Management</button>
        <button onClick={() => setActiveView('territory')} className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors duration-150 focus:outline-none ${activeView === 'territory' ? 'border-cps-blue text-white' : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-500'}`}>Territory Assignment</button>
        <button onClick={() => setActiveView('import')} className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors duration-150 focus:outline-none ${activeView === 'import' ? 'border-cps-blue text-white' : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-500'}`}>Booking Import</button>
        <div className="flex-grow border-b-2 border-gray-700"></div>
      </div>
      {error && <div className="mb-4 p-3 bg-red-900/30 text-red-300 border border-red-700 rounded-md text-sm flex items-center justify-between shadow-lg"><span className="flex items-center gap-2"><AlertCircle size={16} /> {error}</span><button onClick={clearMessages} className="p-1 rounded-full hover:bg-red-800/50"><X size={18} /></button></div>}
      {successMessage && <div className="mb-4 p-3 bg-green-900/30 text-green-300 border border-green-700 rounded-md text-sm flex items-center justify-between shadow-lg"><span className="flex items-center gap-2"><CheckCircle size={16} /> {successMessage}</span><button onClick={clearMessages} className="p-1 rounded-full hover:bg-green-800/50"><X size={18} /></button></div>}
      
      {activeView === 'bookings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-fade-in">
          {DATABASES.map((dbInfo) => {
            const counts = bookingCounts[dbInfo.key] || { total: 0, active: 0, completed: 0, cancelled: 0, redo: 0, billed: 0, refdnb: 0 };
            return (
              <div key={dbInfo.key} className="bg-gray-700/60 rounded-lg p-4 border border-gray-600/50 flex flex-col justify-between min-h-[150px] shadow-md">
                <div>
                  <h4 className="font-semibold text-white mb-1 truncate">{dbInfo.name}</h4>
                  <p className="text-xs text-gray-400 mb-3">{dbInfo.region} / {dbInfo.seasonName}</p>
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between items-center text-gray-300"><span className="flex items-center gap-1.5 text-xs"><Clock size={12} /> Active:</span><span className="font-medium">{counts.active}</span></div>
                    <div className="flex justify-between items-center text-green-400"><span className="flex items-center gap-1.5 text-xs"><CheckCircle size={12} /> Completed:</span><span className="font-medium">{counts.completed}</span></div>
                    <div className="flex justify-between items-center text-red-400"><span className="flex items-center gap-1.5 text-xs"><XCircle size={12} /> Cancelled:</span><span className="font-medium">{counts.cancelled}</span></div>
                    <div className="flex justify-between items-center text-gray-400 pt-1 border-t border-gray-600/50 mt-2"><span className="font-medium text-xs">Total:</span><span className="font-medium">{counts.total}</span></div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeView === 'territory' && (
        <div className="animate-fade-in h-[calc(100vh-140px)] flex flex-col">
          <div className="flex justify-between items-center mb-4 flex-none">
            <div className="flex border-b border-gray-700">
              {(['East', 'Central', 'West'] as RegionTab[]).map((region) => (
                <button key={region} onClick={() => { setActiveRegionTab(region); setSelectedMaps(new Set()); }} className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors duration-150 focus:outline-none ${activeRegionTab === region ? 'border-cps-blue text-white' : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-500'}`}>{region}</button>
              ))}
            </div>
            <div className="flex gap-2">
              <input type="file" accept=".csv" ref={fileInputRef} onChange={handleTerritoryFileUpload} className="hidden" />
              <button onClick={() => fileInputRef.current?.click()} className="px-3 py-1.5 bg-gray-700 text-gray-200 rounded-md hover:bg-gray-600 transition-colors flex items-center gap-1.5 text-xs border border-gray-600"><Upload size={14} /> CSV</button>
              <button onClick={() => { if (selectedMaps.size === 0) setError('Please select at least one Master Map.'); else { clearMessages(); setShowAssignModal(true); } }} disabled={selectedMaps.size === 0 || loadingTerritory} className="px-3 py-1.5 bg-cps-blue text-white rounded-md hover:bg-blue-700 transition-colors flex items-center gap-1.5 text-xs disabled:opacity-50 disabled:cursor-not-allowed"><Users size={14} /> Assign ({selectedMaps.size})</button>
            </div>
          </div>
          <div className="flex-none mb-3">
              {mapsWithBookingsUnassigned > 0 ? (
                  <div className="bg-red-900/20 border border-red-500/50 text-red-200 px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-medium"><AlertTriangle size={16} className="text-red-500" /> Warning: {mapsWithBookingsUnassigned} Master Maps with active bookings are currently unassigned.</div>
              ) : mapList.length > 0 ? <div className="bg-green-900/20 border border-green-500/50 text-green-200 px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-medium"><CheckCircle size={16} className="text-green-500" /> All Master Maps with active bookings are assigned.</div> : null}
          </div>
          <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar bg-gray-900/50 rounded-lg border border-gray-800 p-4 space-y-6">
            {loadingTerritory ? <div className="flex justify-center items-center h-40"><Loader className="animate-spin text-cps-blue" size={32} /></div> : mapList.length === 0 ? <div className="text-center text-gray-500 py-10"><p className="mb-2">No territory data found for {activeRegionTab}.</p><button onClick={() => fileInputRef.current?.click()} className="text-cps-blue hover:underline">Upload CSV</button></div> : (
              Object.entries(groupedMaps).map(([territoryName, regions]) => {
                  const territoryMaps = Object.values(regions).flat();
                  const allTerritorySelected = territoryMaps.every(m => selectedMaps.has(m.map));
                  return (
                    <div key={territoryName} className="space-y-3">
                        <div className="border-b border-gray-700 pb-1 flex items-center gap-2">
                            <input type="checkbox" checked={allTerritorySelected} onChange={(e) => handleBulkSelect(territoryMaps, e.target.checked)} className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-cps-blue focus:ring-0 cursor-pointer" />
                            <h3 className="text-lg font-bold text-white tracking-wide">{territoryName}</h3>
                            {renderAggregatedStats(territoryMaps)}
                        </div>
                        {Object.entries(regions).map(([regionName, maps]) => {
                            const allRegionSelected = maps.every(m => selectedMaps.has(m.map));
                            return (
                              <div key={regionName} className="pl-2">
                                  <div className="flex items-center gap-2 mb-2">
                                      <input type="checkbox" checked={allRegionSelected} onChange={(e) => handleBulkSelect(maps, e.target.checked)} className="h-3 w-3 rounded border-gray-600 bg-gray-800 text-cps-blue focus:ring-0 cursor-pointer" />
                                      <h4 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">{regionName}</h4>
                                      {renderAggregatedStats(maps)}
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                                      {maps.map((item) => {
                                          const assignedTitles = getProfileTitles(item.assignedProfileIds);
                                          const isUnassigned = assignedTitles.length === 1 && assignedTitles[0] === 'Unassigned';
                                          const isSelected = selectedMaps.has(item.map);
                                          const hasBookings = item.bookingCount > 0;
                                          return (
                                              <div key={item.map} onClick={() => handleMapSelect(item.map, !isSelected)} className={`flex flex-col justify-between p-2 rounded border cursor-pointer transition-all min-h-[90px] ${isSelected ? 'bg-cps-blue/20 border-cps-blue ring-1 ring-cps-blue' : hasBookings && isUnassigned ? 'bg-red-900/10 border-red-900/40 hover:border-red-500/50' : 'bg-gray-800 border-gray-700 hover:border-gray-500'}`}>
                                                  <div className="flex justify-between items-start mb-1"><div className="flex flex-col w-full"><span className="font-bold text-gray-200 text-xs leading-tight" title={item.map}>{item.map}</span><span className="text-[10px] text-gray-500 truncate leading-tight" title="Route Range">{item.routeLabel}</span></div></div>
                                                  <div className="flex flex-wrap gap-x-2 gap-y-1 mb-auto mt-1">{Object.entries(item.serviceBreakdown).map(([season, count]) => <span key={season} className="text-[10px] font-mono text-gray-300 whitespace-nowrap">{count} <span className="text-gray-500 text-[9px] ml-0.5 font-bold">{getSeasonAbbr(season)}</span></span>)}{item.bookingCount === 0 && <span className="text-[10px] text-gray-600">-</span>}</div>
                                                  <div className="flex justify-between items-end mt-2"><div className="flex -space-x-1 overflow-hidden max-w-[100%]">{assignedTitles.map((title, i) => <span key={i} className={`inline-flex items-center justify-center w-4 h-4 rounded-full text-[8px] border border-gray-800 ${isUnassigned ? 'bg-gray-700 text-gray-400' : 'bg-blue-600 text-white font-bold'}`} title={title}>{title.charAt(0)}</span>)}</div></div>
                                              </div>
                                          );
                                      })}
                                  </div>
                              </div>
                            );
                        })}
                    </div>
                  );
              })
            )}
          </div>
        </div>
      )}

      {activeView === 'import' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-fade-in">
          <input type="file" accept=".csv" ref={importInputRef} onChange={handleGenericImport} className="hidden" />
          {['West', 'Central', 'East'].map((region) => {
            const structureKey = `${region.toUpperCase()}_TERRITORY_STRUCTURE`;
            const hasTerritory = localStorage.getItem(structureKey) !== null;
            const isLoading = loadingImport[region];
            return (
              <div key={region} className="bg-gray-800 p-6 rounded-lg border border-gray-700 flex flex-col justify-between min-h-[200px]">
                <div>
                  <h3 className="text-xl font-bold text-white mb-1">{region} Region</h3>
                  <p className="text-sm text-gray-400 mb-4">Import Master Bookings</p>
                  <div className="mb-4 bg-gray-900/50 p-3 rounded border border-gray-700/50"><p className="text-xs text-gray-400 uppercase font-bold mb-1">Status Check</p>{hasTerritory ? <span className="text-xs text-green-400 flex items-center gap-1"><CheckCircle size={12}/> Territory Structure Loaded</span> : <span className="text-xs text-red-400 flex items-center gap-1"><AlertCircle size={12}/> Territory Structure Missing</span>}</div>
                </div>
                <button onClick={() => triggerImport(region)} disabled={!hasTerritory || isLoading} className={`w-full py-3 rounded flex items-center justify-center gap-2 font-medium transition-colors ${!hasTerritory ? 'bg-gray-700 text-gray-500 cursor-not-allowed' : 'bg-cps-blue text-white hover:bg-blue-600'}`}>{isLoading ? <Loader size={18} className="animate-spin"/> : <Upload size={18}/>}<span>{isLoading ? 'Processing...' : `Upload ${region} CSV`}</span></button>
              </div>
            );
          })}
        </div>
      )}

      {showAssignModal && (
        <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 rounded-lg p-6 w-full max-w-sm mx-auto">
            <div className="flex items-center justify-between mb-4"><h3 className="text-lg font-semibold text-white">Assign Territory</h3><button onClick={() => setShowAssignModal(false)} className="p-1 hover:bg-gray-700 rounded-full text-gray-400 hover:text-white"><X size={20} /></button></div>
            <p className="text-sm text-gray-400 mb-4">Assign {selectedMaps.size} map(s) to a profile:</p>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-gray-600">
              {consoleProfiles.filter((p) => p.region === activeRegionTab).length > 0 ? consoleProfiles.filter((p) => p.region === activeRegionTab).map((profile) => <button key={profile.id} onClick={() => handleAssignToProfile(profile.id)} className="w-full text-left bg-gray-700 text-gray-300 rounded-md hover:bg-gray-600 transition-colors p-3">{profile.title}</button>) : <p className="text-gray-500 text-center">No profiles found.</p>}
              <button onClick={() => handleAssignToProfile(null)} className="w-full text-left bg-red-900/50 text-red-300 rounded-md hover:bg-red-900/70 transition-colors p-3 mt-4">Unassign Selected Maps</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminBookingsAndTerritory;