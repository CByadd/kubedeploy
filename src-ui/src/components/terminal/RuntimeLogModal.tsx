import { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { RefreshCw, Copy, Check, Terminal } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

interface RuntimeLogModalProps {
  title: string;
  podName: string | null;
  logs: string;
  onRefresh: () => Promise<void>;
  onClose: () => void;
}

export function RuntimeLogModal({
  title,
  podName,
  logs,
  onRefresh,
  onClose,
}: RuntimeLogModalProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(logs);
    setCopied(true);
    toast.success('Logs copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Modal
      title={title}
      description={podName ? `Pod: ${podName} · tail 300 lines with timestamps` : 'Pod logs'}
      onClose={onClose}
      maxWidth="2xl"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-mono text-[#888888]">
            <Terminal size={14} />
            <span className="truncate max-w-[300px]">{podName ?? 'No running container'}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="xs"
              onClick={handleRefresh}
              loading={refreshing}
              icon={<RefreshCw size={12} />}
            >
              Refresh
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={handleCopy}
              icon={copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
            >
              Copy
            </Button>
          </div>
        </div>

        <pre className="max-h-[60vh] min-h-[220px] overflow-auto rounded-lg border border-[#222222] bg-[#050505] p-3.5 font-mono text-[11px] leading-relaxed text-[#cccccc] select-text">
          {logs || '(No log output generated yet)'}
        </pre>
      </div>
    </Modal>
  );
}
