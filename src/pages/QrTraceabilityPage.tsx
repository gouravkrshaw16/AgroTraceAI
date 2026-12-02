import { useEffect, useState } from 'react';
import { QrCode, Download, ExternalLink, ShieldCheck } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { PublicNavbar } from '../components/PublicNavbar';
import { PublicFooter } from '../components/PublicFooter';
import { StatusBadge } from '../components/StatusBadge';
import { apiFetch } from '../services/api';
import { useRouter } from '../context/RouterContext';

export function QrTraceabilityManagePage() {
  const { navigate } = useRouter();
  const [batches, setBatches] = useState<any[]>([]);
  const [selectedCode, setSelectedCode] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [verifyUrl, setVerifyUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch<{ batches: any[] }>('/api/batches');
        const list = res.batches || [];
        setBatches(list);
        if (list.length > 0) {
          setSelectedCode(list[0].batchCode);
          await generateQr(list[0].batchCode);
        }
      } catch (err: any) {
        setError(err.message || 'Unable to load batches.');
      }
    })();
  }, []);

  const generateQr = async (code: string) => {
    try {
      const res = await apiFetch<{ qrDataUrl: string; verifyUrl: string }>('/api/traceability/generate-qr', {
        method: 'POST',
        body: JSON.stringify({
          batchCode: code,
          originUrl: window.location.origin,
        }),
      });
      setQrDataUrl(res.qrDataUrl);
      setVerifyUrl(res.verifyUrl);
    } catch (err: any) {
      setError(err.message || 'QR generation failed.');
    }
  };

  const handleSelect = async (code: string) => {
    setSelectedCode(code);
    await generateQr(code);
  };

  return (
    <DashboardLayout title="QR Batch Traceability" breadcrumb="Workspace / QR Traceability">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900 font-display">Registered Traceable Batches</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {batches.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => handleSelect(b.batchCode)}
                className={`w-full text-left px-5 py-4 flex items-center justify-between gap-4 transition-colors ${
                  selectedCode === b.batchCode ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="font-mono text-sm font-bold text-slate-900">{b.batchCode}</div>
                  <div className="text-xs text-slate-500">
                    {b.cropName} · {b.district} · {b.exportDestination} · {b.traceability?.scanCount || 0} scans
                  </div>
                </div>
                <StatusBadge status={b.exportGate?.overallStatus || 'YELLOW'} label={b.exportGate?.label} />
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 flex flex-col items-center text-center space-y-4">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-green-800" />
            <h2 className="text-lg font-bold text-slate-900 font-display">Downloadable Batch QR</h2>
          </div>

          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR Code for ${selectedCode}`}
              referrerPolicy="no-referrer"
              className="h-56 w-56 rounded-xl border border-slate-200 p-2 bg-white"
            />
          ) : (
            <div className="h-56 w-56 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-slate-500">
              Select a batch
            </div>
          )}

          <div className="text-xs font-mono text-slate-600 break-all">{verifyUrl}</div>

          <div className="flex flex-wrap gap-3 w-full pt-2">
            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download={`${selectedCode}-qr.png`}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-green-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-green-900"
              >
                <Download className="h-4 w-4" />
                <span>Download QR PNG</span>
              </a>
            )}
            {selectedCode && (
              <button
                type="button"
                onClick={() => navigate(`/trace/${selectedCode}`)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <ExternalLink className="h-4 w-4 text-green-800" />
                <span>Open Public Page</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

export function PublicBatchTracePage({ batchId }: { batchId: string }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    (async () => {
      try {
        const res = await apiFetch<{ traceability: any }>(`/api/traceability/${encodeURIComponent(batchId)}`);
        setData(res.traceability);
      } catch (err: any) {
        setError(err.message || 'Batch traceability record not found.');
      } finally {
        setLoading(false);
      }
    })();
  }, [batchId]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <PublicNavbar />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
            Verifying batch traceability record...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center text-sm text-red-800">{error}</div>
        ) : (
          <>
            <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-green-800">Verified Public Traceability Passport</div>
                  <h1 className="mt-1 text-2xl font-bold font-mono text-slate-900">{data.batchCode}</h1>
                  <div className="mt-1 text-sm text-slate-600">
                    {data.cropName} (<span className="italic">{data.botanicalName}</span>) · {data.farmLocation}
                  </div>
                </div>
                <StatusBadge
                  status={data.complianceAssessment?.overallStatus || 'YELLOW'}
                  label={data.complianceAssessment?.label}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-slate-200 py-4 text-xs">
                <div>
                  <div className="text-slate-500">Producer (Masked)</div>
                  <div className="mt-1 font-semibold text-slate-900">{data.producerMasked}</div>
                </div>
                <div>
                  <div className="text-slate-500">Planting Date</div>
                  <div className="mt-1 font-mono font-semibold text-slate-900">{data.plantingDate}</div>
                </div>
                <div>
                  <div className="text-slate-500">Harvest Date</div>
                  <div className="mt-1 font-mono font-semibold text-slate-900">
                    {data.actualHarvestDate || `Est. ${data.expectedHarvestDate}`}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Target Export Market</div>
                  <div className="mt-1 font-semibold text-slate-900">{data.exportDestination}</div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex items-center gap-2 text-xs text-slate-600">
                <ShieldCheck className="h-4 w-4 text-green-800 shrink-0" />
                <span>{data.privacyNotice}</span>
              </div>
            </div>

            {/* Pesticide Application & PHI History */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-bold text-slate-900 font-display">
                  Pesticide Application &amp; PHI Audit Trail ({data.pesticideHistory?.length || 0})
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {data.pesticideHistory?.length === 0 ? (
                  <div className="p-6 text-sm text-slate-500">No pesticide applications recorded for this lot.</div>
                ) : (
                  data.pesticideHistory.map((p: any) => (
                    <div key={p.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          {p.pesticideName} ({p.activeIngredient})
                        </div>
                        <div className="text-xs text-slate-500">
                          Applied <span className="font-mono">{p.applicationDate}</span> · {p.quantityApplied} ·{' '}
                          {p.applicationMethod} · PHI: <span className="font-mono">{p.phiDays ?? 'N/A'} days</span> ·
                          Earliest Harvest: <span className="font-mono">{p.earliestHarvestDate || 'N/A'}</span>
                        </div>
                      </div>
                      <StatusBadge
                        status={p.phiStatus?.status || 'PHI_UNAVAILABLE'}
                        label={p.phiStatus?.status === 'ELIGIBLE' ? 'PHI Verified' : 'PHI Waiting'}
                      />
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Laboratory Test Results */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-bold text-slate-900 font-display">
                  Accredited Laboratory Residue Results ({data.laboratoryResults?.length || 0})
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {data.laboratoryResults?.length === 0 ? (
                  <div className="p-6 text-sm text-amber-800 bg-amber-50/60">
                    Laboratory testing is pending for this batch. No lab-confirmed MRL clearance has been issued yet.
                  </div>
                ) : (
                  data.laboratoryResults.map((l: any) => (
                    <div key={l.reportCode} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          <span className="font-mono">{l.reportCode}</span> · {l.activeIngredient} ({l.destination})
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          Detected: <strong className="font-mono">{l.detectedResidue} {l.unit}</strong> · Applicable MRL:{' '}
                          <strong className="font-mono">
                            {l.mrlLimitAtTest !== null ? `${l.mrlLimitAtTest} ${l.unit}` : 'Data unavailable'}
                          </strong>{' '}
                          · Tested {l.testedAt}
                        </div>
                      </div>
                      <StatusBadge status={l.status} />
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
