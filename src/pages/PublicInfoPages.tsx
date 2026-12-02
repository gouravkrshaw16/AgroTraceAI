import React, { useState } from 'react';
import {
  CheckCircle2,
  ShieldCheck,
  Sprout,
  FlaskConical,
  Ship,
  QrCode,
  Bot,
  Mail,
  MapPin,
  Phone,
} from 'lucide-react';
import { PublicNavbar } from '../components/PublicNavbar';
import { PublicFooter } from '../components/PublicFooter';
import { useRouter } from '../context/RouterContext';

export function AboutPage() {
  const { navigate } = useRouter();
  return (
    <div className="min-h-screen bg-white text-slate-800 flex flex-col">
      <PublicNavbar />
      <main className="flex-1 mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-14 space-y-12">
        <div className="space-y-4">
          <div className="text-xs font-semibold text-green-800">About AgroTrace AI</div>
          <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 font-display">
            Eliminating Export Rejections for Odisha Horticultural Producers
          </h1>
          <p className="text-base text-slate-600 leading-relaxed">
            Built for problem statement TX-AGR-02, AgroTrace AI addresses pesticide residue rejections and fragmented
            traceability across high-value spice and vegetable clusters in Kandhamal and Koraput districts of Odisha.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 border-t border-slate-200 pt-10">
          <div className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900 font-display">Why Kandhamal &amp; Koraput</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Kandhamal ginger and turmeric along with Koraput highland spices hold strong global export demand, yet
              unverified spray intervals and missing NABL test documentation frequently trigger European Union and US
              port detentions.
            </p>
          </div>
          <div className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900 font-display">Strict Regulatory Grounding</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              AgroTrace AI separates farmer spray history from laboratory-confirmed residue concentrations, never invents
              MRL or PHI thresholds, and displays &ldquo;Data unavailable&rdquo; whenever an official regulatory record
              is absent.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 font-display">Explore the Live Platform</h3>
            <p className="mt-1 text-sm text-slate-600">
              Try our Farmer, Exporter, Laboratory, or Admin portals with seeded Odisha horticultural data.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="rounded-lg bg-green-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-900 whitespace-nowrap"
          >
            Sign In to Demo
          </button>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function FeaturesPage() {
  const { navigate } = useRouter();
  const featureList = [
    {
      icon: Sprout,
      title: 'Farm & Plot Registry with GIS Mapping',
      desc: 'Register Kandhamal and Koraput farms, manage multiple crop plots, and visualize coordinates on interactive Leaflet maps.',
    },
    {
      icon: ShieldCheck,
      title: 'Smart Spray Logger + Gemini Label OCR',
      desc: 'Capture pesticide bottle photos to extract brand, active ingredient, and instructions with farmer review before saving.',
    },
    {
      icon: CheckCircle2,
      title: 'Verified Pre-Harvest Interval (PHI) Engine',
      desc: 'Calculates earliest eligible harvest date and remaining waiting days directly from verified CIB&RC / ICAR labels.',
    },
    {
      icon: Ship,
      title: 'Smart Export Gate (GREEN / YELLOW / RED)',
      desc: 'Evaluates spray logs, PHI compliance, lab MRL results, and export docs; downloads instant PDF compliance dossiers.',
    },
    {
      icon: FlaskConical,
      title: 'Accredited Laboratory Residue Portal',
      desc: 'Role-protected lab analysts enter LC-MS/MS residue concentrations against EU, US, and Codex MRL tables.',
    },
    {
      icon: QrCode,
      title: 'Privacy-Preserving QR Batch Traceability',
      desc: 'Generates downloadable QR codes linking to public verification pages with masked farmer PII.',
    },
    {
      icon: Bot,
      title: 'Multilingual AI Voice & Text Assistant',
      desc: 'Supports Odia, Hindi, and English speech-to-text and text-to-speech grounded strictly in database records.',
    },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-800 flex flex-col">
      <PublicNavbar />
      <main className="flex-1 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14">
        <div className="max-w-2xl space-y-3">
          <div className="text-xs font-semibold text-green-800">Platform Capabilities</div>
          <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 font-display">
            End-to-End Export Compliance &amp; Residue Traceability
          </h1>
          <p className="text-base text-slate-600">
            Every workflow connects farmers, FPOs, laboratories, exporters, and state administrators on a single
            PostgreSQL-backed ledger.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {featureList.map((feat) => {
            const Icon = feat.icon;
            return (
              <div key={feat.title} className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                <Icon className="h-6 w-6 text-green-800" />
                <h2 className="text-lg font-bold text-slate-900 font-display">{feat.title}</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-12 flex gap-4">
          <button
            type="button"
            onClick={() => navigate('/register')}
            className="rounded-lg bg-green-800 px-6 py-3 text-sm font-semibold text-white hover:bg-green-900"
          >
            Create Account
          </button>
          <button
            type="button"
            onClick={() => navigate('/mrl-checker')}
            className="rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            Try MRL Checker
          </button>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function HowItWorksPage() {
  const { navigate } = useRouter();
  const stages = [
    {
      num: '01',
      actor: 'Farmer / FPO',
      title: 'Farm Plot Registration & Batch Creation',
      detail:
        'Farmers register Kandhamal or Koraput plots with GPS coordinates and create batch codes (e.g. BTH-KND-GIN-2026-001) tied to Ginger, Turmeric, or Vegetables.',
    },
    {
      num: '02',
      actor: 'Farmer + Gemini OCR',
      title: 'Smart Spray Logging & PHI Calculation',
      detail:
        'Each pesticide spray is logged manually or via bottle-label photo OCR. The PHI engine calculates the earliest eligible harvest date from verified label waiting periods.',
    },
    {
      num: '03',
      actor: 'NABL Laboratory',
      title: 'Residue Analysis Against Destination MRLs',
      detail:
        'Authorized laboratory analysts record detected mg/kg residue levels and automatically evaluate PASS or FAIL against EU, US EPA, or Codex standards.',
    },
    {
      num: '04',
      actor: 'Exporter & Buyer',
      title: 'Smart Export Gate & Public QR Verification',
      detail:
        'Exporters inspect GREEN/YELLOW/RED readiness, download PDF compliance reports, and print QR codes so international buyers verify full audit history safely.',
    },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-800 flex flex-col">
      <PublicNavbar />
      <main className="flex-1 mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-14 space-y-10">
        <div className="space-y-3">
          <div className="text-xs font-semibold text-green-800">Workflow Architecture</div>
          <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 font-display">How AgroTrace AI Works</h1>
          <p className="text-base text-slate-600">
            Four verifiable stages connecting field spray events to international port clearance.
          </p>
        </div>

        <div className="space-y-6">
          {stages.map((st) => (
            <div
              key={st.num}
              className="rounded-xl border border-slate-200 bg-slate-50/50 p-6 flex flex-col sm:flex-row gap-6"
            >
              <div className="font-mono text-2xl font-bold text-green-800 shrink-0">{st.num}</div>
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-500">{st.actor}</div>
                <h2 className="text-xl font-bold text-slate-900 font-display">{st.title}</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{st.detail}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-4">
          <button
            type="button"
            onClick={() => navigate('/trace/BTH-KND-GIN-2026-001')}
            className="rounded-lg bg-green-800 px-6 py-3 text-sm font-semibold text-white hover:bg-green-900"
          >
            Inspect Live Public QR Traceability Record
          </button>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [org, setOrg] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.includes('@') || !message.trim()) {
      setError('Please enter your name, a valid email address, and your message.');
      return;
    }
    setError('');
    setSubmitted(true);
  };

  return (
    <div className="min-h-screen bg-white text-slate-800 flex flex-col">
      <PublicNavbar />
      <main className="flex-1 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5 space-y-6">
            <div className="text-xs font-semibold text-green-800">Contact Support</div>
            <h1 className="text-3xl font-bold text-slate-900 font-display">
              Connect with the AgroTrace AI Odisha Team
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Reach out for FPO onboarding in Kandhamal and Koraput, NABL laboratory API integration, or export
              compliance dataset updates.
            </p>
            <div className="space-y-4 pt-2 text-sm text-slate-700">
              <div className="flex items-center gap-3">
                <MapPin className="h-4 w-4 text-green-800 shrink-0" />
                <span>Horticulture Export Facilitation Cell, Bhubaneswar &amp; Phulbani, Odisha</span>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 text-green-800 shrink-0" />
                <span>support@agrotrace-odisha.in</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="h-4 w-4 text-green-800 shrink-0" />
                <span>+91-674-239-1400 (Mon–Sat, 9:00 AM – 6:00 PM IST)</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-6 sm:p-8">
              {submitted ? (
                <div className="space-y-3 py-6">
                  <CheckCircle2 className="h-8 w-8 text-green-700" />
                  <h2 className="text-xl font-bold text-slate-900 font-display">Inquiry Recorded</h2>
                  <p className="text-sm text-slate-600">
                    Thank you, {name}. Our Odisha compliance coordination desk will respond to {email} within one
                    business day.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setName('');
                      setEmail('');
                      setOrg('');
                      setMessage('');
                    }}
                    className="mt-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Send Another Message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <h2 className="text-lg font-bold text-slate-900 font-display">Send an Inquiry</h2>
                  {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
                      {error}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contact-name" className="block text-xs font-semibold text-slate-700 mb-1">
                        Full Name
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-green-700 focus:outline-none"
                        placeholder="e.g. Rameshwar Pradhan"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-email" className="block text-xs font-semibold text-slate-700 mb-1">
                        Email Address
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-green-700 focus:outline-none"
                        placeholder="you@organization.in"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="contact-org" className="block text-xs font-semibold text-slate-700 mb-1">
                      FPO / Exporter / Laboratory Name
                    </label>
                    <input
                      id="contact-org"
                      type="text"
                      value={org}
                      onChange={(e) => setOrg(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-green-700 focus:outline-none"
                      placeholder="Optional"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-msg" className="block text-xs font-semibold text-slate-700 mb-1">
                      Message
                    </label>
                    <textarea
                      id="contact-msg"
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-green-700 focus:outline-none"
                      placeholder="Tell us about your crops, district, or compliance onboarding request..."
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-green-800 px-6 py-2.5 text-sm font-semibold text-white hover:bg-green-900 transition-colors"
                  >
                    Submit Inquiry
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
