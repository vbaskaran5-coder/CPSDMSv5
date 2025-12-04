// src/components/AddBookingModal.tsx
import React, { useState } from 'react';
import { X, Save, Plus } from 'lucide-react';
import { MasterBooking } from '../types';

interface AddBookingModalProps {
  availableRoutes: string[];
  onSave: (newBooking: Partial<MasterBooking>) => void;
  onClose: () => void;
}

const AddBookingModal: React.FC<AddBookingModalProps> = ({
  availableRoutes,
  onSave,
  onClose,
}) => {
  // --- State Initialization ---
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [routeNumber, setRouteNumber] = useState(availableRoutes[0] || '');
  const [address, setAddress] = useState('');
  const [email, setEmail] = useState('');
  const [price, setPrice] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Billed');
  const [notes, setNotes] = useState('');
  
  // Property Type
  const [propertyType, setPropertyType] = useState<string>('FP');

  // Toggles
  const [callFirst, setCallFirst] = useState(false);
  const [mustBeHome, setMustBeHome] = useState(false);
  const [gate, setGate] = useState(false);
  const [sprinkler, setSprinkler] = useState(false);
  const [secondRun, setSecondRun] = useState(false);

  const handleSave = () => {
    // Basic validation
    if (!address || !lastName) {
        alert("Address and Last Name are required.");
        return;
    }

    onSave({
      'First Name': firstName,
      'Last Name': lastName,
      'Route Number': routeNumber,
      'Full Address': address,
      'Email Address': email,
      Price: price || '0',
      'Payment Method': paymentMethod,
      'FO/BO/FP': propertyType,
      'Log Sheet Notes': notes,
      // Flags
      'Call First': callFirst ? 'x' : '',
      'Must be home': mustBeHome ? 'x' : '',
      'Gate': gate ? 'x' : '',
      'Sprinkler': sprinkler ? 'x' : '',
      'Second Run': secondRun ? 'x' : '',
      // Defaults
      Status: 'pending',
      Completed: '',
      isPrebooked: false, // Manually added jobs are usually not "prebooked" in the traditional sense, but editable
      created_at: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50 animate-fade-in p-4">
      <div className="bg-gray-800 rounded-lg w-full max-w-2xl relative border border-gray-700 shadow-xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-700">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Plus className="text-cps-green" /> Add Manual Booking
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white hover:bg-gray-700 rounded-full p-1 transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto custom-scrollbar space-y-6">
          
          {/* Section 1: Core Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-1">Route Number (Locked)</label>
              <select
                value={routeNumber}
                onChange={(e) => setRouteNumber(e.target.value)}
                className="w-full bg-gray-700 border border-gray-600 rounded-md px-3 py-2 text-white focus:ring-2 focus:ring-cps-blue focus:outline-none"
              >
                {availableRoutes.length === 0 && <option value="">No Routes Available</option>}
                {availableRoutes.map(r => (
                    <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-1">Restricted to your territory.</p>
            </div>
            <div>
               <label className="block text-sm font-medium text-gray-400 mb-1">Email Address</label>
               <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-gray-700 border border-gray-600 rounded-md px-3 py-2 text-white focus:ring-2 focus:ring-cps-blue focus:outline-none"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-1">First Name</label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full bg-gray-700 border border-gray-600 rounded-md px-3 py-2 text-white focus:ring-2 focus:ring-cps-blue focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-1">Last Name *</label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full bg-gray-700 border border-gray-600 rounded-md px-3 py-2 text-white focus:ring-2 focus:ring-cps-blue focus:outline-none"
              />
            </div>
            
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-400 mb-1">Full Address *</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full bg-gray-700 border border-gray-600 rounded-md px-3 py-2 text-white focus:ring-2 focus:ring-cps-blue focus:outline-none"
              />
            </div>
          </div>

          <hr className="border-gray-700" />

          {/* Section 2: Financials & Property */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-1">Price ($)</label>
              <input
                type="number"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full bg-gray-700 border border-gray-600 rounded-md px-3 py-2 text-white focus:ring-2 focus:ring-cps-blue focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-1">Property Type</label>
              <div className="flex bg-gray-700 rounded-md border border-gray-600 overflow-hidden">
                {['FP', 'FO', 'BO'].map((type) => (
                  <button
                    key={type}
                    onClick={() => setPropertyType(type)}
                    className={`flex-1 py-2 text-sm font-medium transition-colors ${
                      propertyType === type
                        ? 'bg-cps-blue text-white'
                        : 'text-gray-300 hover:bg-gray-600'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <hr className="border-gray-700" />

          {/* Section 3: Flags & Notes */}
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-3">Job Flags</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
               <label className="flex items-center space-x-2 cursor-pointer bg-gray-700/50 p-2 rounded border border-gray-600 hover:bg-gray-700 transition-colors">
                 <input type="checkbox" checked={callFirst} onChange={(e) => setCallFirst(e.target.checked)} className="rounded border-gray-500 text-cps-blue focus:ring-cps-blue bg-gray-800" />
                 <span className="text-sm text-gray-200">Call First (CF)</span>
               </label>
               <label className="flex items-center space-x-2 cursor-pointer bg-gray-700/50 p-2 rounded border border-gray-600 hover:bg-gray-700 transition-colors">
                 <input type="checkbox" checked={mustBeHome} onChange={(e) => setMustBeHome(e.target.checked)} className="rounded border-gray-500 text-cps-blue focus:ring-cps-blue bg-gray-800" />
                 <span className="text-sm text-gray-200">Must Be Home</span>
               </label>
               <label className="flex items-center space-x-2 cursor-pointer bg-gray-700/50 p-2 rounded border border-gray-600 hover:bg-gray-700 transition-colors">
                 <input type="checkbox" checked={gate} onChange={(e) => setGate(e.target.checked)} className="rounded border-gray-500 text-cps-blue focus:ring-cps-blue bg-gray-800" />
                 <span className="text-sm text-gray-200">Gate</span>
               </label>
               <label className="flex items-center space-x-2 cursor-pointer bg-gray-700/50 p-2 rounded border border-gray-600 hover:bg-gray-700 transition-colors">
                 <input type="checkbox" checked={sprinkler} onChange={(e) => setSprinkler(e.target.checked)} className="rounded border-gray-500 text-cps-blue focus:ring-cps-blue bg-gray-800" />
                 <span className="text-sm text-gray-200">Sprinkler (SS)</span>
               </label>
               <label className="flex items-center space-x-2 cursor-pointer bg-gray-700/50 p-2 rounded border border-gray-600 hover:bg-gray-700 transition-colors">
                 <input type="checkbox" checked={secondRun} onChange={(e) => setSecondRun(e.target.checked)} className="rounded border-gray-500 text-cps-blue focus:ring-cps-blue bg-gray-800" />
                 <span className="text-sm text-gray-200">Second Run</span>
               </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-400 mb-1">Log Sheet Notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="w-full bg-gray-700 border border-gray-600 rounded-md px-3 py-2 text-white focus:ring-2 focus:ring-cps-blue focus:outline-none resize-none"
            />
          </div>

        </div>

        {/* Footer */}
        <div className="p-6 border-t border-gray-700 flex justify-end gap-3 bg-gray-800 rounded-b-lg">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-300 hover:text-white hover:bg-gray-700 rounded-md transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="flex items-center gap-2 px-6 py-2 bg-cps-blue text-white rounded-md hover:bg-blue-600 transition-colors shadow-lg"
          >
            <Save size={18} />
            <span>Add Booking</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default AddBookingModal;