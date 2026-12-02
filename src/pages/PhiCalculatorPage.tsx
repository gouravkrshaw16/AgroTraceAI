import React, { useEffect, useState } from 'react';
import { Clock, AlertCircle, CheckCircle2 } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { StatusBadge } from '../components/StatusBadge';
import { apiFetch } from '../services/api';

export function PhiCalculatorPage() {
  const [pesticides, setPesticides] = useState<any[]>([]);
  const [sprays, setSprays] = useState<any[]>([]);
  const [pesticideId, setPesticideId] = useState('');
  const [cropName, setCropName] = useState('Ginger');
  const [applicationDate, setApplicationDate] = useState(new Date().toISOString().slice(0, 10));
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [pRes, sRes] = await Promise.all([
          apiFetch<{ pesticides: any[] }>('/api/pesticides'),
          apiFetch<{ sprays: any[] }>('/api/sprays'),
        ]);
        setPesticides(pRes.pesticides || []);
        setSprays(sRes.sprays || []);
        if (pRes.pesticides?.length) {
          setPesticideId(String(pRes.pesticides[0].id));
        }
      } catch (err: any) {
        setError(err.message || 'Unable to load PHI reference data.');
      }
    })();
  }, []);

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const data = await apiFetch('/api/phi/calculate', {
        method: 'POST',
        body: JSON.stringify({
          pesticideId: Number(pesticideId),
          cropName,
          applicationDate,
        }),
      });
      setResult(data);
    } catch (err: any) {
      setError(err.message || 'Calculation failed.');
    }
  };

  return (
    <DashboardLayout title="Pre-Harvest Interval (PHI) Calculator" breadcrumb="Workspace / PHI Calculator">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-green-800" />
            <h2 className="text-lg font-bold text-slate-900 font-display">Calculate Verified Harvest Window</h2>
          </div>
          <p className="text-xs text-slate-600">
            Uses only verified CIB&amp;RC / ICAR label Pre-Harvest Intervals. Never invents PHI values if crop-specific
            label data is absent.
          </p>

          <form onSubmit={handleCalculate} className="space-y-4">
            <div>
              <label htmlFor="phi-pest" className="block text-xs font-semibold text-slate-700 mb-1">
                Pesticide Formulation
              </label>
              <select
                id="phi-pest"
                value={pesticideId}
                onChange={(e) => setPesticideId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white"
              >
                {pesticides.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.brandName} — {p.activeIngredient}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="phi-crop" className="block text-xs font-semibold text-slate-700 mb-1">
                Crop
              </label>
              <select
                id="phi-crop"
                value={cropName}
                onChange={(e) => setCropName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white"
              >
                <option value="Ginger">Ginger</option>
                <option value="Turmeric">Turmeric</option>
                <option value="Vegetables">Vegetables</option>
              </select>
            </div>

            <div>
              <label htmlFor="phi-date" className="block text-xs font-semibold text-slate-700 mb-1">
                Last Application Date
              </label>
              <input
                id="phi-date"
                type="date"
                value={applicationDate}
                onChange={(e) => setApplicationDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-green-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-900"
            >
              Calculate Harvest Eligibility
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-5">
          {!result ? (
            <div className="py-12 text-center space-y-2">
              <Clock className="h-8 w-8 text-slate-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-700">Select a pesticide and application date</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                AgroTrace AI will look up the verified label PHI and display the earliest safe harvest date and
                remaining waiting days.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500">
                    {result.cropName} · {result.activeIngredient}
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 font-display">{result.pesticideName}</h3>
                </div>
                <StatusBadge status={result.phiCalculation.status} />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-slate-200 py-5">
                <div>
                  <div className="text-xs text-slate-500">Last Application</div>
                  <div className="mt-1 text-sm font-bold font-mono text-slate-900">
                    {result.phiCalculation.applicationDate}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Applicable PHI</div>
                  <div className="mt-1 text-sm font-bold font-mono tabular-nums text-slate-900">
                    {result.phiCalculation.phiDays !== null ? `${result.phiCalculation.phiDays} days` : 'Data unavailable'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Earliest Harvest</div>
                  <div className="mt-1 text-sm font-bold font-mono text-green-800">
                    {result.phiCalculation.earliestHarvestDate || 'Data unavailable'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Remaining Wait</div>
                  <div className="mt-1 text-sm font-bold font-mono tabular-nums text-slate-900">
                    {result.phiCalculation.remainingDays !== null
                      ? `${result.phiCalculation.remainingDays} day(s)`
                      : 'Unavailable'}
                  </div>
                </div>
              </div>

              {result.phiCalculation.status === 'WAITING' && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-sm text-amber-900">
                  <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Harvest Alert:</strong> Do not harvest until{' '}
                    <span className="font-mono font-semibold">{result.phiCalculation.earliestHarvestDate}</span> (
                    {result.phiCalculation.remainingDays} days remaining) to avoid MRL residue violations.
                  </div>
                </div>
              )}

              {result.phiCalculation.status === 'ELIGIBLE' && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3 text-sm text-emerald-900">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Harvest Cleared:</strong> The verified waiting interval has elapsed. Proceed to sample
                    submission for accredited laboratory MRL clearance.
                  </div>
                </div>
              )}

              <div className="text-xs text-slate-500 space-y-1">
                <div>
                  <strong>Reference Source:</strong> {result.regulatoryRef}
                </div>
                {result.instructions && (
                  <div>
                    <strong>Label Instructions:</strong> {result.instructions}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Active Batch Harvest Alerts */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900 font-display">Field Batch PHI Harvest Alerts</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {sprays.map((s) => (
            <div key={s.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  <span className="font-mono">{s.batchCode}</span> · {s.cropName} — {s.pesticideName}
                </div>
                <div className="text-xs text-slate-500">
                  Applied: <span className="font-mono">{s.applicationDate}</span> · Verified PHI:{' '}
                  <span className="font-mono">{s.phiDaysApplied ?? 'N/A'} days</span> · Earliest Harvest:{' '}
                  <span className="font-mono font-semibold text-slate-700">{s.earliestHarvestDate || 'N/A'}</span>
                </div>
              </div>
              <StatusBadge
                status={s.phiStatus?.status || 'PHI_UNAVAILABLE'}
                label={
                  s.phiStatus?.status === 'WAITING'
                    ? `Wait ${s.phiStatus.remainingDays} day(s)`
                    : s.phiStatus?.status === 'ELIGIBLE'
                    ? 'Harvest Eligible'
                    : 'PHI Unavailable'
                }
              />
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
