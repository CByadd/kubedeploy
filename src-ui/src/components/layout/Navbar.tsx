import { useState, useRef, useEffect, type ReactNode } from 'react';
import {
  Search,
  BookOpen,
  Sun,
  Moon,
  ChevronDown,
  LogOut,
  Settings,
  Server,
  Activity,
  HardDrive,
  History,
  LayoutDashboard,
  FolderGit2,
  Cpu,
  Menu,
  X,
  ShieldCheck,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

export type MainNavPage =
  | 'overview'
  | 'projects'
  | 'workloads'
  | 'monitoring'
  | 'storage'
  | 'activity'
  | 'settings';

export type PageView =
  | { page: 'overview' }
  | { page: 'projects' }
  | { page: 'project'; id: string }
  | { page: 'workloads' }
  | { page: 'monitoring' }
  | { page: 'storage' }
  | { page: 'activity' }
  | { page: 'settings' };

interface NavbarProps {
  currentView: PageView;
  onNavigate: (view: PageView) => void;
  username: string;
  onSignOut: () => void;
  onOpenCommandPalette: () => void;
  onOpenDocs: () => void;
}

export function Navbar({
  currentView,
  onNavigate,
  username,
  onSignOut,
  onOpenCommandPalette,
  onOpenDocs,
}: NavbarProps) {
  const { theme, toggleTheme } = useTheme();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const navLinks: { id: MainNavPage; label: string; icon: ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={14} /> },
    { id: 'projects', label: 'Projects', icon: <FolderGit2 size={14} /> },
    { id: 'workloads', label: 'Workloads', icon: <Cpu size={14} /> },
    { id: 'monitoring', label: 'Monitoring', icon: <Activity size={14} /> },
    { id: 'storage', label: 'Storage', icon: <HardDrive size={14} /> },
    { id: 'activity', label: 'Activity', icon: <History size={14} /> },
    { id: 'settings', label: 'Settings', icon: <Settings size={14} /> },
  ];

  const isNavActive = (id: MainNavPage) => {
    if (id === 'projects') return currentView.page === 'projects' || currentView.page === 'project';
    return currentView.page === id;
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#1c1c1c] bg-[#000000]/90 backdrop-blur-md">
      {/* Top tier brand bar */}
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-4">
          {/* Logo Mark: Vercel style geometric triangle / facet */}
          <button
            onClick={() => onNavigate({ page: 'overview' })}
            className="flex items-center gap-2.5 text-left group focus:outline-none"
          >
            <div className="relative flex h-7 w-7 items-center justify-center rounded-md bg-white text-black shadow-sm group-hover:bg-neutral-200 transition-colors">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2L2 22h20L12 2z" />
              </svg>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm tracking-tight text-white group-hover:text-neutral-200">
                Cloud Lab
              </span>
              <span className="hidden sm:inline-block rounded border border-[#2a2a2a] bg-[#121212] px-1.5 py-0.5 text-[10px] font-mono text-[#888888]">
                k3s
              </span>
            </div>
          </button>

          <span className="text-[#333333] hidden md:inline">/</span>

          {/* Workspace pill */}
          <div className="hidden md:flex items-center gap-1.5 text-xs text-[#888888]">
            <Server size={13} className="text-[#666666]" />
            <span className="text-[#ededed] font-medium">Hostinger VPS</span>
            <span className="text-[10px] font-mono text-[#555555]">201.18.206.78</span>
          </div>
        </div>

        {/* Global actions: Search, Status, Docs, Theme, User Avatar */}
        <div className="flex items-center gap-2.5">
          {/* Search trigger */}
          <button
            onClick={onOpenCommandPalette}
            className="flex items-center gap-2 rounded-md border border-[#222222] bg-[#0c0c0c] px-2.5 py-1.5 text-xs text-[#888888] hover:border-[#383838] hover:text-[#ededed] transition-colors"
          >
            <Search size={13} />
            <span className="hidden sm:inline">Search...</span>
            <kbd className="hidden sm:inline-block rounded border border-[#262626] bg-[#141414] px-1.5 py-0.2 text-[10px] font-mono text-[#777777]">
              ⌘K
            </kbd>
          </button>

          {/* Status pill */}
          <div className="hidden lg:flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>Cluster Online</span>
          </div>

          {/* Docs button */}
          <button
            onClick={onOpenDocs}
            className="hidden sm:flex items-center gap-1.5 rounded-md border border-[#222222] bg-[#0c0c0c] px-2.5 py-1.5 text-xs text-[#a1a1a1] hover:border-[#333333] hover:text-[#ededed] transition-colors"
          >
            <BookOpen size={13} />
            <span>Docs</span>
          </button>

          {/* Theme switcher */}
          <button
            onClick={toggleTheme}
            className="rounded-md border border-[#222222] bg-[#0c0c0c] p-1.5 text-[#a1a1a1] hover:border-[#333333] hover:text-[#ededed] transition-colors"
            title="Toggle theme"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>

          {/* User menu dropdown */}
          <div ref={userMenuRef} className="relative">
            <button
              onClick={() => setUserMenuOpen(o => !o)}
              className="flex items-center gap-2 rounded-full border border-[#222222] bg-[#141414] p-1 text-xs text-[#ededed] hover:border-[#383838] transition-colors focus:outline-none"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-tr from-neutral-700 to-neutral-500 text-[11px] font-bold text-white uppercase">
                {username ? username.charAt(0) : 'A'}
              </div>
              <ChevronDown size={12} className="text-[#888888] pr-1" />
            </button>

            {userMenuOpen && (
              <div className="absolute right-0 mt-2 w-52 rounded-lg border border-[#262626] bg-[#0c0c0c] p-1 text-xs text-[#ededed] shadow-2xl animate-in zoom-in-95 duration-100 z-50">
                <div className="border-b border-[#1c1c1c] px-3 py-2">
                  <div className="font-medium text-white truncate">{username}</div>
                  <div className="text-[10px] text-[#777777] font-mono">Role: Cluster Admin</div>
                </div>

                <div className="py-1">
                  <button
                    onClick={() => { onNavigate({ page: 'settings' }); setUserMenuOpen(false); }}
                    className="flex w-full items-center gap-2 rounded px-3 py-1.5 text-left text-[#a1a1a1] hover:bg-[#181818] hover:text-white transition-colors"
                  >
                    <Settings size={13} />
                    <span>Account Settings</span>
                  </button>

                  <button
                    onClick={() => { onOpenDocs(); setUserMenuOpen(false); }}
                    className="flex w-full items-center gap-2 rounded px-3 py-1.5 text-left text-[#a1a1a1] hover:bg-[#181818] hover:text-white transition-colors"
                  >
                    <ShieldCheck size={13} />
                    <span>Security & Isolation</span>
                  </button>
                </div>

                <div className="border-t border-[#1c1c1c] pt-1">
                  <button
                    onClick={() => { onSignOut(); setUserMenuOpen(false); }}
                    className="flex w-full items-center gap-2 rounded px-3 py-1.5 text-left text-rose-400 hover:bg-rose-950/20 transition-colors"
                  >
                    <LogOut size={13} />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Mobile hamburger menu */}
          <button
            onClick={() => setMobileMenuOpen(m => !m)}
            className="md:hidden rounded-md border border-[#222222] bg-[#0c0c0c] p-1.5 text-[#a1a1a1] hover:text-white"
            aria-label="Toggle mobile menu"
          >
            {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>
      </div>

      {/* Horizontal Tab Navigation (Desktop) */}
      <div className="mx-auto hidden md:flex max-w-7xl items-center gap-1 px-4 sm:px-6 overflow-x-auto no-scrollbar">
        {navLinks.map(link => {
          const active = isNavActive(link.id);
          return (
            <button
              key={link.id}
              onClick={() => onNavigate({ page: link.id } as PageView)}
              className={`relative flex items-center gap-2 px-3 py-2.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                active ? 'text-[#ffffff]' : 'text-[#888888] hover:text-[#cccccc]'
              }`}
            >
              <span className={`shrink-0 ${active ? 'text-white' : 'text-[#777777]'}`}>{link.icon}</span>
              <span>{link.label}</span>
              {active && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-white rounded-t-sm" />
              )}
            </button>
          );
        })}
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="border-t border-[#1c1c1c] bg-[#080808] p-4 md:hidden animate-in slide-in-from-top-2">
          <div className="space-y-1">
            {navLinks.map(link => {
              const active = isNavActive(link.id);
              return (
                <button
                  key={link.id}
                  onClick={() => { onNavigate({ page: link.id } as PageView); setMobileMenuOpen(false); }}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium ${
                    active ? 'bg-[#1a1a1a] text-white' : 'text-[#888888] hover:bg-[#121212] hover:text-[#ededed]'
                  }`}
                >
                  {link.icon}
                  <span>{link.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 border-t border-[#1c1c1c] pt-3 flex justify-between items-center text-xs">
            <span className="text-[#666666]">{username}</span>
            <button onClick={onSignOut} className="text-rose-400 font-medium">Sign Out</button>
          </div>
        </div>
      )}
    </header>
  );
}
