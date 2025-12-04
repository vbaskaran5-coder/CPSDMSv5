// src/lib/workerService.ts
import Papa from 'papaparse';
import { format, isBefore, subMonths, addMonths, setYear, setMonth, setDate } from 'date-fns';
import { getStorageItem, setStorageItem, STORAGE_KEYS } from './localStorage';
import { Worker, ConsoleProfile, Cart } from '../types';

class WorkerService {
  private static instance: WorkerService;

  private constructor() {}

  public static getInstance(): WorkerService {
    if (!WorkerService.instance) {
      WorkerService.instance = new WorkerService();
    }
    return WorkerService.instance;
  }

  // --- READ ---
  public getAllWorkers(): Worker[] {
    return getStorageItem<Worker[]>(STORAGE_KEYS.CONSOLE_WORKERS, []);
  }

  public getWorkersForConsole(consoleId: number): Worker[] {
    const all = this.getAllWorkers();
    // Filter logic: Workers assigned to this console OR unassigned
    return all.filter(w => !w.assignedConsoleId || w.assignedConsoleId === consoleId);
  }

  // --- WRITE ---
  public updateWorker(workerId: string, updates: Partial<Worker>): void {
    const workers = this.getAllWorkers();
    const index = workers.findIndex(w => w.contractorId === workerId);
    
    if (index !== -1) {
      workers[index] = { ...workers[index], ...updates };
      setStorageItem(STORAGE_KEYS.CONSOLE_WORKERS, workers);
    }
  }

  public assignToCart(workerId: string, cartId: number | null): void {
    this.updateWorker(workerId, { cartId });
  }

  public assignRouteManager(workerId: string, manager: { name: string; initials: string } | undefined): void {
    this.updateWorker(workerId, { routeManager: manager });
  }

  public markAttendance(workerId: string, date: string, status: { showed: boolean; cartId?: number | null }): void {
    const updates: Partial<Worker> = {
        showed: status.showed,
        showedDate: status.showed ? date : undefined,
    };
    
    if (status.showed) {
        // Increment days worked logic could go here if we want to centralize it
        const workers = this.getAllWorkers();
        const w = workers.find(x => x.contractorId === workerId);
        if (w) {
            updates.daysWorked = (w.daysWorked || 0) + 1;
        }
    }
    
    this.updateWorker(workerId, updates);
  }

  // --- IMPORT LOGIC (Moved from ConsoleWorkerbook) ---
  public async importWorkersFromCSV(file: File, consoleId: number): Promise<void> {
    return new Promise((resolve, reject) => {
        Papa.parse(file, {
            header: false,
            skipEmptyLines: true,
            complete: (result: any) => {
                try {
                    if (!result.data || !Array.isArray(result.data)) throw new Error('Invalid CSV format.');
                    
                    let dataRows = result.data;
                    // Skip header if detected
                    if (dataRows.length > 0 && (dataRows[0][0] || '').toString().toLowerCase().includes('id')) {
                        dataRows = dataRows.slice(1);
                    }

                    const currentWorkers = this.getAllWorkers();
                    const updatedList = [...currentWorkers];

                    dataRows.forEach((row: any) => {
                        const id = row[0]?.toString().trim();
                        if (!id) return;

                        const baseData = {
                            firstName: row[1] || '', 
                            lastName: row[2] || '', 
                            cellPhone: (row[3] || '').replace(/\D/g, ''), 
                            homePhone: (row[4] || '').replace(/\D/g, ''), 
                            email: row[5] || '', 
                            address: row[6] || '', 
                            city: row[7] || '',
                            status: (row[8] || '').toLowerCase() === 'alumni' ? 'Alumni' : 'Rookie', 
                            daysWorkedPreviousYears: row[9] || '0', 
                            shuttleLine: row[14] || ''
                        };

                        const book = this.parseBookingColumn(row[15]?.toString());
                        
                        const idx = updatedList.findIndex(w => w.contractorId === id);
                        if (idx >= 0) {
                            updatedList[idx] = { 
                                ...updatedList[idx], 
                                ...baseData, 
                                assignedConsoleId: consoleId, 
                                ...(book ? { bookingStatus: book.status, subStatus: book.subStatus, bookedDate: book.date } : {}) 
                            };
                        } else {
                            updatedList.push({ 
                                contractorId: id, 
                                ...baseData, 
                                assignedConsoleId: consoleId, 
                                bookingStatus: book?.status || 'wdr_tnb', 
                                subStatus: book?.subStatus || 'TNB', 
                                bookedDate: book?.date 
                            } as Worker);
                        }
                    });

                    setStorageItem(STORAGE_KEYS.CONSOLE_WORKERS, updatedList);
                    resolve();
                } catch (err) {
                    reject(err);
                }
            },
            error: (err) => reject(err)
        });
    });
  }

  private parseBookingColumn(val: string): { status: string; subStatus?: string; date?: string } | null {
    const cleanVal = val ? val.trim().toUpperCase() : '';
    const match = cleanVal.match(/^([A-Z]{3})(\d{1,2})$/);
    if (match) {
        const monthStr = match[1];
        const dayStr = match[2];
        const months: Record<string, number> = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
        
        if (months[monthStr] !== undefined) {
            const now = new Date();
            let date = new Date();
            date = setYear(date, now.getFullYear());
            date = setMonth(date, months[monthStr]);
            date = setDate(date, parseInt(dayStr, 10));
            
            // Handle year wrap-around (e.g. booking for next Jan in Dec)
            if (isBefore(date, subMonths(now, 6))) {
                date = addMonths(date, 12);
            }
            
            return { status: 'calendar', date: format(date, 'yyyy-MM-dd') };
        }
    }
    return { status: 'wdr_tnb', subStatus: 'TNB' };
  }
}

export const workerService = WorkerService.getInstance();