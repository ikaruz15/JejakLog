import type { ReactNode } from 'react';
import {
  CalendarClock,
  Camera,
  FileText,
  FolderCog,
  LayoutDashboard,
  LogOut,
  Users,
} from 'lucide-react';
import type { PageRoute, UserProfile } from '../types';

interface AppShellProps {
  activeRoute: PageRoute;
  profile: UserProfile;
  onNavigate: (route: PageRoute) => void;
  onOpenMaster: () => void;
  onOpenAccounts: () => void;
  onLogout: () => void;
  masterCount: number;
  accountsCount: number;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  route: PageRoute;
  label: string;
  mobileLabel: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    route: 'dashboard',
    label: 'Dashboard',
    mobileLabel: 'Dashboard',
    icon: LayoutDashboard,
  },
  {
    route: 'catat',
    label: 'Catat Kegiatan',
    mobileLabel: 'Catat',
    icon: Camera,
  },
  {
    route: 'rekap',
    label: 'Rekap & PDF',
    mobileLabel: 'Rekap',
    icon: FileText,
  },
];

export function AppShell({
  activeRoute,
  profile,
  onNavigate,
  onOpenMaster,
  onOpenAccounts,
  onLogout,
  masterCount,
  accountsCount,
  children,
}: AppShellProps) {
  const isDeveloper = profile.role === 'developer';
  const roleLabel = isDeveloper ? 'Developer' : 'User';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row print:block print:bg-white print:min-h-0">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-64 md:shrink-0 md:sticky md:top-0 md:h-screen bg-white border-r border-slate-200 print:hidden">
        <div className="px-5 h-16 flex items-center gap-2.5 border-b border-slate-200">
          <div className="w-8 h-8 rounded-md bg-teal-700 text-white flex items-center justify-center shrink-0">
            <CalendarClock className="w-4.5 h-4.5" strokeWidth={2} />
          </div>
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            LogKegiatan
          </span>
        </div>

        <nav aria-label="Navigasi utama" className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map(({ route, label, icon: Icon }) => {
            const isActive = activeRoute === route;
            return (
              <button
                key={route}
                type="button"
                onClick={() => onNavigate(route)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                  isActive
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`w-4.5 h-4.5 shrink-0 ${
                    isActive ? 'text-teal-700' : 'text-slate-400'
                  }`}
                  strokeWidth={isActive ? 2.2 : 1.8}
                />
                <span>{label}</span>
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-slate-100 space-y-1">
            <button
              type="button"
              onClick={onOpenMaster}
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              <span className="flex items-center gap-3 min-w-0">
                <FolderCog className="w-4.5 h-4.5 text-slate-400 shrink-0" strokeWidth={1.8} />
                <span className="truncate">Master Kegiatan</span>
              </span>
              <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                {masterCount}
              </span>
            </button>

            {isDeveloper && (
              <button
                type="button"
                onClick={onOpenAccounts}
                className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Users className="w-4.5 h-4.5 text-slate-400 shrink-0" strokeWidth={1.8} />
                  <span className="truncate">Akun Pengguna</span>
                </span>
                <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                  {accountsCount}
                </span>
              </button>
            )}
          </div>
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2">
          <div className="px-2.5 py-1.5">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {profile.fullName}
            </p>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              {roleLabel} · {profile.username ? `@${profile.username}` : profile.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          >
            <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.8} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar (compact 52px) */}
      <header className="md:hidden sticky top-0 z-30 h-[52px] bg-white border-b border-slate-200 px-3 flex items-center justify-between gap-2 print:hidden">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="flex items-center gap-2 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded"
        >
          <div className="w-7 h-7 rounded bg-teal-700 text-white flex items-center justify-center shrink-0">
            <CalendarClock className="w-4 h-4" strokeWidth={2} />
          </div>
          <span className="text-[15px] font-bold tracking-tight text-slate-900 whitespace-nowrap truncate">
            LogKegiatan
          </span>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onOpenMaster}
            className="min-h-[40px] min-w-[40px] px-2 rounded-md flex items-center justify-center text-slate-600 hover:bg-slate-100"
            aria-label="Master Kegiatan"
            title="Master Kegiatan"
          >
            <FolderCog className="w-4.5 h-4.5" strokeWidth={1.8} />
          </button>

          {isDeveloper && (
            <button
              type="button"
              onClick={onOpenAccounts}
              className="min-h-[40px] min-w-[40px] px-2 rounded-md flex items-center justify-center text-slate-600 hover:bg-slate-100"
              aria-label="Akun Pengguna"
              title="Akun Pengguna"
            >
              <Users className="w-4.5 h-4.5" strokeWidth={1.8} />
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            className="min-h-[40px] min-w-[40px] px-2 rounded-md flex items-center justify-center text-slate-600 hover:bg-red-50 hover:text-red-700"
            aria-label="Logout"
            title="Logout"
          >
            <LogOut className="w-4.5 h-4.5" strokeWidth={1.8} />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 pb-20 md:pb-8 print:p-0 print:m-0 print:w-full">
        <div className="max-w-5xl mx-auto px-4 py-5 md:px-8 md:py-7 print:max-w-none print:p-0 print:m-0">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation (compact 60px + safe area) */}
      <nav
        aria-label="Navigasi bawah"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 pb-safe print:hidden"
      >
        <div className="grid grid-cols-3 h-[60px]">
          {NAV_ITEMS.map(({ route, mobileLabel, icon: Icon }) => {
            const isActive = activeRoute === route;
            return (
              <button
                key={route}
                type="button"
                onClick={() => onNavigate(route)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700 ${
                  isActive
                    ? 'text-teal-700 font-semibold'
                    : 'text-slate-500 font-medium hover:text-slate-800'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.2 : 1.7} />
                <span className="text-[11px] leading-none whitespace-nowrap">
                  {mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
