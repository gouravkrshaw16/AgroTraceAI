import React, { useEffect, useMemo, useState } from 'react';
import { FlaskConical, Download, Plus, ShieldCheck } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { StatusBadge } from '../components/StatusBadge';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { downloadLabReportPdf } from '../utils/pdfReport';
import { evaluateMrlResult } from '../lib/compliance';

const BASE_INGREDIENTS = ['Azadirachtin', 'Metalaxyl-M', 'Carbendazim', 'Imidacloprid'];

export function LaboratoryDashboardPage() {
  const { user } = useAuth();
  const [batches, setBatches] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [standards, setStandards] = useState<any[]>([]);
  const [pesticideRefs, setPesticideRefs] = useState<any[]>([]);

  const [batchId, setBatchId] = useState('');
  const [pesticideTested, setPesticideTested] = useState('Neemazal T/S 1% EC');
  const [activeIngredient, setActiveIngredient] = useState('Azadirachtin');
  const [detectedResidue, setDetectedResidue] = useState('0.02');
  const [unit, setUnit] = useState('mg/kg');
  const [destination, setDestination] = useState('European Union');
  const [testedAt, setTestedAt] = useState(new Date().toISOString().slice(0, 10));
  const [reportNotes, setReportNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const canSubmit = user?.role === 'LABORATORY' || user?.role === 'ADMIN';

  const loadData = async () => {
    try {
      const [bRes, rRes, mrlRes, pRes] = await Promise.all([
        apiFetch<{ batches: any[] }>('/api/batches'),
        apiFetch<{ reports: any[] }>('/api/laboratory/reports'),
        apiFetch<{ standards: any[] }>('/api/mrl').catch(() => ({ standards: [] })),
        apiFetch<{ pesticides: any[] }>('/api/pesticides').catch(() => ({ pesticides: [] })),
      ]);
      setBatches(bRes.batches || []);
      setReports(rRes.reports || []);
      setStandards(mrlRes.standards || []);
      setPesticideRefs(pRes.pesticides || []);
      if (bRes.batches?.length && !batchId) {
        const pending = bRes.batches.find((b) => b.labReports?.length === 0) || bRes.batches[0];
        setBatchId(String(pending.id));
        setDestination(pending.exportDestination || 'European Union');
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load laboratory portal.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const ingredientOptions = useMemo(() => {
    const set = new Set<string>(BASE_INGREDIENTS);
    pesticideRefs.forEach((p) => p?.activeIngredient && set.add(p.activeIngredient));
    standards.forEach((s) => s?.activeIngredient && set.add(s.activeIngredient));
    return Array.from(set);
  }, [pesticideRefs, standards]);

  const selectedBatch = useMemo(
    () => batches.find((b) => String(b.id) === batchId) || null,
    [batches, batchId]
  );

  const applicableMrl = useMemo(() => {
    if (!selectedBatch) return null;
    const cropName = selectedBatch.cropName || 'Ginger';
    return (
      standards.find(
        (m) =>
          m.cropName.toLowerCase() === cropName.toLowerCase() &&
          m.activeIngredient.toLowerCase() === activeIngredient.toLowerCase() &&
          m.destination.toLowerCase() === destination.toLowerCase()
      ) || null
    );
  }, [selectedBatch, standards, activeIngredient, destination]);

  const livePreview = useMemo(() => {
    const parsedNum = detectedResidue.trim() === '' ? null : Number(detectedResidue);
    return evaluateMrlResult(
      parsedNum !== null && Number.isFinite(parsedNum) ? parsedNum : null,
      applicableMrl?.mrlLimit ?? null,
      {
        detectedUnit: unit,
        mrlUnit: applicableMrl?.unit || 'mg/kg',
        effectiveDate: applicableMrl?.effectiveDate,
        referenceDate: testedAt,
        regulatoryException: applicableMrl?.regulatoryException,
      }
    );
  }, [detectedResidue, unit, testedAt, applicableMrl]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!batchId || !pesticideTested.trim() || !activeIngredient.trim()) {
      setError('Batch, pesticide tested, and active ingredient are required.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ report: any; evaluation: any }>('/api/laboratory/reports', {
        method: 'POST',
        body: JSON.stringify({
          batchId: Number(batchId),
          pesticideTested: pesticideTested.trim(),
          activeIngredient: activeIngredient.trim(),
          detectedResidue: Number(detectedResidue),
          unit,
          destination,
          testedAt,
          reportNotes: reportNotes.trim() || undefined,
        }),
      });
      setSuccess(
        `Report ${res.report.reportCode} recorded (${res.report.status}). ${res.evaluation?.reason || ''}`
      );
      setReportNotes('');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Unable to submit laboratory report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout title="Laboratory Residue Testing Portal" breadcrumb="Workspace / Laboratory">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-green-800" />
            <h2 className="text-lg font-bold text-slate-900 font-display">Submit Residue Test Report</h2>
          </div>

          {!canSubmit ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              Only authorized Laboratory or Administrator accounts can submit or modify residue reports.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="lab-batch" className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Batch ID
                </label>
                <select
                  id="lab-batch"
                  value={batchId}
                  onChange={(e) => {
                    setBatchId(e.target.value);
                    const b = batches.find((x) => String(x.id) === e.target.value);
                    if (b) setDestination(b.exportDestination);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchCode} — {b.cropName} ({b.district})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="lab-pest" className="block text-xs font-semibold text-slate-700 mb-1">
                    Pesticide Tested
                  </label>
                  <input
                    id="lab-pest"
                    type="text"
                    value={pesticideTested}
                    onChange={(e) => setPesticideTested(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="lab-ing" className="block text-xs font-semibold text-slate-700 mb-1">
                    Active Ingredient
                  </label>
                  <select
                    id="lab-ing"
                    value={activeIngredient}
                    onChange={(e) => setActiveIngredient(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {ingredientOptions.map((ing) => (
                      <option key={ing} value={ing}>
                        {ing}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-12 gap-2.5">
                <div className="col-span-3">
                  <label htmlFor="lab-res" className="block text-xs font-semibold text-slate-700 mb-1">
                    Residue
                  </label>
                  <input
                    id="lab-res"
                    type="number"
                    step="0.001"
                    min="0"
                    value={detectedResidue}
                    onChange={(e) => setDetectedResidue(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="col-span-4">
                  <label htmlFor="lab-unit" className="block text-xs font-semibold text-slate-700 mb-1">
                    Unit
                  </label>
                  <select
                    id="lab-unit"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm bg-white"
                  >
                    <option value="mg/kg">mg/kg</option>
                    <option value="ppm">ppm</option>
                    <option value="ppb">ppb (µg/kg)</option>
                  </select>
                </div>
                <div className="col-span-5">
                  <label htmlFor="lab-date" className="block text-xs font-semibold text-slate-700 mb-1">
                    Test Date
                  </label>
                  <input
                    id="lab-date"
                    type="date"
                    value={testedAt}
                    onChange={(e) => setTestedAt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="lab-dest" className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Market Standard
                </label>
                <select
                  id="lab-dest"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="European Union">European Union</option>
                  <option value="United States">United States</option>
                  <option value="Codex Alimentarius">Codex Alimentarius</option>
                </select>
              </div>

              {selectedBatch && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                      <ShieldCheck className="h-3.5 w-3.5 text-green-800" />
                      <span>
                        Applicable MRL ({selectedBatch.cropName} · {destination})
                      </span>
                    </div>
                    <StatusBadge
                      status={livePreview.status}
                      label={
                        livePreview.status === 'GREEN'
                          ? 'GREEN · Within MRL'
                          : livePreview.status === 'RED'
                          ? 'RED · Exceeds MRL'
                          : 'YELLOW · Pending / Unavailable'
                      }
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                    <div>
                      Limit:{' '}
                      <strong className="font-mono text-slate-900">
                        {applicableMrl?.mrlLimit !== null && applicableMrl?.mrlLimit !== undefined
                          ? `${applicableMrl.mrlLimit} ${applicableMrl.unit}`
                          : 'Data Unavailable'}
                      </strong>
                    </div>
                    <div>
                      Effective: <strong className="font-mono text-slate-800">{applicableMrl?.effectiveDate || '—'}</strong>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Source: {applicableMrl?.regulatorySource || 'No verified dataset entry found'}
                  </div>
                  {applicableMrl?.regulatoryException && (
                    <div className="text-[11px] text-amber-800">
                      Exception / Note: {applicableMrl.regulatoryException}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="lab-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                  LC-MS/MS Method &amp; Analyst Notes
                </label>
                <textarea
                  id="lab-notes"
                  rows={2}
                  value={reportNotes}
                  onChange={(e) => setReportNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="Optional instrument notes..."
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-green-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-900 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                <span>{submitting ? 'Submitting Report...' : 'Submit & Evaluate Against MRL'}</span>
              </button>
            </form>
          )}
        </div>

        {/* Report History */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900 font-display">
              Laboratory Report History ({reports.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-3">Report Code</th>
                  <th className="px-3 py-3">Batch</th>
                  <th className="px-3 py-3">Ingredient</th>
                  <th className="px-3 py-3 text-right">Detected</th>
                  <th className="px-3 py-3 text-right">MRL</th>
                  <th className="px-3 py-3">Result</th>
                  <th className="px-3 py-3">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <td className="px-3 py-3 font-mono text-[11px] font-semibold text-slate-900 whitespace-nowrap">
                      {r.reportCode}
                      <div className="font-normal text-[10px] text-slate-500">{r.testedAt}</div>
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-slate-700">
                      {r.batchCode}
                      <div className="font-sans text-slate-500">{r.cropName}</div>
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-800">
                      {r.activeIngredient}
                      <div className="text-[11px] text-slate-500">{r.destination}</div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap">
                      {r.detectedResidue} {r.unit}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {r.mrlLimitAtTest !== null ? `${r.mrlLimitAtTest} ${r.mrlUnit || 'mg/kg'}` : 'Data Unavailable'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        aria-label={`Download ${r.reportCode} PDF`}
                        onClick={() => downloadLabReportPdf(r)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
