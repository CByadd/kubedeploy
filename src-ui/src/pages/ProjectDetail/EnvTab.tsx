import { useState } from 'react';
import { api, type ProjectDetail } from '../../api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input, ErrorBanner } from '../../components/ui/Input';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { useToast } from '../../context/ToastContext';
import { Shield, Plus, Trash2, Key, Eye, EyeOff } from 'lucide-react';

interface EnvTabProps {
  project: ProjectDetail;
  onReload: () => Promise<void>;
}

export function EnvTab({ project, onReload }: EnvTabProps) {
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [showVal, setShowVal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [deleteCandidate, setDeleteCandidate] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const toast = useToast();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/projects/${project.id}/env`, {
        method: 'PUT',
        body: { key: key.trim(), value },
      });
      toast.success('Environment variable saved', `${key} encrypted and stored`);
      setKey('');
      setValue('');
      await onReload();
    } catch (err: any) {
      setError(err.message || 'Failed to save variable');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteCandidate) return;
    setDeleteBusy(true);
    try {
      await api(`/projects/${project.id}/env/${encodeURIComponent(deleteCandidate)}`, {
        method: 'DELETE',
      });
      toast.success('Variable removed', `${deleteCandidate} deleted`);
      setDeleteCandidate(null);
      await onReload();
    } catch (err: any) {
      toast.error('Failed to remove variable', err.message);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Informational banner */}
      <div className="flex items-start gap-3 rounded-lg border border-[#222222] bg-[#0c0c0c] p-4 text-xs text-[#888888]">
        <Shield size={16} className="text-purple-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="text-white font-medium">Encrypted at rest with AES-256-GCM</p>
          <p className="leading-relaxed">
            Values are passed to BuildKit as an unlogged secret during builds (<code className="text-[#ededed]">VITE_*</code> / <code className="text-[#ededed]">NEXT_PUBLIC_*</code>) and injected as Kubernetes Secret at runtime. Values cannot be retrieved after creation. Changes take effect on the next deployment.
          </p>
        </div>
      </div>

      {/* Add New Variable Form */}
      <form onSubmit={handleSave} className="space-y-3 rounded-lg border border-[#222222] bg-[#0c0c0c] p-4">
        <h3 className="text-xs font-semibold text-white">Add Environment Variable</h3>
        <ErrorBanner message={error} />

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="sm:w-64">
            <Input
              value={key}
              onChange={e => setKey(e.target.value.toUpperCase())}
              placeholder="VARIABLE_NAME"
              className="font-mono text-xs uppercase"
              required
            />
          </div>

          <div className="flex-1 relative">
            <Input
              type={showVal ? 'text' : 'password'}
              value={value}
              onChange={e => setValue(e.target.value)}
              placeholder="Value"
              className="font-mono text-xs pr-9"
              autoComplete="off"
            />
            <button
              type="button"
              onClick={() => setShowVal(s => !s)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#666666] hover:text-[#ededed]"
            >
              {showVal ? <EyeOff size={13} /> : <Eye size={13} />}
            </button>
          </div>

          <Button type="submit" variant="primary" size="sm" loading={busy} icon={<Plus size={14} />}>
            Save
          </Button>
        </div>
      </form>

      {/* Existing Variables List */}
      <Card className="divide-y divide-[#1c1c1c] overflow-hidden">
        {project.env.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#555555]">
            No environment variables configured.
          </div>
        ) : (
          project.env.map(k => (
            <div key={k} className="flex items-center justify-between px-5 py-3 text-xs">
              <div className="flex items-center gap-2.5 font-mono">
                <Key size={13} className="text-[#666666]" />
                <span className="font-medium text-[#ededed]">{k}</span>
                <span className="text-[#555555]">=</span>
                <span className="text-[#666666] tracking-widest text-[11px]">••••••••••••</span>
              </div>

              <button
                onClick={() => setDeleteCandidate(k)}
                className="flex items-center gap-1 text-[11px] text-[#666666] hover:text-rose-400 p-1 rounded transition-colors"
                title="Remove variable"
              >
                <Trash2 size={13} />
                <span className="hidden sm:inline">Remove</span>
              </button>
            </div>
          ))
        )}
      </Card>

      {/* Confirmation Modal */}
      {deleteCandidate && (
        <ConfirmModal
          isOpen={true}
          title="Delete Environment Variable"
          message={`Are you sure you want to delete "${deleteCandidate}"? Workloads on the next deployment will no longer receive this variable.`}
          confirmText="Delete Variable"
          variant="danger"
          loading={deleteBusy}
          onConfirm={handleDelete}
          onClose={() => setDeleteCandidate(null)}
        />
      )}
    </div>
  );
}
