import { useState } from 'react';
import {
  ArrowRight,
  Bot,
  Camera,
  CheckCircle2,
  Clock,
  FlaskConical,
  QrCode,
  ShieldCheck,
  Ship,
  Sprout,
} from 'lucide-react';
import { useRouter } from '../context/RouterContext';
import { PublicNavbar } from '../components/PublicNavbar';
import { PublicFooter } from '../components/PublicFooter';

function ImageWithFallback({
  src,
  alt,
  className,
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
}) {
  const [errored, setErrored] = useState(false);

  if (errored) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-emerald-50 to-slate-100 border border-slate-200 p-6 text-center ${className}`}
      >
        <Sprout className="h-8 w-8 text-green-800 mb-2" />
        <span className="text-sm font-semibold text-slate-700">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={className}
    />
  );
}

export function LandingPage() {
  const { navigate } = useRouter();

  const crops = [
    {
      name: 'Kandhamal Ginger',
      scientific: 'Zingiber officinale',
      region: 'Kandhamal District, Odisha',
      markets: 'European Union · United States · UAE',
      image: '/src/assets/images/crop_kandhamal_ginger_1796059764933.jpg',
      summary: 'GI-recognized highland ginger tracked from rhizome-rot spray logs through 21-day PHI clearance.',
    },
    {
      name: 'Koraput Turmeric',
      scientific: 'Curcuma longa',
      region: 'Koraput & Semiliguda, Odisha',
      markets: 'European Union · United States · Japan',
      image: '/src/assets/images/crop_koraput_turmeric_1796059764686.jpg',
      summary: 'High-curcumin spice batches verified against EU Reg (EC) 396/2005 and Codex MRL limits.',
    },
    {
      name: 'Export Vegetables',
      scientific: 'Chili, Okra & Heirloom Tomato',
      region: 'Kandhamal & Koraput Clusters',
      markets: 'European Union · Codex Markets',
      image: '/src/assets/images/crop_export_vegetables_1796059765819.jpg',
      summary: 'Short-PHI horticultural harvests audited for strict 0.01 mg/kg LOQ EU compliance.',
    },
  ];

  const steps = [
    {
      num: '01',
      title: 'Register Farms & Harvest Batches',
      desc: 'FPOs and growers register plots across Kandhamal and Koraput with GPS coordinates and generate unique batch IDs.',
    },
    {
      num: '02',
      title: 'Log Sprays via Bottle Label OCR',
      desc: 'Farmers snap pesticide bottle labels or log applications; AgroTrace AI extracts active ingredients and computes exact PHI harvest eligibility.',
    },
    {
      num: '03',
      title: 'Submit NABL Lab Residue Tests',
      desc: 'Accredited laboratories upload LC-MS/MS residue concentrations, automatically comparing results against EU, US, and Codex MRLs.',
    },
    {
      num: '04',
      title: 'Clear Smart Export Gate & QR',
      desc: 'Exporters audit GREEN, YELLOW, and RED batch readiness, download PDF compliance dossiers, and share tamper-evident public QR codes.',
    },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-800 flex flex-col">
      <PublicNavbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                <div className="text-xs font-semibold tracking-wide text-green-800">
                  TX-AGR-02 · Odisha Export Horticulture Traceability
                </div>

                <h1
                  className="font-display font-bold text-slate-900 tracking-tight leading-[1.1]"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
                >
                  Making Odisha&apos;s Agricultural Exports Smarter, Safer &amp; Traceable.
                </h1>

                <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                  AI-powered pesticide intelligence, international MRL compliance and farm-to-export traceability in one
                  platform.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => navigate('/register')}
                    className="inline-flex items-center gap-2 rounded-lg bg-green-800 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-green-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800 whitespace-nowrap"
                  >
                    <span>Get Started</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/features')}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    <span>Explore Platform</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/trace/BTH-KND-GIN-2026-001')}
                    className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-medium text-green-800 hover:underline underline-offset-4 whitespace-nowrap"
                  >
                    <QrCode className="h-4 w-4" />
                    <span>Sample QR Verification</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 flex">
                <div className="relative w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 min-h-[300px]">
                  <ImageWithFallback
                    src="/src/assets/images/hero_odisha_terrace_1796059764472.jpg"
                    alt="Terraced ginger and turmeric farms in Kandhamal, Odisha at golden hour"
                    fallbackTitle="Kandhamal & Koraput Spice Terraces"
                    className="w-full h-full object-cover aspect-[16/10] lg:aspect-auto"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-transparent p-6 text-white">
                    <div className="text-xs font-medium text-emerald-200">
                      Kandhamal &amp; Koraput Districts · Odisha
                    </div>
                    <div className="mt-1 text-sm font-medium text-white">
                      Smart Farming. Safe Harvests. Trusted Exports.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Full-width 4-column summary strip below hero */}
            <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-6 border-t border-slate-200 pt-8">
              <div>
                <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">3 Markets</div>
                <div className="mt-1 text-sm text-slate-600">EU, United States &amp; Codex MRL Standards</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">3 Languages</div>
                <div className="mt-1 text-sm text-slate-600">Odia, Hindi &amp; English Voice Assistant</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">4 Portals</div>
                <div className="mt-1 text-sm text-slate-600">Farmer, Exporter, Laboratory &amp; Admin</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">100% QR</div>
                <div className="mt-1 text-sm text-slate-600">Privacy-Masked Farm-to-Port Traceability</div>
              </div>
            </div>
          </div>
        </section>

        {/* Priority Odisha Crops & Regions */}
        <section className="bg-slate-50 py-16 border-b border-slate-200">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold text-green-800">Regional Focus</div>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 font-display">
                Export-Oriented Horticultural Commodities
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Built specifically around the cropping calendars, spray practices, and international residue tolerances
                of Kandhamal and Koraput producers.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8">
              {crops.map((crop) => (
                <article
                  key={crop.name}
                  className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                    <ImageWithFallback
                      src={crop.image}
                      alt={crop.name}
                      fallbackTitle={crop.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="text-xs text-slate-500">
                        {crop.region} · <span className="italic">{crop.scientific}</span>
                      </div>
                      <h3 className="mt-1.5 text-lg font-bold text-slate-900 font-display">{crop.name}</h3>
                      <p className="mt-2 text-sm text-slate-600 leading-relaxed">{crop.summary}</p>
                    </div>
                    <div className="pt-3 border-t border-slate-100 text-xs font-medium text-green-800">
                      Markets: {crop.markets}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Platform Capabilities (Asymmetric Bento) */}
        <section className="bg-white py-16 border-b border-slate-200">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="max-w-2xl">
                <div className="text-xs font-semibold text-green-800">Platform Architecture</div>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 font-display">
                  Six Integrated Compliance Modules
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/features')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-green-800 hover:underline underline-offset-4 whitespace-nowrap"
              >
                <span>View all 20 modules</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="md:col-span-2 rounded-xl border border-slate-200 bg-slate-50/60 p-7 flex flex-col justify-between">
                <div>
                  <Ship className="h-6 w-6 text-green-800" />
                  <h3 className="mt-4 text-xl font-bold text-slate-900 font-display">Smart Export Gate</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-2xl">
                    Pre-shipment export readiness engine that cross-checks spray logs, verified PHI completion, NABL
                    laboratory residue results, and destination MRL ceilings. Classifies consignments as GREEN
                    (Verified), YELLOW (Pending), or RED (Non-compliant)—never marking a batch verified without an
                    actual linked laboratory report.
                  </p>
                </div>
                <div className="mt-6 flex flex-wrap gap-3 text-xs text-slate-600">
                  <span>EU Reg (EC) 396/2005</span>
                  <span aria-hidden="true">·</span>
                  <span>US EPA 40 CFR 180</span>
                  <span aria-hidden="true">·</span>
                  <span>Codex Alimentarius</span>
                  <span aria-hidden="true">·</span>
                  <span>PDF Dossier Export</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-7">
                <Camera className="h-6 w-6 text-green-700" />
                <h3 className="mt-4 text-lg font-bold text-slate-900 font-display">Smart Spray Logger &amp; OCR</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Upload pesticide bottle photos for Gemini Vision OCR extraction of brand, active ingredient, and
                  manufacturer with mandatory farmer review before saving.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-7">
                <Clock className="h-6 w-6 text-green-700" />
                <h3 className="mt-4 text-lg font-bold text-slate-900 font-display">Verified PHI Calculator</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Computes earliest eligible harvest dates and remaining waiting days strictly from CIB&amp;RC / ICAR
                  label durations without guessing missing values.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-7">
                <Bot className="h-6 w-6 text-green-700" />
                <h3 className="mt-4 text-lg font-bold text-slate-900 font-display">Odia, Hindi &amp; English Voice AI</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Ask spoken questions like &ldquo;Mu kete dina pare ada harvest kariparibi?&rdquo; and receive
                  grounded PHI answers backed by your actual spray records.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-7">
                <ShieldCheck className="h-6 w-6 text-green-700" />
                <h3 className="mt-4 text-lg font-bold text-slate-900 font-display">MRL &amp; QR Traceability</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Generate tamper-evident batch QR codes showing masked grower origin, spray audit trails, and lab
                  certificates while protecting farmer PII.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="bg-slate-50 py-16 border-b border-slate-200">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-6 space-y-6">
                <div className="text-xs font-semibold text-green-800">How It Works</div>
                <h2 className="text-3xl font-bold tracking-tight text-slate-900 font-display">
                  From Kandhamal Soil to European Port Clearance
                </h2>
                <div className="space-y-5 pt-2">
                  {steps.map((step) => (
                    <div key={step.num} className="flex gap-4 border-b border-slate-200 pb-5 last:border-b-0 last:pb-0">
                      <span className="font-mono text-sm font-semibold text-green-800 pt-0.5">{step.num}.</span>
                      <div>
                        <h3 className="text-base font-bold text-slate-900">{step.title}</h3>
                        <p className="mt-1 text-sm text-slate-600 leading-relaxed">{step.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  <div className="aspect-[16/10] bg-slate-100">
                    <ImageWithFallback
                      src="/src/assets/images/lab_residue_testing_1796059765845.jpg"
                      alt="Laboratory scientist testing turmeric extract on LC-MS/MS equipment"
                      fallbackTitle="Accredited Laboratory Residue Verification"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-6 flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <FlaskConical className="h-4 w-4 text-green-800" />
                        <span>NABL Laboratory Integration</span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        Distinguishes farmer spray history from laboratory-confirmed LC-MS/MS residue concentrations.
                      </p>
                    </div>
                    <CheckCircle2 className="h-5 w-5 text-green-700 shrink-0" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="bg-green-900 text-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-bold font-display">
                Ready to audit pesticide compliance across your Odisha supply chain?
              </h2>
              <p className="mt-2 text-sm sm:text-base text-emerald-100">
                Sign in with any of the four pre-configured demonstration roles—Farmer, Exporter, Laboratory, or
                Administrator—or register your FPO account.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="rounded-lg bg-yellow-400 px-5 py-3 text-sm font-bold text-slate-900 hover:bg-yellow-300 transition-colors whitespace-nowrap"
              >
                Launch Demo Console
              </button>
              <button
                type="button"
                onClick={() => navigate('/mrl-checker')}
                className="rounded-lg border border-emerald-400/50 bg-green-800 px-5 py-3 text-sm font-semibold text-white hover:bg-green-700 transition-colors whitespace-nowrap"
              >
                Open MRL Checker
              </button>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
