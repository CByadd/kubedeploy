import { useEffect, useState, type ReactNode } from 'react';
import { api, type HealthResponse } from '../../api';
import {
  LayoutDashboard,
  FolderGit2,
  Cpu,
  Activity,
  HardDrive,
  History,
  Settings,
  BookOpen,
  Server,
  Plus,
  LogOut,
  Sun,
  Moon,
  ChevronRight,
} from 'lucide-react';
import { CloudLabLogo } from '../ui/CloudLabLogo';
import { useTheme } from '../../context/ThemeContext';
import type { PageView, MainNavPage } from './Navbar';

interface SidebarProps {
  currentView: PageView;
  onNavigate: (view: PageView) => void;
  username: string;
  projectCount: number;
  onNewProject: () => void;
  onOpenDocs: () => void;
  onSignOut: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({
  currentView,
  onNavigate,
  username,
  projectCount,
  onNewProject,
  onOpenDocs,
  onSignOut,
  mobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const { theme, toggleTheme } = useTheme();
  const [version, setVersion] = useState('');
  useEffect(() => {
    api<HealthResponse>('/health').then(h => setVersion(h.version)).catch(() => {});
  }, []);

  const isNavActive = (id: MainNavPage) => {
    if (id === 'projects') return currentView.page === 'projects' || currentView.page === 'project';
    return currentView.page === id;
  };

  const navSection1: { id: MainNavPage; label: string; icon: ReactNode; badge?: string | number }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={16} /> },
    { id: 'projects', label: 'Projects & Apps', icon: <FolderGit2 size={16} />, badge: projectCount > 0 ? projectCount : undefined },
    { id: 'workloads', label: 'Workloads & Pods', icon: <Cpu size={16} /> },
  ];

  const navSection2: { id: MainNavPage; label: string; icon: ReactNode }[] = [
    { id: 'monitoring', label: 'Metrics & Telemetry', icon: <Activity size={16} /> },
    { id: 'storage', label: 'Storage Allocation', icon: <HardDrive size={16} /> },
    { id: 'activity', label: 'Deployment Logs', icon: <History size={16} /> },
  ];

  const handleNavClick = (id: MainNavPage) => {
    onNavigate({ page: id } as PageView);
    if (onCloseMobile) onCloseMobile();
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={onCloseMobile}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 flex h-full w-60 xl:w-64 shrink-0 flex-col border-r border-[#1a1a1a] bg-[#070707] transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Top Header: Brand Logo & Workspace Switcher */}
        <div className="p-3.5 border-b border-[#161616] space-y-2.5 shrink-0">
          <button
            onClick={() => handleNavClick('overview')}
            className="flex items-center gap-2 group focus:outline-none w-full text-left"
          >
            <CloudLabLogo size={28} variant="full" />
          </button>

          {/* Cluster Status Card */}
          <div className="flex items-center justify-between rounded-lg border border-[#1f1f1f] bg-[#0c0c0c] px-2.5 py-1.5 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Server size={13} className="text-[#888888] shrink-0" />
              <div className="min-w-0">
                <div className="font-medium text-[#ededed] truncate leading-tight text-[11px]">Hostinger VPS</div>
                <div className="text-[10px] text-[#666666] font-mono truncate leading-tight">201.18.206.78</div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0" title="K3s cluster online">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            </div>
          </div>
        </div>

        {/* Scrollable Navigation Items */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-4 no-scrollbar">
          {/* Action Button: New Project */}
          <button
            onClick={() => {
              onNewProject();
              if (onCloseMobile) onCloseMobile();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-neutral-200 transition-all active:scale-[0.98] shadow-sm"
          >
            <Plus size={13} />
            <span>New Project</span>
          </button>

          {/* Group 1: Infrastructure & Deployments */}
          <div className="space-y-0.5">
            <div className="px-2 py-0.5 text-[9px] font-mono uppercase tracking-wider text-[#555555]">
              Deployments
            </div>
            {navSection1.map(item => {
              const active = isNavActive(item.id);
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`group relative flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-all duration-150 ${
                    active
                      ? 'bg-[#181818] text-white shadow-inner font-semibold'
                      : 'text-[#888888] hover:bg-[#121212] hover:text-[#ededed]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`shrink-0 transition-colors ${active ? 'text-white' : 'text-[#666666] group-hover:text-[#aaaaaa]'}`}>
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </div>

                  {item.badge !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
                        active
                          ? 'bg-[#2a2a2a] text-white'
                          : 'bg-[#141414] text-[#666666] group-hover:text-[#aaaaaa]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}

                  {active && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-1 rounded-r bg-white" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Group 2: Observability & Health */}
          <div className="space-y-1">
            <div className="px-2 text-[10px] font-mono uppercase tracking-wider text-[#555555]">
              Observability
            </div>
            {navSection2.map(item => {
              const active = isNavActive(item.id);
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`group relative flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-all duration-150 ${
                    active
                      ? 'bg-[#181818] text-white shadow-inner font-semibold'
                      : 'text-[#888888] hover:bg-[#121212] hover:text-[#ededed]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`shrink-0 transition-colors ${active ? 'text-white' : 'text-[#666666] group-hover:text-[#aaaaaa]'}`}>
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </div>

                  {active && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-1 rounded-r bg-white" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Group 3: System & Documentation */}
          <div className="space-y-1">
            <div className="px-2 text-[10px] font-mono uppercase tracking-wider text-[#555555]">
              System
            </div>
            <button
              onClick={() => handleNavClick('settings')}
              className={`group relative flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-all duration-150 ${
                isNavActive('settings')
                  ? 'bg-[#181818] text-white shadow-inner font-semibold'
                  : 'text-[#888888] hover:bg-[#121212] hover:text-[#ededed]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Settings size={16} className={isNavActive('settings') ? 'text-white' : 'text-[#666666] group-hover:text-[#aaaaaa]'} />
                <span>Cluster Settings</span>
              </div>
              {isNavActive('settings') && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-1 rounded-r bg-white" />
              )}
            </button>

            <button
              onClick={() => {
                onOpenDocs();
                if (onCloseMobile) onCloseMobile();
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-[#888888] hover:bg-[#121212] hover:text-[#ededed] transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <BookOpen size={16} className="text-[#666666]" />
                <span>Platform Docs</span>
              </div>
              <ChevronRight size={13} className="text-[#555555]" />
            </button>
          </div>
        </div>

        {/* Bottom User Account Section */}
        <div className="border-t border-[#161616] bg-[#050505] p-2.5 shrink-0">
          <div className="flex items-center justify-between rounded-lg border border-[#1f1f1f] bg-[#0c0c0c] p-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-tr from-neutral-700 to-neutral-500 text-[11px] font-bold text-white uppercase shrink-0">
                {username ? username.charAt(0) : 'A'}
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-xs text-[#ededed] truncate leading-tight">
                  {username}
                </div>
                <div className="text-[10px] text-[#71717a] font-mono leading-none">
                  Cloud Lab {version}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={toggleTheme}
                className="rounded p-1 text-[#888888] hover:text-white hover:bg-[#181818] transition-colors"
                title="Toggle Theme"
                aria-label="Toggle Theme"
              >
                {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
              </button>

              <button
                onClick={onSignOut}
                className="rounded p-1 text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 transition-colors"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut size={13} />
              </button>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
