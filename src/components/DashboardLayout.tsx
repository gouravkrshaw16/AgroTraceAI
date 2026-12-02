import React, { useState } from 'react';
import {
  LayoutDashboard,
  MapPin,
  Sprout,
  Clock,
  Bot,
  ShieldCheck,
  QrCode,
  FlaskConical,
  Ship,
  Users,
  Bell,
  UserCircle,
  LogOut,
  Menu,
  X,
  Home,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRouter } from '../context/RouterContext';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function DashboardLayout({
  title,
  breadcrumb,
  children,
}: {
  title: string;
  breadcrumb: string;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const { path, navigate } = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const role = user?.role || 'FARMER';

  const getNavItems = (): NavItem[] => {
    const common: NavItem[] = [
      { label: 'AI Assistant', href: '/ai-assistant', icon: Bot },
      { label: 'MRL Checker', href: '/mrl-checker', icon: ShieldCheck },
      { label: 'QR Traceability', href: '/qr-traceability', icon: QrCode },
      { label: 'Notifications', href: '/notifications', icon: Bell },
      { label: 'User Profile', href: '/profile', icon: UserCircle },
    ];

    if (role === 'FARMER') {
      return [
        { label: 'Farmer Overview', href: '/dashboard', icon: LayoutDashboard },
        { label: 'Farm Management', href: '/farms', icon: MapPin },
        { label: 'Smart Spray Logger', href: '/spray-logger', icon: Sprout },
        { label: 'PHI Calculator', href: '/phi-calculator', icon: Clock },
        ...common,
      ];
    }

    if (role === 'EXPORTER') {
      return [
        { label: 'Exporter Overview', href: '/dashboard', icon: LayoutDashboard },
        { label: 'Smart Export Gate', href: '/export-gate', icon: Ship },
        ...common,
      ];
    }

    if (role === 'LABORATORY') {
      return [
        { label: 'Lab Dashboard', href: '/laboratory', icon: FlaskConical },
        ...common,
      ];
    }

    // ADMIN
    return [
      { label: 'Admin Dashboard', href: '/admin', icon: Users },
      { label: 'Smart Export Gate', href: '/export-gate', icon: Ship },
      { label: 'Laboratory Portal', href: '/laboratory', icon: FlaskConical },
      { label: 'Farm Registry', href: '/farms', icon: MapPin },
      { label: 'Spray & PHI Logs', href: '/spray-logger', icon: Sprout },
      ...common,
    ];
  };

  const navItems = getNavItems();

  const handleNavClick = (href: string) => {
    setSidebarOpen(false);
    navigate(href);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200">
      <div>
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap"
          >
            AgroTrace AI
          </a>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
          <div className="text-xs font-medium text-slate-500">{role} Workspace</div>
          <div className="text-sm font-semibold text-slate-900 truncate">{user?.fullName}</div>
          <div className="text-xs text-slate-500 truncate">{user?.organization || `${user?.district}, Odisha`}</div>
        </div>

        <nav aria-label="Workspace Navigation" className="p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              path === item.href ||
              (item.href === '/dashboard' && (path === '/exporter' || path === '/farmer'));
            return (
              <button
                key={item.href}
                type="button"
                onClick={() => handleNavClick(item.href)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-green-800 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-slate-500'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-slate-200 space-y-1">
        <button
          type="button"
          onClick={() => handleNavClick('/')}
          className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          <Home className="h-4 w-4 text-slate-500 shrink-0" />
          <span>Public Home</span>
        </button>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
        >
          <LogOut className="h-4 w-4 text-red-600 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">{renderSidebarContent()}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open workspace menu"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-slate-500 truncate">{breadcrumb}</div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 truncate font-display">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/ai-assistant')}
              className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Bot className="h-3.5 w-3.5 text-green-700" />
              <span>AI Assistant</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/notifications')}
              aria-label="Open notifications"
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
            >
              <Bell className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
