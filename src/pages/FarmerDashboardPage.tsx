import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { ArrowRight, MapPin, Sprout, Clock, ShieldCheck } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { FarmMap, type MapFarmItem } from '../components/FarmMap';
import { StatusBadge } from '../components/StatusBadge';
import { apiFetch } from '../services/api';
import { useRouter } from '../context/RouterContext';
import { useAuth } from '../context/AuthContext';

export function FarmerDashboardPage() {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const [farms, setFarms] = useState<MapFarmItem[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [sprays, setSprays] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [fRes, bRes, sRes] = await Promise.all([
          apiFetch<{ farms: MapFarmItem[] }>('/api/farms'),
          apiFetch<{ batches: any[] }>('/api/batches'),
          apiFetch<{ sprays: any[] }>('/api/sprays'),
        ]);
        if (!active) return;
        setFarms(fRes.farms || []);
        setBatches(bRes.batches || []);
        setSprays(sRes.sprays || []);
      } catch (err: any) {
        if (active) setError(err.message || 'Unable to load dashboard data.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const waitingSprays = sprays.filter((s) => s.phiStatus?.status === 'WAITING');
  const pendingBatches = batches.filter((b) => b.exportGate?.overallStatus !== 'GREEN');

  const chartData = ['Ginger', 'Turmeric', 'Vegetables'].map((cropName) => ({
    crop: cropName,
    batches: batches.filter((b) => b.cropName === cropName).length,
    sprays: sprays.filter((s) => s.cropName === cropName).length,
  }));

  return (
    <DashboardLayout
      title={user?.role === 'EXPORTER' ? 'Exporter Operations Overview' : 'Farmer Compliance Overview'}
      breadcrumb="Workspace / Overview"
    >
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Registered Farms</div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {loading ? '—' : farms.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Kandhamal &amp; Koraput</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total Spray Records</div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {loading ? '—' : sprays.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">{waitingSprays.length} active PHI waiting</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Active Harvest Batches</div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {loading ? '—' : batches.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">QR Traceable Lots</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Pending Compliance Checks</div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {loading ? '—' : pendingBatches.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Awaiting Lab or PHI clearance</div>
        </div>
      </div>

      {/* Quick Action Bar */}
      <div className="flex flex-wrap gap-3">
        {user?.role === 'FARMER' ? (
          <>
            <button
              type="button"
              onClick={() => navigate('/spray-logger')}
              className="inline-flex items-center gap-2 rounded-lg bg-green-800 px-4 py-2 text-sm font-semibold text-white hover:bg-green-900"
            >
              <Sprout className="h-4 w-4" />
              <span>Log Pesticide Spray</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/farms')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <MapPin className="h-4 w-4 text-green-800" />
              <span>Manage Farms &amp; Batches</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/phi-calculator')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Clock className="h-4 w-4 text-green-800" />
              <span>Check PHI Harvest Dates</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => navigate('/export-gate')}
            className="inline-flex items-center gap-2 rounded-lg bg-green-800 px-4 py-2 text-sm font-semibold text-white hover:bg-green-900"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Open Smart Export Gate</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Map + Chart Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 font-display">Odisha Registered Farm Locations</h2>
              <p className="text-xs text-slate-500">Kandhamal &amp; Koraput horticultural clusters</p>
            </div>
          </div>
          <FarmMap farms={farms} />
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 font-display">Batches &amp; Spray Activity by Crop</h2>
            <p className="text-xs text-slate-500">Verified database totals across active lots</p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="crop" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="batches" name="Batches" fill="#166534" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="sprays" name="Spray Logs" fill="#16A34A" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Upcoming Harvests & Recent Spray Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 font-display">Upcoming Harvests &amp; Export Readiness</h2>
            <button
              type="button"
              onClick={() => navigate('/qr-traceability')}
              className="text-xs font-semibold text-green-800 hover:underline"
            >
              QR Codes
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {batches.length === 0 && !loading ? (
              <div className="p-6 text-sm text-slate-500">No batches registered yet.</div>
            ) : (
              batches.slice(0, 5).map((b) => (
                <div key={b.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 font-mono truncate">{b.batchCode}</div>
                    <div className="text-xs text-slate-500 truncate">
                      {b.cropName} · {b.district} · Est. Harvest {b.expectedHarvestDate}
                    </div>
                  </div>
                  <StatusBadge status={b.exportGate?.overallStatus || 'YELLOW'} label={b.exportGate?.label} />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 font-display">Recent Pesticide Applications</h2>
            <button
              type="button"
              onClick={() => navigate('/phi-calculator')}
              className="text-xs font-semibold text-green-800 hover:underline"
            >
              PHI Audit
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {sprays.length === 0 && !loading ? (
              <div className="p-6 text-sm text-slate-500">No spray records logged yet.</div>
            ) : (
              sprays.slice(0, 5).map((s) => (
                <div key={s.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {s.pesticideName} ({s.activeIngredient})
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {s.batchCode} · Applied {s.applicationDate} · Earliest Harvest:{' '}
                      <span className="font-mono">{s.earliestHarvestDate || 'Data unavailable'}</span>
                    </div>
                  </div>
                  <StatusBadge
                    status={s.phiStatus?.status || 'PHI_UNAVAILABLE'}
                    label={
                      s.phiStatus?.status === 'WAITING'
                        ? `${s.phiStatus.remainingDays}d PHI left`
                        : s.phiStatus?.status === 'ELIGIBLE'
                        ? 'PHI Complete'
                        : 'PHI Unavailable'
                    }
                  />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
