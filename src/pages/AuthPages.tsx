import React, { useState } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { PublicNavbar } from '../components/PublicNavbar';
import { PublicFooter } from '../components/PublicFooter';
import { useAuth } from '../context/AuthContext';
import { useRouter } from '../context/RouterContext';

const DEMO_ACCOUNTS = [
  { role: 'Farmer (Kandhamal)', email: 'farmer@agrotrace.in', target: '/dashboard' },
  { role: 'Exporter (Smart Gate)', email: 'exporter@agrotrace.in', target: '/export-gate' },
  { role: 'Laboratory (NABL)', email: 'lab@agrotrace.in', target: '/laboratory' },
  { role: 'Administrator', email: 'admin@agrotrace.in', target: '/admin' },
];

export function LoginPage() {
  const { loginWithEmail, loginWithGoogle } = useAuth();
  const { navigate } = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const routeAfterLogin = (role: string) => {
    if (role === 'LABORATORY') navigate('/laboratory');
    else if (role === 'ADMIN') navigate('/admin');
    else if (role === 'EXPORTER') navigate('/export-gate');
    else navigate('/dashboard');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const loggedUser = await loginWithEmail(email.trim(), password);
      routeAfterLogin(loggedUser.role);
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('AgroTrace@2026');
    setError('');
    setBusy(true);
    try {
      const loggedUser = await loginWithEmail(demoEmail, 'AgroTrace@2026');
      routeAfterLogin(loggedUser.role);
    } catch (err: any) {
      setError(err.message || 'Demo login failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setBusy(true);
    try {
      const loggedUser = await loginWithGoogle();
      routeAfterLogin(loggedUser.role);
    } catch (err: any) {
      setError(err.message || 'Google Sign-In was cancelled or failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <PublicNavbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 font-display">Sign In to AgroTrace AI</h1>
              <p className="mt-1 text-sm text-slate-600">
                Access your Farmer, Exporter, Laboratory, or Admin compliance workspace.
              </p>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-green-700 focus:outline-none"
                  placeholder="farmer@agrotrace.in"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-green-700 focus:outline-none"
                  placeholder="Enter your password"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-green-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-900 disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                <span>Sign In</span>
              </button>
            </form>

            <div className="relative py-2">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-3 text-slate-500">Or continue with</span>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <span>Sign in with Google</span>
            </button>

            <p className="text-center text-sm text-slate-600">
              New producer or exporter?{' '}
              <a
                href="/register"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/register');
                }}
                className="font-semibold text-green-800 hover:underline"
              >
                Create an account
              </a>
            </p>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 font-display">Sample Role Portals</h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Select any demonstration role below to authenticate against PostgreSQL and explore its dedicated
                dashboard.
              </p>
            </div>

            <div className="space-y-2.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={busy}
                  onClick={() => handleDemoLogin(acc.email)}
                  className="w-full flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left hover:border-green-700 hover:bg-emerald-50/40 transition-colors"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{acc.role}</div>
                    <div className="text-xs font-mono text-slate-500">{acc.email}</div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-green-800 shrink-0" />
                </button>
              ))}
            </div>
            <div className="pt-2 border-t border-slate-100 text-xs text-slate-500">
              Demo password: <span className="font-mono font-medium text-slate-700">AgroTrace@2026</span>
            </div>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function RegisterPage() {
  const { registerWithEmail } = useAuth();
  const { navigate } = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('FARMER');
  const [district, setDistrict] = useState('Kandhamal');
  const [organization, setOrganization] = useState('');
  const [languagePref, setLanguagePref] = useState('en');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.includes('@') || password.length < 6) {
      setError('Full name, valid email, and a password of at least 6 characters are required.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const created = await registerWithEmail({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        role,
        district,
        organization: organization.trim() || undefined,
        languagePref,
      });
      if (created.role === 'LABORATORY') navigate('/laboratory');
      else if (created.role === 'EXPORTER') navigate('/export-gate');
      else navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <PublicNavbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 font-display">Create AgroTrace AI Account</h1>
            <p className="mt-1 text-sm text-slate-600">
              Register as a Farmer/FPO, Exporter, or Accredited Residue Laboratory.
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-green-700 focus:outline-none"
                  placeholder="Subhashis Rout"
                />
              </div>
              <div>
                <label htmlFor="reg-role" className="block text-xs font-semibold text-slate-700 mb-1">
                  Platform Role
                </label>
                <select
                  id="reg-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-green-700 focus:outline-none"
                >
                  <option value="FARMER">Farmer / Grower</option>
                  <option value="EXPORTER">Export House</option>
                  <option value="LABORATORY">Residue Laboratory</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-green-700 focus:outline-none"
                  placeholder="you@odishaspices.in"
                />
              </div>
              <div>
                <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-700 mb-1">
                  Password (min 6 chars)
                </label>
                <input
                  id="reg-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-green-700 focus:outline-none"
                  placeholder="Create password"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-district" className="block text-xs font-semibold text-slate-700 mb-1">
                  Primary District
                </label>
                <select
                  id="reg-district"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-green-700 focus:outline-none"
                >
                  <option value="Kandhamal">Kandhamal, Odisha</option>
                  <option value="Koraput">Koraput, Odisha</option>
                </select>
              </div>
              <div>
                <label htmlFor="reg-lang" className="block text-xs font-semibold text-slate-700 mb-1">
                  Assistant Language
                </label>
                <select
                  id="reg-lang"
                  value={languagePref}
                  onChange={(e) => setLanguagePref(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-green-700 focus:outline-none"
                >
                  <option value="en">English</option>
                  <option value="or">Odia (ଓଡ଼ିଆ)</option>
                  <option value="hi">Hindi (हिन्दी)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="reg-org" className="block text-xs font-semibold text-slate-700 mb-1">
                FPO / Company / Lab Name
              </label>
              <input
                id="reg-org"
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-green-700 focus:outline-none"
                placeholder="e.g. Kandhamal Spice Producers Co-op"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-green-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-900 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>Register Account</span>
            </button>
          </form>

          <p className="text-center text-sm text-slate-600">
            Already registered?{' '}
            <a
              href="/login"
              onClick={(e) => {
                e.preventDefault();
                navigate('/login');
              }}
              className="font-semibold text-green-800 hover:underline"
            >
              Sign In
            </a>
          </p>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
