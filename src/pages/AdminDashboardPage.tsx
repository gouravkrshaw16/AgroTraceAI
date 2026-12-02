import React, { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { Users, ShieldAlert, Plus } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { apiFetch } from '../services/api';

export function AdminDashboardPage() {
  const [analytics, setAnalytics] = useState<any>(null);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Quick Crop & Pesticide Reference Creation
  const [cropName, setCropName] = useState('');
  const [botanicalName, setBotanicalName] = useState('');
  const [harvestDays, setHarvestDays] = useState('120');

  const [brandName, setBrandName] = useState('');
  const [activeIngredient, setActiveIngredient] = useState('');
  const [manufacturer, setManufacturer] = useState('');

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [aRes, uRes] = await Promise.all([
        apiFetch('/api/admin/analytics'),
        apiFetch<{ users: any[] }>('/api/admin/users'),
      ]);
      setAnalytics(aRes);
      setUsersList(uRes.users || []);
    } catch (err: any) {
      setError(err.message || 'Unable to load admin console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const toggleUserActive = async (u: any) => {
    setError('');
    try {
      await apiFetch(`/api/admin/users/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      setSuccess(`Updated account status for ${u.email}.`);
      await loadAdminData();
    } catch (err: any) {
      setError(err.message || 'Unable to update user.');
    }
  };

  const handleAddCrop = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiFetch('/api/admin/crops', {
        method: 'POST',
        body: JSON.stringify({
          name: cropName,
          botanicalName,
          category: 'Vegetable',
          defaultHarvestDays: Number(harvestDays),
        }),
      });
      setCropName('');
      setBotanicalName('');
      setSuccess('New crop reference added.');
      await loadAdminData();
    } catch (err: any) {
      setError(err.message || 'Unable to add crop.');
    }
  };

  const handleAddPesticide = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiFetch('/api/admin/pesticides', {
        method: 'POST',
        body: JSON.stringify({
          brandName,
          activeIngredient,
          formulation: 'EC / WG',
          category: 'Bio-pesticide',
          manufacturer,
        }),
      });
      setBrandName('');
      setActiveIngredient('');
      setManufacturer('');
      setSuccess('New pesticide reference registered.');
      await loadAdminData();
    } catch (err: any) {
      setError(err.message || 'Unable to add pesticide.');
    }
  };

  const s = analytics?.summary || {};

  return (
    <DashboardLayout title="State Horticulture Admin Console" breadcrumb="Admin / Analytics & Governance">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {success}
        </div>
      )}

      {/* 8-Stat Overview Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Registered Farmers', val: s.totalFarmers },
          { label: 'Exporters & Labs', val: (s.totalExporters || 0) + (s.registeredLabs || 0) },
          { label: 'Agricultural Batches', val: s.totalBatches },
          { label: 'Spray Applications', val: s.totalSprayRecords },
          { label: 'Pending Lab Tests', val: s.pendingLabTests },
          { label: 'Verified Batches (GREEN)', val: s.verifiedBatches },
          { label: 'Non-Compliant (RED)', val: s.nonCompliantBatches },
          { label: 'MRL Standards', val: s.mrlStandardsCount },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">{item.label}</div>
            <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {loading ? '—' : item.val ?? 0}
            </div>
          </div>
        ))}
      </div>

      {/* District Chart & Reference Additions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 font-display">
            District-Wise Odisha Compliance Statistics
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics?.districtStats || []} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="district" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="farms" name="Farms" fill="#166534" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="batches" name="Batches" fill="#16A34A" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="sprayRecords" name="Sprays" fill="#FACC15" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <form onSubmit={handleAddCrop} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-green-800" />
              <h3 className="text-sm font-bold text-slate-900">Add Reference Crop</h3>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                aria-label="Crop Name"
                placeholder="Crop Name"
                value={cropName}
                onChange={(e) => setCropName(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                required
              />
              <input
                type="text"
                aria-label="Botanical Name"
                placeholder="Botanical Name"
                value={botanicalName}
                onChange={(e) => setBotanicalName(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                required
              />
              <input
                type="number"
                aria-label="Harvest Days"
                placeholder="Days"
                value={harvestDays}
                onChange={(e) => setHarvestDays(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                required
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-green-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-900"
            >
              Save Crop
            </button>
          </form>

          <form onSubmit={handleAddPesticide} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-green-800" />
              <h3 className="text-sm font-bold text-slate-900">Add Pesticide Reference</h3>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                aria-label="Pesticide Brand Name"
                placeholder="Brand Name"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                required
              />
              <input
                type="text"
                aria-label="Active Ingredient"
                placeholder="Active Ingredient"
                value={activeIngredient}
                onChange={(e) => setActiveIngredient(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                required
              />
              <input
                type="text"
                aria-label="Manufacturer"
                placeholder="Manufacturer"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                required
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-green-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-900"
            >
              Save Pesticide
            </button>
          </form>
        </div>
      </div>

      {/* User Management */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <Users className="h-4 w-4 text-green-800" />
          <h2 className="text-base font-bold text-slate-900 font-display">
            Platform User Directory ({usersList.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">District / Org</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {usersList.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{u.fullName}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{u.email}</td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-800">{u.role}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {u.district} · {u.organization || 'Independent'}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    <span className={u.isActive ? 'text-emerald-700' : 'text-red-700'}>
                      {u.isActive ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleUserActive(u)}
                      className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* System Audit Logs */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-green-800" />
          <h2 className="text-base font-bold text-slate-900 font-display">System Activity Audit Trail</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {(analytics?.auditLogs || []).map((log: any) => (
            <div key={log.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-mono font-semibold text-green-800">{log.action}</span> ·{' '}
                <span className="text-slate-800">{log.details}</span>
              </div>
              <div className="text-slate-500 font-mono">
                {log.userEmail} · {String(log.createdAt).slice(0, 16).replace('T', ' ')}
              </div>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
