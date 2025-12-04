// src/components/AddContractModal.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { X, ArrowLeft, Check, DollarSign, AlertCircle, MapPin, User, Lock } from 'lucide-react';
import { useJobs } from '../contexts/JobContext';
import { getStorageItem, STORAGE_KEYS } from '../lib/localStorage';
import { ConsoleProfile, MasterBooking } from '../types';
import { getRegionById } from '../lib/hardcodedData';
import { CONTRACT_RECIPES, ContractRecipe } from '../lib/contractConfig';
import { createSmartBooking, updateBooking } from '../lib/bookingStoreHelpers'; 
import { format } from 'date-fns'; 
import { getCurrentDate } from '../lib/date'; 
import CreditCardModal from './CreditCardModal';

interface AddContractModalProps {
  clients?: MasterBooking[]; 
  onClose: () => void;
}

type Step = 'SELECT_CONTRACT' | 'SELECT_CLIENT' | 'ENTER_DETAILS';

const AddContractModal: React.FC<AddContractModalProps> = ({ clients = [], onClose }) => {
  const { syncJobs } = useJobs();
  
  // --- State ---
  const [step, setStep] = useState<Step>('SELECT_CONTRACT');
  const [availableRecipes, setAvailableRecipes] = useState<ContractRecipe[]>([]);
  const [selectedRecipe, setSelectedRecipe] = useState<ContractRecipe | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<MasterBooking | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  // Form Data
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    address: '',
    phone: '',
    email: '',
    routeNumber: '', 
    notes: '',
    propertyType: 'FP'
  });
  
  const [paymentInfo, setPaymentInfo] = useState({ amount: '', method: 'Credit Card' });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [activeSeasonId, setActiveSeasonId] = useState<string | null>(null);
  const [workerId, setWorkerId] = useState<string | null>(null);
  const [region, setRegion] = useState<string>('West'); 
  
  // Payment UI
  const [showCreditModal, setShowCreditModal] = useState(false);
  const [isCreditPaid, setIsCreditPaid] = useState(false);

  // --- Initialization ---
  useEffect(() => {
    const init = () => {
      const contractor = getStorageItem<{ number: string } | null>(STORAGE_KEYS.CONTRACTOR, null);
      const activeCart = getStorageItem<{ loggedInWorker: { number: string } } | null>(STORAGE_KEYS.ACTIVE_CART, null);
      const wId = activeCart?.loggedInWorker.number || contractor?.number;
      
      if (!wId) { setError("Could not identify logged-in worker."); return; }
      setWorkerId(wId);

      const adminTitle = getStorageItem(STORAGE_KEYS.ADMIN, '');
      const consoleProfiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
      const profile = consoleProfiles.find(p => p.title === adminTitle) || consoleProfiles[0];
      if (!profile) { setError("Console Profile not found."); return; }
      
      setRegion(profile.region); 

      let sId = getStorageItem<string | null>(STORAGE_KEYS.ACTIVE_SEASON_ID, null);
      if (!sId && profile.activeSeasonHardcodedId) sId = profile.activeSeasonHardcodedId;
      if (!sId) { setError("No active season configured."); return; }
      setActiveSeasonId(sId);

      const regionData = getRegionById(profile.region);
      const hcSeason = regionData?.seasons.find(s => s.id === sId);
      
      if (hcSeason) {
        const recipes = hcSeason.availableUpsellIds
          .map(id => CONTRACT_RECIPES[id])
          .filter(r => r !== undefined); 
        setAvailableRecipes(recipes);
      }
    };
    init();
  }, []);

  // --- Handlers ---
  const handleRecipeSelect = (recipe: ContractRecipe) => {
    setSelectedRecipe(recipe);
    setAnswers({});
    setPaymentInfo({ amount: '', method: 'Credit Card' });
    setIsCreditPaid(false);
    setFormData({ firstName: '', lastName: '', address: '', phone: '', email: '', routeNumber: '', notes: '', propertyType: 'FP' });
    setSelectedBooking(null);
    setStep('SELECT_CLIENT');
  };

  const handleClientSelect = (booking: MasterBooking) => {
    setSelectedBooking(booking);
    setFormData({
      firstName: booking['First Name'] || '',
      lastName: booking['Last Name'] || '',
      address: booking['Full Address'] || '',
      phone: booking['Home Phone'] || booking['Cell Phone'] || '',
      email: booking['Email Address'] || '',
      routeNumber: booking['Route Number'] || '',
      notes: '',
      propertyType: booking['FO/BO/FP'] || 'FP'
    });
    setStep('ENTER_DETAILS');
  };

  const handleNewClient = () => {
    if (selectedRecipe?.type === 'UPGRADE') return;
    setSelectedBooking(null);
    setFormData({ firstName: '', lastName: '', address: '', phone: '', email: '', routeNumber: '', notes: '', propertyType: 'FP' });
    setStep('ENTER_DETAILS');
  };

  const handleSubmit = () => {
    if (!selectedRecipe || !workerId || !activeSeasonId) return;
    
    if (!paymentInfo.amount || isNaN(parseFloat(paymentInfo.amount))) {
      setError("Please enter a valid amount.");
      return;
    }

    if (!selectedBooking && !formData.routeNumber) {
        setError("Route Number is required for new clients.");
        return;
    }
    
    if (paymentInfo.method === 'Credit Card' && !isCreditPaid) {
        setError("Please process the credit card first.");
        return;
    }

    try {
      // 1. Map Recipe ID to Service Code
      let serviceCode = 'A'; 
      const rId = selectedRecipe.id;
      if (rId === 'star-plan-pro') serviceCode = 'SP';
      else if (rId === 'lawn-rejuvenation') serviceCode = 'RJ';
      else if (rId === 'rejuv-after-care') serviceCode = 'AC';
      else if (rId === 'spring-grub') serviceCode = 'SGR';
      else if (rId === 'grub-control') serviceCode = 'SGR'; 

      // 2. Prepare Notes with Answers
      const answersStr = Object.entries(answers).map(([q, a]) => `${q}: ${a}`).join('; ');
      let finalNotes = `${answersStr} ${formData.notes}`.trim();

      // 3. CONSUME PRICE LOGIC (Fix #1)
      let finalPrice = parseFloat(paymentInfo.amount);
      if (selectedBooking && selectedBooking.Prepaid === 'x') {
          const oldPrice = parseFloat(selectedBooking.Price || '0');
          if (!isNaN(oldPrice) && oldPrice > 0) {
              finalPrice += oldPrice;
              finalNotes = `${finalNotes} [Upgrade Consumed Prepaid: $${oldPrice.toFixed(2)}]`.trim();
          }
      } else if (selectedBooking) {
          finalNotes = `${finalNotes} [Upgrade Replaced: $${selectedBooking.Price}]`.trim();
      }

      // 4. Construct Booking Object
      const baseBooking: MasterBooking = {
          'Booking ID': '', 
          'First Name': formData.firstName,
          'Last Name': formData.lastName,
          'Full Address': formData.address,
          'Home Phone': formData.phone,
          'Email Address': formData.email,
          'Route Number': formData.routeNumber,
          'Price': finalPrice.toFixed(2), // Uses calculated Total Price
          'Log Sheet Notes': finalNotes,
          'Payment Method': paymentInfo.method === 'Credit Card' ? `Credit Card` : paymentInfo.method,
          
          // *** FIX #2: Always Prepaid for Contract Sales ***
          'Prepaid': 'x', 
          
          'Is Paid': paymentInfo.method !== 'Billed',
          'Completed': 'x',
          'Date Completed': format(getCurrentDate(), 'yyyy-MM-dd'),
          'FO/BO/FP': formData.propertyType as any,
          'Contractor Number': workerId,
          
          // Sales Flags
          isPrebooked: false,
          isContract: true,
          upsellMenuId: selectedRecipe.id,
          contractTitle: selectedRecipe.name,
      };

      // 5. Update Old Job (If Upgrading)
      if (selectedBooking) {
          updateBooking(activeSeasonId, selectedBooking['Booking ID'], {
              Status: 'contract', 
              Completed: '' 
          });
      }

      // 6. Create New Contracts
      createSmartBooking(baseBooking, region, serviceCode);

      syncJobs(); 
      onClose();
    } catch (err) {
      console.error("Sale processing failed:", err);
      setError(err instanceof Error ? err.message : "Failed to process sale.");
    }
  };

  // List Logic
  const availableClientsList = useMemo(() => {
    const unique = new Map();
    const safeClients = clients || []; 
    
    const validBookings = safeClients.filter(b => b.Status !== 'cancelled');

    validBookings.forEach(b => {
      const key = (b['Full Address'] || b['Booking ID']).trim().toUpperCase();
      if (!unique.has(key)) unique.set(key, b);
    });
    
    let results = Array.from(unique.values());
    
    return results.sort((a, b) => {
        const routeA = a['Route Number'] || '';
        const routeB = b['Route Number'] || '';
        if (routeA !== routeB) return routeA.localeCompare(routeB);
        return (a['Full Address'] || '').localeCompare(b['Full Address'] || '');
    });
  }, [clients]);

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-gray-900 border border-gray-700 rounded-lg w-full max-w-2xl shadow-2xl flex flex-col max-h-[90vh]">
        
        <div className="p-4 border-b border-gray-700 flex justify-between items-center">
          <div className="flex items-center gap-2">
            {step !== 'SELECT_CONTRACT' && (
              <button onClick={() => setStep(step === 'ENTER_DETAILS' ? 'SELECT_CLIENT' : 'SELECT_CONTRACT')} className="p-1 hover:bg-gray-800 rounded-full transition-colors">
                <ArrowLeft className="text-gray-400" />
              </button>
            )}
            <h2 className="text-xl font-bold text-white">
              {step === 'SELECT_CONTRACT' ? 'Select Contract' : selectedRecipe?.name}
            </h2>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-gray-800 rounded-full"><X className="text-gray-400" /></button>
        </div>

        {error && (
          <div className="bg-red-900/30 border-l-4 border-red-500 p-3 mx-4 mt-4 flex items-center gap-2">
            <AlertCircle className="text-red-400 w-5 h-5" />
            <span className="text-red-200 text-sm">{error}</span>
          </div>
        )}

        <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
          
          {/* STEP 1: Select Recipe */}
          {step === 'SELECT_CONTRACT' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {availableRecipes.map(recipe => (
                <button key={recipe.id} onClick={() => handleRecipeSelect(recipe)} className="bg-gray-800 p-4 rounded-lg border border-gray-700 hover:bg-gray-750 hover:border-cps-blue transition-all text-left group">
                  <h3 className="font-bold text-white group-hover:text-cps-blue mb-1">{recipe.name}</h3>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded ${recipe.type === 'UPGRADE' ? 'bg-purple-900/30 text-purple-300' : 'bg-blue-900/30 text-blue-300'}`}>{recipe.type}</span>
                </button>
              ))}
            </div>
          )}

          {/* STEP 2: Select Client */}
          {step === 'SELECT_CLIENT' && (
            <div className="space-y-4">
              <h3 className="text-sm text-gray-400 font-medium">Select Client from List</h3>
                
              <div className="max-h-[60vh] overflow-y-auto space-y-1 border border-gray-700/50 rounded-lg p-1 custom-scrollbar mt-2">
                {availableClientsList.map(b => {
                    const p = (b.Price || '').toUpperCase();
                    const isPackage = p.startsWith('SP') || p.startsWith('RJ');
                    const isUpgradeAction = selectedRecipe?.type === 'UPGRADE';
                    const isDisabled = isUpgradeAction && isPackage;

                    return (
                      <button 
                        key={b['Booking ID']} 
                        onClick={() => handleClientSelect(b)} 
                        disabled={isDisabled}
                        className={`w-full text-left p-3 rounded flex justify-between items-center group transition-colors border border-transparent ${isDisabled ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-800 hover:border-gray-700'}`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-gray-700 flex items-center justify-center text-gray-400 group-hover:bg-gray-600 group-hover:text-white">
                              <User size={16} />
                            </div>
                            <div className="min-w-0">
                                <div className="font-bold text-gray-200 group-hover:text-white truncate">
                                    {b['First Name']} {b['Last Name']}
                                </div>
                                <div className="text-xs text-gray-500 flex items-center gap-1 truncate">
                                    <MapPin size={10}/> {b['Full Address']}
                                </div>
                            </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                            {b['Route Number'] && <span className="text-xs font-mono bg-gray-800 text-gray-400 px-2 py-0.5 rounded border border-gray-700">{b['Route Number']}</span>}
                            {isDisabled && <span className="text-[9px] text-purple-400 flex items-center gap-1"><Lock size={8}/> Has Pkg</span>}
                        </div>
                      </button>
                    );
                })}
                
                {availableClientsList.length === 0 && (
                  <div className="text-center py-12 text-gray-500 text-sm">
                      <p>No clients available.</p>
                  </div>
                )}
              </div>

              {selectedRecipe?.type === 'ADD_ON' && (
                <div className="pt-4 border-t border-gray-700">
                  <button onClick={handleNewClient} className="w-full py-3 bg-gray-800 border border-dashed border-gray-600 text-gray-300 rounded-lg hover:bg-gray-750 hover:text-white hover:border-gray-500 transition-all">
                    + Create New Client Record
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: Enter Details */}
          {step === 'ENTER_DETAILS' && (
            <div className="space-y-6">
              <div className="bg-gray-800/50 p-4 rounded-lg border border-gray-700">
                <h4 className="text-sm font-medium text-gray-400 mb-2">Client Details</h4>
                {selectedBooking ? (
                   <div className="flex justify-between items-start">
                      <div><div className="font-bold text-white text-lg">{formData.firstName} {formData.lastName}</div><div className="text-gray-300">{formData.address}</div></div>
                      <div className="text-right text-sm text-gray-500"><div>{formData.phone}</div><div>{formData.email}</div></div>
                   </div>
                ) : (
                   <div className="grid grid-cols-2 gap-3">
                      <input type="text" placeholder="First Name" value={formData.firstName} onChange={e => setFormData({...formData, firstName: e.target.value})} className="input" />
                      <input type="text" placeholder="Last Name" value={formData.lastName} onChange={e => setFormData({...formData, lastName: e.target.value})} className="input" />
                      <input type="text" placeholder="Address" value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} className="input col-span-2" />
                      <input type="text" placeholder="Route #" value={formData.routeNumber} onChange={e => setFormData({...formData, routeNumber: e.target.value})} className="input" />
                      <input type="text" placeholder="Phone" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} className="input" />
                   </div>
                )}
                <div className="mt-3 flex gap-2">
                     <span className="text-xs text-gray-500 self-center">Type:</span>
                     {['FP', 'FO', 'BO'].map(type => (
                         <button key={type} onClick={() => setFormData({...formData, propertyType: type})} className={`px-2 py-1 text-xs rounded border ${formData.propertyType === type ? 'bg-cps-blue border-cps-blue text-white' : 'bg-gray-700 border-gray-600 text-gray-400'}`}>{type}</button>
                     ))}
                </div>
              </div>

              {selectedRecipe?.questions?.map(q => (
                <div key={q.id}>
                  <label className="block text-sm font-medium text-gray-300 mb-1">{q.label}</label>
                  <div className="flex gap-2">
                    {q.options.map(opt => (
                      <button key={opt} onClick={() => setAnswers({...answers, [q.id]: opt})} className={`flex-1 py-2 text-sm rounded-md border transition-colors ${answers[q.id] === opt ? 'bg-cps-blue border-cps-blue text-white' : 'bg-gray-800 border-gray-600 text-gray-300'}`}>{opt}</button>
                    ))}
                  </div>
                </div>
              ))}

              <div className="space-y-3">
                 <label className="block text-sm font-medium text-gray-300">Payment</label>
                 <div className="flex gap-3">
                    <div className="relative flex-1">
                       <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 w-4 h-4" />
                       <input type="number" placeholder="Amount" value={paymentInfo.amount} onChange={e => setPaymentInfo({...paymentInfo, amount: e.target.value})} className="w-full bg-gray-800 border border-gray-700 rounded-lg py-2 pl-9 pr-4 text-white focus:ring-2 focus:ring-cps-blue focus:outline-none" />
                    </div>
                    <select value={paymentInfo.method} onChange={e => { setPaymentInfo({...paymentInfo, method: e.target.value}); if(e.target.value === 'Credit Card') setShowCreditModal(true); }} className="bg-gray-800 border border-gray-700 rounded-lg px-3 text-white focus:ring-2 focus:ring-cps-blue focus:outline-none">
                       <option value="Credit Card">Credit Card</option>
                       <option value="Cheque">Cheque</option>
                       <option value="Cash">Cash</option>
                       <option value="E-Transfer">E-Transfer</option>
                       {selectedRecipe?.paymentRequirement === 'PREBOOK_OR_PREPAID' && <option value="Billed">Billed</option>}
                    </select>
                 </div>
                 {paymentInfo.method === 'Credit Card' && (
                  <div className={`p-3 rounded border flex items-center justify-between ${isCreditPaid ? 'bg-green-900/20 border-green-600 text-green-400' : 'bg-blue-900/20 border-blue-600 text-blue-300'}`}>
                      <span className="text-xs font-bold">{isCreditPaid ? "CARD APPROVED" : "PAYMENT REQUIRED"}</span>
                      {!isCreditPaid && <button onClick={() => setShowCreditModal(true)} className="underline text-xs">Open Terminal</button>}
                  </div>
                 )}
              </div>

              <div className="pt-4">
                 <textarea placeholder="Additional Notes..." value={formData.notes} onChange={e => setFormData({...formData, notes: e.target.value})} className="w-full bg-gray-800 border border-gray-700 rounded-lg p-3 text-sm text-white resize-none h-20 focus:ring-2 focus:ring-cps-blue focus:outline-none" />
              </div>
            </div>
          )}
        </div>

        {step === 'ENTER_DETAILS' && (
           <div className="p-4 border-t border-gray-700 flex justify-end">
              <button onClick={handleSubmit} className="bg-cps-green hover:bg-green-600 text-white px-6 py-2 rounded-lg font-bold shadow-lg transition-all flex items-center gap-2">
                <Check size={18} /> Complete Sale
              </button>
           </div>
        )}
      </div>

      {showCreditModal && (
          <CreditCardModal 
             amount={paymentInfo.amount}
             clientName={`${formData.firstName} ${formData.lastName}`}
             onClose={() => setShowCreditModal(false)}
             onProcess={(details) => {
                 setIsCreditPaid(true);
                 setShowCreditModal(false);
                 setFormData(prev => ({ ...prev, notes: `${prev.notes} [CC Paid: ${details.last4}]`.trim() }));
             }}
          />
      )}
    </div>
  );
};

export default AddContractModal;