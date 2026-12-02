import React, { useEffect, useState } from 'react';
import { Plus, Trash2, MapPin, Package } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { FarmMap } from '../components/FarmMap';
import { apiFetch } from '../services/api';

export function FarmManagementPage() {
  const [farms, setFarms] = useState<any[]>([]);
  const [crops, setCrops] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Farm Form
  const [name, setName] = useState('');
  const [district, setDistrict] = useState('Kandhamal');
  const [block, setBlock] = useState('');
  const [village, setVillage] = useState('');
  const [totalAreaAcres, setTotalAreaAcres] = useState('2.5');
  const [organicStatus, setOrganicStatus] = useState('GAP Compliant');
  const [initialCropId, setInitialCropId] = useState('');

  // Batch Form
  const [batchFarmId, setBatchFarmId] = useState('');
  const [batchCropId, setBatchCropId] = useState('');
  const [plantingDate, setPlantingDate] = useState('2026-06-01');
  const [expectedHarvestDate, setExpectedHarvestDate] = useState('2026-12-20');
  const [quantityKg, setQuantityKg] = useState('1200');
  const [exportDestination, setExportDestination] = useState('European Union');

  const loadData = async () => {
    setLoading(true);
    try {
      const [fRes, cRes, bRes] = await Promise.all([
        apiFetch<{ farms: any[] }>('/api/farms'),
        apiFetch<{ crops: any[] }>('/api/crops'),
        apiFetch<{ batches: any[] }>('/api/batches'),
      ]);
      setFarms(fRes.farms || []);
      setCrops(cRes.crops || []);
      setBatches(bRes.batches || []);
      if (cRes.crops?.length) {
        setInitialCropId((prev) => prev || String(cRes.crops[0].id));
        setBatchCropId((prev) => prev || String(cRes.crops[0].id));
      }
      if (fRes.farms?.length) {
        setBatchFarmId((prev) => prev || String(fRes.farms[0].id));
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load farm registry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddFarm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!name.trim() || !block.trim() || !village.trim()) {
      setError('Farm name, block, and village are required.');
      return;
    }
    try {
      await apiFetch('/api/farms', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          district,
          block: block.trim(),
          village: village.trim(),
          totalAreaAcres: Number(totalAreaAcres),
          organicStatus,
          initialCropId: initialCropId ? Number(initialCropId) : undefined,
        }),
      });
      setName('');
      setBlock('');
      setVillage('');
      setSuccess('Farm registered and mapped in Odisha registry.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Unable to register farm.');
    }
  };

  const handleDeleteFarm = async (id: number) => {
    setError('');
    try {
      await apiFetch(`/api/farms/${id}`, { method: 'DELETE' });
      setSuccess('Farm removed from registry.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Unable to delete farm.');
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!batchFarmId || !batchCropId) {
      setError('Select a farm and crop to create a harvest batch.');
      return;
    }
    try {
      const res = await apiFetch<{ batch: any }>('/api/batches', {
        method: 'POST',
        body: JSON.stringify({
          farmId: Number(batchFarmId),
          cropId: Number(batchCropId),
          plantingDate,
          expectedHarvestDate,
          quantityKg: Number(quantityKg),
          exportDestination,
        }),
      });
      setSuccess(`Created traceable batch ${res.batch?.batchCode || ''}.`);
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Unable to create agricultural batch.');
    }
  };

  return (
    <DashboardLayout title="Farm & Batch Management" breadcrumb="Workspace / Farms & Plots">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Register Farm Form */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-green-800" />
            <h2 className="text-lg font-bold text-slate-900 font-display">Register New Farm</h2>
          </div>

          <form onSubmit={handleAddFarm} className="space-y-3.5">
            <div>
              <label htmlFor="farm-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Farm Name
              </label>
              <input
                id="farm-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="e.g. Baliguda Ridge Spice Plot"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="farm-district" className="block text-xs font-semibold text-slate-700 mb-1">
                  District
                </label>
                <select
                  id="farm-district"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="Kandhamal">Kandhamal</option>
                  <option value="Koraput">Koraput</option>
                </select>
              </div>
              <div>
                <label htmlFor="farm-area" className="block text-xs font-semibold text-slate-700 mb-1">
                  Area (Acres)
                </label>
                <input
                  id="farm-area"
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={totalAreaAcres}
                  onChange={(e) => setTotalAreaAcres(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="farm-block" className="block text-xs font-semibold text-slate-700 mb-1">
                  Block
                </label>
                <input
                  id="farm-block"
                  type="text"
                  value={block}
                  onChange={(e) => setBlock(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="e.g. Daringbadi"
                />
              </div>
              <div>
                <label htmlFor="farm-village" className="block text-xs font-semibold text-slate-700 mb-1">
                  Village
                </label>
                <input
                  id="farm-village"
                  type="text"
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="e.g. Sirkabaju"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="farm-crop" className="block text-xs font-semibold text-slate-700 mb-1">
                  Primary Crop
                </label>
                <select
                  id="farm-crop"
                  value={initialCropId}
                  onChange={(e) => setInitialCropId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {crops.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="farm-status" className="block text-xs font-semibold text-slate-700 mb-1">
                  Certification
                </label>
                <select
                  id="farm-status"
                  value={organicStatus}
                  onChange={(e) => setOrganicStatus(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="NPOP Organic">NPOP Organic</option>
                  <option value="GAP Compliant">GAP Compliant</option>
                  <option value="Conventional">Conventional</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-green-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-900"
            >
              <Plus className="h-4 w-4" />
              <span>Register Farm</span>
            </button>
          </form>
        </div>

        {/* Map & Farm List */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900 font-display">Geographic Plot Footprint</h2>
            <FarmMap farms={farms} />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900 font-display">Registered Farms ({farms.length})</h2>
            </div>
            <div className="divide-y divide-slate-100">
              {loading ? (
                <div className="p-6 text-sm text-slate-500">Loading farms...</div>
              ) : farms.length === 0 ? (
                <div className="p-6 text-sm text-slate-500">No farms registered yet.</div>
              ) : (
                farms.map((f) => (
                  <div key={f.id} className="px-5 py-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-bold text-slate-900">{f.name}</div>
                      <div className="text-xs text-slate-500">
                        {f.village}, {f.block}, {f.district}, Odisha ·{' '}
                        <span className="font-mono tabular-nums">{f.totalAreaAcres} acres</span> · {f.organicStatus}
                      </div>
                      {f.plots?.length > 0 && (
                        <div className="mt-1 text-xs text-green-800">
                          Plots: {f.plots.map((p: any) => `${p.plotCode} (${p.cropName})`).join(', ')}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete ${f.name}`}
                      onClick={() => handleDeleteFarm(f.id)}
                      className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Create Traceable Agricultural Batch */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Package className="h-5 w-5 text-green-800" />
          <h2 className="text-lg font-bold text-slate-900 font-display">Register Harvest Batch for Traceability</h2>
        </div>

        <form onSubmit={handleCreateBatch} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
          <div>
            <label htmlFor="b-farm" className="block text-xs font-semibold text-slate-700 mb-1">
              Farm
            </label>
            <select
              id="b-farm"
              value={batchFarmId}
              onChange={(e) => setBatchFarmId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="b-crop" className="block text-xs font-semibold text-slate-700 mb-1">
              Crop
            </label>
            <select
              id="b-crop"
              value={batchCropId}
              onChange={(e) => setBatchCropId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {crops.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="b-plant" className="block text-xs font-semibold text-slate-700 mb-1">
              Planting Date
            </label>
            <input
              id="b-plant"
              type="date"
              value={plantingDate}
              onChange={(e) => setPlantingDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>

          <div>
            <label htmlFor="b-harv" className="block text-xs font-semibold text-slate-700 mb-1">
              Expected Harvest
            </label>
            <input
              id="b-harv"
              type="date"
              value={expectedHarvestDate}
              onChange={(e) => setExpectedHarvestDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>

          <div>
            <label htmlFor="b-qty" className="block text-xs font-semibold text-slate-700 mb-1">
              Est. Volume (kg)
            </label>
            <input
              id="b-qty"
              type="number"
              min="1"
              value={quantityKg}
              onChange={(e) => setQuantityKg(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="b-dest" className="block text-xs font-semibold text-slate-700 mb-1">
              Export Market
            </label>
            <select
              id="b-dest"
              value={exportDestination}
              onChange={(e) => setExportDestination(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="European Union">European Union</option>
              <option value="United States">United States</option>
              <option value="Codex Alimentarius">Codex Alimentarius</option>
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-6 flex justify-between items-center pt-1">
            <span className="text-xs text-slate-500">
              Active registered batches: <strong className="font-mono text-slate-800">{batches.length}</strong>
            </span>
            <button
              type="submit"
              className="rounded-lg bg-green-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-900"
            >
              Create Traceable Batch
            </button>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}
