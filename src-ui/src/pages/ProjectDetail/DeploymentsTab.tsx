import { useState } from 'react';
import { api, type ProjectDetail, type Deployment } from '../../api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { StatusBadge, TargetBadge } from '../../components/ui/Badge';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { useToast } from '../../context/ToastContext';
import {
  ExternalLink,
  Terminal,
  RotateCcw,
  Clock,
  GitBranch,
  AlertCircle,
} from 'lucide-react';

interface DeploymentsTabProps {
  project: ProjectDetail;
  onOpenLogs: (deploymentId: number) => void;
  onReload: () => Promise<void>;
}

export function DeploymentsTab({ project, onOpenLogs, onReload }: DeploymentsTabProps) {
  const [rollbackCandidate, setRollbackCandidate] = useState<Deployment | null>(null);
  const [rollbackBusy, setRollbackBusy] = useState(false);
  const toast = useToast();

  const handleRollback = async () => {
    if (!rollbackCandidate) return;
    setRollbackBusy(true);
    try {
      const res = await api<{ deploymentId: number }>(`/deployments/${rollbackCandidate.id}/rollback`, {
        method: 'POST',
      });
      toast.success('Rollback triggered', `Production rolling back to deployment #${rollbackCandidate.id}`);
      setRollbackCandidate(null);
      await onReload();
      onOpenLogs(res.deploymentId);
    } catch (e: any) {
      toast.error('Rollback failed', e.message);
    } finally {
      setRollbackBusy(false);
    }
  };

  const ago = (t: number) => {
    const s = Math.floor((Date.now() - t) / 1000);
    if (s < 60) return `${s}s ago`;
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return new Date(t).toLocaleDateString();
  };

  if (!project.deployments.length) {
    return (
      <Card className="p-10 text-center text-xs text-[#888888]">
        No deployments yet. Push a commit to GitHub or click "Deploy" above to launch your first build.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="divide-y divide-[#1c1c1c] overflow-hidden">
        {project.deployments.map(d => {
          const isLive = project.current?.id === d.id;
          const canRollback = d.target === 'production' && d.status === 'ready' && !isLive;

          return (
            <div
              key={d.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs hover:bg-[#111111]/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono text-[#666666] w-9">#{d.id}</span>
                <StatusBadge status={d.status} />
                <TargetBadge target={d.target} live={isLive} />

                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-mono text-[#ededed]">
                    <GitBranch size={12} className="text-[#666666] shrink-0" />
                    <span className="font-medium truncate">{d.branch}</span>
                    {d.sha && (
                      <span className="text-[#666666]">({d.sha.slice(0, 7)})</span>
                    )}
                    {d.rollback_of && (
                      <span className="rounded bg-[#1a1a1a] border border-[#2a2a2a] px-1.5 py-0.2 text-[10px] text-[#888888]">
                        rollback of #{d.rollback_of}
                      </span>
                    )}
                  </div>
                  {d.error && (
                    <div className="mt-1 flex items-center gap-1.5 text-rose-400 text-[11px] font-mono truncate" title={d.error}>
                      <AlertCircle size={12} className="shrink-0" />
                      <span className="truncate">{d.error}</span>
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

                {canRollback && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => setRollbackCandidate(d)}
                    icon={<RotateCcw size={12} />}
                    className="text-[#888888] hover:text-white"
                  >
                    Rollback
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </Card>

      {/* Rollback confirmation modal */}
      {rollbackCandidate && (
        <ConfirmModal
          isOpen={true}
          title="Rollback Production"
          message={`Are you sure you want to rollback production to deployment #${rollbackCandidate.id} (${rollbackCandidate.sha?.slice(0, 7) || rollbackCandidate.branch})? This will immediately redeploy that image without rebuilding.`}
          confirmText="Confirm Rollback"
          variant="primary"
          loading={rollbackBusy}
          onConfirm={handleRollback}
          onClose={() => setRollbackCandidate(null)}
        />
      )}
    </div>
  );
}
