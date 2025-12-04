// src/lib/badgeUtils.ts
import { MasterBooking, HardcodedSeason } from '../types';

export const getServiceBadgeColor = (code: string) => {
  switch (code) {
    case 'A': return 'bg-blue-600 text-white border-blue-500';
    case 'D': return 'bg-orange-600 text-white border-orange-500';
    case 'F': return 'bg-green-600 text-white border-green-500';
    case 'S': return 'bg-yellow-500 text-black border-yellow-400';
    case 'L': return 'bg-stone-500 text-white border-stone-400';
    case 'FSL': return 'bg-emerald-600 text-white border-emerald-500'; 
    case 'AFSL': return 'bg-teal-600 text-white border-teal-500';     
    case 'SG': 
    case 'FG': return 'bg-red-600 text-white border-red-500';
    case 'DW': return 'bg-slate-700 text-white border-slate-600';
    case 'R': return 'bg-zinc-800 text-white border-zinc-600';
    case 'W': return 'bg-cyan-600 text-white border-cyan-500';
    case 'SP': return 'bg-purple-600 text-white border-purple-500';
    case 'RJ': return 'bg-indigo-600 text-white border-indigo-500';
    default: return 'bg-gray-600 text-gray-200 border-gray-500';
  }
};

export const getFeatureBadges = (booking: MasterBooking) => {
  const features = [];
  if (booking['Call First']?.toLowerCase() === 'x') features.push({ label: 'CF', color: 'bg-pink-600 text-white border-pink-500' });
  if (booking['Gate']?.toLowerCase() === 'x') features.push({ label: 'LG', color: 'bg-orange-600 text-white border-orange-500' }); 
  if (booking['Must be home']?.toLowerCase() === 'x') features.push({ label: 'MBH', color: 'bg-purple-600 text-white border-purple-500' });
  if (booking['Sprinkler']?.toLowerCase() === 'x') features.push({ label: 'SS', color: 'bg-blue-600 text-white border-blue-500' });
  if (booking['Second Run']?.toLowerCase() === 'x') features.push({ label: '2ND', color: 'bg-red-600 text-white border-red-500' });
  return features;
};

export const getServiceBadges = (booking: MasterBooking, region: string, seasonConfig?: HardcodedSeason): string[] => {
  const badges = new Set<string>();
  const price = (booking.Price || '').toUpperCase();
  const notes = (booking['Log Sheet Notes'] || '').toUpperCase();
  const regionUpper = region.toUpperCase(); 
  
  // Parse [Tags] from notes
  const bracketMatch = notes.match(/\[(.*?)\]/);
  const noteMarkers = bracketMatch ? bracketMatch[1].split(',').map(s => s.trim()) : [];
  const hasMarker = (code: string) => noteMarkers.includes(code);

  // 1. Check for Configured Credits (FSL, AFSL)
  if (seasonConfig?.defaultPayoutLogic?.credits) {
      const credits = seasonConfig.defaultPayoutLogic.credits;
      Object.keys(credits).forEach(creditKey => {
          if (price.startsWith(creditKey) || hasMarker(creditKey)) {
              badges.add(creditKey);
          }
      });
  }

  // 2. Region Specific Logic
  if (regionUpper.includes('WEST')) {
    if (seasonConfig?.name.includes('Aeration')) {
        if (!badges.has('SP') && !badges.has('RJ')) badges.add('A');
    }

    // Packages (Legacy string check + New Boolean check)
    if (booking.isPackage) {
        if (booking.packageType) badges.add(booking.packageType);
    } else {
        if (price.startsWith('SP')) badges.add('SP');
        else if (price.startsWith('RJ')) badges.add('RJ');
    }

    // Explicit Markers
    ['A', 'D', 'F', 'S', 'L'].forEach(m => { if (hasMarker(m)) badges.add(m); });
    
    // Grub
    if (hasMarker('SGR') || hasMarker('SG') || price.startsWith('SGR')) badges.add('SG');
    if (hasMarker('FGR') || hasMarker('FG') || price.startsWith('FGR')) badges.add('FG');
  } 
  else if (regionUpper.includes('EAST')) {
    if (seasonConfig?.name.includes('Aeration')) badges.add('A');
    
    if (price.startsWith('DWS') || hasMarker('DWS') || hasMarker('DW') || seasonConfig?.name.includes('Sealing')) {
        if (!badges.has('R') && !price.startsWith('R') && !hasMarker('R')) badges.add('DW'); 
    }
    if (price.startsWith('R') || hasMarker('RAMP') || hasMarker('R')) {
        badges.add('R');
        if (badges.has('DW')) badges.delete('DW'); 
    }
  } 
  else if (regionUpper.includes('CENTRAL')) {
    if (seasonConfig?.name.includes('Aeration')) badges.add('A');
    if (price.startsWith('WW') || hasMarker('WW') || hasMarker('W') || seasonConfig?.name.includes('Cleaning')) {
        badges.add('W');
    }
  }

  // Fallback for simple prices implies base service
  if (badges.size === 0 && !isNaN(parseFloat(price)) && parseFloat(price) > 0) {
      // Logic can be extended here if needed
  }

  const order = ['A', 'D', 'F', 'S', 'L', 'FSL', 'AFSL', 'SG', 'FG', 'DW', 'R', 'W', 'SP', 'RJ'];
  return Array.from(badges).sort((a, b) => {
      const idxA = order.indexOf(a);
      const idxB = order.indexOf(b);
      return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
  });
};