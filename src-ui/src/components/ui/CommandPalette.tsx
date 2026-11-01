import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  LayoutDashboard,
  FolderGit2,
  Cpu,
  Activity,
  HardDrive,
  History,
  Settings,
  Plus,
  Terminal,
  Sun,
  Moon,
  LogOut,
  Copy,
  Check,
} from 'lucide-react';
import type { Project } from '../../api';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  originRect?: DOMRect | null;
  projects: Project[];
  onNavigate: (view: any) => void;
  onNewProject: () => void;
  onSignOut: () => void;
}

export function CommandPalette({
  isOpen,
  onClose,
  originRect,
  projects,
  onNavigate,
  onNewProject,
  onSignOut,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();
  const [copiedIp, setCopiedIp] = useState(false);

  // Morph animation states
  const [isMounted, setIsMounted] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [sourceRect, setSourceRect] = useState<DOMRect | null>(null);

  const [windowSize, setWindowSize] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 1200,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  useEffect(() => {
    const onResize = () => setWindowSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Coordinated morph opening and closing
  useEffect(() => {
    if (isOpen) {
      setIsMounted(true);
      setQuery('');
      setSelectedIndex(0);

      // Determine starting bounding rect
      const rect = originRect || document.getElementById('header-search-bar')?.getBoundingClientRect() || null;
      setSourceRect(rect);
      setIsExpanded(false);

      // Trigger expansion animation on next painted frame
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsExpanded(true);
          setTimeout(() => inputRef.current?.focus(), 80);
        });
      });
      return () => cancelAnimationFrame(raf);
    } else {
      setIsExpanded(false);
      const timer = setTimeout(() => setIsMounted(false), 240);
      return () => clearTimeout(timer);
    }
  }, [isOpen, originRect]);

  const handleClose = () => {
    setIsExpanded(false);
    setTimeout(() => {
      onClose();
      setIsMounted(false);
    }, 220);
  };

  const handleItemSelect = (action: () => void) => {
    action();
    handleClose();
  };

  const items = [
    // Pages
    {
      id: 'page-overview',
      category: 'Navigation',
      title: 'Overview',
      subtitle: 'Cluster infrastructure & health metrics',
      icon: <LayoutDashboard size={14} />,
      action: () => onNavigate({ page: 'overview' }),
    },
    {
      id: 'page-projects',
      category: 'Navigation',
      title: 'Projects & Deployments',
      subtitle: 'Manage repositories and preview environments',
      icon: <FolderGit2 size={14} />,
      action: () => onNavigate({ page: 'projects' }),
    },
    {
      id: 'page-workloads',
      category: 'Navigation',
      title: 'Workloads & Services',
      subtitle: 'Kubernetes deployments, scaling, and pods',
      icon: <Cpu size={14} />,
      action: () => onNavigate({ page: 'workloads' }),
    },
    {
      id: 'page-monitoring',
      category: 'Navigation',
      title: 'Monitoring & Metrics',
      subtitle: 'Netdata deep-dive metrics (CPU, RAM, Network, Disk)',
      icon: <Activity size={14} />,
      action: () => onNavigate({ page: 'monitoring' }),
    },
    {
      id: 'page-storage',
      category: 'Navigation',
      title: 'Storage Management',
      subtitle: 'Hostinger VPS disk usage and SeaweedFS',
      icon: <HardDrive size={14} />,
      action: () => onNavigate({ page: 'storage' }),
    },
    {
      id: 'page-activity',
      category: 'Navigation',
      title: 'Activity Log',
      subtitle: 'Cluster events and deployment history',
      icon: <History size={14} />,
      action: () => onNavigate({ page: 'activity' }),
    },
    {
      id: 'page-settings',
      category: 'Navigation',
      title: 'Settings',
      subtitle: 'Account security and cluster configuration',
      icon: <Settings size={14} />,
      action: () => onNavigate({ page: 'settings' }),
    },

    // Quick Actions
    {
      id: 'action-new-project',
      category: 'Actions',
      title: 'New Project',
      subtitle: 'Connect a GitHub repository to deploy',
      icon: <Plus size={14} />,
      action: onNewProject,
    },
    {
      id: 'action-copy-ip',
      category: 'Actions',
      title: 'Copy Server Node IP',
      subtitle: '201.18.206.78 (Hostinger VPS)',
      icon: copiedIp ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />,
      action: () => {
        navigator.clipboard.writeText('201.18.206.78');
        setCopiedIp(true);
        toast.success('Copied Server IP', '201.18.206.78 copied to clipboard');
        setTimeout(() => setCopiedIp(false), 2000);
      },
    },
    {
      id: 'action-theme',
      category: 'Actions',
      title: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
      subtitle: `Current theme: ${theme}`,
      icon: theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />,
      action: toggleTheme,
    },

    // Dynamic project matches
    ...projects.map(p => ({
      id: `project-${p.id}`,
      category: 'Projects',
      title: p.id,
      subtitle: `${p.repo} · ${p.prodBranch}`,
      icon: <Terminal size={14} className="text-purple-400" />,
      action: () => onNavigate({ page: 'project', id: p.id }),
    })),

    // Sign out
    {
      id: 'action-signout',
      category: 'Account',
      title: 'Sign Out',
      subtitle: 'End your current session',
      icon: <LogOut size={14} className="text-rose-400" />,
      action: onSignOut,
    },
  ];

  const filtered = items.filter(item => {
    const q = query.toLowerCase().trim();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.subtitle?.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev + 1) % (filtered.length || 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev - 1 + filtered.length) % (filtered.length || 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[selectedIndex]) {
        handleItemSelect(filtered[selectedIndex].action);
      }
    } else if (e.key === 'Escape') {
      handleClose();
    }
  };

  if (!isMounted) return null;

  const targetWidth = Math.min(620, windowSize.width - 32);
  const targetLeft = Math.max(16, (windowSize.width - targetWidth) / 2);
  const targetTop = Math.min(100, Math.max(45, windowSize.height * 0.12));

  const dialogStyle: React.CSSProperties = isExpanded
    ? {
        position: 'fixed',
        top: `${targetTop}px`,
        left: `${targetLeft}px`,
        width: `${targetWidth}px`,
        borderRadius: '14px',
        opacity: 1,
        transform: 'scale(1)',
        transition: 'all 260ms cubic-bezier(0.16, 1, 0.3, 1)',
        zIndex: 60,
      }
    : sourceRect
    ? {
        position: 'fixed',
        top: `${sourceRect.top}px`,
        left: `${sourceRect.left}px`,
        width: `${sourceRect.width}px`,
        height: `${sourceRect.height}px`,
        borderRadius: '8px',
        opacity: 0.85,
        transform: 'scale(1)',
        transition: 'all 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        zIndex: 60,
      }
    : {
        position: 'fixed',
        top: `${targetTop - 15}px`,
        left: `${targetLeft}px`,
        width: `${targetWidth}px`,
        borderRadius: '14px',
        opacity: 0,
        transform: 'scale(0.96)',
        transition: 'all 200ms ease-out',
        zIndex: 60,
      };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Smooth Backdrop */}
      <div
        className={`fixed inset-0 bg-black/75 backdrop-blur-md transition-opacity duration-200 ${
          isExpanded ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={handleClose}
      />

      {/* Morphing Dialog Card */}
      <div
        style={dialogStyle}
        onClick={e => e.stopPropagation()}
        className="border border-[#2a2a2a] bg-[#0c0c0c] text-[#ededed] shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 border-b border-[#1f1f1f] px-4 py-3 bg-[#0c0c0c] shrink-0">
          <Search size={16} className="text-[#888888] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a command or search projects..."
            className="w-full bg-transparent text-sm text-[#ededed] placeholder:text-[#555555] focus:outline-none"
          />
          <button
            onClick={handleClose}
            className="rounded border border-[#262626] bg-[#141414] px-1.5 py-0.5 text-[10px] font-mono text-[#777777] hover:text-white transition-colors"
          >
            ESC
          </button>
        </div>

        {/* Unfolding Results List */}
        <div
          className={`overflow-y-auto no-scrollbar transition-all duration-200 ease-out ${
            isExpanded ? 'opacity-100 max-h-[350px] p-2' : 'opacity-0 max-h-0 p-0 overflow-hidden'
          }`}
        >
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#555555]">
              No results found for "{query}"
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  onClick={() => handleItemSelect(item.action)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors text-xs ${
                    isSelected ? 'bg-[#1a1a1a] text-white' : 'text-[#a1a1a1] hover:bg-[#141414]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`shrink-0 ${isSelected ? 'text-white' : 'text-[#666666]'}`}>
                      {item.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="font-medium text-[#ededed] truncate">{item.title}</div>
                      {item.subtitle && (
                        <div className="text-[11px] text-[#666666] truncate">{item.subtitle}</div>
                      )}
                    </div>
                  </div>
                  <span className="shrink-0 text-[10px] font-mono uppercase tracking-wider text-[#555555] bg-[#121212] px-1.5 py-0.5 rounded border border-[#1f1f1f]">
                    {item.category}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div
          className={`flex items-center justify-between border-t border-[#1a1a1a] bg-[#080808] px-4 py-2 text-[11px] text-[#666666] shrink-0 transition-opacity duration-200 ${
            isExpanded ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <span>Navigation: <kbd className="text-[#888888]">↑</kbd> <kbd className="text-[#888888]">↓</kbd></span>
          <span>Select: <kbd className="text-[#888888]">↵</kbd></span>
        </div>
      </div>
    </div>
  );
}
