import { useState, useEffect, useMemo } from 'react';
import { api, type Project, type Deployment } from '../api';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { StatusBadge, TargetBadge } from '../components/ui/Badge';
import { Input } from '../components/ui/Input';
import {
  Terminal,
  ExternalLink,
  Search,
  RefreshCw,
  Clock,
} from 'lucide-react';

interface ActivityProps {
  onOpenLogs: (deploymentId: number) => void;
  onOpenProject: (id: string) => void;
}

export function Activity({ onOpenLogs, onOpenProject }: ActivityProps) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [targetFilter, setTargetFilter] = useState<string>('all');

  const loadData = async () => {
    try {
      const res = await api<Project[]>('/projects');
      setProjects(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 5000);
    return () => clearInterval(interval);
  }, []);

  const allDeployments = useMemo(() => {
    if (!projects) return [];
    const list: (Deployment & { projectName: string })[] = [];
    for (const p of projects) {
      if (p.latest) list.push({ ...p.latest, projectName: p.id });
      if (p.current && p.current.id !== p.latest?.id) {
        list.push({ ...p.current, projectName: p.id });
      }
    }
    return list.sort((a, b) => b.created_at - a.created_at);
  }, [projects]);

  const filteredDeployments = useMemo(() => {
    return allDeployments.filter(d => {
      const q = search.toLowerCase();
      if (q && !d.projectName.toLowerCase().includes(q) && !d.branch.toLowerCase().includes(q)) {
        return false;
      }
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      if (targetFilter !== 'all' && d.target !== targetFilter) return false;
      return true;
    });
  }, [allDeployments, search, statusFilter, targetFilter]);

  const ago = (t: number) => {
    const s = Math.floor((Date.now() - t) / 1000);
    if (s < 60) return `${s}s ago`;
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return new Date(t).toLocaleDateString();
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1c1c1c] pb-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">Activity & Deployment History</h1>
          <p className="mt-1 text-xs text-[#888888]">
            Audit log of all build executions, production rollouts, and preview environments
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadData}
          icon={<RefreshCw size={13} className={loading ? 'animate-spin' : ''} />}
        >
          Refresh
        </Button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#666666]" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by project or branch..."
            className="pl-9"
          />
        </div>

        <div className="flex items-center gap-2">
          {/* Status filter */}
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

          {/* Target filter */}
          <div className="flex items-center rounded-lg border border-[#222222] bg-[#0c0c0c] p-0.5 text-xs">
            {(['all', 'production', 'preview'] as const).map(t => (
              <button
                key={t}
                onClick={() => setTargetFilter(t)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                  targetFilter === t
                    ? 'bg-[#222222] text-white'
                    : 'text-[#777777] hover:text-[#cccccc]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Deployments Stream Table */}
      <Card className="divide-y divide-[#1c1c1c] overflow-hidden">
        {filteredDeployments.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#555555]">
            No activity matches your filters.
          </div>
        ) : (
          filteredDeployments.map(d => (
            <div
              key={`${d.projectName}-${d.id}`}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-xs hover:bg-[#111111]/50 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="font-mono text-[#666666] w-9">#{d.id}</span>
                <StatusBadge status={d.status} />
                <TargetBadge target={d.target} />

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onOpenProject(d.projectName)}
                      className="font-semibold text-white hover:underline truncate"
                    >
                      {d.projectName}
                    </button>
                    <span className="text-[#555555]">/</span>
                    <span className="font-mono text-[#888888] truncate">{d.branch}</span>
                    {d.sha && (
                      <span className="font-mono text-[#555555] hidden sm:inline">
                        ({d.sha.slice(0, 7)})
                      </span>
                    )}
                  </div>
                  {d.error && (
                    <div className="mt-0.5 text-[11px] text-rose-400 font-mono truncate max-w-md">
                      {d.error}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 font-mono text-[11px] text-[#666666] mr-2">
                  <Clock size={11} />
                  <span>{ago(d.created_at)}</span>
                </div>

                {d.url && d.status === 'ready' && (
                  <a
                    href={d.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 rounded border border-[#222222] bg-[#141414] px-2 py-1 text-[11px] text-[#ededed] hover:border-[#383838] transition-colors"
                  >
                    Visit
                    <ExternalLink size={10} />
                  </a>
                )}

                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => onOpenLogs(d.id)}
                  icon={<Terminal size={12} />}
                >
                  Logs
                </Button>
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
