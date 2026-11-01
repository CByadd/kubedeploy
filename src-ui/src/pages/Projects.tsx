import { useState, useEffect, useMemo } from 'react';
import { api, type Project } from '../api';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/Badge';
import { Input, Label, ErrorBanner } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { GithubIcon } from '../components/ui/GithubIcon';
import { useToast } from '../context/ToastContext';
import {
  Plus,
  Search,
  ExternalLink,
  Copy,
  Check,
  LayoutGrid,
  List,
  GitBranch,
  Terminal,
  FolderGit2,
  RefreshCw,
  Clock,
  ArrowUpRight,
} from 'lucide-react';

interface ProjectsProps {
  onOpenProject: (id: string) => void;
  showNewProjectModal: boolean;
  onCloseNewProjectModal: () => void;
}

export function Projects({
  onOpenProject,
  showNewProjectModal,
  onCloseNewProjectModal,
}: ProjectsProps) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'building' | 'failed'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  // New Project Form state
  const [newForm, setNewForm] = useState({
    name: '',
    repo: '',
    prodBranch: 'main',
    port: '',
    healthPath: '/',
  });
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const toast = useToast();

  const loadProjects = async () => {
    try {
      const p = await api<Project[]>('/projects');
      setProjects(p);
    } catch (e: any) {
      toast.error('Failed to load projects', e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
    const interval = setInterval(loadProjects, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleCopy = (e: React.MouseEvent, url: string) => {
    e.stopPropagation();
    navigator.clipboard.writeText(url);
    setCopiedUrl(url);
    toast.success('URL copied to clipboard');
    setTimeout(() => setCopiedUrl(null), 2000);
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateBusy(true);
    setCreateError(null);
    try {
      const p = await api<Project>('/projects', {
        method: 'POST',
        body: {
          ...newForm,
          port: newForm.port ? Number(newForm.port) : undefined,
        },
      });
      toast.success('Project created', `Project ${p.id} successfully configured`);
      onCloseNewProjectModal();
      setNewForm({ name: '', repo: '', prodBranch: 'main', port: '', healthPath: '/' });
      onOpenProject(p.id);
    } catch (err: any) {
      setCreateError(err.message || 'Failed to create project');
    } finally {
      setCreateBusy(false);
    }
  };

  const ago = (t: number) => {
    const s = Math.floor((Date.now() - t) / 1000);
    if (s < 60) return `${s}s ago`;
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return new Date(t).toLocaleDateString();
  };

  const filteredProjects = useMemo(() => {
    if (!projects) return [];
    return projects.filter(p => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        p.id.toLowerCase().includes(q) ||
        p.repo.toLowerCase().includes(q) ||
        p.productionUrl.toLowerCase().includes(q);

      if (!matchesSearch) return false;

      if (statusFilter === 'all') return true;
      if (statusFilter === 'ready') return p.latest?.status === 'ready';
      if (statusFilter === 'building')
        return p.latest?.status === 'building' || p.latest?.status === 'deploying' || p.latest?.status === 'queued';
      if (statusFilter === 'failed') return p.latest?.status === 'failed';
      return true;
    });
  }, [projects, searchQuery, statusFilter]);

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1c1c1c] pb-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">Projects & Deployments</h1>
          <p className="mt-1 text-xs text-[#888888]">
            Push to production branch to ship; feature branches automatically generate preview URLs
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={loadProjects}
            icon={<RefreshCw size={13} className={loading ? 'animate-spin' : ''} />}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setCreateError(null);
            }}
            icon={<Plus size={14} />}
          >
            New Project
          </Button>
        </div>
      </div>

      {/* Filter and View Mode Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#666666]" />
          <Input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search projects by name or repo..."
            className="pl-9"
          />
        </div>

        {/* Status filters & Grid/List toggle */}
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-[#222222] bg-[#0c0c0c] p-0.5 text-xs">
            {(['all', 'ready', 'building', 'failed'] as const).map(s => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                  statusFilter === s
                    ? 'bg-[#222222] text-white'
                    : 'text-[#777777] hover:text-[#cccccc]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="flex items-center rounded-lg border border-[#222222] bg-[#0c0c0c] p-0.5 text-xs">
            <button
              onClick={() => setViewMode('grid')}
              className={`rounded-md p-1 transition-colors ${
                viewMode === 'grid' ? 'bg-[#222222] text-white' : 'text-[#777777] hover:text-white'
              }`}
              title="Grid view"
            >
              <LayoutGrid size={14} />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`rounded-md p-1 transition-colors ${
                viewMode === 'list' ? 'bg-[#222222] text-white' : 'text-[#777777] hover:text-white'
              }`}
              title="List view"
            >
              <List size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Projects Grid or List */}
      {projects === null ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map(i => (
            <div
              key={i}
              className="h-44 rounded-xl border border-[#1f1f1f] bg-[#0c0c0c] animate-pulse"
            />
          ))}
        </div>
      ) : filteredProjects.length === 0 ? (
        <Card className="p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#262626] bg-[#141414] text-[#888888] mb-4">
            <FolderGit2 size={22} />
          </div>
          <h3 className="text-sm font-semibold text-white">No projects found</h3>
          <p className="mt-1 text-xs text-[#888888] max-w-sm mx-auto">
            {searchQuery
              ? `No projects match "${searchQuery}". Clear your search query to view all.`
              : 'Connect a GitHub repository to build, deploy, and expose your cloud application.'}
          </p>
          <div className="mt-4">
            <Button variant="primary" size="sm" onClick={onCloseNewProjectModal} icon={<Plus size={14} />}>
              Create New Project
            </Button>
          </div>
        </Card>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProjects.map(p => {
            const hasDeployed = !!p.current;
            const displayUrl = p.productionUrl.replace('https://', '');

            return (
              <Card
                key={p.id}
                onClick={() => onOpenProject(p.id)}
                className="group relative flex flex-col justify-between p-5 hover:border-[#383838] transition-all"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-sm text-white truncate group-hover:text-purple-300 transition-colors">
                          {p.id}
                        </h3>
                        <ArrowUpRight
                          size={14}
                          className="opacity-0 group-hover:opacity-100 transition-opacity text-[#888888]"
                        />
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-[#666666] truncate font-mono">
                        <GithubIcon size={12} className="shrink-0" />
                        <span className="truncate">{p.repo}</span>
                      </div>
                    </div>
                    {p.latest && <StatusBadge status={p.latest.status} />}
                  </div>

                  {/* Production Domain */}
                  <div className="mt-3 flex items-center justify-between rounded-md border border-[#1f1f1f] bg-[#080808] px-2.5 py-1.5 text-xs font-mono">
                    <span className="text-[#a1a1a1] truncate max-w-[200px]">
                      {hasDeployed ? displayUrl : 'Not deployed yet'}
                    </span>
                    {hasDeployed && (
                      <div className="flex items-center gap-1 shrink-0 ml-1">
                        <button
                          onClick={e => handleCopy(e, p.productionUrl)}
                          className="text-[#666666] hover:text-white p-0.5 rounded transition-colors"
                          title="Copy production URL"
                        >
                          {copiedUrl === p.productionUrl ? (
                            <Check size={12} className="text-emerald-400" />
                          ) : (
                            <Copy size={12} />
                          )}
                        </button>
                        <a
                          href={p.productionUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={e => e.stopPropagation()}
                          className="text-[#666666] hover:text-white p-0.5 rounded transition-colors"
                          title="Open production URL"
                        >
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card footer details */}
                <div className="mt-4 pt-3 border-t border-[#1a1a1a] flex items-center justify-between text-[11px] text-[#666666]">
                  <div className="flex items-center gap-1.5 font-mono truncate">
                    <GitBranch size={11} className="shrink-0" />
                    <span>{p.latest?.branch || p.prodBranch}</span>
                    {p.latest?.sha && (
                      <span className="text-[#555555]">· {p.latest.sha.slice(0, 7)}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0 font-mono text-[10px]">
                    <Clock size={10} />
                    <span>{p.latest ? ago(p.latest.created_at) : 'Created'}</span>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        /* List View */
        <Card className="divide-y divide-[#1c1c1c] overflow-hidden">
          {filteredProjects.map(p => (
            <div
              key={p.id}
              onClick={() => onOpenProject(p.id)}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-xs hover:bg-[#111111]/60 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#222222] bg-[#141414] text-white shrink-0">
                  <Terminal size={15} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">{p.id}</span>
                    {p.latest && <StatusBadge status={p.latest.status} />}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-[#666666] font-mono mt-0.5">
                    <GithubIcon size={11} />
                    <span>{p.repo}</span>
                    <span>· {p.prodBranch}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <a
                  href={p.productionUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={e => e.stopPropagation()}
                  className="hidden sm:inline-flex items-center gap-1 text-xs font-mono text-[#888888] hover:text-white transition-colors"
                >
                  {p.productionUrl.replace('https://', '')}
                  <ExternalLink size={11} />
                </a>

                <span className="text-[11px] text-[#555555] font-mono">
                  {p.latest ? ago(p.latest.created_at) : 'Not deployed'}
                </span>

                <Button variant="outline" size="xs">
                  Configure
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* New Project Modal */}
      <Modal
        isOpen={showNewProjectModal}
        onClose={onCloseNewProjectModal}
        title="Connect & Deploy New Project"
        description="BuildKit generates and deploys containers automatically upon push."
        maxWidth="lg"
      >
        <form onSubmit={handleCreateProject} className="space-y-4">
          <ErrorBanner message={createError} />

          <div>
            <Label required>Project Name</Label>
            <Input
              value={newForm.name}
              onChange={e => setNewForm(f => ({ ...f, name: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') }))}
              placeholder="my-saas-app"
              required
              autoFocus
            />
            <p className="mt-1 text-[11px] text-[#666666]">
              2-24 lowercase characters and single dashes. Becomes <code className="text-white">&lt;name&gt;.lab.convobox.in</code>.
            </p>
          </div>

          <div>
            <Label required>GitHub Repository</Label>
            <Input
              value={newForm.repo}
              onChange={e => setNewForm(f => ({ ...f, repo: e.target.value }))}
              placeholder="owner/repo or https://github.com/owner/repo"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label>Production Branch</Label>
              <Input
                value={newForm.prodBranch}
                onChange={e => setNewForm(f => ({ ...f, prodBranch: e.target.value }))}
                placeholder="main"
              />
            </div>

            <div>
              <Label>Port (auto)</Label>
              <Input
                value={newForm.port}
                onChange={e => setNewForm(f => ({ ...f, port: e.target.value }))}
                placeholder="auto (3000/8080)"
                inputMode="numeric"
              />
            </div>

            <div>
              <Label>Health Path</Label>
              <Input
                value={newForm.healthPath}
                onChange={e => setNewForm(f => ({ ...f, healthPath: e.target.value }))}
                placeholder="/"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#1f1f1f]">
            <Button type="button" variant="ghost" size="sm" onClick={onCloseNewProjectModal} disabled={createBusy}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={createBusy}>
              Create Project
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
