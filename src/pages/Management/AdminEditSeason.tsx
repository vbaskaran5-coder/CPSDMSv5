// src/pages/Management/AdminEditSeason.tsx
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Save, DollarSign, Percent, Settings, Briefcase, Loader } from 'lucide-react';
import { consoleService } from '../../lib/consoleService';
import { getSeasonConfigById } from '../../lib/localStorage';
import { ConsoleProfile, PayoutLogicSettings, ConfiguredSeason, ConfiguredUpsell, HardcodedSeason } from '../../types';
import { defaultPayoutLogicSettings, ALL_UPSELLS } from '../../lib/hardcodedData';

const AdminEditSeason: React.FC = () => {
  const { profileId, seasonHardcodedId } = useParams<{ profileId: string; seasonHardcodedId: string; }>();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<ConsoleProfile | null>(null);
  const [hardcodedSeason, setHardcodedSeason] = useState<HardcodedSeason | null>(null);
  const [config, setConfig] = useState<ConfiguredSeason | null>(null);
  
  const [payoutLogic, setPayoutLogic] = useState<PayoutLogicSettings>(defaultPayoutLogicSettings);
  const [upsellConfigs, setUpsellConfigs] = useState<ConfiguredUpsell[]>([]);
  const [enabledUpsellIds, setEnabledUpsellIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { loadData(); }, [profileId, seasonHardcodedId]);

  const loadData = () => {
    setLoading(true);
    try {
      if (!profileId || !seasonHardcodedId) throw new Error('Missing IDs');

      const foundProfile = consoleService.getProfileById(parseInt(profileId, 10));
      if (!foundProfile) throw new Error('Profile not found');
      setProfile(foundProfile);

      const hcSeason = getSeasonConfigById(seasonHardcodedId);
      if (!hcSeason) throw new Error('Season definition not found');
      setHardcodedSeason(hcSeason);

      const existingConfig = foundProfile.seasons.find(s => s.hardcodedId === seasonHardcodedId);

      if (existingConfig) {
        setConfig(existingConfig);
        setPayoutLogic(existingConfig.payoutLogic || defaultPayoutLogicSettings);
        setEnabledUpsellIds(existingConfig.enabledUpsellIds || []);
        
        const mergedUpsells = hcSeason.availableUpsellIds.map(uid => {
            const existing = existingConfig.upsells?.find(u => u.id === uid);
            const defaultCfg = hcSeason.defaultUpsellConfig?.find(u => u.id === uid);
            return existing || defaultCfg || { id: uid, eqPercentage: 0, prePayCommissionPercentage: 10 };
        });
        setUpsellConfigs(mergedUpsells);
      } else {
        const newConfig: ConfiguredSeason = {
          hardcodedId: seasonHardcodedId,
          enabled: false,
          enabledUpsellIds: hcSeason.availableUpsellIds,
          payoutLogic: hcSeason.defaultPayoutLogic || defaultPayoutLogicSettings,
          upsells: hcSeason.defaultUpsellConfig || hcSeason.availableUpsellIds.map(uid => ({ id: uid, eqPercentage: 0, prePayCommissionPercentage: 10 }))
        };
        setConfig(newConfig);
        setPayoutLogic(newConfig.payoutLogic!);
        setEnabledUpsellIds(newConfig.enabledUpsellIds || []);
        setUpsellConfigs(newConfig.upsells!);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally {
      setLoading(false);
    }
  };

  const handleLogicChange = (field: keyof PayoutLogicSettings, value: any) => setPayoutLogic(p => ({ ...p, [field]: value }));
  
  const handleCreditChange = (creditKey: string, value: string) => {
      setPayoutLogic(p => ({ ...p, credits: { ...(p.credits || {}), [creditKey]: parseFloat(value) || 0 } }));
  };

  const handleUpsellChange = (id: string, field: keyof ConfiguredUpsell, value: string) => {
    setUpsellConfigs(prev => prev.map(u => u.id === id ? { ...u, [field]: parseFloat(value) || 0 } : u));
  };

  const handleUpsellToggle = (id: string) => {
    setEnabledUpsellIds(prev => prev.includes(id) ? prev.filter(uid => uid !== id) : [...prev, id]);
  };

  const handlePaymentPercentageChange = (method: string, value: string) => {
    const p = Math.max(0, Math.min(100, parseInt(value, 10) || 0));
    setPayoutLogic(prev => ({ ...prev, paymentMethodPercentages: { ...prev.paymentMethodPercentages, [method]: { ...(prev.paymentMethodPercentages[method] || { percentage: 0, applyTaxes: true }), percentage: p } } }));
  };

  const handleApplyTaxesChange = (method: string, checked: boolean) => {
    setPayoutLogic(prev => ({ ...prev, paymentMethodPercentages: { ...prev.paymentMethodPercentages, [method]: { ...(prev.paymentMethodPercentages[method] || { percentage: 0, applyTaxes: true }), applyTaxes: checked } } }));
  };

  const handleSave = () => {
    if (!profile || !config) return;
    const updatedSeason: ConfiguredSeason = { ...config, payoutLogic, upsells: upsellConfigs, enabledUpsellIds };
    consoleService.updateSeasonConfig(profile.id, updatedSeason);
    navigate(`/console/admin/consoles/${profile.id}`);
  };

  if (loading) return <div className="p-10 text-center"><Loader className="animate-spin inline"/> Loading...</div>;
  if (error) return <div className="p-10 text-center text-red-500">{error}</div>;

  const displayPaymentMethods = ['Cash', 'Cheque', 'Credit Card', 'E-Transfer', 'Prepaid', 'Billed'];
  const isWestAeration = seasonHardcodedId?.includes('west-aeration'), isSpringRejuv = seasonHardcodedId?.includes('spring-rejuv'), isFallRejuv = seasonHardcodedId?.includes('fall-rejuv');

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-8 animate-fade-in">
      <div className="flex items-center gap-4 mb-6"><button onClick={() => navigate(-1)} className="p-2 hover:bg-gray-800 rounded-full text-gray-400 transition-colors"><ArrowLeft size={24} /></button><div><h1 className="text-2xl font-bold text-white">Edit Season Logic</h1><p className="text-gray-400 text-sm">{profile?.title} • <span className="text-cps-blue">{hardcodedSeason?.name}</span></p></div></div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-6">
              <div className="bg-gray-800 p-5 rounded-xl border border-gray-700 shadow-sm">
                  <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2"><DollarSign size={18} className="text-green-400"/> Base Commission Rates</h3>
                  <div className="space-y-4">
                      {hardcodedSeason?.type === 'Individual' ? (
                          <div><label className="block text-xs uppercase text-gray-500 font-bold mb-1">Solo Rate ($/EQ)</label><input type="number" value={payoutLogic.baseCommissionRate} onChange={e => handleLogicChange('baseCommissionRate', parseFloat(e.target.value))} className="w-full bg-gray-900 border border-gray-600 rounded p-2 text-white"/></div>
                      ) : (
                          <div className="grid grid-cols-2 gap-4">
                              <div><label className="block text-xs uppercase text-gray-500 font-bold mb-1">Solo Rate ($/EQ)</label><input type="number" value={payoutLogic.soloBaseCommissionRate} onChange={e => handleLogicChange('soloBaseCommissionRate', parseFloat(e.target.value))} className="w-full bg-gray-900 border border-gray-600 rounded p-2 text-white"/></div>
                              <div><label className="block text-xs uppercase text-gray-500 font-bold mb-1">Team Rate ($/EQ)</label><input type="number" value={payoutLogic.teamBaseCommissionRate} onChange={e => handleLogicChange('teamBaseCommissionRate', parseFloat(e.target.value))} className="w-full bg-gray-900 border border-gray-600 rounded p-2 text-white"/></div>
                          </div>
                      )}
                      <div className="grid grid-cols-2 gap-4">
                          <div><label className="block text-xs uppercase text-gray-500 font-bold mb-1">Tax Rate (%)</label><input type="number" value={payoutLogic.taxRate} onChange={e => handleLogicChange('taxRate', parseFloat(e.target.value))} className="w-full bg-gray-900 border border-gray-600 rounded p-2 text-white"/></div>
                          {hardcodedSeason?.type === 'Team' && (<div><label className="block text-xs uppercase text-gray-500 font-bold mb-1">Product Cost (%)</label><input type="number" value={payoutLogic.productCost || 0} onChange={e => handleLogicChange('productCost', parseFloat(e.target.value))} className="w-full bg-gray-900 border border-gray-600 rounded p-2 text-white"/></div>)}
                      </div>
                      <div className="pt-2 space-y-2">
                          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={payoutLogic.applySilverRaises} onChange={e => handleLogicChange('applySilverRaises', e.target.checked)} className="h-4 w-4 rounded border-gray-600 bg-gray-900 text-cps-blue focus:ring-cps-blue"/><span className="text-sm text-gray-300">Apply Silver Raises</span></label>
                          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={payoutLogic.applyAlumniRaises} onChange={e => handleLogicChange('applyAlumniRaises', e.target.checked)} className="h-4 w-4 rounded border-gray-600 bg-gray-900 text-cps-blue focus:ring-cps-blue"/><span className="text-sm text-gray-300">Apply Alumni Raises</span></label>
                      </div>
                  </div>
              </div>

              <div className="bg-gray-800 p-5 rounded-xl border border-gray-700 shadow-sm">
                  <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2"><Percent size={18} className="text-blue-400"/> Payable Value %</h3>
                  <div className="space-y-3 max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
                    {displayPaymentMethods.map((method) => {
                        const config = payoutLogic.paymentMethodPercentages[method] || { percentage: 100, applyTaxes: true };
                        const isCash = method === 'Cash';
                        return (
                            <div key={method} className="flex items-center justify-between p-2 bg-gray-900/50 rounded">
                              <span className="text-sm text-gray-300 w-32">{method}</span>
                              <div className="flex items-center gap-4">
                                <div className="relative w-24 flex items-center gap-1"><input type="number" value={config.percentage} onChange={(e) => handlePaymentPercentageChange(method, e.target.value)} className="input w-full text-right pr-6 text-xs"/><span className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 text-[10px]">%</span></div>
                                <label className={`flex items-center gap-1 cursor-pointer ${!isCash ? 'opacity-50 cursor-not-allowed' : ''}`}><input type="checkbox" checked={config.applyTaxes} onChange={(e) => isCash && handleApplyTaxesChange(method, e.target.checked)} disabled={!isCash} className="h-3 w-3 rounded bg-gray-700 border-gray-600 text-cps-blue" /><span className="text-[10px] text-gray-500">Tax?</span></label>
                              </div>
                            </div>
                        );
                    })}
                  </div>
              </div>
          </div>

          <div className="space-y-6">
              {(isWestAeration || isSpringRejuv || isFallRejuv) && (
                  <div className="bg-gray-800 p-5 rounded-xl border border-gray-700 shadow-sm">
                      <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2"><Settings size={18} className="text-purple-400"/> Payout Credits ($ Net)</h3>
                      <div className="space-y-2">
                          {isSpringRejuv && (<div><span className="text-xs text-gray-400 block mb-1">FSL Credit</span><input type="number" value={payoutLogic.credits?.['FSL'] || ''} onChange={e => handleCreditChange('FSL', e.target.value)} className="input w-full"/></div>)}
                          {isFallRejuv && (<div><span className="text-xs text-gray-400 block mb-1">AFSL Credit</span><input type="number" value={payoutLogic.credits?.['AFSL'] || ''} onChange={e => handleCreditChange('AFSL', e.target.value)} className="input w-full"/></div>)}
                          {isWestAeration && (<div><span className="text-xs text-gray-400 block mb-1">Pre-Contract Credit</span><input type="number" value={payoutLogic.credits?.['PRE_CONTRACT'] || ''} onChange={e => handleCreditChange('PRE_CONTRACT', e.target.value)} className="input w-full"/></div>)}
                      </div>
                  </div>
              )}

              <div className="bg-gray-800 p-5 rounded-xl border border-gray-700 shadow-sm">
                  <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2"><Briefcase size={18} className="text-blue-400"/> Upsell Commission Config</h3>
                  <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
                      {upsellConfigs.map((upsell) => {
                          const ref = ALL_UPSELLS.find(u => u.id === upsell.id);
                          if (!ref) return null;
                          const isEnabled = enabledUpsellIds.includes(upsell.id);
                          return (
                              <div key={upsell.id} className={`p-3 rounded border transition-colors ${isEnabled ? 'bg-gray-900/50 border-gray-700/50' : 'bg-gray-900/20 border-gray-800 opacity-60'}`}>
                                  <div className="flex justify-between items-center mb-2">
                                      <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={isEnabled} onChange={() => handleUpsellToggle(upsell.id)} className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-cps-blue focus:ring-cps-blue"/><span className="font-medium text-gray-200 text-sm">{ref.name}</span></label>
                                      {ref.isUpgrade && <span className="text-[10px] bg-purple-900/50 text-purple-300 px-1.5 py-0.5 rounded border border-purple-800">UPGRADE</span>}
                                  </div>
                                  {isEnabled && (
                                      <div className="grid grid-cols-2 gap-3 pl-6">
                                          {ref.isUpgrade ? (<div><label className="block text-[10px] text-gray-500 uppercase mb-0.5">EQ Contrib %</label><div className="relative"><input type="number" value={upsell.eqPercentage} onChange={e => handleUpsellChange(upsell.id, 'eqPercentage', e.target.value)} className="w-full bg-gray-800 border border-gray-600 rounded p-1.5 text-white text-xs pr-6"/><Percent size={10} className="absolute right-2 top-2 text-gray-500"/></div></div>) : <div className="flex items-end pb-2"><span className="text-[10px] text-gray-500 italic">No EQ (Add-On)</span></div>}
                                          <div><label className="block text-[10px] text-gray-500 uppercase mb-0.5">Comm %</label><div className="relative"><input type="number" value={upsell.prePayCommissionPercentage} onChange={e => handleUpsellChange(upsell.id, 'prePayCommissionPercentage', e.target.value)} className="w-full bg-gray-800 border border-gray-600 rounded p-1.5 text-white text-xs pr-6"/><Percent size={10} className="absolute right-2 top-2 text-gray-500"/></div></div>
                                      </div>
                                  )}
                              </div>
                          );
                      })}
                  </div>
              </div>
          </div>
      </div>

      <div className="flex justify-end pt-4 border-t border-gray-800">
        <button onClick={handleSave} className="bg-cps-blue hover:bg-blue-600 text-white px-8 py-3 rounded-lg font-bold shadow-lg flex items-center gap-2 transition-all"><Save size={20} /> Save Configuration</button>
      </div>
    </div>
  );
};

export default AdminEditSeason;