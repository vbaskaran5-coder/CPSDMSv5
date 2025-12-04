// src/pages/Logsheet/components/LogsheetJobCard.tsx
import React from 'react';
import { Phone, Mail, Check, MapPin, ChevronRight, AlertCircle } from 'lucide-react';
import { MasterBooking } from '../../../types';
import { getServiceBadges, getFeatureBadges, getServiceBadgeColor } from '../../../lib/badgeUtils';

interface LogsheetJobCardProps {
  job: MasterBooking;
  region: string;
  seasonName: string;
  onClick: (job: MasterBooking) => void;
  onCopy: (text: string, type: 'phone' | 'email') => void;
  copiedState: string | null;
  onComplete?: (job: MasterBooking) => void; 
}

// --- Visual Logic: Job Type Color Coding ---
const getJobStatusColor = (job: MasterBooking, serviceBadges: string[]): string => {
  // 0. Not Done -> Gray
  if (job.Completed !== 'x') {
      return 'bg-gray-800 border-gray-700 hover:border-gray-500';
  }

  const priceStr = (job.Price || '').toUpperCase();
  // Use new flags if available, fallback to string check
  const isPackage = job.isPackage || priceStr.startsWith('SP') || priceStr.startsWith('RJ');
  const isPrebooked = job.isPrebooked === true;
  const isPrepaid = job.Prepaid === 'x';
  const hasAeration = serviceBadges.includes('A');

  // 1. Blue: Add-On Service (No Aeration)
  if (!hasAeration) {
      return 'bg-blue-900/20 border-blue-600 hover:bg-blue-900/30';
  }

  // 2. Green: Prepaid Jobs (Standard or Package)
  if (isPrepaid) {
      return 'bg-green-900/20 border-green-600 hover:bg-green-900/30';
  }

  // 3. Orange: Package Upgrades / Sales (Non-Prepaid)
  if (isPackage) {
      return 'bg-orange-900/20 border-orange-600 hover:bg-orange-900/30';
  }

  // 4. Green: Standard Prebooked Aeration (Non-Prepaid)
  if (isPrebooked) {
      return 'bg-green-900/20 border-green-600 hover:bg-green-900/30';
  }

  // 5. Yellow: New Sale (Standard Aeration)
  return 'bg-yellow-900/20 border-yellow-600 hover:bg-yellow-900/30';
};

const LogsheetJobCard: React.FC<LogsheetJobCardProps> = ({ job, region, seasonName, onClick, onCopy, copiedState }) => {
  const isCompleted = job.Completed === 'x';
  const isPrepaid = job.Prepaid === 'x';
  
  // Use Centralized Utils
  const serviceBadges = getServiceBadges(job, region, { name: seasonName } as any);
  const featureBadges = getFeatureBadges(job);
  const propertyBadge = job['FO/BO/FP'] || 'FP';
  
  const cardStyle = getJobStatusColor(job, serviceBadges);

  // *** FIX: Show Cents (toFixed(2)) ***
  const priceDisplay = job.Price?.startsWith('SP') || job.Price?.startsWith('RJ') 
    ? job.Price 
    : `$${parseFloat(job.Price || '0').toFixed(2)}`;

  const contactPhone = job['Home Phone'] || job['Cell Phone'];
  const contactEmail = job['Email Address'];

  return (
    <div 
        onClick={() => onClick(job)}
        className={`
            rounded-lg border shadow-sm transition-all overflow-hidden cursor-pointer relative
            ${cardStyle} ${isCompleted ? 'opacity-90' : ''}
        `}
    >
      <div className="p-2 flex items-start gap-2">
        
        {/* Left: Route Only (Compacted) */}
        <div className="w-10 flex-shrink-0 flex flex-col items-center pt-0.5">
            <span className="inline-block bg-gray-700 text-gray-300 px-1 py-0.5 rounded font-mono text-[10px] border border-gray-600 font-bold text-center w-full">
                {job['Route Number'] || '--'}
            </span>
        </div>

        {/* Middle: Main Content */}
        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
            
            {/* Row 1: Name --- Badge | Price */}
            <div className="flex justify-between items-start leading-tight">
                <h3 className="font-bold text-gray-200 text-xs truncate pr-2">{job['First Name']} {job['Last Name']}</h3>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                    {/* *** FIX: Property Badge Moved Here *** */}
                    {propertyBadge !== 'FP' && (
                        <span className="text-[9px] px-1 rounded font-bold bg-gray-700 text-gray-400 border border-gray-600 uppercase">
                            {propertyBadge}
                        </span>
                    )}
                    <span className={`font-mono font-bold text-xs ${isPrepaid ? 'text-green-300' : 'text-white'}`}>
                        {priceDisplay}
                    </span>
                </div>
            </div>
            
            {/* Row 2: Address */}
            <p className="text-[10px] text-gray-400 truncate flex items-center gap-1">
               <MapPin size={10} className="text-gray-500" /> {job['Full Address']}
            </p>

            {/* Row 3: Contact Info (Full Text) */}
            <div className="flex flex-wrap items-center gap-3 mt-0.5">
                {contactPhone && (
                    <div 
                        onClick={(e) => { e.stopPropagation(); onCopy(contactPhone, 'phone'); }}
                        className={`text-[10px] flex items-center gap-1 cursor-pointer transition-colors ${copiedState?.includes('phone') ? 'text-green-400' : 'text-blue-300 hover:text-white'}`}
                    >
                        {copiedState?.includes('phone') ? <Check size={10} /> : <Phone size={10} />}
                        <span>{contactPhone}</span>
                    </div>
                )}
                {contactEmail && (
                    <div 
                        onClick={(e) => { e.stopPropagation(); onCopy(contactEmail, 'email'); }}
                        className={`text-[10px] flex items-center gap-1 cursor-pointer transition-colors ${copiedState?.includes('email') ? 'text-green-400' : 'text-blue-300 hover:text-white'}`}
                    >
                        {copiedState?.includes('email') ? <Check size={10} /> : <Mail size={10} />}
                        <span className="truncate max-w-[150px]">{contactEmail}</span>
                    </div>
                )}
            </div>

            {/* Row 4: Notes & Badges */}
            <div className="mt-1 flex flex-col gap-1">
                {/* Notes Text */}
                {(job['Log Sheet Notes']) && (
                    <div className="text-[10px] text-yellow-200/90 flex items-start gap-1 bg-yellow-900/10 p-1 rounded leading-tight">
                        <AlertCircle size={10} className="mt-0.5 flex-shrink-0 opacity-70"/>
                        {job['Log Sheet Notes']}
                    </div>
                )}

                {/* Service/Feature Badges (Compact) */}
                <div className="flex flex-wrap gap-1">
                    {featureBadges.map((b, i) => (
                        <span key={i} className={`text-[8px] px-1 rounded border ${b.color}`}>{b.label}</span>
                    ))}
                    {serviceBadges.map(code => (
                        <span key={code} className={`text-[8px] px-1 rounded border ${getServiceBadgeColor(code)}`}>{code}</span>
                    ))}
                </div>
            </div>
        </div>

        {/* Right: Chevron */}
        <div className="w-4 flex-shrink-0 text-gray-500 self-center">
            <ChevronRight size={16} />
        </div>

      </div>
    </div>
  );
};

export default LogsheetJobCard;