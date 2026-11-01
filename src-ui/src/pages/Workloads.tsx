import { useState, useEffect, useCallback, useMemo } from 'react';
import { api, type WorkloadsResponse } from '../api';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { LiveLogModal } from '../components/terminal/LiveLogModal';
import { useToast } from '../context/ToastContext';
import {
  Cpu,
  RotateCcw,
  Sliders,
  Terminal,
  RefreshCw,
  Globe,
  Tag,
  LayoutGrid,
  List,
  Search,
} from 'lucide-react';

export function Workloads() {
  const [data, setData] = useState<WorkloadsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');

  // Restart modal state
  const [restartTarget, setRestartTarget] = useState<string | null>(null);
  const [restartBusy, setRestartBusy] = useState(false);

  // Scale modal state
  const [scaleTarget, setScaleTarget] = useState<{ name: string; current: number } | null>(null);
  const [scaleValue, setScaleValue] = useState<number>(1);
  const [scaleBusy, setScaleBusy] = useState(false);

  // Pod logs modal state
  const [logModal, setLogModal] = useState<{ workload: string; pod: string } | null>(null);

  const toast = useToast();

  const loadWorkloads = useCallback(async () => {
    try {
      const res = await api<WorkloadsResponse>('/convobox');
      setData(res);
    } catch (e: any) {
      toast.error('Failed to load workloads', e.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadWorkloads();
    const interval = setInterval(loadWorkloads, 6000);
    return () => clearInterval(interval);
  }, [loadWorkloads]);

  const handleRestart = async () => {
    if (!restartTarget) return;
    setRestartBusy(true);
    try {
      await api(`/convobox/${restartTarget}/restart`, { method: 'POST' });
      toast.success('Rollout restarted', `Deployment ${restartTarget} is performing a rolling update`);
      setRestartTarget(null);
      await loadWorkloads();
    } catch (e: any) {
      toast.error('Restart failed', e.message);
    } finally {
      setRestartBusy(false);
    }
  };

  const handleScale = async () => {
    if (!scaleTarget) return;
    setScaleBusy(true);
    try {
      await api(`/convobox/${scaleTarget.name}/scale`, {
        method: 'POST',
        body: { replicas: scaleValue },
      });
      toast.success('Replicas scaled', `${scaleTarget.name} set to ${scaleValue} replicas`);
      setScaleTarget(null);
      await loadWorkloads();
    } catch (e: any) {
      toast.error('Scaling failed', e.message);
    } finally {
      setScaleBusy(false);
    }
  };

  // Opens the live tail; the stream carries every pod of the workload, starting filtered to this one.
  const handleOpenLogs = (workloadName: string, podName: string) => setLogModal({ workload: workloadName, pod: podName });

  const filteredWorkloads = useMemo(() => {
    if (!data?.workloads) return [];
    const q = searchQuery.toLowerCase().trim();
    if (!q) return data.workloads;
    return data.workloads.filter(
      w =>
        w.name.toLowerCase().includes(q) ||
        w.tag.toLowerCase().includes(q) ||
        w.image.toLowerCase().includes(q) ||
        (w.helmRelease && w.helmRelease.toLowerCase().includes(q))
    );
  }, [data, searchQuery]);

  const totalPods = (data?.workloads || []).reduce((acc, w) => acc + (w.pods?.length || 0), 0);
  const readyPods = (data?.workloads || []).reduce((acc, w) => acc + (w.pods?.filter(p => p.ready)?.length || 0), 0);

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1c1c1c] pb-3 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-white leading-tight">Workloads & Services</h1>
            <span className="rounded-full bg-[#161616] border border-[#222222] px-2 py-0.2 text-[10px] font-mono text-[#888888]">
              {data?.workloads.length ?? 0} deployments
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#888888]">
            Kubernetes deployments in namespace <code className="text-[#ededed] font-mono bg-[#141414] px-1.5 py-0.2 rounded border border-[#222222]">{data?.namespace || 'convobox-prod'}</code>
          </p>
        </div>

        {/* Header Controls: Search, View Mode Toggle, Refresh */}
        <div className="flex items-center gap-2.5">
          {/* Quick Search */}
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#666666]" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Filter workloads..."
              className="w-40 sm:w-48 rounded-lg border border-[#222222] bg-[#0c0c0c] pl-8 pr-2.5 py-1 text-xs text-[#ededed] placeholder:text-[#555555] focus:border-[#444444] focus:outline-none transition-colors"
            />
          </div>

          {/* Grid / List View Toggle */}
          <div className="flex items-center gap-0.5 rounded-lg border border-[#222222] bg-[#0c0c0c] p-0.5">
            <button
              onClick={() => setViewMode('grid')}
              className={`rounded p-1 text-xs transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[#1e1e1e] text-white shadow-sm'
                  : 'text-[#666666] hover:text-[#ededed]'
              }`}
              title="Grid View"
              aria-label="Grid View"
            >
              <LayoutGrid size={13} />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`rounded p-1 text-xs transition-colors ${
                viewMode === 'list'
                  ? 'bg-[#1e1e1e] text-white shadow-sm'
                  : 'text-[#666666] hover:text-[#ededed]'
              }`}
              title="List View"
              aria-label="List View"
            >
              <List size={13} />
            </button>
          </div>

          <Button
            variant="outline"
            size="xs"
            onClick={loadWorkloads}
            icon={<RefreshCw size={12} className={loading ? 'animate-spin' : ''} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Stats Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
        <div className="rounded-lg border border-[#222222] bg-[#0c0c0c] p-2.5">
          <span className="text-[10px] font-mono uppercase text-[#666666] block">Deployments</span>
          <div className="text-lg font-bold text-white mt-0.5">{data?.workloads.length ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[#222222] bg-[#0c0c0c] p-2.5">
          <span className="text-[10px] font-mono uppercase text-[#666666] block">Active Pods</span>
          <div className="text-lg font-bold text-white mt-0.5">
            {readyPods} <span className="text-xs font-normal text-[#666666]">/ {totalPods}</span>
          </div>
        </div>
        <div className="rounded-lg border border-[#222222] bg-[#0c0c0c] p-2.5">
          <span className="text-[10px] font-mono uppercase text-[#666666] block">Cluster Health</span>
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-400 mt-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>K3s Engine Active</span>
          </div>
        </div>
        <div className="rounded-lg border border-[#222222] bg-[#0c0c0c] p-2.5">
          <span className="text-[10px] font-mono uppercase text-[#666666] block">Namespace</span>
          <div className="text-xs font-mono text-purple-300 truncate mt-1">
            {data?.namespace || 'convobox-prod'}
          </div>
        </div>
      </div>

      {/* Loading Skeleton */}
      {data === null ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-64 rounded-xl border border-[#1f1f1f] bg-[#0c0c0c] animate-pulse" />
          ))}
        </div>
      ) : filteredWorkloads.length === 0 ? (
        <Card className="p-10 text-center text-xs text-[#888888]">
          {searchQuery ? `No workloads matching "${searchQuery}"` : `No Kubernetes workloads detected in namespace ${data.namespace}.`}
        </Card>
      ) : viewMode === 'grid' ? (
        /* GRID VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredWorkloads.map(w => {
            const isHealthy = w.ready === w.replicas && w.replicas > 0;
            const isZero = w.replicas === 0;

            return (
              <Card
                key={w.name}
                className="group flex flex-col justify-between overflow-hidden border border-[#222222] hover:border-[#383838] transition-all bg-[#0a0a0a] shadow-sm"
              >
                {/* Card Top Body */}
                <div className="p-4 space-y-3">
                  {/* Title & Status Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#262626] bg-[#141414] text-white shrink-0 mt-0.5">
                        <Cpu size={15} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-semibold text-sm text-white truncate group-hover:text-purple-300 transition-colors">
                            {w.name}
                          </h3>
                          <span className="rounded bg-[#1a1a1a] border border-[#262626] px-1.5 py-0.2 text-[10px] font-mono text-[#888888]">
                            {w.tag}
                          </span>
                          {w.helmRelease && (
                            <span className="rounded bg-purple-950/30 border border-purple-800/40 px-1.5 py-0.2 text-[9px] font-mono text-purple-300">
                              helm: {w.helmRelease}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 text-[11px] text-[#666666] font-mono mt-0.5 truncate" title={w.image}>
                          <Tag size={10} className="shrink-0" />
                          <span className="truncate">{w.image}</span>
                        </div>
                      </div>
                    </div>

                    {/* Status Pill */}
                    <div className="flex items-center gap-1.5 shrink-0 rounded-full border border-[#222222] bg-[#121212] px-2 py-0.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isHealthy
                            ? 'bg-emerald-400'
                            : isZero
                            ? 'bg-neutral-600'
                            : 'bg-amber-400 animate-pulse'
                        }`}
                      />
                      <span className="text-[11px] font-mono font-medium text-[#ededed]">
                        {w.ready}/{w.replicas} ready
                      </span>
                    </div>
                  </div>

                  {/* Ingress Routes if any */}
                  {w.hosts.length > 0 && (
                    <div className="flex items-center gap-1.5 rounded-md border border-[#1f1f1f] bg-[#070707] px-2.5 py-1.5 text-[11px] font-mono text-[#888888]">
                      <Globe size={12} className="text-sky-400 shrink-0" />
                      <div className="truncate flex items-center gap-2 min-w-0">
                        {w.hosts.map(h => (
                          <a
                            key={h}
                            href={`https://${h}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-purple-300 hover:underline truncate"
                          >
                            {h}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Pods list */}
                  <div className="space-y-1.5 pt-0.5">
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#555555]">
                      <span>Pods ({w.pods.length})</span>
                      <span>CPU · RAM</span>
                    </div>

                    {w.pods.length === 0 ? (
                      <div className="rounded-md border border-dashed border-[#1f1f1f] bg-[#070707]/60 p-3 text-center text-[11px] text-[#666666]">
                        No active pods (scaled to 0).
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-[150px] overflow-y-auto pr-0.5 no-scrollbar">
                        {w.pods.map(p => (
                          <div
                            key={p.name}
                            className="flex items-center justify-between gap-2 rounded-md border border-[#1c1c1c] bg-[#0f0f0f] px-2.5 py-1.5 text-xs hover:border-[#2a2a2a] transition-colors"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <StatusBadge status={p.phase} />
                              <span className="font-mono text-[#ededed] text-[11px] truncate" title={p.name}>
                                {p.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[10px] font-mono text-[#777777]">
                                {p.cpu || '0m'} · {p.memory || '–'}
                              </span>
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => handleOpenLogs(w.name, p.name)}
                                icon={<Terminal size={10} />}
                                className="px-1.5 py-0.5 text-[10px] h-6"
                              >
                                Logs
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="flex items-center justify-between border-t border-[#1a1a1a] bg-[#070707] px-4 py-2.5">
                  <div className="text-[11px] text-[#666666] font-mono">
                    {w.replicas === 1 ? '1 instance' : `${w.replicas} instances`}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => {
                        setScaleTarget({ name: w.name, current: w.replicas });
                        setScaleValue(w.replicas);
                      }}
                      icon={<Sliders size={11} />}
                    >
                      Scale
                    </Button>
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => setRestartTarget(w.name)}
                      icon={<RotateCcw size={11} />}
                    >
                      Restart
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        /* LIST VIEW */
        <div className="space-y-3">
          {filteredWorkloads.map(w => {
            const isHealthy = w.ready === w.replicas && w.replicas > 0;
            const isZero = w.replicas === 0;

            return (
              <Card key={w.name} className="overflow-hidden border border-[#222222] hover:border-[#333333] transition-all">
                {/* Workload Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1c1c1c] bg-[#0a0a0a] px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#262626] bg-[#141414] text-white shrink-0">
                      <Cpu size={15} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-sm text-white truncate">{w.name}</h3>
                        <span className="rounded bg-[#1a1a1a] border border-[#262626] px-1.5 py-0.2 text-[10px] font-mono text-[#888888]">
                          {w.tag}
                        </span>
                        {w.helmRelease && (
                          <span className="rounded bg-purple-950/30 border border-purple-800/40 px-1.5 py-0.2 text-[10px] font-mono text-purple-300">
                            helm: {w.helmRelease}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-[#666666] font-mono mt-0.5 truncate">
                        <Tag size={10} />
                        <span className="truncate">{w.image}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions & Status */}
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 mr-2">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isHealthy
                            ? 'bg-emerald-400'
                            : isZero
                            ? 'bg-neutral-600'
                            : 'bg-amber-400 animate-pulse'
                        }`}
                      />
                      <span className="text-xs font-mono font-medium text-[#ededed]">
                        {w.ready}/{w.replicas} ready
                      </span>
                    </div>

                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => {
                        setScaleTarget({ name: w.name, current: w.replicas });
                        setScaleValue(w.replicas);
                      }}
                      icon={<Sliders size={12} />}
                    >
                      Scale
                    </Button>

                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => setRestartTarget(w.name)}
                      icon={<RotateCcw size={12} />}
                    >
                      Restart
                    </Button>
                  </div>
                </div>

                {/* Hosts if routed */}
                {w.hosts.length > 0 && (
                  <div className="flex items-center gap-2 px-4 py-1.5 bg-[#080808] border-b border-[#1c1c1c] text-xs font-mono text-[#888888]">
                    <Globe size={12} className="text-sky-400" />
                    <span>Ingress routes:</span>
                    {w.hosts.map(h => (
                      <a
                        key={h}
                        href={`https://${h}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-purple-300 hover:underline"
                      >
                        {h}
                      </a>
                    ))}
                  </div>
                )}

                {/* Pods list */}
                <div className="divide-y divide-[#181818] bg-[#0c0c0c]">
                  {w.pods.length === 0 ? (
                    <div className="p-3 text-center text-xs text-[#555555]">
                      No active pods (scaled to 0).
                    </div>
                  ) : (
                    w.pods.map(p => (
                      <div
                        key={p.name}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs hover:bg-[#111111]/40 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <StatusBadge status={p.phase} />
                          <span className="font-mono text-[#ededed] font-medium truncate">
                            {p.name}
                          </span>
                        </div>

                        <div className="flex items-center gap-4 text-xs font-mono text-[#777777]">
                          <span>restarts: <strong className="text-[#ededed]">{p.restarts}</strong></span>
                          <span>cpu: <strong className="text-[#ededed]">{p.cpu || '–'}</strong></span>
                          <span>ram: <strong className="text-[#ededed]">{p.memory || '–'}</strong></span>

                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => handleOpenLogs(w.name, p.name)}
                            icon={<Terminal size={11} />}
                          >
                            Logs
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Restart Rollout Confirmation Modal */}
      {restartTarget && (
        <ConfirmModal
          isOpen={true}
          title={`Restart Workload "${restartTarget}"`}
          message={`Perform a zero-downtime rolling restart of deployment "${restartTarget}"? New pods will be spawned and health-checked before old pods terminate.`}
          confirmText="Restart Rollout"
          variant="primary"
          loading={restartBusy}
          onConfirm={handleRestart}
          onClose={() => setRestartTarget(null)}
        />
      )}

      {/* Scale Workload Modal */}
      {scaleTarget && (
        <Modal
          isOpen={true}
          title={`Scale Replicas: ${scaleTarget.name}`}
          description="Adjust the number of parallel container instances (0 to 6 replicas)."
          onClose={() => setScaleTarget(null)}
          maxWidth="sm"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#888888]">Target Replicas:</span>
              <span className="text-lg font-bold font-mono text-white">{scaleValue}</span>
            </div>

            <input
              type="range"
              min="0"
              max="6"
              step="1"
              value={scaleValue}
              onChange={e => setScaleValue(Number(e.target.value))}
              className="w-full accent-white"
            />

            <div className="flex justify-between text-[11px] font-mono text-[#666666]">
              <span>0 (Sleep)</span>
              <span>1</span>
              <span>2</span>
              <span>3</span>
              <span>4</span>
              <span>5</span>
              <span>6 (Max)</span>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#1f1f1f]">
              <Button variant="ghost" size="sm" onClick={() => setScaleTarget(null)} disabled={scaleBusy}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleScale} loading={scaleBusy}>
                Apply Scaling
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Pod Logs Modal */}
      {logModal && (
        <LiveLogModal
          key={logModal.workload}
          title={`Live logs: ${logModal.workload}`}
          url={`/api/convobox/${encodeURIComponent(logModal.workload)}/logs/stream`}
          initialPod={logModal.pod}
          onClose={() => setLogModal(null)}
        />
      )}
    </div>
  );
}
