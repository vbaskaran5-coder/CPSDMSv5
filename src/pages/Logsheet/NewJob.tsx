// src/pages/Logsheet/NewJob.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Save, AlertCircle, RefreshCw, CheckCircle } from 'lucide-react';
import { getStorageItem, STORAGE_KEYS } from '../../lib/localStorage';
import {
  ConsoleProfile,
  PayoutLogicSettings,
  SoldService,
  MasterBooking,
  BaseService,
  BaseServiceOption,
} from '../../types';
import {
  getRegionById,
  HardcodedSeason,
  defaultPayoutLogicSettings,
  ALL_UPSELLS, 
} from '../../lib/hardcodedData';
import { createSmartBooking } from '../../lib/bookingStoreHelpers';
import ServiceSelector from '../../components/ServiceSelector';
import CreditCardModal from '../../components/CreditCardModal';
import { format } from 'date-fns';
import { getCurrentDate } from '../../lib/date';

const NewJob: React.FC = () => {
  const navigate = useNavigate();

  // --- Form State ---
  const [routeCode, setRouteCode] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [houseNumber, setHouseNumber] = useState('');
  const [streetName, setStreetName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  
  const [selectedSoldServices, setSelectedSoldServices] = useState<SoldService[]>([]);
  const [amount, setAmount] = useState(''); 
  const [propertyType, setPropertyType] = useState('FP'); 
  const [notes, setNotes] = useState('');
  
  // --- Payment State ---
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [customPaymentAmounts, setCustomPaymentAmounts] = useState({
    cash: '',
    cheque: '',
    etransfer: '',
    creditCard: '',
    billed: '',
  });
  const [showCreditModal, setShowCreditModal] = useState(false);
  const [isCreditPaid, setIsCreditPaid] = useState(false); 

  // --- System State ---
  const [activeHardcodedSeason, setActiveHardcodedSeason] = useState<HardcodedSeason | null>(null);
  const [consoleProfile, setConsoleProfile] = useState<ConsoleProfile | null>(null);
  const [payoutLogic, setPayoutLogic] = useState<PayoutLogicSettings>(defaultPayoutLogicSettings);
  const [error, setError] = useState<string | null>(null);
  
  // --- Address & Route Helpers ---
  const [suggestedStreets, setSuggestedStreets] = useState<string[]>([]);
  const [isCustomStreetMode, setIsCustomStreetMode] = useState(false);
  const [assignedRoutes, setAssignedRoutes] = useState<string[]>([]);

  // --- 1. INITIALIZATION & SEASON DETECTION ---
  useEffect(() => {
    const init = () => {
      try {
        // Get Worker Context
        const contractor = getStorageItem<{ number: string } | null>(STORAGE_KEYS.CONTRACTOR, null);
        const activeCart = getStorageItem<{ loggedInWorker: { number: string } } | null>(STORAGE_KEYS.ACTIVE_CART, null);
        const workerId = activeCart?.loggedInWorker.number || contractor?.number;

        if (!workerId) {
          setError('No active worker session. Please log in again.');
          return;
        }

        // Get Console & Season Context
        const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
        const storedSeasonId = getStorageItem<string | null>(STORAGE_KEYS.ACTIVE_SEASON_ID, null);
        
        let profile: ConsoleProfile | undefined;
        let season: HardcodedSeason | undefined;

        if (storedSeasonId) {
            profile = profiles.find(p => p.seasons.some(s => s.hardcodedId === storedSeasonId));
        } 
        if (!profile && profiles.length > 0) profile = profiles[0]; 

        if (profile) {
            setConsoleProfile(profile);
            const seasonId = storedSeasonId || profile.activeSeasonHardcodedId;
            
            if (seasonId) {
                const regionData = getRegionById(profile.region);
                season = regionData?.seasons.find(s => s.id === seasonId);
                
                // Load Configured Payout Logic
                const confSeason = profile.seasons.find(s => s.hardcodedId === seasonId);
                const logic = confSeason?.payoutLogic || season?.defaultPayoutLogic || defaultPayoutLogicSettings;
                setPayoutLogic(logic);
            }
        }

        if (season) {
            setActiveHardcodedSeason(season);
        } else {
            setError('Could not load active season configuration.');
        }

        // Route Locking
        const contractorAssignments = getStorageItem<Record<string, string>>('contractor_route_assignments', {});
        const myRoutes = Object.entries(contractorAssignments)
             .filter(([_, id]) => id === workerId)
             .map(([route]) => route)
             .sort();
        
        setAssignedRoutes(myRoutes);
        
        // Auto-select route
        const lastRoute = localStorage.getItem('lastRouteCode');
        if (lastRoute && myRoutes.includes(lastRoute)) {
            setRouteCode(lastRoute);
        } else if (myRoutes.length > 0) {
            setRouteCode(myRoutes[0]);
        }

      } catch (err) {
         console.error(err);
         setError("Failed to initialize job form.");
      }
    };
    init();
  }, []);

  // --- 2. STREET SUGGESTIONS ---
  useEffect(() => {
    if (!routeCode) {
      setSuggestedStreets([]);
      setIsCustomStreetMode(true);
      return;
    }

    const regions = ['WEST', 'EAST', 'CENTRAL'];
    let foundStreets: string[] = [];

    for (const region of regions) {
      const dataStr = localStorage.getItem(`${region}_ROUTE_DATA`);
      if (dataStr) {
        const data = JSON.parse(dataStr);
        if (data[routeCode]?.streets) {
            foundStreets = data[routeCode].streets;
            break;
        }
      }
    }

    if (foundStreets.length > 0) {
        setSuggestedStreets(foundStreets);
        setIsCustomStreetMode(false);
        setStreetName(''); 
    } else {
        setSuggestedStreets([]);
        setIsCustomStreetMode(true);
    }
  }, [routeCode]);


  // --- 3. HANDLERS ---

  const handleSingleServiceSelect = (service: BaseService, option?: BaseServiceOption) => {
    const price = option?.defaultPrice ?? service.defaultPrice ?? 0;
    setSelectedSoldServices([{
      hardcodedId: service.id,
      name: service.name,
      optionId: option?.id,
      optionName: option?.name,
      price: price,
    }]);
  };

  const handleMultiServiceToggle = (service: BaseService, option?: BaseServiceOption) => {
    const idToCheck = option ? option.id : service.id;
    const exists = selectedSoldServices.some(s => (s.optionId || s.hardcodedId) === idToCheck);

    if (exists) {
      setSelectedSoldServices(prev => prev.filter(s => (s.optionId || s.hardcodedId) !== idToCheck));
    } else {
      const price = option?.defaultPrice ?? service.defaultPrice ?? 0;
      const newItem: SoldService = {
        hardcodedId: service.id,
        name: service.name,
        optionId: option?.id,
        optionName: option?.name,
        price: price,
      };
      setSelectedSoldServices(prev => [...prev, newItem]);
    }
  };

  // Auto-calculate Total (Only if services selected)
  useEffect(() => {
    if (selectedSoldServices.length > 0) {
        const total = selectedSoldServices.reduce((sum, s) => sum + s.price, 0);
        setAmount(total.toFixed(2));
    }
  }, [selectedSoldServices]);

  const handleTaxClick = () => {
      const current = parseFloat(amount) || 0;
      const tax = current * (payoutLogic.taxRate / 100);
      setAmount((current + tax).toFixed(2));
  };

  const handlePaymentMethodChange = (method: string) => {
      setPaymentMethod(method);
      if (method === 'Credit Card') {
          setShowCreditModal(true);
      }
  };
  
  // Property Type Options
  const propertyTypeOptions = useMemo(() => {
      const hasSealing = selectedSoldServices.some(s => s.hardcodedId === 'driveway-sealing');
      if (hasSealing) return ['SS', 'SSP', 'Ramp'];
      return ['FP', 'FO', 'BO'];
  }, [selectedSoldServices]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (selectedSoldServices.length === 0) {
        setError("Please select at least one service.");
        return;
    }
    if (!consoleProfile) {
        setError("System Error: Missing Console Profile.");
        return;
    }
    if (!routeCode) {
        setError("Please select a route.");
        return;
    }

    // --- DETECT SERVICE CODE & UPSELL STATUS ---
    let serviceCode = 'A'; 
    let upsellId: string | undefined = undefined;
    let isContract = false;

    const serviceIds = selectedSoldServices.map(s => s.hardcodedId);

    // Map IDs to Import Codes
    if (serviceIds.includes('star-plan-pro')) serviceCode = 'SP';
    else if (serviceIds.includes('lawn-rejuvenation')) serviceCode = 'RJ';
    else if (serviceIds.includes('rejuv-after-care')) serviceCode = 'AC';
    else if (serviceIds.includes('spring-grub')) serviceCode = 'SGR';

    // Detect if this is a known upsell (Manual Sale Logic)
    const foundUpsell = ALL_UPSELLS.find(u => serviceIds.includes(u.id));
    if (foundUpsell) {
        upsellId = foundUpsell.id;
        // If it's an Upgrade (like SP/RJ), mark as Contract so it turns Orange
        if (foundUpsell.isUpgrade) {
            isContract = true;
        }
    }

    // *** DATE FIX: Use yyyy-MM-dd format ***
    const todayIso = format(getCurrentDate(), 'yyyy-MM-dd');

    const baseBooking: MasterBooking = {
        'Booking ID': '', 
        'First Name': firstName,
        'Last Name': lastName,
        'Full Address': `${houseNumber} ${streetName}`.trim(),
        'Home Phone': phone,
        'Email Address': email,
        'Route Number': routeCode,
        'Price': amount || '0.00',
        'Log Sheet Notes': notes,
        'Payment Method': paymentMethod === 'Custom' ? JSON.stringify(customPaymentAmounts) : paymentMethod,
        
        // Manual Door Sales are NOT "Prepaid" (Prepaid = Paid weeks ago). 
        // They are "Paid Today".
        'Prepaid': '', 
        
        'Is Paid': paymentMethod !== 'Billed',
        'Completed': 'x',
        'Date Completed': todayIso, // Fixed Format
        'FO/BO/FP': propertyType,
        services: selectedSoldServices,
        'Contractor Number': getStorageItem(STORAGE_KEYS.CONTRACTOR, { number: '' })?.number || getStorageItem(STORAGE_KEYS.ACTIVE_CART, { loggedInWorker: { number: '' } })?.loggedInWorker.number,
        
        // --- CRITICAL FLAGS FOR PAYOUT ENGINE ---
        isPrebooked: false, // It's a Manual Sale
        isContract: isContract,
        upsellMenuId: upsellId,
    };

    try {
        createSmartBooking(baseBooking, consoleProfile.region, serviceCode);
        localStorage.setItem('lastRouteCode', routeCode);
        navigate('/logsheet');
    } catch (err) {
        console.error(err);
        setError("Failed to save booking.");
    }
  };

  const totalCustomAmount = useMemo(() => {
    return Object.values(customPaymentAmounts).reduce((sum, current) => sum + (parseFloat(current) || 0), 0);
  }, [customPaymentAmounts]);

  const renderServiceSelection = () => {
    if (!activeHardcodedSeason) return <p className="text-gray-400">Loading services...</p>;
    const { doorServices, type } = activeHardcodedSeason;

    return (
      <ServiceSelector 
         season={activeHardcodedSeason}
         selectedServices={selectedSoldServices}
         onToggle={handleMultiServiceToggle}
         onSingleSelect={handleSingleServiceSelect}
      />
    );
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-gray-800 rounded-lg w-full max-w-3xl max-h-[95vh] flex flex-col border border-gray-700 shadow-2xl">
        
        {/* Header */}
        <div className="flex justify-between items-center p-4 border-b border-gray-700 bg-gray-900/50 rounded-t-lg flex-shrink-0">
          <div>
              <h2 className="text-xl font-bold text-white">New Sale</h2>
              <p className="text-xs text-gray-400">{activeHardcodedSeason?.name || 'Loading...'}</p>
          </div>
          <button onClick={() => navigate('/logsheet')} className="text-gray-400 hover:text-white">
            <X size={24} />
          </button>
        </div>

        {error && (
          <div className="m-4 p-3 bg-red-900/30 text-red-300 border border-red-700 rounded-md text-sm flex items-center gap-2 flex-shrink-0">
            <AlertCircle size={16} /> {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="overflow-y-auto p-4 space-y-6 flex-grow custom-scrollbar">
          
          <div className="bg-gray-900/30 p-4 rounded-lg border border-gray-700/50">
            <h3 className="text-sm font-bold text-gray-300 uppercase mb-3">Client Details</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              
              <div className="md:col-span-1">
                <label className="label">Route Code</label>
                {assignedRoutes.length > 0 ? (
                    <select 
                        value={routeCode} 
                        onChange={(e) => setRouteCode(e.target.value)} 
                        className="input font-mono"
                    >
                        {assignedRoutes.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                ) : (
                    <div className="text-red-400 text-xs p-2 border border-red-700/50 rounded bg-red-900/10">
                        No routes assigned.
                    </div>
                )}
              </div>

              <div className="md:col-span-2 grid grid-cols-2 gap-4">
                <div>
                  <label className="label">First Name *</label>
                  <input type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)} className="input" required />
                </div>
                <div>
                  <label className="label">Last Name *</label>
                  <input type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} className="input" required />
                </div>
              </div>

              <div>
                <label className="label">House # *</label>
                <input type="text" value={houseNumber} onChange={(e) => setHouseNumber(e.target.value)} className="input" required />
              </div>
              <div className="md:col-span-2">
                <label className="label">Street Name *</label>
                <div className="flex gap-2">
                  {!isCustomStreetMode ? (
                    <select
                      value={streetName}
                      onChange={(e) => {
                        if (e.target.value === '__CUSTOM__') {
                          setIsCustomStreetMode(true);
                          setStreetName('');
                        } else {
                          setStreetName(e.target.value);
                        }
                      }}
                      className="input flex-grow"
                      required
                      disabled={!routeCode}
                    >
                      <option value="">{routeCode ? '-- Select Street --' : 'Select Route First'}</option>
                      {suggestedStreets.map((s, i) => <option key={i} value={s}>{s}</option>)}
                      <option value="__CUSTOM__" className="font-bold text-cps-blue">+ Other / Type Custom</option>
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={streetName}
                      onChange={(e) => setStreetName(e.target.value)}
                      className="input flex-grow"
                      placeholder="Enter street name..."
                      required
                    />
                  )}
                  {isCustomStreetMode && suggestedStreets.length > 0 && (
                     <button type="button" onClick={() => setIsCustomStreetMode(false)} className="p-2 bg-gray-700 rounded border border-gray-600 text-gray-300">
                        <RefreshCw size={18}/>
                     </button>
                  )}
                </div>
              </div>

              <div>
                 <label className="label">Phone</label>
                 <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="input" />
              </div>
              <div className="md:col-span-2">
                 <label className="label">Email</label>
                 <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
              </div>
            </div>
          </div>

          <div className="bg-gray-900/30 p-4 rounded-lg border border-gray-700/50">
             <h3 className="text-sm font-bold text-gray-300 uppercase mb-3">Services & Pricing</h3>
             
             <div className="mb-4">
                {activeHardcodedSeason ? renderServiceSelection() : <p className="text-gray-400">Loading...</p>}
             </div>

             <div className="grid grid-cols-2 gap-4">
                 <div>
                      <label className="label">Total Amount ($)</label>
                      <div className="flex gap-2">
                          <input 
                             type="number" 
                             value={amount} 
                             onChange={(e) => setAmount(e.target.value)} 
                             className="input flex-grow font-mono text-lg font-bold text-green-400" 
                             placeholder="0.00"
                             step="0.01"
                          />
                          <button type="button" onClick={handleTaxClick} className="px-3 bg-gray-700 text-gray-300 rounded border border-gray-600 hover:bg-gray-600">
                              + Tax
                          </button>
                      </div>
                  </div>
                  <div>
                       <label className="label">Property Type</label>
                       <div className="flex bg-gray-700 rounded-md border border-gray-600 overflow-hidden">
                          {propertyTypeOptions.map(type => (
                              <button
                                key={type}
                                type="button"
                                onClick={() => setPropertyType(type)}
                                className={`flex-1 py-2 text-xs font-bold transition-colors ${propertyType === type ? 'bg-cps-blue text-white' : 'text-gray-400 hover:bg-gray-600'}`}
                              >
                                  {type}
                              </button>
                          ))}
                       </div>
                   </div>
             </div>
          </div>

          <div className="bg-gray-900/30 p-4 rounded-lg border border-gray-700/50">
             <h3 className="text-sm font-bold text-gray-300 uppercase mb-2">Notes</h3>
             <textarea 
                value={notes} 
                onChange={(e) => setNotes(e.target.value)} 
                className="input w-full h-20 resize-none" 
                placeholder="Gate codes, dog warnings..."
             />
          </div>

          <div className="bg-gray-900/30 p-4 rounded-lg border border-gray-700/50">
              <h3 className="text-sm font-bold text-gray-300 uppercase mb-3">Payment & Completion</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                      <label className="label">Payment Method</label>
                      <select value={paymentMethod} onChange={(e) => handlePaymentMethodChange(e.target.value)} className="input">
                          <option value="Cash">Cash</option>
                          <option value="Cheque">Cheque</option>
                          <option value="E-Transfer">E-Transfer</option>
                          <option value="Credit Card">Credit Card</option>
                          <option value="Billed">Billed (Invoice)</option>
                          <option value="Custom">Custom Split</option>
                      </select>
                  </div>
              </div>

              {paymentMethod === 'Credit Card' && (
                 <div className={`mt-3 p-3 rounded border flex items-center justify-between ${isCreditPaid ? 'bg-green-900/20 border-green-600 text-green-400' : 'bg-blue-900/20 border-blue-600 text-blue-300'}`}>
                     <span className="text-sm font-medium">
                         {isCreditPaid ? "Credit Card Processed Successfully" : "Click Save to Process Card"}
                     </span>
                     {isCreditPaid ? <CheckCircle size={20}/> : <button type="button" onClick={() => setShowCreditModal(true)} className="text-xs underline">Re-open Card Entry</button>}
                 </div>
              )}

              {paymentMethod === 'Custom' && (
                  <div className="mt-4 border-t border-gray-700 pt-4">
                      <p className="text-xs text-gray-400 mb-2">Enter amounts for each method:</p>
                      <div className="grid grid-cols-2 gap-2">
                         {Object.keys(customPaymentAmounts).map(k => (
                             <input 
                                key={k}
                                type="number" 
                                placeholder={k}
                                className="input text-xs"
                                value={customPaymentAmounts[k as keyof typeof customPaymentAmounts]}
                                onChange={e => setCustomPaymentAmounts({...customPaymentAmounts, [k]: e.target.value})}
                             />
                         ))}
                      </div>
                  </div>
              )}
          </div>

        </form>

        <div className="p-4 border-t border-gray-700 bg-gray-900/50 rounded-b-lg flex justify-end gap-3 flex-shrink-0">
             <button onClick={() => navigate('/logsheet')} className="px-4 py-3 text-gray-400 hover:text-white font-medium">Cancel</button>
             <button onClick={handleSubmit} className="px-8 py-3 bg-cps-green hover:bg-green-600 text-white rounded-md font-bold shadow-lg flex items-center gap-2">
                <Save size={18} /> Save & Complete
             </button>
        </div>

      </div>

      {showCreditModal && (
          <CreditCardModal 
             amount={amount}
             clientName={`${firstName} ${lastName}`}
             onClose={() => setShowCreditModal(false)}
             onProcess={(details) => {
                 setIsCreditPaid(true);
                 setShowCreditModal(false);
                 setNotes(prev => `${prev} [Paid via CC ending in ${details.last4}]`.trim());
             }}
          />
      )}

    </div>
  );
};

export default NewJob;