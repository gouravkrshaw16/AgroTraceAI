import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, Loader2, Sprout } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { StatusBadge } from '../components/StatusBadge';
import { apiFetch } from '../services/api';

export function SmartSprayLoggerPage() {
  const [batches, setBatches] = useState<any[]>([]);
  const [pesticides, setPesticides] = useState<any[]>([]);
  const [sprays, setSprays] = useState<any[]>([]);

  const [batchId, setBatchId] = useState('');
  const [selectedPesticideId, setSelectedPesticideId] = useState('');
  const [pesticideName, setPesticideName] = useState('');
  const [activeIngredient, setActiveIngredient] = useState('');
  const [applicationDate, setApplicationDate] = useState(new Date().toISOString().slice(0, 10));
  const [quantityApplied, setQuantityApplied] = useState('350');
  const [unit, setUnit] = useState('ml/acre');
  const [applicationMethod, setApplicationMethod] = useState('Foliar Mist Spray');
  const [notes, setNotes] = useState('');

  // OCR Label Scanning State
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState<any>(null);
  const [ocrConfirmed, setOcrConfirmed] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadAll = async () => {
    try {
      const [bRes, pRes, sRes] = await Promise.all([
        apiFetch<{ batches: any[] }>('/api/batches'),
        apiFetch<{ pesticides: any[] }>('/api/pesticides'),
        apiFetch<{ sprays: any[] }>('/api/sprays'),
      ]);
      setBatches(bRes.batches || []);
      setPesticides(pRes.pesticides || []);
      setSprays(sRes.sprays || []);
      if (bRes.batches?.length && !batchId) {
        setBatchId(String(bRes.batches[0].id));
      }
      if (pRes.pesticides?.length && !selectedPesticideId) {
        const first = pRes.pesticides[0];
        setSelectedPesticideId(String(first.id));
        setPesticideName(first.brandName);
        setActiveIngredient(first.activeIngredient);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load spray data.');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSelectPesticide = (id: string) => {
    setSelectedPesticideId(id);
    const found = pesticides.find((p) => String(p.id) === id);
    if (found) {
      setPesticideName(found.brandName);
      setActiveIngredient(found.activeIngredient);
    }
  };

  const handleLabelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setOcrResult(null);
    setOcrConfirmed(false);
    setOcrLoading(true);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = String(reader.result);
        setPreviewUrl(dataUrl);
        const res = await apiFetch<{ extracted: any; matchedPesticide: any; verifiedLabels: any[] }>(
          '/api/ai/scan-label',
          {
            method: 'POST',
            body: JSON.stringify({
              imageBase64: dataUrl,
              mimeType: file.type || 'image/jpeg',
            }),
          }
        );
        setOcrResult(res);
      } catch (err: any) {
        setError(err.message || 'OCR label scanning failed.');
      } finally {
        setOcrLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmOcr = () => {
    if (!ocrResult?.extracted) return;
    setPesticideName(ocrResult.extracted.productName || pesticideName);
    setActiveIngredient(ocrResult.extracted.activeIngredient || activeIngredient);
    if (ocrResult.matchedPesticide) {
      setSelectedPesticideId(String(ocrResult.matchedPesticide.id));
    }
    setNotes(
      `OCR Label Verified (${ocrResult.extracted.manufacturer || 'Unknown Mfr'}): ${
        ocrResult.extracted.labelInstructions || ''
      }`
    );
    setOcrConfirmed(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!batchId || !pesticideName.trim() || !activeIngredient.trim()) {
      setError('Batch, pesticide name, and active ingredient are required.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ spray: any }>('/api/sprays', {
        method: 'POST',
        body: JSON.stringify({
          batchId: Number(batchId),
          pesticideId: selectedPesticideId ? Number(selectedPesticideId) : undefined,
          pesticideName: pesticideName.trim(),
          activeIngredient: activeIngredient.trim(),
          applicationDate,
          quantityApplied: Number(quantityApplied),
          unit,
          applicationMethod,
          ocrExtractedJson: ocrResult?.extracted || null,
          ocrVerified: ocrConfirmed,
          notes,
        }),
      });
      setSuccess(
        `Spray logged for ${res.spray?.batchCode}. Earliest eligible harvest date: ${
          res.spray?.earliestHarvestDate || 'PHI label unavailable'
        }.`
      );
      setOcrResult(null);
      setOcrConfirmed(false);
      setPreviewUrl(null);
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Unable to save spray record.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout title="Smart Spray Logger" breadcrumb="Workspace / Pesticide Applications">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* OCR Bottle Scanner Card */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-green-800" />
            <h2 className="text-lg font-bold text-slate-900 font-display">Pesticide Bottle Label OCR</h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Upload a clear photo of the pesticide bottle label. Gemini Vision extracts product name, active ingredient,
            manufacturer, and label instructions for your confirmation before saving.
          </p>

          <label
            htmlFor="label-upload"
            className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center cursor-pointer hover:border-green-700 hover:bg-emerald-50/30 transition-colors"
          >
            <Camera className="h-7 w-7 text-green-800 mb-2" />
            <span className="text-sm font-semibold text-slate-800">Upload Bottle Label Photo</span>
            <span className="text-xs text-slate-500 mt-1">JPG or PNG label image</span>
            <input
              id="label-upload"
              type="file"
              accept="image/*"
              onChange={handleLabelUpload}
              className="sr-only"
            />
          </label>

          {previewUrl && (
            <img
              src={previewUrl}
              alt="Uploaded pesticide label preview"
              referrerPolicy="no-referrer"
              className="h-40 w-full rounded-lg border border-slate-200 object-contain bg-slate-50"
            />
          )}

          {ocrLoading && (
            <div className="flex items-center gap-2 text-sm text-slate-600 py-2">
              <Loader2 className="h-4 w-4 animate-spin text-green-800" />
              <span>Scanning pesticide bottle label...</span>
            </div>
          )}

          {ocrResult?.extracted && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2.5">
              <div className="text-xs font-bold text-slate-900">Review Extracted Label Data</div>
              <div className="text-xs text-slate-700 space-y-1">
                <div>
                  <strong>Product:</strong> {ocrResult.extracted.productName}
                </div>
                <div>
                  <strong>Active Ingredient:</strong> {ocrResult.extracted.activeIngredient}
                </div>
                <div>
                  <strong>Manufacturer:</strong> {ocrResult.extracted.manufacturer}
                </div>
                <div>
                  <strong>Instructions:</strong> {ocrResult.extracted.labelInstructions}
                </div>
              </div>
              <button
                type="button"
                onClick={handleConfirmOcr}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-green-800 px-3 py-2 text-xs font-semibold text-white hover:bg-green-900"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{ocrConfirmed ? 'Confirmed in Form' : 'Confirm & Populate Spray Form'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Spray Logger Form */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Sprout className="h-5 w-5 text-green-800" />
            <h2 className="text-lg font-bold text-slate-900 font-display">Record Pesticide Application</h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sp-batch" className="block text-xs font-semibold text-slate-700 mb-1">
                  Agricultural Batch
                </label>
                <select
                  id="sp-batch"
                  value={batchId}
                  onChange={(e) => setBatchId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchCode} — {b.cropName} ({b.district})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="sp-reg" className="block text-xs font-semibold text-slate-700 mb-1">
                  Verified Pesticide Registry
                </label>
                <select
                  id="sp-reg"
                  value={selectedPesticideId}
                  onChange={(e) => handleSelectPesticide(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white"
                >
                  {pesticides.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.brandName} ({p.activeIngredient})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sp-pname" className="block text-xs font-semibold text-slate-700 mb-1">
                  Pesticide Product Name
                </label>
                <input
                  id="sp-pname"
                  type="text"
                  value={pesticideName}
                  onChange={(e) => setPesticideName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="sp-ing" className="block text-xs font-semibold text-slate-700 mb-1">
                  Active Ingredient
                </label>
                <input
                  id="sp-ing"
                  type="text"
                  value={activeIngredient}
                  onChange={(e) => setActiveIngredient(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="sp-date" className="block text-xs font-semibold text-slate-700 mb-1">
                  Application Date
                </label>
                <input
                  id="sp-date"
                  type="date"
                  value={applicationDate}
                  onChange={(e) => setApplicationDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="sp-qty" className="block text-xs font-semibold text-slate-700 mb-1">
                  Quantity Applied
                </label>
                <div className="flex gap-2">
                  <input
                    id="sp-qty"
                    type="number"
                    min="1"
                    step="0.1"
                    value={quantityApplied}
                    onChange={(e) => setQuantityApplied(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                  />
                  <select
                    aria-label="Unit"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2 py-2 text-xs bg-white"
                  >
                    <option value="ml/acre">ml/acre</option>
                    <option value="g/acre">g/acre</option>
                    <option value="L/ha">L/ha</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="sp-method" className="block text-xs font-semibold text-slate-700 mb-1">
                  Application Method
                </label>
                <select
                  id="sp-method"
                  value={applicationMethod}
                  onChange={(e) => setApplicationMethod(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="Foliar Mist Spray">Foliar Mist Spray</option>
                  <option value="Knapsack Sprayer">Knapsack Sprayer</option>
                  <option value="Root Zone Drench">Root Zone Drench</option>
                  <option value="Drip Fertigation">Drip Fertigation</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="sp-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                Field Notes / Label Verification
              </label>
              <input
                id="sp-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Optional weather or pest observation notes"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-green-800 px-6 py-2.5 text-sm font-semibold text-white hover:bg-green-900 disabled:opacity-60"
            >
              {submitting ? 'Saving Spray Record...' : 'Save Pesticide Application'}
            </button>
          </form>
        </div>
      </div>

      {/* Spray History Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900 font-display">Recorded Spray Applications ({sprays.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Batch ID</th>
                <th className="px-4 py-3">Crop</th>
                <th className="px-4 py-3">Pesticide &amp; Ingredient</th>
                <th className="px-4 py-3">Applied Date</th>
                <th className="px-4 py-3 text-right">Dosage</th>
                <th className="px-4 py-3 text-right">Verified PHI</th>
                <th className="px-4 py-3">Earliest Harvest</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sprays.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">{s.batchCode}</td>
                  <td className="px-4 py-3 text-slate-700">{s.cropName}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{s.pesticideName}</div>
                    <div className="text-xs text-slate-500">{s.activeIngredient}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{s.applicationDate}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                    {s.quantityApplied} {s.unit}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                    {s.phiDaysApplied !== null ? `${s.phiDaysApplied} days` : 'Unavailable'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-800">
                    {s.earliestHarvestDate || 'Data unavailable'}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      status={s.phiStatus?.status || 'PHI_UNAVAILABLE'}
                      label={
                        s.phiStatus?.status === 'WAITING'
                          ? `${s.phiStatus.remainingDays}d left`
                          : s.phiStatus?.status === 'ELIGIBLE'
                          ? 'Eligible'
                          : 'PHI Unavailable'
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
