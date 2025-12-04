// src/components/EditBookingModal.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { X, Save, Check } from 'lucide-react';
import { MasterBooking } from '../types';

interface EditBookingModalProps {
  booking: MasterBooking;
  allowedFlags?: string[]; // *** NEW PROP: Controls exactly which toggles appear ***
  onSave: (bookingId: string, updates: Partial<MasterBooking>) => void;
  onClose: () => void;
}

// Define all possible service flags with their styles
const ALL_FLAGS = [
  // West
  { code: 'A', label: 'Aeration', color: 'bg-blue-600 border-blue-500' },
  { code: 'D', label: 'Dethatch', color: 'bg-orange-600 border-orange-500' },
  { code: 'F', label: 'Fertilizer', color: 'bg-green-600 border-green-500' },
  { code: 'S', label: 'Seed', color: 'bg-yellow-500 text-black border-yellow-400' },
  { code: 'L', label: 'Lime', color: 'bg-stone-500 border-stone-400' },
  { code: 'SG', label: 'Spring Grub', color: 'bg-rose-600 border-rose-500' },
  { code: 'FG', label: 'Fall Grub', color: 'bg-red-700 border-red-600' },
  // East
  { code: 'DW', label: 'Driveway', color: 'bg-slate-700 border-slate-600' },
  { code: 'R', label: 'Ramp', color: 'bg-zinc-800 border-zinc-600' },
  // Central
  { code: 'W', label: 'Window', color: 'bg-cyan-600 border-cyan-500' },
];

