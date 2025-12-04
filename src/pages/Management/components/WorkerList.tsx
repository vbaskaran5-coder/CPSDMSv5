// src/pages/Management/components/WorkerList.tsx
import React from 'react';
import { Phone, Check, Briefcase, AlertCircle } from 'lucide-react';
import { Worker } from '../../../types';

interface WorkerListProps {
  workers: Worker[];
  isSelectable?: boolean;
  selectedWorkers?: Set<string>;
  onToggleSelect?: (workerId: string) => void;
  onDragStart?: (e: React.DragEvent<HTMLDivElement>, workerId: string) => void;
  onCopy?: (text: string, id: string) => void;
  copiedState?: string | null;
  // Action Buttons
  onAssignRM?: (workerId: string) => void;
  onMarkShowed?: (workerId: string) => void;
  onConfirmationToggle?: (workerId: string, type: 'confirmed' | 'leftMessage' | 'notAvailable') => void;
  showConfirmationControls?: boolean;
  // Configuration
  displayDate: string; // To look up daily confirmations
  customRightSideRender?: (worker: Worker) => React.ReactNode;
}

const SHUTTLE_NAMES: Record<string, string> = { R: 'Red Line', G: 'Green Line', B: 'Blue Line', Y: 'Yellow Line', O: 'Orange Line' };
const getShuttleColor = (shuttle?: string) => {
  if (!shuttle) return 'text-gray-500';
  const letter = shuttle.charAt(0).toUpperCase();
  switch (letter) {
    case 'R': return 'text-red-400';
    case 'G': return 'text-green-400';
    case 'B': return 'text-blue-400';
    case 'Y': return 'text-yellow-400';
    case 'O': return 'text-orange-400';
    default: return 'text-gray-400';
  }
};

const WorkerList: React.FC<WorkerListProps> = ({
  workers,
  isSelectable,
  selectedWorkers,
  onToggleSelect,
  onDragStart,
  onCopy,
  copiedState,
  onAssignRM,
  onMarkShowed,
  onConfirmationToggle,
  showConfirmationControls,
  displayDate,
  customRightSideRender
}) => {

  if (workers.length === 0) {
      return <div className="text-center text-gray-500 py-8 italic">No workers found.</div>;
  }

  return (
    <div className="space-y-2">
      {workers.map((worker) => {
        const badgeColor = worker.status === 'Alumni' ? 'bg-purple-900/50 text-purple-300' : 'bg-green-900/50 text-green-300';
        const shuttleColor = getShuttleColor(worker.shuttleLine);
        const dailyConf = worker.dailyConfirmations?.[displayDate] || { confirmed: false, leftMessage: 0, notAvailable: 0 };

        return (
          <div
            key={worker.contractorId}
            draggable={!!onDragStart}
            onDragStart={(e) => onDragStart && onDragStart(e, worker.contractorId)}
            className={`bg-gray-800 border border-gray-700 rounded-lg p-2 flex items-center justify-between hover:bg-gray-750 transition-all group ${onDragStart ? 'cursor-grab active:cursor-grabbing' : ''}`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              {isSelectable && onToggleSelect && (
                <input
                  type="checkbox"
                  checked={selectedWorkers?.has(worker.contractorId)}
                  onChange={() => onToggleSelect(worker.contractorId)}
                  className="h-4 w-4 rounded border-gray-600 bg-gray-700 text-cps-blue focus:ring-cps-blue cursor-pointer mr-2"
                />
              )}
              
              {/* Status Indicator Strip */}
              <div className={`w-1 rounded-full h-8 ${worker.showed ? 'bg-green-500' : (dailyConf.confirmed ? 'bg-blue-400' : 'bg-gray-600')}`}></div>

              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-gray-200 text-sm truncate">
                    {worker.firstName} {worker.lastName}
                  </span>
                  <span className={`text-[9px] px-1.5 rounded uppercase font-bold ${badgeColor}`}>
                    {worker.status}
                  </span>
                  {worker.shuttleLine && (
                    <span className={`text-[10px] font-mono font-bold ${shuttleColor}`}>
                      {worker.shuttleLine}
                    </span>
                  )}
                  {worker.status === 'Rookie' && (!worker.daysWorked || worker.daysWorked === 0) && (
                    <span className="text-[9px] px-1.5 rounded uppercase font-bold bg-yellow-500/20 text-yellow-300 border border-yellow-500/50 ml-2">
                      New
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs text-gray-500">
                  {worker.cellPhone ? (
                    <button
                      onClick={(e) => { e.stopPropagation(); onCopy && onCopy(worker.cellPhone || '', `ph-${worker.contractorId}`); }}
                      className="hover:text-blue-400 flex items-center gap-1"
                    >
                      <Phone size={10} /> {worker.cellPhone}
                      {copiedState === `ph-${worker.contractorId}` && <Check size={10} className="text-green-500" />}
                    </button>
                  ) : <span>-</span>}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
                {/* Custom Render (e.g. WDR tags, No Show Counts) */}
                {customRightSideRender && customRightSideRender(worker)}

                {/* Standard Controls */}
                {onAssignRM && !worker.cartId && (
                    <button onClick={() => onAssignRM(worker.contractorId)} className={`text-xs font-medium flex items-center gap-1 px-2 py-1 rounded transition-colors ${worker.routeManager ? 'text-blue-400 hover:bg-blue-900/20' : 'text-gray-600 italic hover:text-gray-400 hover:bg-gray-800'}`}>
                        <Briefcase size={10}/> {worker.routeManager?.initials || 'Assign RM'}
                    </button>
                )}

                {onMarkShowed && (
                    <button onClick={() => onMarkShowed(worker.contractorId)} className="px-3 py-1 bg-cps-blue text-white text-xs rounded hover:bg-blue-600 transition-colors font-medium">
                        Mark Showed
                    </button>
                )}

                {showConfirmationControls && onConfirmationToggle && (
                    <div className="flex items-center gap-1">
                        <button onClick={() => onConfirmationToggle(worker.contractorId, 'notAvailable')} className={`px-2 py-1 rounded text-[10px] font-bold border transition-all ${dailyConf.notAvailable ? 'bg-red-900/50 text-red-400 border-red-700' : 'bg-gray-800 text-gray-500 border-gray-700 hover:border-gray-600'}`}>NA {dailyConf.notAvailable || 0}</button>
                        <button onClick={() => onConfirmationToggle(worker.contractorId, 'leftMessage')} className={`px-2 py-1 rounded text-[10px] font-bold border transition-all ${dailyConf.leftMessage ? 'bg-blue-900/50 text-blue-400 border-blue-700' : 'bg-gray-800 text-gray-500 border-gray-700 hover:border-gray-600'}`}>LM {dailyConf.leftMessage || 0}</button>
                        <button onClick={() => onConfirmationToggle(worker.contractorId, 'confirmed')} className={`px-3 py-1 rounded text-[10px] font-bold border transition-all ${dailyConf.confirmed ? 'bg-green-900/50 text-green-400 border-green-700' : 'bg-gray-800 text-gray-500 border-gray-700 hover:border-gray-600'}`}>CONFIRM</button>
                    </div>
                )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default WorkerList;