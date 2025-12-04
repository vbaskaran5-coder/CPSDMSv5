// src/components/DateNavigator.tsx
import React from 'react';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';
import { format, isSameDay, addDays, subDays } from 'date-fns';
import { getCurrentDate } from '../lib/date';
import { SessionStatus } from '../types';

interface DateNavigatorProps {
  currentDate: Date;
  onDateChange: (date: Date) => void;
  onCalendarClick: () => void;
  sessionStatus: SessionStatus;
}

const DateNavigator: React.FC<DateNavigatorProps> = ({ 
  currentDate, 
  onDateChange, 
  onCalendarClick,
  sessionStatus 
}) => {
  const today = getCurrentDate();
  const isToday = isSameDay(currentDate, today);
  const isTomorrow = isSameDay(currentDate, addDays(today, 1));
  const isYesterday = isSameDay(currentDate, subDays(today, 1));

  // Dynamic Styles based on Session Status
  const getStatusStyles = () => {
    switch (sessionStatus) {
      case 'PRE': // Pre-Session (Morning/Planning)
        return 'bg-blue-900/30 border-blue-700/50 text-blue-100';
      case 'IN': // In-Session (Live Day)
        return 'bg-green-900/30 border-green-700/50 text-green-100';
      case 'COMPLETE': // Post-Session (Historical)
        return 'bg-gray-800 border-gray-700 text-gray-300';
      default:
        return 'bg-gray-800 border-gray-700 text-gray-300';
    }
  };

  const getStatusLabel = () => {
    switch (sessionStatus) {
      case 'PRE': return ''; // Hidden as requested
      case 'IN': return 'LIVE SESSION';
      case 'COMPLETE': return 'FINALIZED';
      default: return '';
    }
  };

  let subLabel = '';
  if (isToday) subLabel = 'Today';
  else if (isTomorrow) subLabel = 'Tomorrow';
  else if (isYesterday) subLabel = 'Yesterday';

  const statusLabel = getStatusLabel();

  return (
    <div className={`flex items-center justify-between rounded-lg border px-2 py-1 transition-colors ${getStatusStyles()} min-w-[260px]`}>
      
      <button 
        onClick={() => onDateChange(subDays(currentDate, 1))}
        className="p-2 rounded-full hover:bg-white/10 transition-colors"
      >
        <ChevronLeft size={20} />
      </button>

      <button 
        onClick={onCalendarClick}
        className="flex flex-col items-center flex-1 px-4 py-1 rounded hover:bg-white/5 transition-colors group"
      >
        <div className="flex items-center gap-2">
          <Calendar size={14} className="opacity-70 group-hover:opacity-100" />
          <span className="text-sm font-bold tracking-wide">
            {format(currentDate, 'EEE, MMM d, yyyy')}
          </span>
        </div>
        
        {(subLabel || statusLabel) && (
          <div className="flex items-center gap-2 text-[10px] font-medium opacity-80 uppercase tracking-wider mt-0.5">
            {subLabel && <span>{subLabel}</span>}
            {subLabel && statusLabel && <span>•</span>}
            <span>{statusLabel}</span>
          </div>
        )}
      </button>

      <button 
        onClick={() => onDateChange(addDays(currentDate, 1))}
        className="p-2 rounded-full hover:bg-white/10 transition-colors"
      >
        <ChevronRight size={20} />
      </button>

    </div>
  );
};

export default DateNavigator;