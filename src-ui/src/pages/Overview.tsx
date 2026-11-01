import { useState, useEffect } from 'react';
import {
  api,
  type Project,
  type ServerMetrics,
  type WorkloadsResponse,
  type Deployment,
} from '../api';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { StatusBadge, TargetBadge } from '../components/ui/Badge';
import { MetricChart } from '../components/ui/MetricChart';
import {
  Plus,
  Server,
  FolderGit2,
  Cpu,
  HardDrive,
  Activity,
  ExternalLink,
  Terminal,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import type { PageView } from '../components/layout/Navbar';

interface OverviewProps {
  onNavigate: (view: PageView) => void;
  onNewProject: () => void;
  onOpenLogs: (deploymentId: number) => void;
}

export function Overview({ onNavigate, onNewProject, onOpenLogs }: OverviewProps) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [metrics, setMetrics] = useState<ServerMetrics | null>(null);
  const [workloads, setWorkloads] = useState<WorkloadsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      const [p, m, w] = await Promise.all([
        api<Project[]>('/projects').catch(() => []),
        api<ServerMetrics>('/server/metrics?range=1h').catch(() => null),
        api<WorkloadsResponse>('/convobox').catch(() => null),
      ]);
      setProjects(p);
      setMetrics(m);
      setWorkloads(w);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 8000);
    return () => clearInterval(interval);
  }, []);

  // Compute aggregated stats
  const totalProjects = projects?.length ?? 0;
  const recentDeployments: (Deployment & { projectName: string })[] = [];

  if (projects) {
    for (const p of projects) {
      if (p.latest) {
        recentDeployments.push({ ...p.latest, projectName: p.id });
      }
    }
    recentDeployments.sort((a, b) => b.created_at - a.created_at);
  }

  const totalPods = (workloads?.workloads ?? []).reduce(
    (sum, w) => sum + (w.pods?.length || 0),
    0
  );
  const readyPods = (workloads?.workloads ?? []).reduce(
    (sum, w) => sum + (w.pods?.filter(p => p.ready)?.length || 0),
    0
  );

  const currentCpu = metrics?.cpu?.at(-1)?.[1] ?? 0;
  const currentRamMiB = metrics?.ram?.at(-1)?.[1] ?? 0;
  const totalRamMiB = metrics?.ramTotalMiB ?? 8192;
  const ramPercent = totalRamMiB ? (currentRamMiB / totalRamMiB) * 100 : 0;

  const diskUsedGiB = metrics?.disk?.usedGiB ?? 0;
  const diskAvailGiB = metrics?.disk?.availGiB ?? 0;
  const diskTotalGiB = diskUsedGiB + diskAvailGiB;
  const diskPercent = diskTotalGiB ? (diskUsedGiB / diskTotalGiB) * 100 : 0;

  const ago = (t: number) => {
    const s = Math.floor((Date.now() - t) / 1000);
    if (s < 60) return `${s}s ago`;
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return new Date(t).toLocaleDateString();
  };

  return (
    <div className="flex flex-col gap-3 sm:gap-3.5 h-full animate-in fade-in duration-150">
      {/* Page Title & Contextual Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1c1c1c] pb-2.5 shrink-0">
        <div>
          <h1 className="text-base sm:text-lg font-bold tracking-tight text-white leading-tight">Infrastructure Overview</h1>
          <p className="mt-0.5 text-[11px] text-[#888888]">
            Hostinger VPS Cluster · k3s Kubernetes engine · Real-time operational telemetry
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="xs"
            onClick={loadData}
            icon={<RefreshCw size={12} className={loading ? 'animate-spin' : ''} />}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="xs"
            onClick={onNewProject}
            icon={<Plus size={13} />}
          >
            New Project
          </Button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6 shrink-0">
        {/* Projects */}
        <Card onClick={() => onNavigate({ page: 'projects' })} className="p-2.5 sm:p-3">
          <div className="flex items-center justify-between text-[#888888] mb-1">
            <span className="text-[11px] font-medium">Projects</span>
            <FolderGit2 size={14} />
          </div>
          <div className="text-xl font-bold text-white tracking-tight leading-none">{totalProjects}</div>
          <p className="mt-1 text-[10px] text-[#666666]">Active repositories</p>
        </Card>

        {/* Workload Pods */}
        <Card onClick={() => onNavigate({ page: 'workloads' })} className="p-2.5 sm:p-3">
          <div className="flex items-center justify-between text-[#888888] mb-1">
            <span className="text-[11px] font-medium">Running Pods</span>
            <Cpu size={14} />
          </div>
          <div className="text-xl font-bold text-white tracking-tight leading-none">
            {readyPods} <span className="text-xs font-normal text-[#666666]">/ {totalPods}</span>
          </div>
          <p className="mt-1 text-[10px] text-emerald-400">All healthy</p>
        </Card>

        {/* CPU Utilization */}
        <Card onClick={() => onNavigate({ page: 'monitoring' })} className="p-2.5 sm:p-3">
          <div className="flex items-center justify-between text-[#888888] mb-1">
            <span className="text-[11px] font-medium">CPU Load</span>
            <Activity size={14} />
          </div>
          <div className="text-xl font-bold text-white tracking-tight leading-none">
            {currentCpu.toFixed(1)}%
          </div>
          <p className="mt-1 text-[10px] text-[#666666] font-mono truncate">
            {metrics?.cores ? `${metrics.cores} vCPU cores` : 'k3s node'}
          </p>
        </Card>

        {/* Memory */}
        <Card onClick={() => onNavigate({ page: 'monitoring' })} className="p-2.5 sm:p-3">
          <div className="flex items-center justify-between text-[#888888] mb-1">
            <span className="text-[11px] font-medium">Memory</span>
            <Server size={14} />
          </div>
          <div className="text-xl font-bold text-white tracking-tight leading-none">
            {(currentRamMiB / 1024).toFixed(1)}{' '}
            <span className="text-[11px] font-normal text-[#666666]">
              / {(totalRamMiB / 1024).toFixed(0)} GiB
            </span>
          </div>
          <p className="mt-1 text-[10px] text-[#666666]">{ramPercent.toFixed(0)}% utilized</p>
        </Card>

        {/* Disk Storage */}
        <Card onClick={() => onNavigate({ page: 'storage' })} className="p-2.5 sm:p-3">
          <div className="flex items-center justify-between text-[#888888] mb-1">
            <span className="text-[11px] font-medium">Storage</span>
            <HardDrive size={14} />
          </div>
          <div className="text-xl font-bold text-white tracking-tight leading-none">
            {diskUsedGiB.toFixed(0)}{' '}
            <span className="text-[11px] font-normal text-[#666666]">
              / {diskTotalGiB ? diskTotalGiB.toFixed(0) : '–'} GiB
            </span>
          </div>
          <p className="mt-1 text-[10px] text-[#666666]">{diskPercent.toFixed(0)}% used</p>
        </Card>

        {/* Security & Isolation */}
        <Card className="p-2.5 sm:p-3">
          <div className="flex items-center justify-between text-[#888888] mb-1">
            <span className="text-[11px] font-medium">Security</span>
            <ShieldCheck size={14} className="text-purple-400" />
          </div>
          <div className="text-xs font-semibold text-white tracking-tight leading-none mt-1">
            BuildKit Isolated
          </div>
          <p className="mt-1 text-[10px] text-[#666666] font-mono truncate">bridge 10.88.0.0/16</p>
        </Card>
      </div>

      {/* Real-time Telemetry Charts (Two column) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 shrink-0">
        <MetricChart
          title="CPU Utilization"
          subtitle="Netdata host metric (1h window)"
          data={metrics?.cpu || []}
          unit="%"
          series1Name="Total CPU"
          height={80}
          badge="Host Node"
        />
        <MetricChart
          title="Memory Consumption"
          subtitle="RAM utilization (1h window)"
          data={metrics?.ram || []}
          unit="MiB"
          series1Name="RAM Used"
          height={80}
          badge="Host Node"
        />
      </div>

      {/* Two Column Section: Recent Deployments + Quick Infrastructure Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 flex-1 min-h-0">
        {/* Recent Deployments Table */}
        <div className="flex flex-col min-h-0 space-y-1.5">
          <div className="flex items-center justify-between shrink-0">
            <div>
              <h2 className="text-xs font-semibold tracking-tight text-white">Recent Deployments</h2>
              <p className="text-[10px] text-[#888888]">Live build states across all cloud services</p>
            </div>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => onNavigate({ page: 'activity' })}
              icon={<ArrowRight size={12} />}
            >
              View all
            </Button>
          </div>

          <Card className="flex-1 min-h-0 overflow-y-auto">
            {recentDeployments.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-3.5 text-center border border-dashed border-[#1f1f1f] rounded-lg bg-[#080808]/40 m-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#222222] bg-[#121212] text-[#888888] mb-1.5">
                  <Terminal size={14} />
                </div>
                <div className="text-xs font-semibold text-white">No deployments recorded yet</div>
                <p className="mt-0.5 text-[10px] text-[#777777] max-w-xs">
                  Push to a GitHub branch or start a manual build to view real-time streaming logs.
                </p>
                <div className="mt-2">
                  <Button variant="outline" size="xs" onClick={onNewProject} icon={<Plus size={11} />}>
                    Connect Project
                  </Button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#1c1c1c]">
                {recentDeployments.slice(0, 4).map(d => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-[#111111]/60 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-[#555555] text-[11px] w-8">#{d.id}</span>
                      <StatusBadge status={d.status} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => onNavigate({ page: 'project', id: d.projectName })}
                            className="font-semibold text-white hover:underline truncate text-xs"
                          >
                            {d.projectName}
                          </button>
                          <TargetBadge target={d.target} />
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-[#666666] font-mono mt-0.5">
                          <span>{d.branch}</span>
                          {d.sha && <span>· {d.sha.slice(0, 7)}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-[#555555] font-mono mr-1">
                        {ago(d.created_at)}
                      </span>
                      {d.url && d.status === 'ready' && (
                        <a
                          href={d.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 rounded border border-[#222222] bg-[#141414] px-1.5 py-0.5 text-[10px] text-[#ededed] hover:border-[#383838] transition-colors"
                        >
                          Visit
                          <ExternalLink size={9} />
                        </a>
                      )}
                      <Button
                        variant="secondary"
                        size="xs"
                        onClick={() => onOpenLogs(d.id)}
                        icon={<Terminal size={10} />}
                      >
                        Logs
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Workloads Health & Quick Controls */}
        <div className="flex flex-col min-h-0 space-y-1.5">
          <div className="flex items-center justify-between shrink-0">
            <div>
              <h2 className="text-xs font-semibold tracking-tight text-white">Cluster Workloads</h2>
              <p className="text-[10px] text-[#888888]">ConvoBox & system services</p>
            </div>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => onNavigate({ page: 'workloads' })}
              icon={<ArrowRight size={12} />}
            >
              Manage
            </Button>
          </div>

          <Card className="flex-1 min-h-0 flex flex-col justify-between overflow-hidden">
            <div className="divide-y divide-[#1c1c1c] overflow-y-auto flex-1 min-h-0">
              {(workloads?.workloads || []).slice(0, 4).map(w => (
                <div key={w.name} className="flex items-center justify-between px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#ededed] truncate text-xs">{w.name}</div>
                    <div className="text-[10px] text-[#666666] font-mono truncate">
                      tag: {w.tag}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#161616] border border-[#222222] px-1.5 py-0.2 font-mono text-[10px] text-[#ededed]">
                      {w.ready}/{w.replicas} pods
                    </span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        w.ready === w.replicas && w.replicas > 0
                          ? 'bg-emerald-400'
                          : w.replicas === 0
                          ? 'bg-neutral-600'
                          : 'bg-amber-400 animate-pulse'
                      }`}
                    />
                  </div>
                </div>
              ))}
              {(!workloads || workloads.workloads.length === 0) && (
                <div className="flex flex-col items-center justify-center p-3.5 text-center border border-dashed border-[#1f1f1f] rounded-lg bg-[#080808]/40 m-2.5">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#222222] bg-[#121212] text-[#888888] mb-1.5">
                    <Cpu size={14} />
                  </div>
                  <div className="text-xs font-semibold text-white">No active workloads</div>
                  <p className="mt-0.5 text-[10px] text-[#777777]">
                    Deployments in <code className="text-white">convobox-prod</code> will appear here.
                  </p>
                </div>
              )}
            </div>

            {/* Quick Info Box Footer */}
            <div className="px-3 py-1.5 bg-[#080808] border-t border-[#1c1c1c] text-[10px] text-[#777777] flex items-center justify-between shrink-0">
              <span className="flex items-center gap-1.5 truncate">
                <Server size={11} className="text-purple-400 shrink-0" />
                <span>Platform Rails: Isolated to <code className="text-[#ededed]">lab-*</code></span>
              </span>
              <span className="font-mono text-[#555555] shrink-0 text-[9px]">ValidatingAdmissionPolicy</span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
