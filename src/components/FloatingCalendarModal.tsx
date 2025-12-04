// src/components/FloatingCalendarModal.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { format, addMonths, subMonths, isSameDay, isSameMonth, startOfMonth, endOfMonth, startOfWeek, endOfWeek, addDays, isPast, isFuture } from 'date-fns';
import { getCurrentDate } from '../lib/date';
import { Worker } from '../types';

interface FloatingCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentDate: Date; // The currently selected date in the parent
  onDateSelect: (date: Date) => void;
  workers: Worker[];
}

interface DayStats {
  type: 'past' | 'future' | 'today';
  booked: number;     // "B"
  confirmed: number;  // "C"
  worked: number;     // "W"
  sales: number;      // "$"
}

const FloatingCalendarModal: React.FC<FloatingCalendarModalProps> = ({ 
  isOpen, 
  onClose, 
  currentDate, 
  onDateSelect,
  workers 
}) => {
  const [viewDate, setViewDate] = useState(currentDate);
  const today = getCurrentDate();

  // Reset view to current date when modal opens
  useEffect(() => {
    if (isOpen) setViewDate(currentDate);
  }, [isOpen, currentDate]);

  // --- Stats Calculation ---
  const statsMap = useMemo(() => {
    const map: Record<string, DayStats> = {};

    workers.forEach(w => {
      // 1. Future/Next Day Bookings (B & C)
      if (w.bookingStatus === 'calendar' || w.bookingStatus === 'next_day') {
         const date = w.bookedDate;
         if (date) {
             if (!map[date]) map[date] = { type: 'future', booked: 0, confirmed: 0, worked: 0, sales: 0 };
             map[date].booked++;
             
             // Check confirmation status (persisted in w.dailyConfirmations or legacy w.confirmationStatus)
             // We prioritize the new dailyConfirmations map if available
             const dailyConf = w.dailyConfirmations?.[date];
             if (dailyConf?.confirmed) {
                 map[date].confirmed++;
             } else if (w.bookingStatus === 'next_day' && w.confirmationStatus?.confirmed && date === format(addDays(today, 1), 'yyyy-MM-dd')) {
                 // Legacy fallback for "Tomorrow" specifically
                 map[date].confirmed++;
             }
         }
      }

      // 2. Past/Today Attendance (W & $)
      // We use w.showedDate for history. 
      // Note: If a worker showed up multiple times, showedDate only tracks the *latest*. 
      // For a true history, we'd check w.payoutHistory array, but for simple calendar viz, `showedDate` + current status is often used in this app context.
      // However, `w.payoutHistory` is better for accurate past sales.
      
      if (w.payoutHistory && w.payoutHistory.length > 0) {
          w.payoutHistory.forEach(record => {
              const date = record.date;
              if (!map[date]) map[date] = { type: 'past', booked: 0, confirmed: 0, worked: 0, sales: 0 };
              map[date].worked++;
              map[date].sales += record.grossSales || 0;
          });
      }
      
      // Also check current "showed" status for Today (live data not yet in history)
      if (w.showed && w.showedDate) {
          const date = w.showedDate;
          // Only add if not already counted via payout history (avoid double count if finalized today)
          const alreadyHasPayout = w.payoutHistory?.some(p => p.date === date);
          if (!alreadyHasPayout) {
              if (!map[date]) map[date] = { type: 'past', booked: 0, confirmed: 0, worked: 0, sales: 0 };
              map[date].worked++;
              // Live sales stats might be complex to calc here without recalculating everything, 
              // so we might just show worker count for "Live Today".
          }
      }
    });

    return map;
  }, [workers, today]);

  if (!isOpen) return null;

  const renderHeader = () => (
    <div className="flex items-center justify-between mb-4 px-2">
      <button onClick={() => setViewDate(subMonths(viewDate, 1))} className="p-1 hover:bg-gray-700 rounded-full text-gray-400 hover:text-white">
        <ChevronLeft size={20} />
      </button>
      <h2 className="text-lg font-bold text-white">
        {format(viewDate, 'MMMM yyyy')}
      </h2>
      <button onClick={() => setViewDate(addMonths(viewDate, 1))} className="p-1 hover:bg-gray-700 rounded-full text-gray-400 hover:text-white">
        <ChevronRight size={20} />
      </button>
    </div>
  );

  const renderDays = () => {
    const monthStart = startOfMonth(viewDate);
    const monthEnd = endOfMonth(viewDate);
    const startDate = startOfWeek(monthStart);
    const endDate = endOfWeek(monthEnd);

    const rows = [];
    let days = [];
    let day = startDate;
    let formattedDate = '';

    while (day <= endDate) {
      for (let i = 0; i < 7; i++) {
        formattedDate = format(day, 'yyyy-MM-dd');
        const cloneDay = day; // Capture for closure
        const isSelected = isSameDay(day, currentDate);
        const isCurrentMonth = isSameMonth(day, monthStart);
        const isTodayDate = isSameDay(day, today);
        
        const stats = statsMap[formattedDate];
        
        days.push(
          <div
            key={day.toString()}
            onClick={() => { onDateSelect(cloneDay); onClose(); }}
            className={`
              relative h-20 border border-gray-700/50 flex flex-col items-start justify-start p-1 cursor-pointer transition-colors
              ${!isCurrentMonth ? 'bg-gray-900/30 text-gray-600' : 'bg-gray-800 text-gray-300'}
              ${isSelected ? 'ring-2 ring-inset ring-cps-blue z-10' : ''}
              ${isTodayDate ? 'bg-blue-900/10' : 'hover:bg-gray-700'}
            `}
          >
            <span className={`text-xs font-bold ${isTodayDate ? 'text-cps-blue' : ''}`}>
              {format(day, 'd')}
            </span>

            {/* Stats Indicators */}
            {stats && (
                <div className="mt-auto w-full flex flex-col gap-0.5">
                    {/* Future / Next Day Stats */}
                    {stats.booked > 0 && (
                        <div className="flex items-center justify-between text-[10px] px-1 rounded bg-blue-900/30 text-blue-200">
                            <span>B:{stats.booked}</span>
                            {stats.confirmed > 0 && <span className="text-green-300 font-bold">C:{stats.confirmed}</span>}
                        </div>
                    )}
                    
                    {/* Past / Worked Stats */}
                    {stats.worked > 0 && (
                        <div className="flex items-center justify-between text-[10px] px-1 rounded bg-green-900/30 text-green-200">
                            <span>W:{stats.worked}</span>
                            {stats.sales > 0 && <span>${Math.round(stats.sales/1000)}k</span>}
                        </div>
                    )}
                </div>
            )}
          </div>
        );
        day = addDays(day, 1);
      }
      rows.push(
        <div className="grid grid-cols-7" key={day.toString()}>
          {days}
        </div>
      );
      days = [];
    }
    return <div className="border border-gray-700 rounded-lg overflow-hidden">{rows}</div>;
  };

  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in">
      <div className="bg-gray-900 border border-gray-700 w-full max-w-lg rounded-xl shadow-2xl flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-gray-800 flex justify-between items-center bg-gray-800/50 rounded-t-xl">
            <h3 className="font-bold text-white text-lg">Schedule & History</h3>
            <button onClick={onClose} className="text-gray-400 hover:text-white"><X size={24}/></button>
        </div>
        
        <div className="p-4 overflow-y-auto custom-scrollbar">
            {renderHeader()}
            <div className="grid grid-cols-7 mb-2 text-center">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                    <span key={d} className="text-xs font-bold text-gray-500 uppercase">{d}</span>
                ))}
            </div>
            {renderDays()}
        </div>
        
        <div className="p-3 border-t border-gray-800 bg-gray-800/30 rounded-b-xl flex justify-between text-[10px] text-gray-400 px-6">
            <span>B: Booked</span>
            <span>C: Confirmed</span>
            <span>W: Worked</span>
            <span>$k: Sales (Thousands)</span>
        </div>
      </div>
    </div>
  );
};

export default FloatingCalendarModal;