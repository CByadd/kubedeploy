import {
  Menu,
  Search,
  BookOpen,
  Plus,
  ChevronRight,
} from 'lucide-react';
import type { PageView } from './Navbar';

interface TopHeaderProps {
  currentView: PageView;
  onNavigate: (view: PageView) => void;
  onOpenMobileSidebar: () => void;
  onOpenCommandPalette: (rect?: DOMRect) => void;
  onOpenDocs: () => void;
  onNewProject: () => void;
}

export function TopHeader({
  currentView,
  onNavigate,
  onOpenMobileSidebar,
  onOpenCommandPalette,
  onOpenDocs,
  onNewProject,
}: TopHeaderProps) {
  const getBreadcrumbs = () => {
    switch (currentView.page) {
      case 'overview':
        return [{ label: 'Overview' }];
      case 'projects':
        return [{ label: 'Projects & Apps' }];
      case 'project':
        return [
          { label: 'Projects', onClick: () => onNavigate({ page: 'projects' }) },
          { label: currentView.id },
        ];
      case 'workloads':
        return [{ label: 'Workloads & Pods' }];
      case 'monitoring':
        return [{ label: 'Metrics & Telemetry' }];
      case 'storage':
        return [{ label: 'Storage Allocation' }];
      case 'activity':
        return [{ label: 'Deployment Logs' }];
      case 'settings':
        return [{ label: 'Cluster Settings' }];
      default:
        return [{ label: 'Console' }];
    }
  };

  const breadcrumbs = getBreadcrumbs();

  return (
    <header className="shrink-0 flex h-12 w-full items-center justify-between border-b border-[#1a1a1a] bg-[#000000]/80 backdrop-blur-md px-4 sm:px-6 lg:px-8">
      {/* Left: Mobile hamburger & Dynamic Breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobileSidebar}
          className="lg:hidden rounded-md border border-[#222222] bg-[#0c0c0c] p-1.5 text-[#a1a1a1] hover:text-white transition-colors"
          aria-label="Open sidebar"
        >
          <Menu size={16} />
        </button>

        {/* Breadcrumb Trail */}
        <nav className="flex items-center gap-1.5 text-xs font-medium text-[#888888] truncate">
          <span className="text-[#555555]">Cloud Lab</span>
          {breadcrumbs.map((crumb, idx) => (
            <span key={idx} className="flex items-center gap-1.5 truncate">
              <ChevronRight size={12} className="text-[#444444] shrink-0" />
              {crumb.onClick ? (
                <button
                  onClick={crumb.onClick}
                  className="hover:text-white transition-colors truncate"
                >
                  {crumb.label}
                </button>
              ) : (
                <span className="text-white font-semibold truncate">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      </div>

      {/* Right: Global actions & indicators */}
      <div className="flex items-center gap-2.5">
        {/* Global Command Palette search trigger */}
        <button
          id="header-search-bar"
          onClick={e => onOpenCommandPalette(e.currentTarget.getBoundingClientRect())}
          className="group flex items-center justify-between gap-2.5 rounded-lg border border-[#222222] bg-[#0c0c0c] hover:bg-[#121212] hover:border-[#383838] px-3 py-1.5 text-xs text-[#888888] hover:text-[#ededed] transition-all duration-200 shadow-sm w-44 sm:w-64 md:w-80 lg:w-96 cursor-pointer"
          title="Search or jump to... (⌘K)"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Search size={13} className="text-[#666666] group-hover:text-[#aaaaaa] shrink-0 transition-colors" />
            <span className="text-xs text-[#777777] group-hover:text-[#a1a1a1] transition-colors truncate">
              Search projects, pods, commands...
            </span>
          </div>
          <kbd className="hidden sm:inline-block rounded border border-[#262626] bg-[#141414] px-1.5 py-0.5 text-[10px] font-mono text-[#777777] group-hover:text-[#aaaaaa] group-hover:border-[#383838] transition-colors shrink-0">
            ⌘K
          </kbd>
        </button>

        {/* Operational Status Pill */}
        <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>Operational</span>
        </div>

        {/* Docs Button */}
        <button
          onClick={onOpenDocs}
          className="hidden sm:flex items-center gap-1.5 rounded-md border border-[#222222] bg-[#0c0c0c] px-2.5 py-1.5 text-xs text-[#a1a1a1] hover:border-[#333333] hover:text-[#ededed] transition-colors"
        >
          <BookOpen size={13} />
          <span>Docs</span>
        </button>

        {/* Quick New Project Button */}
        <button
          onClick={onNewProject}
          className="flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-neutral-200 transition-colors shadow-sm active:scale-[0.98]"
        >
          <Plus size={13} />
          <span className="hidden sm:inline">New Project</span>
        </button>
      </div>
    </header>
  );
}
