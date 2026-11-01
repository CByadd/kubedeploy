import { useState, useEffect, useCallback } from 'react';
import { api, type WorkloadsResponse } from '../api';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { RuntimeLogModal } from '../components/terminal/RuntimeLogModal';
import { useToast } from '../context/ToastContext';
import {
  Cpu,
  RotateCcw,
  Sliders,
  Terminal,
  RefreshCw,
  Globe,
  Tag,
} from 'lucide-react';

export function Workloads() {
  const [data, setData] = useState<WorkloadsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Restart modal state
  const [restartTarget, setRestartTarget] = useState<string | null>(null);
  const [restartBusy, setRestartBusy] = useState(false);

  // Scale modal state
  const [scaleTarget, setScaleTarget] = useState<{ name: string; current: number } | null>(null);
  const [scaleValue, setScaleValue] = useState<number>(1);
  const [scaleBusy, setScaleBusy] = useState(false);

  // Pod logs modal state
  const [logModal, setLogModal] = useState<{ workload: string; pod: string; logs: string } | null>(null);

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

  const handleOpenLogs = async (workloadName: string, podName: string) => {
    try {
      const res = await api<{ pod: string | null; logs: string }>(
        `/convobox/${workloadName}/logs?pod=${encodeURIComponent(podName)}`
      );
      setLogModal({
        workload: workloadName,
        pod: podName,
        logs: res.logs || '(No log output)',
      });
    } catch (e: any) {
      toast.error('Failed to fetch pod logs', e.message);
    }
  };

  const refreshPodLogs = async () => {
    if (!logModal) return;
    const res = await api<{ pod: string | null; logs: string }>(
      `/convobox/${logModal.workload}/logs?pod=${encodeURIComponent(logModal.pod)}`
    );
    setLogModal(prev => (prev ? { ...prev, logs: res.logs || '(No log output)' } : null));
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1c1c1c] pb-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">Workloads & Services</h1>
          <p className="mt-1 text-xs text-[#888888]">
            Kubernetes deployments in namespace <code className="text-[#ededed] font-mono bg-[#141414] px-1.5 py-0.2 rounded border border-[#222222]">{data?.namespace || 'convobox-prod'}</code>
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadWorkloads}
          icon={<RefreshCw size={13} className={loading ? 'animate-spin' : ''} />}
        >
          Refresh
        </Button>
      </div>

      {/* Workload Cards List */}
      {data === null ? (
        <div className="space-y-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-44 rounded-xl border border-[#1f1f1f] bg-[#0c0c0c] animate-pulse" />
          ))}
        </div>
      ) : data.workloads.length === 0 ? (
        <Card className="p-12 text-center text-xs text-[#888888]">
          No Kubernetes workloads detected in namespace {data.namespace}.
        </Card>
      ) : (
        <div className="space-y-4">
          {data.workloads.map(w => {
            const isHealthy = w.ready === w.replicas && w.replicas > 0;
            const isZero = w.replicas === 0;

            return (
              <Card key={w.name} className="overflow-hidden">
                {/* Workload Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1c1c1c] bg-[#0a0a0a] px-5 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#262626] bg-[#141414] text-white shrink-0">
                      <Cpu size={15} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-sm text-white truncate">{w.name}</h3>
                        <span className="rounded bg-[#1a1a1a] border border-[#262626] px-1.5 py-0.2 text-[10px] font-mono text-[#888888]">
                          {w.tag}
                        </span>
                        {w.helmRelease && (
                          <span className="hidden sm:inline-block rounded bg-purple-950/30 border border-purple-800/40 px-1.5 py-0.2 text-[10px] font-mono text-purple-300">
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
                  <div className="flex items-center gap-2.5">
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
                  <div className="flex items-center gap-2 px-5 py-2 bg-[#080808] border-b border-[#1c1c1c] text-xs font-mono text-[#888888]">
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
                    <div className="p-4 text-center text-xs text-[#555555]">
                      No active pods (scaled to 0).
                    </div>
                  ) : (
                    w.pods.map(p => (
                      <div
                        key={p.name}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 text-xs hover:bg-[#111111]/40 transition-colors"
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
        <RuntimeLogModal
          title={`Container Logs: ${logModal.workload}`}
          podName={logModal.pod}
          logs={logModal.logs}
          onRefresh={refreshPodLogs}
          onClose={() => setLogModal(null)}
        />
      )}
    </div>
  );
}
