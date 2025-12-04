// src/pages/Management/components/ContractorJobs.tsx
import React from 'react';
import { MasterBooking } from '../../../types';

interface ContractorJobsProps {
  bookings: MasterBooking[];
  contractorNumber?: string; 
}

const ContractorJobs: React.FC<ContractorJobsProps> = ({ bookings }) => {
  // Filter jobs by status
  const completedJobs = bookings.filter(
    (booking) => booking['Completed'] === 'x'
  );
  
  const pendingJobs = bookings.filter(
    (booking) => !booking['Completed'] && !booking['Status']
  );
  
  const notDoneJobs = bookings.filter(
    (booking) => !!booking['Status'] && booking['Completed'] !== 'x'
  );

  const getPaymentBadgeColor = (method: string) => {
    if (!method) return 'bg-gray-700 text-gray-200';
    const lowerMethod = method.toLowerCase();

    if (lowerMethod.includes('cash')) return 'bg-cps-red text-white';
    if (lowerMethod.includes('cheque')) return 'bg-cps-yellow text-yellow-900';
    if (lowerMethod.includes('credit')) return 'bg-purple-900 text-purple-100';
    if (lowerMethod.includes('transfer')) return 'bg-purple-700 text-purple-100';
    if (lowerMethod.includes('pp') || lowerMethod.includes('prepaid')) return 'bg-green-900 text-green-100';
    if (lowerMethod.includes('billed')) return 'bg-green-700 text-green-100';

    return 'bg-gray-700 text-gray-200';
  };

  const getStatusBadgeColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'next_time': return 'bg-cps-yellow text-yellow-900';
      case 'cancelled':
      case 'ref/dnb': return 'bg-cps-red text-white';
      case 'redo': return 'bg-blue-900 text-blue-100';
      case 'pending': return 'bg-gray-700 text-gray-200';
      default: return 'bg-gray-700 text-gray-200';
    }
  };

  const getStatusBadgeText = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'next_time': return '2ND RUN';
      case 'cancelled': return 'CANC';
      case 'ref/dnb': return 'REF/DNB';
      case 'redo': return 'REDO';
      case 'pending': return 'PENDING';
      default: return status?.toUpperCase().substring(0, 7) || 'N/A';
    }
  };

  const formatPrice = (price: string | undefined) => {
    if (!price) return '$0.00';
    if (/^[a-zA-Z]/.test(price)) {
      return price;
    }
    const num = parseFloat(price);
    return isNaN(num) ? price : `$${num.toFixed(2)}`;
  };

  const renderJobCard = (job: MasterBooking, showPayment: boolean = true) => {
    const isPrebooked = job.isPrebooked;
    let paymentMethod = job['Prepaid'] === 'x' ? 'PP' : (job['Payment Method'] || '').toUpperCase();

    // Normalize Payment Badges
    if (paymentMethod) {
      if (paymentMethod.includes('CREDIT')) paymentMethod = 'CCD';
      else if (paymentMethod.includes('TRANSFER')) paymentMethod = 'ETF';
      else if (paymentMethod.includes('CHEQUE')) paymentMethod = 'CHQ';
      else if (paymentMethod.includes('CASH')) paymentMethod = 'CSH';
      else if (paymentMethod.includes('BILLED')) paymentMethod = 'BILL';
    }

    const badgeColor = showPayment
      ? getPaymentBadgeColor(paymentMethod)
      : getStatusBadgeColor(job['Status'] || '');

    const badgeText = showPayment
      ? paymentMethod || 'N/A'
      : getStatusBadgeText(job['Status'] || '');

    // Features
    const isPP = job.Prepaid === 'x';
    const isFO = job['FO/BO/FP'] === 'FO';
    const isBO = job['FO/BO/FP'] === 'BO';

    return (
      <div
        key={job['Booking ID']}
        className={`rounded-md p-2 flex items-center justify-between border ${
          isPrebooked ? 'border-cps-blue' : 'border-cps-yellow'
        } bg-gray-700/30`}
      >
        {/* Left: Route + Address */}
        <div className="flex items-center gap-3 text-sm overflow-hidden flex-1 min-w-0">
          <span className="text-cps-blue font-mono font-bold flex-shrink-0 min-w-[3rem]">
             {job['Route Number'] || '--'}
          </span>
          <span className="text-gray-300 truncate" title={job['Full Address']}>
            {job['Full Address']}
          </span>
        </div>

        {/* Right: Badges + Price + Status */}
        <div className="flex items-center gap-2 flex-shrink-0 pl-2">
          {/* Badges (Left of Price) */}
          <div className="flex gap-1">
              {isPP && <span className="text-[9px] bg-green-900/40 text-green-300 px-1 py-0.5 rounded border border-green-800">PP</span>}
              {isFO && <span className="text-[9px] bg-gray-800 text-gray-400 px-1 py-0.5 rounded border border-gray-600">FO</span>}
              {isBO && <span className="text-[9px] bg-gray-800 text-gray-400 px-1 py-0.5 rounded border border-gray-600">BO</span>}
          </div>

          <span className="text-sm font-medium text-gray-200 w-16 text-right">
            {formatPrice(job['Price'])}
          </span>
          
          <span className={`text-[10px] w-12 text-center px-1 py-0.5 rounded-full font-medium leading-none ${badgeColor}`}>
            {badgeText}
          </span>
        </div>
      </div>
    );
  };

  if (!completedJobs.length && !pendingJobs.length && !notDoneJobs.length) {
    return <div className="text-gray-500 text-xs mt-2 px-2 italic">No jobs assigned</div>;
  }

  return (
    <div className="mt-4 space-y-4 px-3 pb-2">
      {pendingJobs.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-xs font-medium text-gray-400 px-2">Pending</h4>
          {pendingJobs.map((job) => renderJobCard(job, false))}
        </div>
      )}

      {notDoneJobs.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-xs font-medium text-gray-400 px-2">Not Done</h4>
          {notDoneJobs.map((job) => renderJobCard(job, false))}
        </div>
      )}

      {completedJobs.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-xs font-medium text-gray-400 px-2">Completed</h4>
          {completedJobs.map((job) => renderJobCard(job, true))}
        </div>
      )}
    </div>
  );
};

export default ContractorJobs;