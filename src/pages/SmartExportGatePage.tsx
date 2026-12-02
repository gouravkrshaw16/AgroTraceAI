import { useEffect, useState } from 'react';
import { Download, QrCode, Search, Ship, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { StatusBadge } from '../components/StatusBadge';
import { apiFetch } from '../services/api';
import { useRouter } from '../context/RouterContext';
import { downloadExportCompliancePdf } from '../utils/pdfReport';

export function SmartExportGatePage() {
  const { navigate } = useRouter();
  const [batches, setBatches] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'GREEN' | 'YELLOW' | 'RED'>('ALL');
  const [destFilter, setDestFilter] = useState('ALL');
  const [selectedBatch, setSelectedBatch] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch<{ batches: any[] }>('/api/batches');
        const list = res.batches || [];
        setBatches(list);
        if (list.length > 0) setSelectedBatch(list[0]);
      } catch (err: any) {
        setError(err.message || 'Unable to load Smart Export Gate batches.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = batches.filter((b) => {
    const matchesStatus = statusFilter === 'ALL' || b.exportGate?.overallStatus === statusFilter;
    const matchesDest = destFilter === 'ALL' || b.exportDestination === destFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      b.batchCode.toLowerCase().includes(q) ||
      b.cropName.toLowerCase().includes(q) ||
      b.district.toLowerCase().includes(q) ||
      b.farmName.toLowerCase().includes(q);
    return matchesStatus && matchesDest && matchesSearch;
  });

  const greenCount = batches.filter((b) => b.exportGate?.overallStatus === 'GREEN').length;
  const yellowCount = batches.filter((b) => b.exportGate?.overallStatus === 'YELLOW').length;
  const redCount = batches.filter((b) => b.exportGate?.overallStatus === 'RED').length;

  return (
    <DashboardLayout title="Smart Export Gate" breadcrumb="Exporter / Pre-Shipment Compliance Evaluation">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}

      {/* Compliance Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-emerald-200 bg-white p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-emerald-800">GREEN — Verified for Export</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {loading ? '—' : greenCount}
            </div>
            <div className="mt-1 text-xs text-slate-500">Lab report PASS + PHI verified</div>
          </div>
          <CheckCircle2 className="h-7 w-7 text-emerald-600 shrink-0" />
        </div>

        <div className="rounded-xl border border-amber-300 bg-white p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-amber-800">YELLOW — Pending Verification</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {loading ? '—' : yellowCount}
            </div>
            <div className="mt-1 text-xs text-slate-500">Awaiting lab report or documents</div>
          </div>
          <Clock className="h-7 w-7 text-amber-600 shrink-0" />
        </div>

        <div className="rounded-xl border border-red-200 bg-white p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-red-800">RED — Non-Compliant / Blocked</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {loading ? '—' : redCount}
            </div>
            <div className="mt-1 text-xs text-slate-500">MRL exceeded or PHI active</div>
          </div>
          <AlertTriangle className="h-7 w-7 text-red-600 shrink-0" />
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100">
            {(['ALL', 'GREEN', 'YELLOW', 'RED'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'ALL' ? 'All Batches' : st}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by export destination"
            value={destFilter}
            onChange={(e) => setDestFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Destinations</option>
            <option value="European Union">European Union</option>
            <option value="United States">United States</option>
            <option value="Codex Alimentarius">Codex Alimentarius</option>
          </select>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search export batches"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search batch ID, crop, district..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-green-700 focus:outline-none"
          />
        </div>
      </div>

      {/* Master-Detail Export Gate Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Export Consignments ({filtered.length})</h2>
            <span className="text-xs text-slate-500">Click any row to inspect dossier</span>
          </div>

          <div className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No batches match the active filter.</div>
            ) : (
              filtered.map((b) => {
                const isSelected = selectedBatch?.id === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBatch(b)}
                    className={`w-full text-left px-5 py-4 flex items-center justify-between gap-4 transition-colors ${
                      isSelected ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900">{b.batchCode}</span>
                      </div>
                      <div className="mt-1 text-xs text-slate-600 truncate">
                        {b.cropName} · {b.district}, Odisha · {b.quantityKg} kg · Target: {b.exportDestination}
                      </div>
                    </div>
                    <StatusBadge status={b.exportGate?.overallStatus || 'YELLOW'} label={b.exportGate?.label} />
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Selected Batch Evaluation Inspector */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          {!selectedBatch ? (
            <div className="py-12 text-center text-sm text-slate-500">Select a batch to view export evaluation.</div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500">Export Gate Audit</div>
                  <h3 className="text-lg font-bold font-mono text-slate-900">{selectedBatch.batchCode}</h3>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {selectedBatch.cropName} · {selectedBatch.farmName} ({selectedBatch.district})
                  </div>
                </div>
                <StatusBadge
                  status={selectedBatch.exportGate?.overallStatus || 'YELLOW'}
                  label={selectedBatch.exportGate?.label}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 border-y border-slate-200 py-4 text-xs">
                <div>
                  <span className="text-slate-500">PHI Compliance:</span>{' '}
                  <strong className={selectedBatch.exportGate.phiCompliant ? 'text-emerald-700' : 'text-red-700'}>
                    {selectedBatch.exportGate.phiCompliant ? 'Cleared' : 'Pending / Active'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Lab Verification:</span>{' '}
                  <strong className={selectedBatch.exportGate.labVerified ? 'text-emerald-700' : 'text-amber-700'}>
                    {selectedBatch.exportGate.labVerified ? 'NABL Linked' : 'Not Verified'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Destination MRL:</span>{' '}
                  <strong className={selectedBatch.exportGate.mrlCompliant ? 'text-emerald-700' : 'text-red-700'}>
                    {selectedBatch.exportGate.mrlCompliant ? 'Within Limit' : 'Pending / Exceeded'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Documentation:</span>{' '}
                  <strong className="text-slate-800">
                    {selectedBatch.exportGate.docsComplete ? 'Complete' : 'Missing'}
                  </strong>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-900">Gate Evaluation Findings</div>
                <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                  {(selectedBatch.exportGate?.reasons || []).map((r: string, i: number) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-900">
                  Linked Lab Reports ({selectedBatch.labReports?.length || 0})
                </div>
                {selectedBatch.labReports?.length === 0 ? (
                  <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    No laboratory residue report linked. Smart Export Gate cannot mark this batch GREEN without an
                    accredited lab report.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedBatch.labReports.map((lr: any) => (
                      <div key={lr.id} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1">
                        <div className="flex justify-between font-semibold">
                          <span className="font-mono">{lr.reportCode}</span>
                          <span>{lr.status}</span>
                        </div>
                        <div className="text-slate-600">
                          {lr.activeIngredient}: <span className="font-mono">{lr.detectedResidue} {lr.unit}</span> (MRL:{' '}
                          <span className="font-mono">{lr.mrlLimitAtTest ?? 'Unavailable'}</span>)
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => downloadExportCompliancePdf(selectedBatch)}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-green-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-green-900 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  <span>Download Compliance PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/trace/${selectedBatch.batchCode}`)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <QrCode className="h-4 w-4 text-green-800" />
                  <span>Public QR Page</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
