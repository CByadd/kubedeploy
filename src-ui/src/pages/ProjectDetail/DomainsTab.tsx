import { useState } from 'react';
import { api, type ProjectDetail } from '../../api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input, ErrorBanner } from '../../components/ui/Input';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { useToast } from '../../context/ToastContext';
import { Globe, Plus, Trash2, ExternalLink, ShieldCheck } from 'lucide-react';

interface DomainsTabProps {
  project: ProjectDetail;
  onReload: () => Promise<void>;
}

export function DomainsTab({ project, onReload }: DomainsTabProps) {
  const [domain, setDomain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [deleteCandidate, setDeleteCandidate] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const toast = useToast();

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/projects/${project.id}/domains`, {
        method: 'POST',
        body: { domain: domain.trim().toLowerCase() },
      });
      toast.success('Domain registered', `${domain} added to ingress routes`);
      setDomain('');
      await onReload();
    } catch (err: any) {
      setError(err.message || 'Failed to add domain');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDomain = async () => {
    if (!deleteCandidate) return;
    setDeleteBusy(true);
    try {
      await api(`/projects/${project.id}/domains/${encodeURIComponent(deleteCandidate)}`, {
        method: 'DELETE',
      });
      toast.success('Domain removed', `${deleteCandidate} routing removed`);
      setDeleteCandidate(null);
      await onReload();
    } catch (err: any) {
      toast.error('Failed to remove domain', err.message);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* DNS Setup Guide Card */}
      <div className="rounded-lg border border-[#222222] bg-[#0c0c0c] p-4 text-xs space-y-2">
        <div className="flex items-center gap-2 text-white font-medium">
          <Globe size={15} className="text-sky-400" />
          <span>DNS Configuration Requirement</span>
        </div>
        <p className="text-[#888888] leading-relaxed">
          Point an <code className="text-[#ededed]">A</code> record for your custom domain at this server's public IP: <code className="text-white font-mono bg-[#1a1a1a] px-1.5 py-0.5 rounded border border-[#262626]">201.18.206.78</code>.
          A Let's Encrypt TLS certificate is provisioned automatically by cert-manager once DNS propagates.
        </p>
      </div>

      {/* Add Domain Form */}
      <form onSubmit={handleAddDomain} className="rounded-lg border border-[#222222] bg-[#0c0c0c] p-4 space-y-3">
        <h3 className="text-xs font-semibold text-white">Add Custom Domain</h3>
        <ErrorBanner message={error} />

        <div className="flex flex-col sm:flex-row gap-2.5">
          <Input
            value={domain}
            onChange={e => setDomain(e.target.value.toLowerCase())}
            placeholder="api.example.com or app.mydomain.org"
            className="font-mono text-xs"
            required
          />
          <Button type="submit" variant="primary" size="sm" loading={busy} icon={<Plus size={14} />}>
            Add Domain
          </Button>
        </div>
      </form>

      {/* Domains List */}
      <Card className="divide-y divide-[#1c1c1c] overflow-hidden">
        {/* Default Platform Domain */}
        <div className="flex items-center justify-between px-5 py-3.5 text-xs">
          <div className="flex items-center gap-2.5 font-mono">
            <Globe size={14} className="text-[#666666]" />
            <a
              href={project.productionUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[#ededed] font-medium hover:underline flex items-center gap-1"
            >
              {project.productionUrl.replace('https://', '')}
              <ExternalLink size={10} className="text-[#666666]" />
            </a>
            <span className="rounded bg-neutral-900 border border-neutral-800 px-1.5 py-0.2 text-[10px] text-[#888888]">
              default
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-emerald-400 font-mono text-[11px]">
            <ShieldCheck size={13} />
            <span>SSL Active</span>
          </div>
        </div>

        {/* Custom Domains */}
        {project.domains.map(d => (
          <div key={d} className="flex items-center justify-between px-5 py-3.5 text-xs">
            <div className="flex items-center gap-2.5 font-mono">
              <Globe size={14} className="text-sky-400" />
              <a
                href={`https://${d}`}
                target="_blank"
                rel="noreferrer"
                className="text-white hover:underline flex items-center gap-1"
              >
                {d}
                <ExternalLink size={10} className="text-[#666666]" />
              </a>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 text-emerald-400 font-mono text-[11px]">
                <ShieldCheck size={13} />
                <span>Let's Encrypt</span>
              </div>
              <button
                onClick={() => setDeleteCandidate(d)}
                className="flex items-center gap-1 text-[11px] text-[#666666] hover:text-rose-400 p-1 rounded transition-colors"
                title="Remove domain"
              >
                <Trash2 size={13} />
                <span className="hidden sm:inline">Remove</span>
              </button>
            </div>
          </div>
        ))}
      </Card>

      {/* Delete Confirmation */}
      {deleteCandidate && (
        <ConfirmModal
          isOpen={true}
          title="Remove Custom Domain"
          message={`Are you sure you want to remove ${deleteCandidate}? Its Kubernetes Ingress route and TLS certificate will be removed.`}
          confirmText="Remove Domain"
          variant="danger"
          loading={deleteBusy}
          onConfirm={handleDeleteDomain}
          onClose={() => setDeleteCandidate(null)}
        />
      )}
    </div>
  );
}
