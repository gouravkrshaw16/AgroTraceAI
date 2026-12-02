import { useRouter } from '../context/RouterContext';

export function PublicFooter() {
  const { navigate } = useRouter();

  const link = (label: string, href: string) => (
    <a
      href={href}
      onClick={(e) => {
        e.preventDefault();
        navigate(href);
      }}
      className="text-sm text-slate-600 hover:text-green-800 transition-colors"
    >
      {label}
    </a>
  );

  return (
    <footer className="border-t border-slate-200 bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-3">
            <div className="text-lg font-bold text-slate-900 font-display">AgroTrace AI</div>
            <p className="text-sm text-slate-600 max-w-md leading-relaxed">
              Smart Farming. Safe Harvests. Trusted Exports. Pesticide use audit, international MRL compliance, and
              farm-to-export traceability for Odisha horticulture in Kandhamal and Koraput.
            </p>
            <p className="text-xs text-slate-500">
              TX-AGR-02 · Ginger, Turmeric &amp; Export Vegetables · Kandhamal &amp; Koraput, Odisha
            </p>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-900">Platform</h3>
            <div className="flex flex-col space-y-2">
              {link('Features', '/features')}
              {link('How It Works', '/how-it-works')}
              {link('MRL Compliance Engine', '/mrl-checker')}
              {link('Verify QR Batch', '/trace/BTH-KND-GIN-2026-001')}
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-900">Organization</h3>
            <div className="flex flex-col space-y-2">
              {link('About AgroTrace AI', '/about')}
              {link('Contact Support', '/contact')}
              {link('Sign In', '/login')}
              {link('Register Account', '/register')}
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-slate-200 pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <span>&copy; 2026 AgroTrace AI · Odisha Export Horticulture Traceability</span>
          <span>Regulatory datasets marked as demonstration references must be paired with NABL lab reports.</span>
        </div>
      </div>
    </footer>
  );
}
