// src/pages/Management/ContDetail.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Phone, MapPin, Calendar, DollarSign, Award, Briefcase, CheckCircle, X, Save } from 'lucide-react';
import { workerService } from '../../lib/workerService';
import { bookingService } from '../../lib/bookingService';
import { consoleService } from '../../lib/consoleService';
import { Worker, MasterBooking } from '../../types';
import { getServiceBadges, getServiceBadgeColor } from '../../lib/badgeUtils';
import { getSeasonConfigById } from '../../lib/localStorage';

const ContDetail: React.FC = () => {
  const { consoleProfileId, workerId } = useParams<{ consoleProfileId: string; workerId: string }>();
  const navigate = useNavigate();

  const [worker, setWorker] = useState<Worker | null>(null);
  const [bookings, setBookings] = useState<MasterBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [seasonConfig, setSeasonConfig] = useState<any>(null);
  
  // Edit Mode State
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<Partial<Worker>>({});

  useEffect(() => {
    const loadData = () => {
      if (!workerId || !consoleProfileId) return;
      setLoading(true);
      try {
        // 1. Get Worker
        const allWorkers = workerService.getAllWorkers();
        const foundWorker = allWorkers.find(w => w.contractorId === workerId);
        if (foundWorker) {
            setWorker(foundWorker);
            setEditForm(foundWorker);
        }

        // 2. Get Season Context for Badges
        const profile = consoleService.getProfileById(parseInt(consoleProfileId, 10));
        if (profile?.activeSeasonHardcodedId) {
            const config = getSeasonConfigById(profile.activeSeasonHardcodedId);
            setSeasonConfig(config);
        }

        // 3. Get Bookings
        const workerBookings = bookingService.getBookingsForWorker(workerId);
        setBookings(workerBookings);

      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [workerId, consoleProfileId]);

  const handleSave = () => {
      if (!workerId) return;
      workerService.updateWorker(workerId, editForm);
      setWorker(prev => prev ? ({ ...prev, ...editForm }) : null);
      setIsEditing(false);
  };

  const stats = useMemo(() => {
      const completed = bookings.filter(b => b.Completed === 'x');
      const totalGross = completed.reduce((sum, b) => sum + (parseFloat((b.Price || '').replace(/[^0-9.-]/g, '')) || 0), 0);
      return {
          count: completed.length,
          gross: totalGross,
          avg: completed.length ? totalGross / completed.length : 0
      };
  }, [bookings]);

  if (loading) return <div className="p-10 text-center">Loading...</div>;
  if (!worker) return <div className="p-10 text-center text-red-500">Worker not found</div>;

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-6 animate-fade-in pb-20">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
            <button onClick={() => navigate(-1)} className="p-2 hover:bg-gray-800 rounded-full text-gray-400 transition-colors">
                <ArrowLeft size={24}/>
            </button>
            <div>
                <h1 className="text-2xl font-bold text-white">{worker.firstName} {worker.lastName}</h1>
                <div className="flex items-center gap-2 text-sm text-gray-400">
                    <span className="bg-gray-800 px-2 py-0.5 rounded text-xs font-mono text-gray-300">#{worker.contractorId}</span>
                    <span>•</span>
                    <span className={`${worker.status === 'Alumni' ? 'text-purple-400' : 'text-green-400'}`}>{worker.status}</span>
                </div>
            </div>
        </div>
        <button 
            onClick={() => isEditing ? handleSave() : setIsEditing(true)}
            className={`px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${isEditing ? 'bg-green-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
        >
            {isEditing ? <Save size={16}/> : null}
            {isEditing ? 'Save Changes' : 'Edit Profile'}
        </button>
      </div>

      {/* Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Contact Info */}
          <div className="bg-gray-800 rounded-xl p-5 border border-gray-700 space-y-4">
              <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-2">Contact Details</h3>
              
              <div className="space-y-3">
                  <div className="flex items-center gap-3">
                      <Phone size={18} className="text-cps-blue"/>
                      {isEditing ? (
                          <input className="input flex-1 py-1" value={editForm.cellPhone || ''} onChange={e => setEditForm({...editForm, cellPhone: e.target.value})} placeholder="Cell Phone" />
                      ) : (
                          <span className="text-gray-200">{worker.cellPhone || 'No Cell Phone'}</span>
                      )}
                  </div>
                  <div className="flex items-center gap-3">
                      <MapPin size={18} className="text-cps-blue"/>
                      {isEditing ? (
                          <div className="flex-1 space-y-2">
                              <input className="input w-full py-1" value={editForm.address || ''} onChange={e => setEditForm({...editForm, address: e.target.value})} placeholder="Address" />
                              <input className="input w-full py-1" value={editForm.city || ''} onChange={e => setEditForm({...editForm, city: e.target.value})} placeholder="City" />
                          </div>
                      ) : (
                          <span className="text-gray-200">{worker.address ? `${worker.address}, ${worker.city}` : 'No Address'}</span>
                      )}
                  </div>
              </div>
          </div>

          {/* Work Status */}
          <div className="bg-gray-800 rounded-xl p-5 border border-gray-700 space-y-4">
              <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-2">Current Status</h3>
              
              <div className="grid grid-cols-2 gap-4">
                  <div className="bg-gray-900/50 p-3 rounded-lg">
                      <span className="text-xs text-gray-500 block mb-1">Assignment</span>
                      <div className="flex items-center gap-2">
                          <Briefcase size={16} className="text-orange-400"/>
                          <span className="text-white font-medium">
                              {worker.cartId ? `Cart #${worker.cartId}` : (worker.routeManager ? `RM: ${worker.routeManager.initials}` : 'Unassigned')}
                          </span>
                      </div>
                  </div>
                  <div className="bg-gray-900/50 p-3 rounded-lg">
                      <span className="text-xs text-gray-500 block mb-1">Booking Status</span>
                      <div className="flex items-center gap-2">
                          <Calendar size={16} className="text-blue-400"/>
                          <span className="text-white font-medium capitalize">
                              {worker.bookingStatus === 'today' ? 'Working Today' : (worker.bookingStatus || 'Unknown').replace('_', ' ')}
                          </span>
                      </div>
                  </div>
              </div>
              
              <div className="pt-2 border-t border-gray-700 flex justify-between items-center">
                  <span className="text-xs text-gray-400">Shuttle Line</span>
                  {isEditing ? (
                      <select className="input py-1 text-xs" value={editForm.shuttleLine || ''} onChange={e => setEditForm({...editForm, shuttleLine: e.target.value})}>
                          <option value="">None</option>
                          <option value="Red Line">Red</option>
                          <option value="Blue Line">Blue</option>
                          <option value="Green Line">Green</option>
                          <option value="Yellow Line">Yellow</option>
                          <option value="Orange Line">Orange</option>
                      </select>
                  ) : (
                      <span className="text-sm font-bold text-white">{worker.shuttleLine || 'None'}</span>
                  )}
              </div>
          </div>
      </div>

      {/* Performance Stats */}
      <div className="grid grid-cols-3 gap-4">
          <div className="bg-gray-800 p-4 rounded-xl border border-gray-700 text-center">
              <div className="text-2xl font-bold text-white mb-1">{stats.count}</div>
              <div className="text-xs text-gray-500 uppercase font-bold">Jobs Done</div>
          </div>
          <div className="bg-gray-800 p-4 rounded-xl border border-gray-700 text-center">
              <div className="text-2xl font-bold text-green-400 mb-1">${stats.gross.toFixed(0)}</div>
              <div className="text-xs text-gray-500 uppercase font-bold">Gross Sales</div>
          </div>
          <div className="bg-gray-800 p-4 rounded-xl border border-gray-700 text-center">
              <div className="text-2xl font-bold text-blue-400 mb-1">${stats.avg.toFixed(0)}</div>
              <div className="text-xs text-gray-500 uppercase font-bold">Avg Ticket</div>
          </div>
      </div>

      {/* Recent Activity (Bookings) */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
          <div className="p-4 border-b border-gray-700 bg-gray-800/50">
              <h3 className="font-bold text-white">Recent Activity</h3>
          </div>
          <div className="divide-y divide-gray-700">
              {bookings.length === 0 ? (
                  <div className="p-8 text-center text-gray-500 italic">No bookings found for this season.</div>
              ) : (
                  bookings.map(booking => {
                      const badges = getServiceBadges(booking, '', seasonConfig); // Region usually handled inside
                      return (
                          <div key={booking['Booking ID']} className="p-4 hover:bg-gray-750 transition-colors flex items-center justify-between">
                              <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2 mb-1">
                                      <span className="font-bold text-gray-200 truncate">{booking['Full Address']}</span>
                                      {booking.Completed === 'x' && <CheckCircle size={14} className="text-green-500"/>}
                                  </div>
                                  <div className="flex items-center gap-2 text-xs text-gray-500">
                                      <span>{booking['Date Completed'] || 'Pending'}</span>
                                      <span>•</span>
                                      <span>{booking['Booking ID']}</span>
                                  </div>
                              </div>
                              <div className="flex flex-col items-end gap-1 pl-4">
                                  <span className={`font-mono font-bold ${booking.Prepaid === 'x' ? 'text-green-400' : 'text-white'}`}>
                                      {booking.Price}
                                  </span>
                                  <div className="flex gap-1">
                                      {badges.map(b => (
                                          <span key={b} className={`text-[9px] px-1.5 rounded border ${getServiceBadgeColor(b)}`}>{b}</span>
                                      ))}
                                  </div>
                              </div>
                          </div>
                      );
                  })
              )}
          </div>
      </div>
    </div>
  );
};

export default ContDetail;