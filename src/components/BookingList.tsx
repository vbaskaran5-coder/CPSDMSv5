// src/components/BookingList.tsx
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useJobs } from '../contexts/JobContext';
import { Loader } from 'lucide-react';
import { MasterBooking } from '../types';

const BookingList: React.FC = () => {
  const { bookings, loading, error } = useJobs();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="flex justify-center items-center h-[60vh]">
        <Loader className="w-8 h-8 text-cps-red animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-cps-light-red text-white p-4 rounded-lg">
        <p>{error}</p>
      </div>
    );
  }

  if (!bookings || !Array.isArray(bookings) || bookings.length === 0) {
    return (
      <div className="flex justify-center items-center h-[60vh] text-gray-400">
        <p>No bookings available</p>
      </div>
    );
  }

  // Helper to display price correctly
  const formatPrice = (price: string | undefined) => {
    if (!price) return '$59.99';
    if (/^[a-zA-Z]/.test(price)) return price;
    const num = parseFloat(price);
    return isNaN(num) ? price : `$${num.toFixed(2)}`;
  };

  // Helper to generate badges from boolean flags
  const getFeatureBadges = (booking: MasterBooking) => {
    const badges = [];
    // Note: These colors are chosen to stand out on the dark card background
    if (booking['Call First']?.toLowerCase() === 'x') badges.push({ text: 'CF', color: 'bg-pink-900/60 text-pink-200 border border-pink-700/50' });
    if (booking['Must be home']?.toLowerCase() === 'x') badges.push({ text: 'MBH', color: 'bg-purple-900/60 text-purple-200 border border-purple-700/50' });
    if (booking['Gate']?.toLowerCase() === 'x') badges.push({ text: 'GATE', color: 'bg-yellow-900/60 text-yellow-200 border border-yellow-700/50' });
    if (booking['Sprinkler']?.toLowerCase() === 'x') badges.push({ text: 'SS', color: 'bg-blue-900/60 text-blue-200 border border-blue-700/50' });
    if (booking['Second Run']?.toLowerCase() === 'x') badges.push({ text: '2ND', color: 'bg-red-900/60 text-red-200 border border-red-700/50' });
    return badges;
  };

  return (
    <div className="space-y-2">
      {bookings.map((booking) => {
        const isCompleted = booking['Completed'] === 'x';
        const isNotDone =
          booking['Status'] === 'next_time' ||
          booking['Status'] === 'cancelled';
        const isPrebooked = booking.isPrebooked;
        const isContract = booking.isContract;
        
        const featureBadges = getFeatureBadges(booking);

        // Determine border and background color
        let borderColor = isPrebooked ? 'border-cps-blue' : 'border-cps-yellow';
        let bgColor = 'bg-gray-800';

        if (isContract) {
          borderColor = 'border-cps-orange';
          bgColor = 'bg-cps-dark-orange';
        } else if (isCompleted) {
          bgColor = 'bg-[#1a332e]';
        } else if (isNotDone) {
          bgColor = 'bg-[#2d0d0d]';
        }

        const handleClick = () => {
          if (isContract) {
            navigate(`/logsheet/contracts/${booking['Booking ID']}`);
          } else {
            navigate(`/logsheet/jobs/${booking['Booking ID']}`);
          }
        };

        return (
          <div
            key={booking['Booking ID']}
            onClick={handleClick}
            className={`rounded-lg p-3 shadow-sm hover:shadow-md transition-shadow cursor-pointer border-2 ${bgColor} ${borderColor}`}
          >
            {/* Top Row: Name/Address & Price/Prepaid */}
            <div className="flex justify-between items-start mb-2">
              <div className="flex-1 min-w-0 pr-2">
                <div className="flex items-baseline gap-2">
                  <h3 className="font-semibold text-gray-100 truncate text-base">
                    {booking['First Name']} {booking['Last Name']}
                  </h3>
                </div>
                <div className="text-sm text-gray-300 truncate">
                    {booking['Full Address']}
                </div>
              </div>
              
              <div className="flex flex-col items-end flex-shrink-0">
                <div className="flex items-center gap-2">
                  {booking['Prepaid'] === 'x' && (
                    <span className="bg-cps-green text-white text-[10px] px-1.5 py-0.5 rounded uppercase font-bold tracking-wide">
                      Prepaid
                    </span>
                  )}
                  <span className="font-bold text-gray-100 text-base">
                    {formatPrice(booking['Price'])}
                  </span>
                </div>
              </div>
            </div>

            {/* Middle Row: Badges (New Section) */}
            {featureBadges.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {featureBadges.map((badge, i) => (
                  <span 
                    key={i} 
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${badge.color}`}
                  >
                    {badge.text}
                  </span>
                ))}
              </div>
            )}

            {/* Bottom Row: Contact Info & Service Type/Notes */}
            <div className="flex justify-between items-end text-xs text-gray-400 pt-1 border-t border-gray-700/50 mt-1">
              <div className="flex items-center gap-3">
                {booking['Home Phone'] && <span>{booking['Home Phone']}</span>}
                {booking['Email Address'] && <span className="truncate max-w-[120px]">{booking['Email Address']}</span>}
              </div>

              <div className="flex flex-col items-end gap-0.5">
                 {isContract ? (
                    <span className="font-bold text-white">
                      {booking.contractTitle}
                    </span>
                  ) : (
                    <span className="text-gray-300 font-medium">
                      {booking['FO/BO/FP'] === 'FO'
                        ? 'Front Only'
                        : booking['FO/BO/FP'] === 'BO'
                        ? 'Back Only'
                        : 'Full Property'}
                    </span>
                  )}
                  {booking['Log Sheet Notes'] && (
                    <span className="text-yellow-500/80 italic max-w-[150px] truncate text-right">
                      {booking['Log Sheet Notes']}
                    </span>
                  )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default BookingList;