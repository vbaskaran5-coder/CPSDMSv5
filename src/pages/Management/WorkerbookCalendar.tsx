// src/pages/Management/WorkerbookCalendar.tsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { format, addMonths, subMonths, isPast } from 'date-fns';
import { getCurrentDate } from '../../lib/date';
import { Worker } from '../../types';

interface DayStat {
  workerCount: number;
  grossSales: number;
}

interface WorkerbookCalendarProps {
  workers: Worker[];
  consoleProfileId: number;
}

const WorkerbookCalendar: React.FC<WorkerbookCalendarProps> = ({ workers, consoleProfileId }) => {
  const navigate = useNavigate();
  const [currentDate, setCurrentDate] = useState(getCurrentDate());
  const [bookingCounts, setBookingCounts] = useState<Record<string, number>>({});
  const [dayStats, setDayStats] = useState<Record<string, DayStat>>({});

  useEffect(() => {
    const calculateStats = () => {
      const bCounts: Record<string, number> = {};
      const dailyStats: Record<
        string,
        { totalSales: number; showedCount: number; paidCount: number }
      > = {};

      // Group workers by day and calculate stats
      workers.forEach((worker) => {
        // Aggregate stats for days workers showed up (Past/Historical Data)
        if (worker.showedDate && worker.showed) {
          if (!dailyStats[worker.showedDate]) {
            dailyStats[worker.showedDate] = {
              totalSales: 0,
              showedCount: 0,
              paidCount: 0,
            };
          }
          dailyStats[worker.showedDate].showedCount++;
          
          if (worker.payoutCompleted) {
            dailyStats[worker.showedDate].paidCount++;
            dailyStats[worker.showedDate].totalSales += worker.grossSales || 0;
          }
        }

        // Aggregate future booking counts (Calendar Data)
        if (worker.bookingStatus === 'calendar' && worker.bookedDate) {
          bCounts[worker.bookedDate] = (bCounts[worker.bookedDate] || 0) + 1;
        }
      });

      const finalDayStats: Record<string, DayStat> = {};
      for (const date in dailyStats) {
        const dayData = dailyStats[date];
        // Only show financial stats if the day is fully paid out or at least has data
        if (dayData.showedCount > 0) {
          finalDayStats[date] = {
            workerCount: dayData.showedCount,
            grossSales: dayData.totalSales,
          };
        }
      }

      setBookingCounts(bCounts);
      setDayStats(finalDayStats);
    };

    calculateStats();
  }, [workers]);

  const previousMonth = () => {
    setCurrentDate(subMonths(currentDate, 1));
  };

  const nextMonth = () => {
    setCurrentDate(addMonths(currentDate, 1));
  };

  const handleDateClick = (day: number) => {
    const selectedDate = new Date(
      currentDate.getFullYear(),
      currentDate.getMonth(),
      day
    );
    const formattedDate = format(selectedDate, 'yyyy-MM-dd');
    const today = format(getCurrentDate(), 'yyyy-MM-dd');

    if (formattedDate === today) {
        // Navigate to the main workerbook view (which defaults to Today)
        // We can reload or just let the parent handle it, but specific navigation is safer
        navigate(`/console/workerbook/${consoleProfileId}`);
    } else {
        navigate(`/console/workerbook/${consoleProfileId}/day/${formattedDate}`);
    }
  };

  const renderCalendar = () => {
    const startDate = new Date(
      currentDate.getFullYear(),
      currentDate.getMonth(),
      1
    );
    const endDate = new Date(
      currentDate.getFullYear(),
      currentDate.getMonth() + 1,
      0
    );
    const daysInMonth = endDate.getDate();
    const startDayOfWeek = startDate.getDay();

    const calendarRows = [];
    let currentRow = [];

    for (let i = 0; i < startDayOfWeek; i++) {
      currentRow.push(
        <td key={`empty-${i}`} className="border border-gray-700/50 p-0 bg-gray-800/50"></td>
      );
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const calendarDate = new Date(
        currentDate.getFullYear(),
        currentDate.getMonth(),
        day
      );
      const dateString = format(calendarDate, 'yyyy-MM-dd');
      
      const dayStat = dayStats[dateString];
      const futureBookings = bookingCounts[dateString] || 0;
      
      const todayDate = getCurrentDate();
      const isPastDate = isPast(calendarDate) && 
        format(calendarDate, 'yyyy-MM-dd') !== format(todayDate, 'yyyy-MM-dd');
      const isToday = format(calendarDate, 'yyyy-MM-dd') === format(todayDate, 'yyyy-MM-dd');

      currentRow.push(
        <td key={day} className="border border-gray-700/50 p-0 h-24 align-top">
          <button
            onClick={() => handleDateClick(day)}
            className={`w-full h-full flex flex-col items-start justify-start p-2 transition-colors ${
              isToday
                ? 'bg-blue-900/20 hover:bg-blue-900/40'
                : 'hover:bg-gray-700/50'
            }`}
          >
            <span className={`text-sm font-medium mb-1 ${isToday ? 'text-cps-blue' : 'text-gray-400'}`}>
                {day}
            </span>
            
            {/* Past Stats (Green) */}
            {dayStat && (
              <div className="w-full text-center mt-1">
                 <span className="block text-xs font-bold text-green-400">
                    {dayStat.workerCount} Workers
                 </span>
                 {dayStat.grossSales > 0 && (
                    <span className="block text-[10px] text-green-500/80">
                        ${dayStat.grossSales.toFixed(0)}
                    </span>
                 )}
              </div>
            )}

            {/* Future Bookings (Blue) */}
            {!dayStat && futureBookings > 0 && (
              <div className="w-full text-center mt-2">
                <span className="inline-block px-2 py-0.5 text-xs font-bold bg-blue-900/40 text-blue-300 rounded">
                  {futureBookings} Booked
                </span>
              </div>
            )}
          </button>
        </td>
      );

      if ((startDayOfWeek + day) % 7 === 0 || day === daysInMonth) {
        // Fill remaining cells if it's the last row
        if (day === daysInMonth) {
            const remainingCells = 7 - ((startDayOfWeek + day) % 7);
            if (remainingCells < 7) {
                for (let j = 0; j < remainingCells; j++) {
                    currentRow.push(<td key={`empty-end-${j}`} className="border border-gray-700/50 p-0 bg-gray-800/50"></td>);
                }
            }
        }
        calendarRows.push(<tr key={day}>{currentRow}</tr>);
        currentRow = [];
      }
    }

    return calendarRows;
  };

  return (
    <div className="space-y-6 h-full overflow-y-auto px-6 pb-6">
      <div className="flex items-center justify-between py-4">
        <h2 className="text-lg font-medium text-white">Monthly Schedule</h2>
      </div>

      <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={previousMonth}
            className="p-2 hover:bg-gray-700 rounded-full text-gray-400 hover:text-white transition-colors"
          >
            <ChevronLeft size={24} />
          </button>
          <h3 className="text-xl font-bold text-white">
            {currentDate.toLocaleString('default', {
              month: 'long',
              year: 'numeric',
            })}
          </h3>
          <button
            onClick={nextMonth}
            className="p-2 hover:bg-gray-700 rounded-full text-gray-400 hover:text-white transition-colors"
          >
            <ChevronRight size={24} />
          </button>
        </div>

        <div className="rounded-lg overflow-hidden border border-gray-700/50">
            <table className="w-full border-collapse table-fixed">
            <thead>
                <tr className="bg-gray-900/50">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                    <th
                    key={day}
                    className="border-b border-gray-700/50 p-3 text-sm font-medium text-gray-400 uppercase tracking-wider"
                    >
                    {day}
                    </th>
                ))}
                </tr>
            </thead>
            <tbody>{renderCalendar()}</tbody>
            </table>
        </div>
      </div>
    </div>
  );
};

export default WorkerbookCalendar;