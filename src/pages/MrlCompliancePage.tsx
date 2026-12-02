import React, { useEffect, useMemo, useState } from 'react';
import { ShieldCheck, Search, Plus, History, Pencil, X } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { PublicNavbar } from '../components/PublicNavbar';
import { PublicFooter } from '../components/PublicFooter';
import { StatusBadge } from '../components/StatusBadge';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';

const BASE_CROPS = ['Ginger', 'Turmeric', 'Vegetables'];
const BASE_INGREDIENTS = ['Azadirachtin', 'Metalaxyl-M', 'Carbendazim', 'Imidacloprid'];
const DESTINATIONS = ['European Union', 'United States', 'Codex Alimentarius'];

export function MrlCompliancePage() {
  const { user } = useAuth();
  const [standards, setStandards] = useState<any[]>([]);
  const [auditHistory, setAuditHistory] = useState<any[]>([]);
  const [cropRefs, setCropRefs] = useState<any[]>([]);
  const [pesticideRefs, setPesticideRefs] = useState<any[]>([]);

  const [cropName, setCropName] = useState('Ginger');
  const [activeIngredient, setActiveIngredient] = useState('Azadirachtin');
  const [destination, setDestination] = useState('European Union');
  const [labResidueValue, setLabResidueValue] = useState('');
  const [unit, setUnit] = useState('mg/kg');
  const [testDate, setTestDate] = useState(new Date().toISOString().slice(0, 10));
  const [checkResult, setCheckResult] = useState<any>(null);
  const [error, setError] = useState('');

  // Admin MRL Add / Edit Form
  const [editingId, setEditingId] = useState<number | null>(null);
  const [adminCrop, setAdminCrop] = useState('Ginger');
  const [adminIngredient, setAdminIngredient] = useState('');
  const [adminDest, setAdminDest] = useState('European Union');
  const [adminLimit, setAdminLimit] = useState('');
  const [adminUnit, setAdminUnit] = useState('mg/kg');
  const [adminEffectiveDate, setAdminEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [adminSource, setAdminSource] = useState('EU Reg (EC) No 396/2005');
  const [adminException, setAdminException] = useState('');
  const [adminMsg, setAdminMsg] = useState('');

  const loadStandards = async () => {
    try {
      const [mrlRes, cRes, pRes] = await Promise.all([
        apiFetch<{ standards: any[]; auditHistory?: any[] }>('/api/mrl'),
        apiFetch<{ crops: any[] }>('/api/crops').catch(() => ({ crops: [] })),
        apiFetch<{ pesticides: any[] }>('/api/pesticides').catch(() => ({ pesticides: [] })),
      ]);
      setStandards(mrlRes.standards || []);
      setAuditHistory(mrlRes.auditHistory || []);
      setCropRefs(cRes.crops || []);
      setPesticideRefs(pRes.pesticides || []);
    } catch (err: any) {
      setError(err.message || 'Unable to load MRL dataset.');
    }
  };

  useEffect(() => {
    loadStandards();
  }, []);

  const cropOptions = useMemo(() => {
    const set = new Set<string>(BASE_CROPS);
    cropRefs.forEach((c) => c?.name && set.add(c.name));
    standards.forEach((s) => s?.cropName && set.add(s.cropName));
    return Array.from(set);
  }, [cropRefs, standards]);

  const ingredientOptions = useMemo(() => {
    const set = new Set<string>(BASE_INGREDIENTS);
    pesticideRefs.forEach((p) => p?.activeIngredient && set.add(p.activeIngredient));
    standards.forEach((s) => s?.activeIngredient && set.add(s.activeIngredient));
    return Array.from(set);
  }, [pesticideRefs, standards]);

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch('/api/mrl/check', {
        method: 'POST',
        body: JSON.stringify({
          cropName,
          activeIngredient,
          destination,
          labResidueValue: labResidueValue.trim() === '' ? null : Number(labResidueValue),
          unit,
          testDate,
        }),
      });
      setCheckResult(res);
    } catch (err: any) {
      setError(err.message || 'MRL evaluation failed.');
    }
  };

  const resetAdminForm = () => {
    setEditingId(null);
    setAdminCrop('Ginger');
    setAdminIngredient('');
    setAdminDest('European Union');
    setAdminLimit('');
    setAdminUnit('mg/kg');
    setAdminEffectiveDate(new Date().toISOString().slice(0, 10));
    setAdminSource('EU Reg (EC) No 396/2005');
    setAdminException('');
  };

  const startEditStandard = (st: any) => {
    setEditingId(st.id);
    setAdminCrop(st.cropName);
    setAdminIngredient(st.activeIngredient);
    setAdminDest(st.destination);
    setAdminLimit(st.mrlLimit !== null && st.mrlLimit !== undefined ? String(st.mrlLimit) : '');
    setAdminUnit(st.unit || 'mg/kg');
    setAdminEffectiveDate(st.effectiveDate || new Date().toISOString().slice(0, 10));
    setAdminSource(st.regulatorySource || '');
    setAdminException(st.regulatoryException || '');
    setAdminMsg('');
    setError('');
  };

  const handleAdminSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setAdminMsg('');
    try {
      if (editingId) {
        await apiFetch(`/api/mrl/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify({
            mrlLimit: adminLimit.trim() === '' ? null : Number(adminLimit),
            unit: adminUnit,
            effectiveDate: adminEffectiveDate,
            regulatorySource: adminSource,
            regulatoryException: adminException.trim() || null,
          }),
        });
        setAdminMsg('Regulatory MRL entry updated and logged to audit history.');
      } else {
        await apiFetch('/api/mrl', {
          method: 'POST',
          body: JSON.stringify({
            cropName: adminCrop,
            activeIngredient: adminIngredient,
            destination: adminDest,
            mrlLimit: adminLimit.trim() === '' ? null : Number(adminLimit),
            unit: adminUnit,
            effectiveDate: adminEffectiveDate,
            regulatorySource: adminSource,
            regulatoryException: adminException.trim() || null,
          }),
        });
        setAdminMsg('Regulatory MRL entry saved to PostgreSQL dataset and logged to audit history.');
      }
      resetAdminForm();
      await loadStandards();
    } catch (err: any) {
      setError(err.message || 'Unable to save MRL entry.');
    }
  };

  const content = (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-700">
        <strong>Regulatory Verification Rule:</strong> Pesticide application logs show field spray history only.
        GREEN MRL status is granted strictly when an accredited laboratory residue measurement is entered, unit-verified
        (mg/kg, ppm, ppb), and within the active destination MRL. Unavailable limits display as{' '}
        <strong>Data Unavailable</strong>.
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-green-800" />
            <h2 className="text-lg font-bold text-slate-900 font-display">International MRL Lookup</h2>
          </div>

          <form onSubmit={handleCheck} className="space-y-4">
            <div>
              <label htmlFor="mrl-crop" className="block text-xs font-semibold text-slate-700 mb-1">
                Crop
              </label>
              <select
                id="mrl-crop"
                value={cropName}
                onChange={(e) => setCropName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white"
              >
                {cropOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mrl-ing" className="block text-xs font-semibold text-slate-700 mb-1">
                Pesticide Active Ingredient
              </label>
              <select
                id="mrl-ing"
                value={activeIngredient}
                onChange={(e) => setActiveIngredient(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white"
              >
                {ingredientOptions.map((ing) => (
                  <option key={ing} value={ing}>
                    {ing}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mrl-dest" className="block text-xs font-semibold text-slate-700 mb-1">
                Export Destination
              </label>
              <select
                id="mrl-dest"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white"
              >
                {DESTINATIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-7">
                <label htmlFor="mrl-lab" className="block text-xs font-semibold text-slate-700 mb-1">
                  Lab-Confirmed Residue (Optional)
                </label>
                <input
                  id="mrl-lab"
                  type="number"
                  step="0.001"
                  min="0"
                  value={labResidueValue}
                  onChange={(e) => setLabResidueValue(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                  placeholder="Blank if pending"
                />
              </div>
              <div className="col-span-5">
                <label htmlFor="mrl-unit" className="block text-xs font-semibold text-slate-700 mb-1">
                  Unit
                </label>
                <select
                  id="mrl-unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="mg/kg">mg/kg</option>
                  <option value="ppm">ppm</option>
                  <option value="ppb">ppb (µg/kg)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="mrl-test-date" className="block text-xs font-semibold text-slate-700 mb-1">
                Verification / Lab Test Date
              </label>
              <input
                id="mrl-test-date"
                type="date"
                value={testDate}
                onChange={(e) => setTestDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-green-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-900"
            >
              <Search className="h-4 w-4" />
              <span>Check Applicable MRL</span>
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-center">
          {!checkResult ? (
            <div className="py-10 text-center space-y-2">
              <ShieldCheck className="h-8 w-8 text-slate-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-700">Run an MRL Compliance Check</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Compare crop, active ingredient, and destination standards across European Union, United States, and
                Codex Alimentarius datasets.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500">
                    {checkResult.cropName} · {checkResult.destination}
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 font-display">{checkResult.activeIngredient}</h3>
                </div>
                <StatusBadge
                  status={checkResult.assessment.status}
                  label={
                    checkResult.assessment.status === 'GREEN'
                      ? 'GREEN · Within MRL'
                      : checkResult.assessment.status === 'RED'
                      ? 'RED · Exceeds MRL'
                      : 'YELLOW · Pending / Unavailable'
                  }
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-slate-200 py-4">
                <div>
                  <div className="text-xs text-slate-500">Applicable MRL</div>
                  <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
                    {checkResult.displayLimit}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Laboratory Result</div>
                  <div className="mt-1 text-sm font-semibold font-mono tabular-nums text-slate-900">
                    {checkResult.enteredResidue !== null && checkResult.enteredResidue !== undefined
                      ? `${checkResult.enteredResidue} ${checkResult.enteredUnit || checkResult.unit}`
                      : 'Pending verification'}
                  </div>
                  {checkResult.assessment?.normalizedDetected !== null &&
                    checkResult.assessment?.normalizedDetected !== undefined &&
                    checkResult.enteredUnit !== checkResult.unit && (
                      <div className="text-[11px] font-mono text-slate-500">
                        = {checkResult.assessment.normalizedDetected} {checkResult.assessment.normalizedUnit}
                      </div>
                    )}
                </div>
                <div>
                  <div className="text-xs text-slate-500">Effective Date</div>
                  <div className="mt-1 text-sm font-mono text-slate-800">{checkResult.effectiveDate || 'N/A'}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Dataset Updated</div>
                  <div className="mt-1 text-sm font-mono text-slate-800">{checkResult.lastUpdated || 'N/A'}</div>
                </div>
              </div>

              <div className="text-sm text-slate-700">{checkResult.assessment.reason}</div>

              {(checkResult.regulatoryException || checkResult.assessment?.exceptionNotice) && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
                  <strong>Regulatory Exception / Scope:</strong>{' '}
                  {checkResult.regulatoryException || checkResult.assessment?.exceptionNotice}
                </div>
              )}

              <div className="text-xs text-slate-500 space-y-1">
                <div>
                  <strong>Regulatory Source:</strong> {checkResult.regulatorySource}
                </div>
                {checkResult.notes && (
                  <div>
                    <strong>Notes:</strong> {checkResult.notes}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Admin Regulatory Dataset Editor */}
      {user?.role === 'ADMIN' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              {editingId ? (
                <Pencil className="h-5 w-5 text-green-800" />
              ) : (
                <Plus className="h-5 w-5 text-green-800" />
              )}
              <h2 className="text-base font-bold text-slate-900 font-display">
                {editingId
                  ? `Administrator: Update MRL Standard #${editingId}`
                  : 'Administrator: Add Verified MRL Standard'}
              </h2>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetAdminForm}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" />
                <span>Cancel Edit</span>
              </button>
            )}
          </div>
          {adminMsg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800">
              {adminMsg}
            </div>
          )}
          <form onSubmit={handleAdminSave} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div>
              <label htmlFor="adm-crop" className="block text-xs font-semibold text-slate-700 mb-1">
                Crop
              </label>
              <select
                id="adm-crop"
                value={adminCrop}
                onChange={(e) => setAdminCrop(e.target.value)}
                disabled={Boolean(editingId)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100"
              >
                {cropOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="adm-ing" className="block text-xs font-semibold text-slate-700 mb-1">
                Active Ingredient
              </label>
              <input
                id="adm-ing"
                type="text"
                value={adminIngredient}
                onChange={(e) => setAdminIngredient(e.target.value)}
                disabled={Boolean(editingId)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                placeholder="e.g. Azoxystrobin"
                required
              />
            </div>
            <div>
              <label htmlFor="adm-dest" className="block text-xs font-semibold text-slate-700 mb-1">
                Destination
              </label>
              <select
                id="adm-dest"
                value={adminDest}
                onChange={(e) => setAdminDest(e.target.value)}
                disabled={Boolean(editingId)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100"
              >
                {DESTINATIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="adm-limit" className="block text-xs font-semibold text-slate-700 mb-1">
                MRL Limit
              </label>
              <input
                id="adm-limit"
                type="number"
                step="0.001"
                min="0"
                value={adminLimit}
                onChange={(e) => setAdminLimit(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                placeholder="Blank = unavailable"
              />
            </div>
            <div>
              <label htmlFor="adm-unit" className="block text-xs font-semibold text-slate-700 mb-1">
                Unit
              </label>
              <select
                id="adm-unit"
                value={adminUnit}
                onChange={(e) => setAdminUnit(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="mg/kg">mg/kg</option>
                <option value="ppm">ppm</option>
                <option value="ppb">ppb</option>
              </select>
            </div>
            <div>
              <label htmlFor="adm-eff" className="block text-xs font-semibold text-slate-700 mb-1">
                Effective Date
              </label>
              <input
                id="adm-eff"
                type="date"
                value={adminEffectiveDate}
                onChange={(e) => setAdminEffectiveDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                required
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label htmlFor="adm-src" className="block text-xs font-semibold text-slate-700 mb-1">
                Regulatory Source Citation
              </label>
              <input
                id="adm-src"
                type="text"
                value={adminSource}
                onChange={(e) => setAdminSource(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label htmlFor="adm-exc" className="block text-xs font-semibold text-slate-700 mb-1">
                Regulatory Exception / Scope Note (Optional)
              </label>
              <input
                id="adm-exc"
                type="text"
                value={adminException}
                onChange={(e) => setAdminException(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="e.g. Default LOD 0.01 mg/kg applies to dried rhizomes"
              />
            </div>
            <div className="lg:col-span-6 flex justify-end">
              <button
                type="submit"
                className="rounded-lg bg-green-800 px-4 py-2 text-xs font-semibold text-white hover:bg-green-900"
              >
                {editingId ? 'Update MRL Entry' : 'Save MRL Entry'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full Dataset Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900 font-display">
            Verified International MRL Reference Dataset ({standards.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Crop</th>
                <th className="px-4 py-3">Active Ingredient</th>
                <th className="px-4 py-3">Destination</th>
                <th className="px-4 py-3 text-right">MRL Limit</th>
                <th className="px-4 py-3">Effective</th>
                <th className="px-4 py-3">Regulatory Source</th>
                <th className="px-4 py-3">Updated</th>
                {user?.role === 'ADMIN' && <th className="px-4 py-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {standards.map((st) => (
                <tr key={st.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-medium text-slate-900">{st.cropName}</td>
                  <td className="px-4 py-3 text-slate-700">{st.activeIngredient}</td>
                  <td className="px-4 py-3 text-slate-700">{st.destination}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {st.mrlLimit !== null ? `${st.mrlLimit} ${st.unit}` : 'Data Unavailable'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{st.effectiveDate || '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>{st.regulatorySource}</div>
                    {st.regulatoryException && (
                      <div className="text-[11px] text-amber-800 mt-0.5">{st.regulatoryException}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{st.lastUpdated}</td>
                  {user?.role === 'ADMIN' && (
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => startEditStandard(st)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dataset Audit History */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <History className="h-4 w-4 text-green-800" />
          <h2 className="text-base font-bold text-slate-900 font-display">
            Regulatory Dataset Audit History ({auditHistory.length})
          </h2>
        </div>
        {auditHistory.length === 0 ? (
          <div className="px-5 py-6 text-xs text-slate-500">No regulatory update logs recorded yet.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {auditHistory.map((log) => (
              <div key={log.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                      {log.action}
                    </span>
                    <span className="font-mono text-slate-500">MRL #{log.entityId}</span>
                  </div>
                  <div className="text-slate-700">{log.details}</div>
                </div>
                <div className="font-mono text-[11px] text-slate-500 shrink-0">
                  {log.createdAt ? new Date(log.createdAt).toISOString().slice(0, 10) : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  if (user) {
    return (
      <DashboardLayout title="International MRL Compliance Engine" breadcrumb="Workspace / MRL Checker">
        {content}
      </DashboardLayout>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <PublicNavbar />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <div>
          <div className="text-xs font-semibold text-green-800">Regulatory Compliance</div>
          <h1 className="text-3xl font-bold text-slate-900 font-display">International MRL Compliance Engine</h1>
        </div>
        {content}
      </main>
      <PublicFooter />
    </div>
  );
}
