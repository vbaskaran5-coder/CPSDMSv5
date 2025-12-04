// src/components/CreditCardModal.tsx
import React, { useState, useEffect } from 'react';
import { X, CreditCard, Lock, CheckCircle } from 'lucide-react';

interface CreditCardModalProps {
  amount: string;
  clientName: string;
  onProcess: (details: { last4: string; transactionId: string }) => void;
  onClose: () => void;
}

const CreditCardModal: React.FC<CreditCardModalProps> = ({ amount, clientName, onProcess, onClose }) => {
  const [nameOnCard, setNameOnCard] = useState(clientName);
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Format Card Number with spaces
  const handleCardNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').substring(0, 16);
    const formatted = val.match(/.{1,4}/g)?.join(' ') || val;
    setCardNumber(formatted);
  };

  // Format Expiry MM/YY
  const handleExpiryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.replace(/\D/g, '');
    if (val.length >= 2) {
        val = val.substring(0, 2) + '/' + val.substring(2, 4);
    }
    setExpiry(val);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (cardNumber.replace(/\s/g, '').length < 15) {
        setError("Invalid card number length.");
        return;
    }
    if (expiry.length < 5) {
        setError("Invalid expiry date.");
        return;
    }
    if (cvc.length < 3) {
        setError("Invalid CVC.");
        return;
    }

    setIsProcessing(true);

    // Simulate API Call
    setTimeout(() => {
        setIsProcessing(false);
        const last4 = cardNumber.replace(/\s/g, '').slice(-4);
        const mockTransactionId = `TXN-${Date.now().toString().slice(-6)}`;
        onProcess({ last4, transactionId: mockTransactionId });
    }, 1500);
  };

  return (
    <div className="fixed inset-0 bg-black/80 flex items-end sm:items-center justify-center z-50 p-4 backdrop-blur-sm animate-fade-in">
      <div className="bg-gray-800 w-full max-w-sm rounded-t-xl sm:rounded-xl p-6 border-t sm:border border-gray-700 shadow-2xl">
        
        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-2 text-white">
             <div className="bg-cps-blue p-2 rounded-full">
                <CreditCard size={20} />
             </div>
             <div>
                 <h3 className="font-bold text-lg">Payment</h3>
                 <p className="text-xs text-gray-400">Secure Transaction</p>
             </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white">
            <X size={24} />
          </button>
        </div>

        {/* Amount Display */}
        <div className="mb-6 text-center bg-gray-900/50 py-4 rounded-lg border border-gray-700/50">
            <p className="text-gray-400 text-xs uppercase font-bold tracking-wide">Total Amount</p>
            <p className="text-3xl font-bold text-white mt-1">${amount}</p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
            
            <div>
                <label className="block text-xs text-gray-400 uppercase font-bold mb-1">Name on Card</label>
                <input 
                    type="text" 
                    value={nameOnCard}
                    onChange={(e) => setNameOnCard(e.target.value)}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-3 text-white focus:ring-2 focus:ring-cps-blue focus:border-transparent outline-none"
                    placeholder="John Doe"
                    required
                />
            </div>

            <div>
                <label className="block text-xs text-gray-400 uppercase font-bold mb-1">Card Number</label>
                <div className="relative">
                    <input 
                        type="text" 
                        value={cardNumber}
                        onChange={handleCardNumberChange}
                        className="w-full bg-gray-700 border border-gray-600 rounded-lg pl-10 pr-4 py-3 text-white font-mono focus:ring-2 focus:ring-cps-blue focus:border-transparent outline-none"
                        placeholder="0000 0000 0000 0000"
                        required
                    />
                    <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div>
                    <label className="block text-xs text-gray-400 uppercase font-bold mb-1">Expiry</label>
                    <input 
                        type="text" 
                        value={expiry}
                        onChange={handleExpiryChange}
                        className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-3 text-white font-mono focus:ring-2 focus:ring-cps-blue focus:border-transparent outline-none"
                        placeholder="MM/YY"
                        maxLength={5}
                        required
                    />
                </div>
                <div>
                    <label className="block text-xs text-gray-400 uppercase font-bold mb-1">CVC</label>
                    <input 
                        type="text" 
                        value={cvc}
                        onChange={(e) => setCvc(e.target.value.replace(/\D/g, '').substring(0, 4))}
                        className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-3 text-white font-mono focus:ring-2 focus:ring-cps-blue focus:border-transparent outline-none"
                        placeholder="123"
                        required
                    />
                </div>
            </div>

            {error && (
                <p className="text-red-400 text-xs text-center font-medium animate-pulse">{error}</p>
            )}

            <button 
                type="submit" 
                disabled={isProcessing}
                className={`w-full py-4 rounded-xl font-bold text-lg shadow-lg flex items-center justify-center gap-2 transition-all ${isProcessing ? 'bg-gray-600 text-gray-300 cursor-wait' : 'bg-cps-green hover:bg-green-600 text-white'}`}
            >
                {isProcessing ? (
                    'Processing...'
                ) : (
                    <>
                       <CheckCircle size={20} /> Pay ${amount}
                    </>
                )}
            </button>
        </form>
      </div>
    </div>
  );
};

export default CreditCardModal;