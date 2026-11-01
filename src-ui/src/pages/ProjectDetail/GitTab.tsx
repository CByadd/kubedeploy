import { useState } from 'react';
import { api, type ProjectDetail } from '../../api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input, Label, ErrorBanner } from '../../components/ui/Input';
import { GithubIcon } from '../../components/ui/GithubIcon';
import { useToast } from '../../context/ToastContext';
import {
  Copy,
  Check,
  Eye,
  EyeOff,
  Rocket,
  Settings,
} from 'lucide-react';

interface GitTabProps {
  project: ProjectDetail;
  onReload: () => Promise<void>;
  onDeploy: (branch?: string) => Promise<void>;
}

export function GitTab({ project, onReload, onDeploy }: GitTabProps) {
  const [revealSecret, setRevealSecret] = useState(false);
  const [branchToDeploy, setBranchToDeploy] = useState('');
  const [deployBusy, setDeployBusy] = useState(false);

  const [settings, setSettings] = useState({
    prodBranch: project.prodBranch,
    port: project.port?.toString() ?? '',
    healthPath: project.healthPath,
  });
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const toast = useToast();

  const webhookUrl = `${window.location.origin}${project.webhook.path}`;

  const copyToClipboard = (text: string, isSecret = false) => {
    navigator.clipboard.writeText(text);
    if (isSecret) {
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
      toast.success('Webhook Secret copied');
    } else {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
      toast.success('Payload URL copied');
    }
  };

  const handleManualDeploy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchToDeploy.trim()) return;
    setDeployBusy(true);
    try {
      await onDeploy(branchToDeploy.trim());
      setBranchToDeploy('');
    } catch (e: any) {
      toast.error('Deploy failed', e.message);
    } finally {
      setDeployBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveBusy(true);
    setSaveError(null);
    try {
      await api(`/projects/${project.id}`, {
        method: 'PATCH',
        body: {
          prodBranch: settings.prodBranch.trim(),
          port: settings.port ? Number(settings.port) : null,
          healthPath: settings.healthPath.trim(),
        },
      });
      toast.success('Build settings updated');
      await onReload();
    } catch (err: any) {
      setSaveError(err.message || 'Failed to save settings');
    } finally {
      setSaveBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* GitHub Webhook Setup */}
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-white flex items-center gap-2">
            <GithubIcon size={15} />
            <span>GitHub Webhook Integration</span>
          </h3>
          <p className="mt-1 text-xs text-[#888888]">
            In <span className="text-[#ededed] font-medium">{project.repo}</span> → Settings → Webhooks → Add webhook, enter these values:
          </p>
        </div>

        <Card className="divide-y divide-[#1c1c1c] overflow-hidden text-xs">
          {/* Payload URL */}
          <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] items-center p-4 gap-2">
            <span className="text-[#888888] font-medium">Payload URL</span>
            <div className="flex items-center justify-between gap-2 bg-[#080808] border border-[#222222] rounded-md px-3 py-1.5 font-mono text-[11px] text-[#ededed]">
              <span className="truncate">{webhookUrl}</span>
              <button
                type="button"
                onClick={() => copyToClipboard(webhookUrl, false)}
                className="text-[#666666] hover:text-white shrink-0 p-1"
                title="Copy Payload URL"
              >
                {copiedUrl ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
              </button>
            </div>
          </div>

          {/* Content type */}
          <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] items-center p-4 gap-2">
            <span className="text-[#888888] font-medium">Content type</span>
            <span className="font-mono text-[#ededed]">application/json</span>
          </div>

          {/* Secret */}
          <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] items-center p-4 gap-2">
            <span className="text-[#888888] font-medium">HMAC Secret</span>
            <div className="flex items-center justify-between gap-2 bg-[#080808] border border-[#222222] rounded-md px-3 py-1.5 font-mono text-[11px] text-[#ededed]">
              <span className="truncate">
                {revealSecret ? project.webhook.secret : '••••••••••••••••••••••••••••••••'}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setRevealSecret(r => !r)}
                  className="text-[#666666] hover:text-white p-1"
                  title={revealSecret ? 'Hide Secret' : 'Reveal Secret'}
                >
                  {revealSecret ? <EyeOff size={12} /> : <Eye size={12} />}
                </button>
                <button
                  type="button"
                  onClick={() => copyToClipboard(project.webhook.secret, true)}
                  className="text-[#666666] hover:text-white p-1"
                  title="Copy Secret"
                >
                  {copiedSecret ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                </button>
              </div>
            </div>
          </div>

          {/* Events */}
          <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] items-center p-4 gap-2">
            <span className="text-[#888888] font-medium">Trigger Events</span>
            <span className="text-[#ededed]">Just the push event</span>
          </div>
        </Card>
      </div>

      {/* Manual Branch Deploy */}
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-white flex items-center gap-2">
            <Rocket size={15} className="text-sky-400" />
            <span>Deploy Branch Now</span>
          </h3>
          <p className="mt-1 text-xs text-[#888888]">
            Trigger a manual build for any branch in the repository without pushing a commit.
          </p>
        </div>

        <form onSubmit={handleManualDeploy} className="flex flex-col sm:flex-row gap-2.5 max-w-lg">
          <Input
            value={branchToDeploy}
            onChange={e => setBranchToDeploy(e.target.value)}
            placeholder="e.g. feat/dashboard-redesign or staging"
            className="font-mono text-xs"
            required
          />
          <Button type="submit" variant="primary" size="sm" loading={deployBusy} icon={<Rocket size={13} />}>
            Deploy Branch
          </Button>
        </form>
      </div>

      {/* Build & Container Settings */}
      <form onSubmit={handleSaveSettings} className="space-y-4 max-w-2xl border-t border-[#1f1f1f] pt-6">
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-white flex items-center gap-2">
            <Settings size={15} />
            <span>Build & Runtime Configuration</span>
          </h3>
          <p className="mt-1 text-xs text-[#888888]">
            Configure production branch defaults, application container port, and HTTP readiness probe.
          </p>
        </div>

        <ErrorBanner message={saveError} />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <Label required>Production Branch</Label>
            <Input
              value={settings.prodBranch}
              onChange={e => setSettings(s => ({ ...s, prodBranch: e.target.value }))}
              placeholder="main"
              required
            />
          </div>

          <div>
            <Label>Container Port</Label>
            <Input
              value={settings.port}
              onChange={e => setSettings(s => ({ ...s, port: e.target.value }))}
              placeholder="blank = auto (3000/8080)"
              inputMode="numeric"
            />
          </div>

          <div>
            <Label>Health Check Path</Label>
            <Input
              value={settings.healthPath}
              onChange={e => setSettings(s => ({ ...s, healthPath: e.target.value }))}
              placeholder="/"
            />
          </div>
        </div>

        <Button type="submit" variant="secondary" size="sm" loading={saveBusy}>
          Save Build Settings
        </Button>
      </form>
    </div>
  );
}
