// src/lib/territoryUtils.ts
import Papa from 'papaparse';
import { MasterBooking } from '../types';
import { IMPORT_CSV_HEADERS, REGION_IMPORT_RULES, NOTE_FLAGS } from './importConfig';
import { STORAGE_KEYS } from './localStorage';

// --- Interfaces ---
export interface RouteStreetData {
  [routeCode: string]: {
    streets: string[];
    city: string;
  };
}

export interface TerritoryStructure {
  [group: string]: {
    [map: string]: string[];
  };
}

// New Interface for the metadata (Territory Column F)
export interface MapMetadata {
  [mapName: string]: {
    territory: string;
    region: string;
  };
}

// --- Territory CSV Processor ---
export const processAndSaveTerritoryCSV = (
  file: File,
  regionPrefix: 'WEST' | 'CENTRAL' | 'EAST'
): Promise<{ structure: TerritoryStructure; routeData: RouteStreetData }> => {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results: any) => {
        const structure: TerritoryStructure = {};
        const routeData: RouteStreetData = {};
        const metadata: MapMetadata = {}; // Store Territory info here

        results.data.forEach((row: any) => {
          // Robustly get columns by name (or fallback if needed)
          const group = row['Region']?.trim();       // Column A
          const map = row['Master Map']?.trim();     // Column B
          const route = row['RT #']?.trim();         // Column C
          const city = row['CITY']?.trim();
          const territory = row['Territory']?.trim() || 'Unassigned'; // Column F (New)
          const rawStreets = row['Street_List'] || '';

          if (group && map && route) {
            // Build Structure (Region -> Map -> Routes)
            if (!structure[group]) structure[group] = {};
            if (!structure[group][map]) structure[group][map] = [];
            if (!structure[group][map].includes(route)) {
              structure[group][map].push(route);
            }

            // Build Metadata (Map -> Territory Info)
            // We use the map name as key. If a map exists in multiple regions (rare), this might overwrite, 
            // but usually Master Map names are unique or scoped to region.
            if (!metadata[map]) {
              metadata[map] = { territory, region: group };
            }

            // Build Route Data (Streets)
            const streets = rawStreets
              .split(',')
              .map((s: string) => s.trim())
              .filter((s: string) => s.length > 0);

            routeData[route] = {
              streets: streets,
              city: city || '',
            };
          }
        });

        try {
          // Save everything
          localStorage.setItem(`${regionPrefix}_TERRITORY_STRUCTURE`, JSON.stringify(structure));
          localStorage.setItem(`${regionPrefix}_ROUTE_DATA`, JSON.stringify(routeData));
          localStorage.setItem(`${regionPrefix}_TERRITORY_METADATA`, JSON.stringify(metadata)); // Save Metadata
          
          console.log(`Imported ${regionPrefix} Territory with Metadata:`, metadata);
          resolve({ structure, routeData });
        } catch (e) {
          reject(new Error("Failed to save to local storage. File might be too large."));
        }
      },
      error: (err: Error) => reject(err),
    });
  });
};

// --- Booking CSV Processor (Logic Engine) ---

const parseFlagsFromNotes = (notesRaw: string) => {
  const flags: Partial<MasterBooking> = {
    Sprinkler: '',
    Gate: '',
    'Must be home': '',
    'Call First': '',
    'Second Run': '',
    'Log Sheet Notes': ''
  };

  if (!notesRaw) return flags;

  const parts = notesRaw.split(/[,]+/).map(p => p.trim());
  const cleanNotes: string[] = [];

  parts.forEach(part => {
    let matched = false;
    const upperPart = part.toUpperCase();
    
    for (const [flagCode, fieldKey] of Object.entries(NOTE_FLAGS)) {
      if (upperPart === flagCode || upperPart.includes(flagCode)) { 
        // @ts-ignore
        flags[fieldKey] = 'x'; 
        matched = true;
      }
    }
    if (!matched) cleanNotes.push(part);
  });

  flags['Log Sheet Notes'] = cleanNotes.join(', ');
  return flags;
};

