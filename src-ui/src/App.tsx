import { useState, useEffect, useCallback } from 'react';
import { api, AuthError, setCsrf, type Project } from './api';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { Sidebar } from './components/layout/Sidebar';
import { TopHeader } from './components/layout/TopHeader';
import { DocsModal } from './components/layout/DocsModal';
import { CommandPalette } from './components/ui/CommandPalette';
import { BuildLogDrawer } from './components/terminal/BuildLogDrawer';
import { CloudLabLogo } from './components/ui/CloudLabLogo';
import type { PageView } from './components/layout/Navbar';

// Pages
import { Login } from './pages/Login';
import { Overview } from './pages/Overview';
import { Projects } from './pages/Projects';
import { ProjectDetailPage } from './pages/ProjectDetail';
import { Workloads } from './pages/Workloads';
import { Monitoring } from './pages/Monitoring';
import { Storage } from './pages/Storage';
import { Activity } from './pages/Activity';
import { Settings } from './pages/Settings';

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </ThemeProvider>
  );
}

function AppContent() {
  const [user, setUser] = useState<string | null | undefined>(undefined);
  const [view, setView] = useState<PageView>({ page: 'overview' });

  // Projects list for search & badges
  const [projects, setProjects] = useState<Project[]>([]);

  // Modals & Drawers state
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [commandPaletteOrigin, setCommandPaletteOrigin] = useState<DOMRect | null>(null);
  const [docsModalOpen, setDocsModalOpen] = useState(false);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [logFor, setLogFor] = useState<number | null>(null);

  const handleOpenCommandPalette = (rect?: DOMRect) => {
    const sourceRect = rect || document.getElementById('header-search-bar')?.getBoundingClientRect() || null;
    setCommandPaletteOrigin(sourceRect);
    setCommandPaletteOpen(true);
  };

  // Authenticate session on boot
  useEffect(() => {
    api<{ username: string; csrf: string }>('/me')
      .then(me => {
        setCsrf(me.csrf);
        setUser(me.username);
      })
      .catch(() => setUser(null));
  }, []);

  // Listen for 401 unhandled rejections to safely redirect to login
  useEffect(() => {
    const onRejection = (e: PromiseRejectionEvent) => {
      if (e.reason instanceof AuthError) {
        setUser(null);
      }
    };
    window.addEventListener('unhandledrejection', onRejection);
    return () => window.removeEventListener('unhandledrejection', onRejection);
  }, []);

  // Fetch projects list periodically for search & counts
  const loadProjects = useCallback(async () => {
    if (!user) return;
    try {
      const p = await api<Project[]>('/projects');
      setProjects(p);
    } catch {
      // Ignored if unauthenticated
    }
  }, [user]);

  useEffect(() => {
    loadProjects();
    const t = setInterval(loadProjects, 6000);
    return () => clearInterval(t);
  }, [loadProjects]);

  // Global keyboard shortcut for Command Palette (Ctrl+K or Cmd+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (commandPaletteOpen) {
          setCommandPaletteOpen(false);
        } else {
          handleOpenCommandPalette();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [commandPaletteOpen]);

  const handleSignOut = async () => {
    await api('/logout', { method: 'POST' }).catch(() => {});
    setCsrf('');
    setUser(null);
  };

  // Loading state
  if (user === undefined) {
    return (
      <div className="flex h-screen items-center justify-center bg-black text-[#888888]">
        <div className="flex flex-col items-center gap-3">
          <CloudLabLogo size={40} className="animate-pulse" />
          <span className="font-mono text-xs tracking-tight text-[#666666]">Connecting to Cloud Lab…</span>
        </div>
      </div>
    );
  }

  // Login view
  if (user === null) {
    return <Login onLogin={u => setUser(u)} />;
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-black font-sans text-[#ededed] selection:bg-white selection:text-black">
      {/* Sleek Left Sidebar */}
      <Sidebar
        currentView={view}
        onNavigate={setView}
        username={user}
        projectCount={projects.length}
        onNewProject={() => {
          setView({ page: 'projects' });
          setNewProjectModalOpen(true);
        }}
        onOpenDocs={() => setDocsModalOpen(true)}
        onSignOut={handleSignOut}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <TopHeader
          currentView={view}
          onNavigate={setView}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          onOpenCommandPalette={handleOpenCommandPalette}
          onOpenDocs={() => setDocsModalOpen(true)}
          onNewProject={() => {
            setView({ page: 'projects' });
            setNewProjectModalOpen(true);
          }}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-3 sm:py-4 overflow-y-auto min-h-0">
          <div className="mx-auto max-w-7xl h-full flex flex-col">
            {view.page === 'overview' && (
              <Overview
                onNavigate={setView}
                onNewProject={() => {
                  setView({ page: 'projects' });
                  setNewProjectModalOpen(true);
                }}
                onOpenLogs={setLogFor}
              />
            )}

            {view.page === 'projects' && (
              <Projects
                onOpenProject={id => setView({ page: 'project', id })}
                showNewProjectModal={newProjectModalOpen}
                onCloseNewProjectModal={() => setNewProjectModalOpen(false)}
              />
            )}

            {view.page === 'project' && (
              <ProjectDetailPage
                id={view.id}
                onBack={() => setView({ page: 'projects' })}
                onOpenLogs={setLogFor}
              />
            )}

            {view.page === 'workloads' && <Workloads />}

            {view.page === 'monitoring' && <Monitoring />}

            {view.page === 'storage' && <Storage />}

            {view.page === 'activity' && (
              <Activity
                onOpenLogs={setLogFor}
                onOpenProject={id => setView({ page: 'project', id })}
              />
            )}

            {view.page === 'settings' && <Settings username={user} />}
          </div>
        </main>
      </div>

      {/* Global Command Palette */}
      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        originRect={commandPaletteOrigin}
        projects={projects}
        onNavigate={setView}
        onNewProject={() => {
          setView({ page: 'projects' });
          setNewProjectModalOpen(true);
        }}
        onSignOut={handleSignOut}
      />

      {/* Documentation Modal */}
      <DocsModal
        isOpen={docsModalOpen}
        onClose={() => setDocsModalOpen(false)}
      />

      {/* Live Build Logs Terminal Drawer */}
      {logFor !== null && (
        <BuildLogDrawer
          key={logFor}
          deploymentId={logFor}
          onClose={() => setLogFor(null)}
        />
      )}
    </div>
  );
}
