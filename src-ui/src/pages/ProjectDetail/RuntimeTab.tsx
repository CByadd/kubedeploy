import { useState, useEffect, useCallback } from 'react';
import { api, type ProjectDetail } from '../../api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/Input';
import { useToast } from '../../context/ToastContext';
import { RefreshCw, Terminal, Copy, Check, Server, Radio } from 'lucide-react';
import { LiveLogModal } from '../../components/terminal/LiveLogModal';

interface RuntimeTabProps {
  project: ProjectDetail;
}

export function RuntimeTab({ project }: RuntimeTabProps) {
  const previews = [...new Set(project.deployments.filter(d => d.target === 'preview').map(d => d.branch))];
  const [selectedBranch, setSelectedBranch] = useState('');
  const [data, setData] = useState<{ pod: string | null; logs: string } | null>(null);
  const [metrics, setMetrics] = useState<{ pod: string; cpu?: string; memory?: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [live, setLive] = useState(false);
  const toast = useToast();

  const loadRuntime = useCallback(async () => {
    setBusy(true);
    try {
      const [logsData, metricsData] = await Promise.all([
        api<{ pod: string | null; logs: string }>(
          `/projects/${project.id}/runtime-logs?branch=${encodeURIComponent(selectedBranch)}`
        ),
        api<{ pod: string; cpu?: string; memory?: string }[]>(`/projects/${project.id}/metrics`).catch(() => []),
      ]);
      setData(logsData);
      setMetrics(metricsData);
    } catch (e: any) {
      toast.error('Failed to load runtime telemetry', e.message);
    } finally {
      setBusy(false);
    }
  }, [project.id, selectedBranch, toast]);

  useEffect(() => {
    loadRuntime();
  }, [loadRuntime]);

  const handleCopyLogs = () => {
    if (!data?.logs) return;
    navigator.clipboard.writeText(data.logs);
    setCopied(true);
    toast.success('Logs copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4">
      {/* Controls: Branch picker & refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-56">
            <Select
              value={selectedBranch}
              onChange={e => setSelectedBranch(e.target.value)}
              aria-label="Workload branch"
            >
              <option value="">Production (web)</option>
              {previews.map(b => (
                <option key={b} value={b}>Preview: {b}</option>
              ))}
            </Select>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={loadRuntime}
            loading={busy}
            icon={<RefreshCw size={12} />}
          >
            Refresh
          </Button>

          <Button variant="primary" size="sm" onClick={() => setLive(true)} icon={<Radio size={12} />}>
            Live tail
          </Button>

          {data?.pod && (
            <span className="font-mono text-xs text-[#777777] hidden md:inline">
              Pod: <code className="text-[#ededed]">{data.pod}</code>
            </span>
          )}
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={handleCopyLogs}
          disabled={!data?.logs}
          icon={copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
        >
          Copy logs
        </Button>
      </div>

      {/* Pod resource metrics badges */}
      {metrics.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {metrics.map(m => (
            <div
              key={m.pod}
              className="flex items-center gap-2 rounded-md border border-[#222222] bg-[#0c0c0c] px-3 py-1.5 text-xs font-mono"
            >
              <Server size={12} className="text-purple-400" />
              <span className="text-[#888888]">{m.pod.split('-').slice(-2).join('-')}:</span>
              <span className="text-[#ededed]">CPU: {m.cpu ?? '–'}</span>
              <span className="text-[#555555]">·</span>
              <span className="text-[#ededed]">RAM: {m.memory ?? '–'}</span>
            </div>
          ))}
        </div>
      )}

      {/* Terminal log window */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1c1c1c] bg-[#080808] px-4 py-2 text-xs">
          <div className="flex items-center gap-2 font-mono text-[#888888]">
            <Terminal size={13} />
            <span>Standard Output & Errors (tail 300)</span>
          </div>
          <span className="text-[10px] font-mono text-[#555555]">auto-tail</span>
        </div>

        <pre className="max-h-[60vh] min-h-[260px] overflow-auto p-4 font-mono text-xs leading-relaxed text-[#cccccc] select-text">
          {data ? (
            data.pod ? (
              data.logs || '(Workload container is running; waiting for output)'
            ) : (
              <span className="text-[#666666]">No active container found for this branch workload.</span>
            )
          ) : (
            <span className="text-[#666666]">Connecting to Kubernetes node stream…</span>
          )}
        </pre>
      </Card>

      {live && (
        <LiveLogModal
          title={`Live logs: ${project.id} · ${selectedBranch ? `preview ${selectedBranch}` : 'production'}`}
          url={`/api/projects/${project.id}/logs/stream?branch=${encodeURIComponent(selectedBranch)}`}
          onClose={() => setLive(false)}
        />
      )}
    </div>
  );
}
