// src/pages/Management/WorkerbookDay.tsx
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ArrowLeft } from 'lucide-react';
import { getStorageItem, STORAGE_KEYS } from '../../lib/localStorage';
import { Worker } from '../../types';
import PayoutToday from './PayoutToday';

const WorkerbookDay: React.FC = () => {
  const { consoleProfileId, date } = useParams<{ consoleProfileId: string; date: string }>();
  const navigate = useNavigate();
  const numConsoleId = parseInt(consoleProfileId || '0', 10);

  const [workers, setWorkers] = useState<Worker[]>([]);
  const [isFinalized, setIsFinalized] = useState(false);

  useEffect(() => {
    if (date) {
      // Load all workers
      const allWorkers = getStorageItem<Worker[]>(STORAGE_KEYS.CONSOLE_WORKERS, []);
      
      // Filter for workers booked on this specific date with 'calendar' status
      // OR 'today' status if the date happens to be today (though usually this view is for past/future)
      // OR if they actually showed up on this date (historical record)
      const dayWorkers = allWorkers.filter(
        (w: Worker) => 
          (w.bookedDate === date && w.bookingStatus === 'calendar') ||
          (w.showedDate === date && w.showed)
      );
      setWorkers(dayWorkers);

      // Check if attendance was finalized for this date
      const finalized = getStorageItem(`attendanceFinalized_${date}`, 'false');
      setIsFinalized(finalized === 'true');
    }
  }, [date]);

  if (!date) {
    return <div className="p-6 text-gray-400">No date specified.</div>;
  }

  // If finalized, show the PayoutToday view (which allows modification of attendance/payouts)
  if (isFinalized) {
    return <PayoutToday consoleProfileId={numConsoleId} date={date} />;
  }

  // Otherwise show the list of booked workers for that day (Review Mode)
  return (
    <div className="p-6 animate-fade-in">
      <div className="flex items-center gap-4 mb-6">
        <button
          onClick={() => navigate(`/console/workerbook/${consoleProfileId}/calendar`)} // Go back to calendar
          className="p-2 hover:bg-gray-700 rounded-full transition-colors"
        >
          <ArrowLeft className="text-gray-400" />
        </button>
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-medium text-white">
            Booked for {format(parseISO(date), 'MMMM d, yyyy')}
          </h2>
          <span className="text-sm text-gray-400">({workers.length})</span>
        </div>
      </div>

      <div className="space-y-2">
        {workers.map((worker) => (
          <div
            key={worker.contractorId}
            onClick={() =>
              navigate(`/console/workerbook/${consoleProfileId}/detail/${worker.contractorId}`)
            }
            className="w-full bg-gray-800 rounded-lg px-6 py-3 border border-gray-700/50 hover:bg-gray-700/80 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-4">
              <div className="w-16 text-xs text-gray-400">
                #{worker.contractorId}
              </div>
              <div className="flex-1">
                <h3 className="text-sm text-gray-300">
                  {worker.firstName} {worker.lastName}
                </h3>
              </div>
              <div className="text-sm text-gray-400">{worker.cellPhone}</div>
            </div>
          </div>
        ))}
        {workers.length === 0 && (
          <p className="text-gray-400 mt-10 text-center bg-gray-800/50 p-8 rounded-lg border border-dashed border-gray-700">
            No workers found for this date.
          </p>
        )}
      </div>
    </div>
  );
};

export default WorkerbookDay;