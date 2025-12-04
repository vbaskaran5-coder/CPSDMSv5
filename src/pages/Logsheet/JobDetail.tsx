// src/pages/Logsheet/JobDetail.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  X, 
  Lock, 
  ArrowLeft, 
  CheckCircle2, 
  Ban, 
  AlertTriangle, 
  Loader 
} from 'lucide-react';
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
  defaultPayoutLogicSettings,
} from '../../lib/hardcodedData';
import { bookingService } from '../../lib/bookingService'; 
import ServiceSelector from '../../components/ServiceSelector';
import CreditCardModal from '../../components/CreditCardModal';
import { format } from 'date-fns';
import { getCurrentDate } from '../../lib/date';

const JobDetail: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();

  // --- Context State ---
  const [booking, setBooking] = useState<MasterBooking | null>(null);
  const [activeHardcodedSeason, setActiveHardcodedSeason] = useState<any>(null);
  const [payoutLogic, setPayoutLogic] = useState<PayoutLogicSettings>(defaultPayoutLogicSettings);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // --- Form State ---
  const [routeNumber, setRouteNumber] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [price, setPrice] = useState('0.00');
  const [propertyType, setPropertyType] = useState('FP');
  const [selectedSoldServices, setSelectedSoldServices] = useState<SoldService[]>([]);
  
  // --- Payment State ---
  const [paymentMethod, setPaymentMethod] = useState('');
  const [customPaymentAmounts, setCustomPaymentAmounts] = useState({ cash: '', cheque: '', etransfer: '', creditCard: '', billed: '' });
  const [invoiceNumber, setInvoiceNumber] = useState('');
  
  // --- UI State ---
  const [showCreditModal, setShowCreditModal] = useState(false);
  const [isCreditPaid, setIsCreditPaid] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);

  // --- 1. LOAD DATA ---
  useEffect(() => {
    const init = () => {
      try {
        setLoading(true);
        
        const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
        const activeSeasonId = getStorageItem<string | null>(STORAGE_KEYS.ACTIVE_SEASON_ID, null);
        
        let profile = profiles.find(p => p.seasons.some(s => s.hardcodedId === activeSeasonId));
        if (!profile && profiles.length > 0) profile = profiles[0]; 

        if (!profile || !activeSeasonId) throw new Error("Context missing.");
        
        const regionData = getRegionById(profile.region);
        const hcSeason = regionData?.seasons.find(s => s.id === activeSeasonId);
        const confSeason = profile.seasons.find(s => s.hardcodedId === activeSeasonId);
        
        if (hcSeason) setActiveHardcodedSeason(hcSeason);
        if (confSeason?.payoutLogic) setPayoutLogic(confSeason.payoutLogic);

        // Use Service to get booking
        const seasonBookings = bookingService.getBookingsForConsole(profile.id, activeSeasonId);
        const foundBooking = seasonBookings.find(b => b['Booking ID'] === jobId);

        if (!foundBooking) throw new Error("Booking not found.");

        setBooking(foundBooking);
        
        // Populate Form
        setFirstName(foundBooking['First Name'] || '');
        setLastName(foundBooking['Last Name'] || '');
        setAddress(foundBooking['Full Address'] || '');
        setPhone(foundBooking['Home Phone'] || foundBooking['Cell Phone'] || '');
        setEmail(foundBooking['Email Address'] || '');
        setRouteNumber(foundBooking['Route Number'] || '');
        setNotes(foundBooking['Log Sheet Notes'] || '');
        setPrice(foundBooking.Price || '0.00');
        setPropertyType(foundBooking['FO/BO/FP'] || 'FP');
        
        if (foundBooking.Prepaid === 'x') {
            setPaymentMethod('Prepaid');
        } else {
            setPaymentMethod(foundBooking['Payment Method'] || 'Billed');
        }

        if (foundBooking.services && foundBooking.services.length > 0) {
            setSelectedSoldServices(foundBooking.services);
        } else if (hcSeason && hcSeason.doorServices.length > 0) {
            // **FIXED**: Only auto-select default service if the job has NO price (e.g. brand new/unpriced).
            // If it has a price (Prebook), do NOT overwrite it with the default service price.
            if (!foundBooking.Price || foundBooking.Price === '0.00' || foundBooking.Price === '0') {
                 const defaultSvc = hcSeason.doorServices[0];
                 if (defaultSvc) {
                     const defaultPrice = defaultSvc.defaultPrice || 0;
                     setSelectedSoldServices([{ 
                         hardcodedId: defaultSvc.id, 
                         name: defaultSvc.name, 
                         price: defaultPrice 
                     }]);
                     setPrice(defaultPrice.toFixed(2));
                 }
            }
        }

        if (foundBooking['Payment Method']?.includes(';')) {
             setPaymentMethod('Custom');
        }

      } catch (err) {
          console.error(err);
          setError(err instanceof Error ? err.message : "Failed to load.");
      } finally {
          setLoading(false);
      }
    };
    
    init();
  }, [jobId]);

  // --- 2. HELPERS ---
  const isContract = useMemo(() => {
      return booking?.isContract || /^[a-zA-Z]/.test(booking?.Price || '');
  }, [booking]);

  const isPrepaidJob = useMemo(() => {
      return booking?.Prepaid === 'x';
  }, [booking]);

  const handleSingleServiceSelect = (service: BaseService, option?: BaseServiceOption) => {
    if (isContract) return;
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
    if (isContract) return;
    
    // Determine ID to check (option ID if exists, else service ID)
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
          price: price 
      };
      setSelectedSoldServices(prev => [...prev, newItem]);
    }
  };

  // Auto-calc price
  useEffect(() => {
    if (!isContract && selectedSoldServices.length > 0) {
        const total = selectedSoldServices.reduce((sum, s) => sum + s.price, 0);
        setPrice(total.toFixed(2));
    }
  }, [selectedSoldServices, isContract]);

  const handleTaxClick = () => {
      if (isContract) return;
      const current = parseFloat(price);
      const tax = current * (payoutLogic.taxRate / 100);
      setPrice((current + tax).toFixed(2));
  };

  const handlePaymentMethodChange = (method: string) => {
      setPaymentMethod(method);
      if (method === 'Credit Card') setShowCreditModal(true);
  };

  // --- 3. ACTIONS ---
  const handleSave = (isCompletion: boolean = false) => {
      if (!booking || !activeHardcodedSeason) return;

      let finalPaymentMethod = paymentMethod;
      let completedFlag = booking.Completed;
      let dateCompleted = booking['Date Completed'];

      if (isCompletion) {
          completedFlag = 'x';
          // *** FIX: Use simple Date String (yyyy-MM-dd) to match Payout Engine ***
          dateCompleted = format(getCurrentDate(), 'yyyy-MM-dd');
          
          if (paymentMethod === 'Custom') {
             finalPaymentMethod = Object.entries(customPaymentAmounts)
                .filter(([_, val]) => parseFloat(val) > 0)
                .map(([k, v]) => `${k}: $${v}`)
                .join('; ');
          }
      }

      const updates: Partial<MasterBooking> = {
          'First Name': firstName,
          'Last Name': lastName,
          'Full Address': address,
          'Home Phone': phone,
          'Email Address': email,
          'Log Sheet Notes': notes,
          'FO/BO/FP': propertyType,
          ...(!isContract && {
             'Route Number': routeNumber,
             'Price': price,
             services: selectedSoldServices
          }),
          'Payment Method': finalPaymentMethod,
          'Is Paid': finalPaymentMethod !== 'Billed' && finalPaymentMethod !== 'Custom' && finalPaymentMethod !== '',
          'Invoice Number': invoiceNumber,
          Completed: completedFlag,
          'Date Completed': dateCompleted,
          Status: isCompletion ? '' : booking.Status
      };

      try {
          bookingService.updateBooking(activeHardcodedSeason.id, booking['Booking ID'], updates);
          navigate('/logsheet');
      } catch (e) {
          console.error(e);
          setError("Failed to save changes.");
      }
  };

  const handleCancelSkip = (status: 'next_time' | 'cancelled') => {
      if (!booking || !activeHardcodedSeason) return;
      bookingService.updateBooking(activeHardcodedSeason.id, booking['Booking ID'], { 
          Status: status, 
          Completed: '' 
      });
      navigate('/logsheet');
  };

  const renderServiceSelection = () => {
    if (!activeHardcodedSeason) return null;
    return (
      <ServiceSelector 
         season={activeHardcodedSeason}
         selectedServices={selectedSoldServices}
         onToggle={handleMultiServiceToggle}
         onSingleSelect={handleSingleServiceSelect}
      />
    );
  };

  if (loading) return <div className="h-screen flex items-center justify-center bg-gray-900"><Loader className="text-cps-blue animate-spin"/></div>;
  if (error || !booking) return <div className="h-screen bg-gray-900 p-6 text-center text-red-400">{error || "Job not found"}</div>;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-gray-800 rounded-lg w-full max-w-3xl max-h-[95vh] flex flex-col border border-gray-700 shadow-2xl">
        
        {/* Header */}
        <div className="flex justify-between items-center p-4 border-b border-gray-700 bg-gray-900/50 rounded-t-lg flex-shrink-0">
          <div className="flex items-center gap-3">
              <button onClick={() => navigate('/logsheet')} className="p-1 hover:bg-gray-700 rounded text-gray-400">
                  <ArrowLeft size={20} />
              </button>
              <div>
                  <h2 className="text-xl font-bold text-white">Job Details</h2>
                  <p className="text-xs text-gray-400">{booking?.['Booking ID']}</p>
              </div>
              {isContract && (
                  <span className="bg-purple-900/30 text-purple-300 text-xs px-2 py-0.5 rounded border border-purple-800 flex items-center gap-1">
                      <Lock size={10}/> Package
                  </span>
              )}
          </div>
          <button onClick={() => navigate('/logsheet')} className="text-gray-400 hover:text-white">
             <X size={24}/>
          </button>
        </div>

        <div className="overflow-y-auto p-4 space-y-6 flex-grow custom-scrollbar">
           
           {/* 1. Client Info */}
           <div className="bg-gray-900/30 p-4 rounded-lg border border-gray-700/50">
              <h3 className="text-sm font-bold text-gray-300 uppercase mb-3">Client Details</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-1">
                      <label className="label flex items-center gap-2">
                         Route Code {isContract && <Lock size={10} className="text-gray-500"/>}
                      </label>
                      <input 
                          type="text" 
                          value={routeNumber} 
                          onChange={e => setRouteNumber(e.target.value)} 
                          className={`input font-mono uppercase ${isContract ? 'opacity-50 cursor-not-allowed' : ''}`}
                          disabled={isContract}
                      />
                  </div>
                  <div className="md:col-span-2 grid grid-cols-2 gap-4">
                      <div>
                          <label className="label">First Name</label>
                          <input type="text" value={firstName} onChange={e => setFirstName(e.target.value)} className="input" />
                      </div>
                      <div>
                          <label className="label">Last Name</label>
                          <input type="text" value={lastName} onChange={e => setLastName(e.target.value)} className="input" />
                      </div>
                  </div>
                  <div className="md:col-span-3">
                      <label className="label">Address</label>
                      <input type="text" value={address} onChange={e => setAddress(e.target.value)} className="input" />
                  </div>
                  <div>
                      <label className="label">Phone</label>
                      <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} className="input" />
                  </div>
                  <div className="md:col-span-2">
                      <label className="label">Email</label>
                      <input type="email" value={email} onChange={e => setEmail(e.target.value)} className="input" />
                  </div>
              </div>
           </div>

           {/* 2. Services & Price */}
           <div className={`bg-gray-900/30 p-4 rounded-lg border border-gray-700/50 ${isContract ? 'opacity-75' : ''}`}>
               <div className="flex justify-between items-center mb-3">
                   <h3 className="text-sm font-bold text-gray-300 uppercase">Services & Pricing</h3>
                   {isContract && <span className="text-xs text-purple-300 flex items-center gap-1"><Lock size={10}/> Locked</span>}
               </div>
               
               {/* Service Grid */}
               {activeHardcodedSeason && (
                   <div className={`mb-4 ${isContract ? 'pointer-events-none grayscale' : ''}`}>
                       {renderServiceSelection()}
                   </div>
               )}

               {/* Price & Property Type */}
               <div className="grid grid-cols-2 gap-4">
                  <div>
                      <label className="label">Total Amount ($)</label>
                      <div className="flex gap-2">
                          <input 
                             type="number" 
                             value={price} 
                             onChange={e => setPrice(e.target.value)} 
                             className={`input flex-grow font-mono text-lg font-bold text-green-400 ${isContract ? 'bg-gray-800 cursor-not-allowed' : ''}`} 
                             disabled={isContract}
                          />
                          {!isContract && (
                              <button type="button" onClick={handleTaxClick} className="px-3 bg-gray-700 text-gray-300 rounded border border-gray-600 hover:bg-gray-600">
                                  + Tax
                              </button>
                          )}
                      </div>
                  </div>
                   <div>
                       <label className="label">Property Type</label>
                       <div className="flex bg-gray-700 rounded-md border border-gray-600 overflow-hidden">
                          {['FP', 'FO', 'BO'].map(type => (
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

           {/* 3. Notes */}
           <div className="bg-gray-900/30 p-4 rounded-lg border border-gray-700/50">
               <h3 className="text-sm font-bold text-gray-300 uppercase mb-2">Notes</h3>
               <textarea 
                  value={notes} 
                  onChange={e => setNotes(e.target.value)} 
                  className="input w-full h-20 resize-none bg-yellow-900/10 border-yellow-700/30 text-yellow-100 focus:border-yellow-500" 
                  placeholder="Gate codes, dog warnings..."
               />
           </div>

           {/* 4. Completion */}
           <div className="bg-gray-900/30 p-4 rounded-lg border border-gray-700/50">
               <h3 className="text-sm font-bold text-gray-300 uppercase mb-3">Completion</h3>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                      <label className="label">Payment Method</label>
                      <select 
                          value={paymentMethod} 
                          onChange={e => handlePaymentMethodChange(e.target.value)} 
                          className={`input ${isPrepaidJob ? 'bg-green-900/20 border-green-700 text-green-400 cursor-not-allowed' : ''}`}
                          disabled={isPrepaidJob}
                      >
                          {isPrepaidJob ? (
                              <option value="Prepaid">Prepaid</option>
                          ) : (
                              <>
                                <option value="Billed">Billed</option>
                                <option value="Cash">Cash</option>
                                <option value="Cheque">Cheque</option>
                                <option value="E-Transfer">E-Transfer</option>
                                <option value="Credit Card">Credit Card</option>
                                <option value="Custom">Custom Split</option>
                              </>
                          )}
                      </select>
                  </div>
                  {paymentMethod === 'Billed' && <div><label className="label">Invoice #</label><input type="text" value={invoiceNumber} onChange={e => setInvoiceNumber(e.target.value)} className="input" placeholder="INV-..." /></div>}
               </div>

               {paymentMethod === 'Credit Card' && (
                 <div className={`mb-4 p-3 rounded border flex items-center justify-between ${isCreditPaid ? 'bg-green-900/20 border-green-600 text-green-400' : 'bg-blue-900/20 border-blue-600 text-blue-300'}`}>
                     <span className="text-sm font-medium">{isCreditPaid ? "Card Processed" : "Payment Required"}</span>
                     {isCreditPaid ? <CheckCircle2 size={20}/> : <button type="button" onClick={() => setShowCreditModal(true)} className="underline text-xs">Open Terminal</button>}
                 </div>
               )}

               {paymentMethod === 'Custom' && (
                  <div className="mb-4 border-t border-gray-700 pt-4">
                      <p className="text-xs text-gray-400 mb-2">Enter amounts:</p>
                      <div className="grid grid-cols-2 gap-2">
                         {Object.keys(customPaymentAmounts).map(k => (
                             <input key={k} type="number" placeholder={k} className="input text-xs" value={customPaymentAmounts[k as keyof typeof customPaymentAmounts]} onChange={e => setCustomPaymentAmounts({...customPaymentAmounts, [k]: e.target.value})}/>
                         ))}
                      </div>
                  </div>
               )}
           </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-gray-700 bg-gray-900/50 rounded-b-lg flex justify-between items-center flex-shrink-0 gap-4">
             <button 
                 onClick={() => setShowCancelModal(true)}
                 className="flex items-center gap-2 px-4 py-3 bg-red-900/20 hover:bg-red-900/40 text-red-300 border border-red-800 rounded-md font-bold transition-colors"
             >
                 <Ban size={18} />
                 Cancel / Skip
             </button>

             <button 
                onClick={() => handleSave(true)} 
                disabled={!paymentMethod || (paymentMethod === 'Credit Card' && !isCreditPaid)}
                className="flex-1 sm:flex-none px-8 py-3 bg-cps-green hover:bg-green-600 text-white rounded-md font-bold shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
             >
                <CheckCircle2 size={18} /> 
                Complete Job
             </button>
        </div>

      </div>

      {/* Cancel/Skip Modal */}
      {showCancelModal && (
         <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-50 p-4 animate-fade-in">
             <div className="bg-gray-800 rounded-lg p-6 w-full max-w-sm text-center border border-gray-700 shadow-xl">
                 <div className="mx-auto w-12 h-12 bg-red-900/30 rounded-full flex items-center justify-center mb-4">
                    <AlertTriangle className="text-red-400" size={24} />
                 </div>
                 <h3 className="text-lg font-bold text-white mb-2">Mark as Not Done?</h3>
                 <p className="text-sm text-gray-400 mb-6">Select the reason for skipping this job.</p>
                 
                 <div className="space-y-3">
                    <button 
                       onClick={() => handleCancelSkip('next_time')}
                       className="w-full py-3 rounded-lg bg-yellow-900/20 text-yellow-300 border border-yellow-700/50 hover:bg-yellow-900/40 font-bold transition-colors"
                    >
                       Next Time / 2nd Run
                    </button>
                    <button 
                       onClick={() => handleCancelSkip('cancelled')}
                       className="w-full py-3 rounded-lg bg-red-900/20 text-red-300 border border-red-700/50 hover:bg-red-900/40 font-bold transition-colors"
                    >
                       Cancelled by Client
                    </button>
                    <button 
                       onClick={() => setShowCancelModal(false)}
                       className="w-full py-3 rounded-lg bg-gray-700 text-gray-300 hover:bg-gray-600 font-medium mt-2"
                    >
                       Go Back
                    </button>
                 </div>
             </div>
         </div>
      )}

      {/* Credit Card Modal */}
      {showCreditModal && (
          <CreditCardModal 
             amount={price} 
             clientName={`${firstName} ${lastName}`}
             onClose={() => setShowCreditModal(false)}
             onProcess={(details) => {
                 setIsCreditPaid(true);
                 setShowCreditModal(false);
                 setNotes(prev => `${prev} [Paid via CC ${details.last4}]`.trim());
             }}
          />
      )}

    </div>
  );
};

export default JobDetail;