const EditBookingModal: React.FC<EditBookingModalProps> = ({ booking, allowedFlags, onSave, onClose }) => {
  const [formData, setFormData] = useState<Partial<MasterBooking>>({});
  const [selectedFlags, setSelectedFlags] = useState<Set<string>>(new Set());
  const [cleanNotes, setCleanNotes] = useState('');
  const [cleanPrice, setCleanPrice] = useState('');

  // Filter flags based on the allowed list passed from parent
  const visibleFlags = useMemo(() => {
    if (!allowedFlags || allowedFlags.length === 0) return [];
    return ALL_FLAGS.filter(f => allowedFlags.includes(f.code));
  }, [allowedFlags]);

  // Initialize State
  useEffect(() => {
    if (booking) {
      setFormData({
        'First Name': booking['First Name'],
        'Last Name': booking['Last Name'],
        'Full Address': booking['Full Address'],
        'Home Phone': booking['Home Phone'],
        'Cell Phone': booking['Cell Phone'],
        'Email Address': booking['Email Address'],
        'Route Number': booking['Route Number'],
        'FO/BO/FP': booking['FO/BO/FP'] || 'FP',
        'Status': booking.Status || 'pending',
        'Prepaid': booking.Prepaid || '',
      });

      // Parse Flags
      const flags = new Set<string>();
      const priceStr = (booking.Price || '').toUpperCase();
      const notesStr = (booking['Log Sheet Notes'] || '');

      // Price Tags
      if (priceStr.startsWith('AFSL')) { flags.add('A'); flags.add('F'); flags.add('S'); flags.add('L'); }
      else if (priceStr.startsWith('FSL')) { flags.add('F'); flags.add('S'); flags.add('L'); }
      else if (priceStr.startsWith('SGR')) { flags.add('SG'); }
      else if (priceStr.startsWith('FGR')) { flags.add('FG'); }
      else if (priceStr.startsWith('DWS')) { flags.add('DW'); }
      else if (priceStr.startsWith('WW')) { flags.add('W'); }
      
      // Note Markers
      // Handle both [MARKER] and comma separated logic if legacy
      const markerMatch = notesStr.match(/\[(.*?)\]/);
      
      if (markerMatch) {
          // Clean "Modern" format: [F, S, L]
          markerMatch[1].split(',').forEach(f => {
              const cleanFlag = f.trim().toUpperCase();
              // Map specific codes
              if (cleanFlag === 'SGR') flags.add('SG');
              else if (cleanFlag === 'FGR') flags.add('FG');
              else if (cleanFlag === 'RAMP') flags.add('R');
              else if (ALL_FLAGS.some(sf => sf.code === cleanFlag)) flags.add(cleanFlag);
          });
          setCleanNotes(notesStr.replace(/\[.*?\]/, '').trim());
      } else {
          setCleanNotes(notesStr);
      }

      // If allowedFlags is restricted, only check those? 
      // No, keep all existing flags active in state, but UI only shows allowed buttons.
      setSelectedFlags(flags);

      const priceNum = parseFloat(priceStr.replace(/[^0-9.]/g, ''));
      setCleanPrice(isNaN(priceNum) ? '0.00' : priceNum.toFixed(2));
    }
  }, [booking]);

  const handleFlagToggle = (code: string) => {
      const newFlags = new Set(selectedFlags);
      if (newFlags.has(code)) newFlags.delete(code);
      else newFlags.add(code);
      setSelectedFlags(newFlags);
  };

  const handleSave = () => {
      if (!booking['Booking ID']) return;

      // Reconstruct Notes
      let finalNotes = cleanNotes;
      if (selectedFlags.size > 0) {
          const sortedFlags = Array.from(selectedFlags).sort();
          finalNotes = `[${sortedFlags.join(', ')}] ${cleanNotes}`.trim();
      }

      onSave(booking['Booking ID'], {
          ...formData,
          'Log Sheet Notes': finalNotes,
          Price: cleanPrice, 
      });
  };

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4 backdrop-blur-sm animate-fade-in">
      <div className="bg-gray-800 border border-gray-700 rounded-lg shadow-2xl w-full max-w-2xl flex flex-col max-h-[90vh]">
        
        <div className="flex justify-between items-center p-4 border-b border-gray-700 bg-gray-900/50 rounded-t-lg">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            Edit Booking <span className="text-gray-500 text-sm font-normal">#{booking['Booking ID']}</span>
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto custom-scrollbar space-y-6">
            
            {/* Customer Info */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label className="text-xs text-gray-400 uppercase font-bold mb-1 block">First Name</label>
                    <input 
                        type="text" 
                        value={formData['First Name'] || ''} 
                        onChange={e => setFormData({...formData, 'First Name': e.target.value})}
                        className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-cps-blue focus:outline-none"
                    />
                </div>
                <div>
                    <label className="text-xs text-gray-400 uppercase font-bold mb-1 block">Last Name</label>
                    <input 
                        type="text" 
                        value={formData['Last Name'] || ''} 
                        onChange={e => setFormData({...formData, 'Last Name': e.target.value})}
                        className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-cps-blue focus:outline-none"
                    />
                </div>
                <div className="md:col-span-2">
                    <label className="text-xs text-gray-400 uppercase font-bold mb-1 block">Address</label>
                    <input 
                        type="text" 
                        value={formData['Full Address'] || ''} 
                        onChange={e => setFormData({...formData, 'Full Address': e.target.value})}
                        className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-cps-blue focus:outline-none"
                    />
                </div>
                <div>
                    <label className="text-xs text-gray-400 uppercase font-bold mb-1 block">Phone</label>
                    <input 
                        type="text" 
                        value={formData['Home Phone'] || formData['Cell Phone'] || ''} 
                        onChange={e => setFormData({...formData, 'Home Phone': e.target.value})}
                        className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-cps-blue focus:outline-none"
                    />
                </div>
                <div>
                    <label className="text-xs text-gray-400 uppercase font-bold mb-1 block">Email</label>
                    <input 
                        type="text" 
                        value={formData['Email Address'] || ''} 
                        onChange={e => setFormData({...formData, 'Email Address': e.target.value})}
                        className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-cps-blue focus:outline-none"
                    />
                </div>
            </div>

            {/* Service & Financials */}
            <div className="bg-gray-900/30 p-4 rounded-lg border border-gray-700/50 space-y-4">
                <h3 className="text-sm font-bold text-gray-300 border-b border-gray-700 pb-2">Service Details</h3>
                
                {/* Service Flags */}
                {visibleFlags.length > 0 && (
                  <div>
                      <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Active Services</label>
                      <div className="flex flex-wrap gap-2">
                          {visibleFlags.map(flag => (
                              <button
                                  key={flag.code}
                                  onClick={() => handleFlagToggle(flag.code)}
                                  className={`px-3 py-1.5 rounded-md text-xs font-bold border transition-all flex items-center gap-1.5 ${
                                      selectedFlags.has(flag.code) 
                                      ? `${flag.color} text-white ring-2 ring-offset-2 ring-offset-gray-900 ring-gray-500`
                                      : 'bg-gray-800 border-gray-600 text-gray-500 hover:border-gray-500'
                                  }`}
                              >
                                  {selectedFlags.has(flag.code) && <Check size={10} />}
                                  {flag.label} ({flag.code})
                              </button>
                          ))}
                      </div>
                  </div>
                )}

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                     <div>
                        <label className="text-xs text-gray-400 uppercase font-bold mb-1 block">Price ($)</label>
                        <input 
                            type="number" 
                            value={cleanPrice} 
                            onChange={e => setCleanPrice(e.target.value)}
                            className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white font-mono focus:border-green-500 focus:outline-none"
                        />
                    </div>
                    <div>
                        <label className="text-xs text-gray-400 uppercase font-bold mb-1 block">Type</label>
                        <select 
                             value={formData['FO/BO/FP']} 
                             onChange={e => setFormData({...formData, 'FO/BO/FP': e.target.value})}
                             className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-cps-blue focus:outline-none"
                        >
                            <option value="FP">Full Prop</option>
                            <option value="FO">Front Only</option>
                            <option value="BO">Back Only</option>
                        </select>
                    </div>
                    <div>
                        <label className="text-xs text-gray-400 uppercase font-bold mb-1 block">Prepaid?</label>
                        <div className="flex items-center h-[38px]">
                            <label className="flex items-center cursor-pointer gap-2">
                                <input 
                                    type="checkbox" 
                                    checked={formData['Prepaid'] === 'x'} 
                                    onChange={e => setFormData({...formData, 'Prepaid': e.target.checked ? 'x' : ''})}
                                    className="w-5 h-5 rounded bg-gray-700 border-gray-500 text-green-500 focus:ring-green-500"
                                />
                                <span className="text-sm text-gray-300">Yes</span>
                            </label>
                        </div>
                    </div>
                    <div>
                        <label className="text-xs text-gray-400 uppercase font-bold mb-1 block">Route #</label>
                        <input 
                            type="text" 
                            value={formData['Route Number'] || ''} 
                            onChange={e => setFormData({...formData, 'Route Number': e.target.value})}
                            className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-cps-blue focus:outline-none"
                        />
                    </div>
                </div>

                <div>
                    <label className="text-xs text-gray-400 uppercase font-bold mb-1 block">Notes</label>
                    <textarea 
                        value={cleanNotes}
                        onChange={e => setCleanNotes(e.target.value)}
                        className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-cps-blue focus:outline-none h-20 resize-none text-sm"
                        placeholder="Gate codes, dog warnings, etc..."
                    />
                </div>
            </div>

        </div>

        <div className="p-4 border-t border-gray-700 bg-gray-900/50 rounded-b-lg flex justify-end gap-3">
            <button onClick={onClose} className="px-4 py-2 text-gray-400 hover:text-white transition-colors">Cancel</button>
            <button onClick={handleSave} className="px-6 py-2 bg-green-600 hover:bg-green-500 text-white rounded font-bold shadow-lg flex items-center gap-2">
                <Save size={16} /> Save Changes
            </button>
        </div>

      </div>
    </div>
  );
};

export default EditBookingModal;