export const processBookingCSV = (
  file: File,
  region: string, 
  territoryStructure: any
): Promise<{ results: Record<string, MasterBooking[]>; skippedCount: number }> => {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (parseResult: any) => {
        if (parseResult.errors.length > 0) {
          return reject(new Error(`CSV Error: ${parseResult.errors[0].message}`));
        }

        // Build Route Map for validation
        const routeToMap: Record<string, { group: string; map: string }> = {};
        for (const group in territoryStructure) {
          for (const map in territoryStructure[group]) {
            territoryStructure[group][map].forEach((routeCode: string) => {
              routeToMap[routeCode] = { group, map };
            });
          }
        }

        let skippedCount = 0;
        const distribution: Record<string, MasterBooking[]> = {};

        const addToDB = (storageKey: string, booking: MasterBooking) => {
          if (!distribution[storageKey]) distribution[storageKey] = [];
          distribution[storageKey].push(booking);
        };

        parseResult.data.forEach((row: any, index: number) => {
          const h = IMPORT_CSV_HEADERS;
          
          const routeNumber = row[h.routeNumber]?.trim();
          const serviceCode = row[h.service]?.trim().toUpperCase();

          if (!routeNumber) {
            skippedCount++;
            return;
          }
          if (!serviceCode) {
            skippedCount++;
            return;
          }

          // Validate Route
          const mapInfo = routeToMap[routeNumber];
          if (!mapInfo) {
            console.warn(`Route ${routeNumber} not found in loaded Territory Structure. Skipping.`);
            skippedCount++;
            return;
          }

          const notesData = parseFlagsFromNotes(row[h.notes] || '');
          const rawPrice = row[h.price]?.replace(/[^0-9.]/g, '') || '0.00';
          const formattedPrice = parseFloat(rawPrice).toFixed(2);

          const baseBooking: MasterBooking = {
            'Booking ID': '', 
            'Route Number': routeNumber,
            'Booked By': row[h.bookedBy] || '',
            'Date/Time Booked': row[h.dateBooked] || '',
            'First Name': row[h.firstName] || '',
            'Last Name': row[h.lastName] || '',
            'Full Address': `${row[h.houseNumber] || ''} ${row[h.streetName] || ''}`.trim(),
            'Home Phone': row[h.phone] || '',
            'Email Address': row[h.email] || '',
            'FO/BO/FP': row[h.serviceType] || 'FP', 
            Prepaid: (row[h.prepaid]?.toLowerCase() === 'x') ? 'x' : '',
            Status: 'pending',
            Completed: '',
            isPrebooked: true,
            Group: mapInfo.group,
            'Master Map': mapInfo.map,
            created_at: new Date().toISOString(),
            ...notesData, 
          };

          // Apply Region Rules
          const regionRules = REGION_IMPORT_RULES[region];
          if (!regionRules) {
            console.error(`No rules defined for region: ${region}`);
            skippedCount++;
            return;
          }

          const rule = regionRules[serviceCode];
          if (!rule) {
            console.warn(`Unknown Service Code "${serviceCode}" for region ${region}. Skipping row.`);
            skippedCount++;
            return;
          }

          rule.actions.forEach((action, actionIndex) => {
            const uniqueSuffix = actionIndex === 0 ? '' : `-${actionIndex}`;
            const newId = `${routeNumber}-${serviceCode}-${Date.now()}-${index}${uniqueSuffix}`;
            
            const newBooking = { ...baseBooking, 'Booking ID': newId };

            if (action.pricePrefix) {
              newBooking.Price = `${action.pricePrefix}${formattedPrice}`; 
            } else {
              newBooking.Price = formattedPrice;
            }

            if (action.noteMarkers && action.noteMarkers.length > 0) {
              const markerString = `[${action.noteMarkers.join(', ')}]`;
              newBooking['Log Sheet Notes'] = `${markerString} ${newBooking['Log Sheet Notes']}`.trim();
            }

            addToDB(action.targetKey, newBooking);
          });
        });

        resolve({ results: distribution, skippedCount });
      },
      error: (err: Error) => reject(err)
    });
  });
};