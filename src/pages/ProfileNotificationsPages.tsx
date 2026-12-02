import React, { useEffect, useState } from 'react';
import { Bell, Check, UserCircle } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';

export function NotificationsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadItems = async () => {
    try {
      const res = await apiFetch<{ notifications: any[] }>('/api/notifications');
      setItems(res.notifications || []);
    } catch (err: any) {
      setError(err.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadItems();
  }, []);

  const markRead = async (id: number) => {
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PUT' });
      await loadItems();
    } catch (err: any) {
      setError(err.message || 'Unable to update notification.');
    }
  };

  return (
    <DashboardLayout title="Compliance Alerts & Notifications" breadcrumb="Workspace / Notifications">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <Bell className="h-4 w-4 text-green-800" />
          <h2 className="text-base font-bold text-slate-900 font-display">All Alerts ({items.length})</h2>
        </div>

        <div className="divide-y divide-slate-100">
          {loading ? (
            <div className="p-6 text-sm text-slate-500">Loading alerts...</div>
          ) : items.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">No compliance alerts right now.</div>
          ) : (
            items.map((n) => (
              <div
                key={n.id}
                className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  n.isRead ? 'bg-white' : 'bg-emerald-50/30'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        n.severity === 'ALERT'
                          ? 'text-red-700'
                          : n.severity === 'WARNING'
                          ? 'text-amber-700'
                          : 'text-green-800'
                      }`}
                    >
                      {n.severity}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{n.title}</span>
                  </div>
                  <p className="text-xs text-slate-600">{n.message}</p>
                  {n.relatedBatchCode && (
                    <div className="text-xs font-mono text-slate-500">Batch: {n.relatedBatchCode}</div>
                  )}
                </div>

                {!n.isRead ? (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Check className="h-3.5 w-3.5 text-green-800" />
                    <span>Mark Read</span>
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">Read</span>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

export function UserProfilePage() {
  const { user, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [district, setDistrict] = useState(user?.district || 'Kandhamal');
  const [organization, setOrganization] = useState(user?.organization || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [languagePref, setLanguagePref] = useState(user?.languagePref || 'en');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch<{ user: any }>('/api/auth/profile');
        if (res.user) {
          setFullName(res.user.fullName || '');
          setDistrict(res.user.district || 'Kandhamal');
          setOrganization(res.user.organization || '');
          setPhone(res.user.phone || '');
          setLanguagePref(res.user.languagePref || 'en');
        }
      } catch {
        // Use context state
      }
    })();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setSaving(true);
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName,
          district,
          organization,
          phone,
          languagePref,
        }),
      });
      await refreshProfile();
      setMessage('Profile settings saved.');
    } catch (err: any) {
      setError(err.message || 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout title="User Profile & Preferences" breadcrumb="Workspace / Profile">
      <div className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
          <UserCircle className="h-10 w-10 text-green-800" />
          <div>
            <div className="text-base font-bold text-slate-900">{user?.fullName}</div>
            <div className="text-xs font-mono text-slate-500">
              {user?.email} · Role: {user?.role}
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
        )}
        {message && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {message}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prof-district" className="block text-xs font-semibold text-slate-700 mb-1">
                District
              </label>
              <select
                id="prof-district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Kandhamal">Kandhamal</option>
                <option value="Koraput">Koraput</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-org" className="block text-xs font-semibold text-slate-700 mb-1">
                Organization / FPO
              </label>
              <input
                id="prof-org"
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prof-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                Phone Number
              </label>
              <input
                id="prof-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prof-lang" className="block text-xs font-semibold text-slate-700 mb-1">
              Preferred AI Assistant Language
            </label>
            <select
              id="prof-lang"
              value={languagePref}
              onChange={(e) => setLanguagePref(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="en">English</option>
              <option value="or">Odia (ଓଡ଼ିଆ)</option>
              <option value="hi">Hindi (हिन्दी)</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-green-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-900 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Profile Changes'}
          </button>
        </form>
      </div>
    </DashboardLayout>
  );
}
