// src/pages/Management/components/ContractorJobs.tsx
import React from 'react';
import { MasterBooking } from '../../../types';
import { getServiceBadges } from '../../../lib/badgeUtils';

interface ContractorJobsProps {
  bookings: MasterBooking[];
  contractorNumber?: string; 
}

const ContractorJobs: React.FC<ContractorJobsProps> = ({ bookings }) => {
  const completedJobs = bookings.filter(b => b['Completed'] === 'x');
  const pendingJobs = bookings.filter(b => !b['Completed'] && !b['Status']);
  const notDoneJobs = bookings.filter(b => !!b['Status'] && b['Completed'] !== 'x');

  const renderJobCard = (job: MasterBooking, showPayment: boolean = true) => {
    const isPrebooked = job.isPrebooked;
    const isPackage = job.isPackage || (job.Price && /^[A-Z]/.test(job.Price));
    const isPrepaid = job.Prepaid === 'x';
    
    // Badge text
    let paymentMethod = isPrepaid ? 'PP' : (job['Payment Method'] || '').toUpperCase();
    if (paymentMethod.includes('CREDIT')) paymentMethod = 'CCD';
    else if (paymentMethod.includes('TRANSFER')) paymentMethod = 'ETF';
    else if (paymentMethod.includes('CHEQUE')) paymentMethod = 'CHQ';
    else if (paymentMethod.includes('CASH')) paymentMethod = 'CSH';
    else if (paymentMethod.includes('BILLED')) paymentMethod = 'BILL';

    // Visual Logic matching LogsheetJobCard
    let cardStyle = 'bg-gray-800 border-gray-700'; 
    
    if (job.Completed !== 'x') {
        cardStyle = 'bg-gray-800 border-gray-700 hover:border-gray-500';
    } else {
        const serviceBadges = getServiceBadges(job, '', {}); 
        const hasAeration = serviceBadges.includes('A');

        if (!hasAeration) {
            cardStyle = 'bg-blue-900/20 border-blue-600 hover:bg-blue-900/30'; // Add-On
        } else if (isPrepaid) {
            cardStyle = 'bg-green-900/20 border-green-600 hover:bg-green-900/30'; // Prepaid
        } else if (isPackage) {
            cardStyle = 'bg-orange-900/20 border-orange-600 hover:bg-orange-900/30'; // Package
        } else if (isPrebooked) {
            cardStyle = 'bg-green-900/20 border-green-600 hover:bg-green-900/30'; // Prebooked
        } else {
            cardStyle = 'bg-yellow-900/20 border-yellow-600 hover:bg-yellow-900/30'; // New Sale
        }
    }

    return (
      <div key={job['Booking ID']} className={`rounded-md p-2 flex items-center justify-between border transition-colors ${cardStyle} mb-1`}>
        <div className="flex items-center gap-3 text-sm overflow-hidden flex-1 min-w-0">
          <span className="text-gray-400 font-mono font-bold flex-shrink-0 min-w-[2.5rem] text-xs">
             {job['Route Number'] || '--'}
          </span>
          <span className="text-gray-200 truncate font-medium" title={job['Full Address']}>
            {job['Full Address']}
          </span>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0 pl-2">
          <span className="text-sm font-bold text-white w-14 text-right">
            {job.Price}
          </span>
          <span className={`text-[9px] w-10 text-center px-1 py-0.5 rounded-md font-bold leading-none border bg-gray-800 border-gray-600 text-gray-300`}>
            {paymentMethod || 'N/A'}
          </span>
        </div>
      </div>
    );
  };

  if (!completedJobs.length && !pendingJobs.length && !notDoneJobs.length) {
    return <div className="text-gray-500 text-xs mt-2 px-2 italic text-center py-4">No jobs assigned</div>;
  }

  return (
    <div className="mt-2 space-y-4 px-1">
      {pendingJobs.length > 0 && (
        <div className="space-y-1">
          <h4 className="text-[10px] font-bold text-gray-500 uppercase tracking-wider px-1">Pending</h4>
          {pendingJobs.map((job) => renderJobCard(job, false))}
        </div>
      )}
      {notDoneJobs.length > 0 && (
        <div className="space-y-1">
          <h4 className="text-[10px] font-bold text-gray-500 uppercase tracking-wider px-1">Not Done</h4>
          {notDoneJobs.map((job) => renderJobCard(job, false))}
        </div>
      )}
      {completedJobs.length > 0 && (
        <div className="space-y-1">
          <h4 className="text-[10px] font-bold text-green-500 uppercase tracking-wider px-1">Completed</h4>
          {completedJobs.map((job) => renderJobCard(job, true))}
        </div>
      )}
    </div>
  );
};

export default ContractorJobs;