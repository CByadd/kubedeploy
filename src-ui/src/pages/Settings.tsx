import { useState } from 'react';
import { api } from '../api';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input, Label, ErrorBanner } from '../components/ui/Input';
import { useToast } from '../context/ToastContext';
import {
  Lock,
  Shield,
  Server,
  Database,
  CheckCircle2,
} from 'lucide-react';

interface SettingsProps {
  username: string;
}

export function Settings({ username }: SettingsProps) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const toast = useToast();

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== confirm) {
      setError('New passwords do not match');
      return;
    }
    if (next.length < 12) {
      setError('New password must be at least 12 characters');
      return;
    }

    setBusy(true);
    setError(null);
    setSuccess(false);

    try {
      await api('/password', {
        method: 'POST',
        body: { current, next },
      });
      setSuccess(true);
      setCurrent('');
      setNext('');
      setConfirm('');
      toast.success('Password updated', 'Other sessions have been signed out');
    } catch (err: any) {
      setError(err.message || 'Failed to update password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl animate-in fade-in duration-150">
      {/* Header */}
      <div className="border-b border-[#1c1c1c] pb-6">
        <h1 className="text-xl font-bold tracking-tight text-white">Platform Settings & Security</h1>
        <p className="mt-1 text-xs text-[#888888]">
          Manage administrator authentication, credentials, and cluster node specifications
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Change Password Card */}
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Lock size={15} className="text-[#888888]" />
                <span>Change Administrator Password</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleUpdatePassword} className="space-y-4">
                <ErrorBanner message={error} />

                {success && (
                  <div className="flex items-center gap-2 rounded-md border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-400">
                    <CheckCircle2 size={15} />
                    <span>Password updated successfully. Other sessions have been revoked.</span>
                  </div>
                )}

                <div>
                  <Label required>Current Password</Label>
                  <Input
                    type="password"
                    value={current}
                    onChange={e => setCurrent(e.target.value)}
                    placeholder="Enter current password"
                    autoComplete="current-password"
                    required
                  />
                </div>

                <div>
                  <Label required>New Password (min 12 characters)</Label>
                  <Input
                    type="password"
                    value={next}
                    onChange={e => setNext(e.target.value)}
                    placeholder="Enter new strong password"
                    autoComplete="new-password"
                    minLength={12}
                    required
                  />
                </div>

                <div>
                  <Label required>Confirm New Password</Label>
                  <Input
                    type="password"
                    value={confirm}
                    onChange={e => setConfirm(e.target.value)}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                    minLength={12}
                    required
                  />
                </div>

                <Button type="submit" variant="primary" size="sm" loading={busy}>
                  Update Password
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Active Session & CSRF Security Card */}
          <Card className="p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Shield size={15} className="text-emerald-400" />
              <span>Session Hardening</span>
            </div>
            <ul className="space-y-2 text-xs text-[#888888] font-mono text-[11px]">
              <li className="flex items-center justify-between border-b border-[#1c1c1c] pb-2">
                <span className="text-[#666666]">Active User:</span>
                <span className="text-white font-medium">{username}</span>
              </li>
              <li className="flex items-center justify-between border-b border-[#1c1c1c] pb-2">
                <span className="text-[#666666]">Session Cookie:</span>
                <span className="text-white">HttpOnly · SameSite=Strict</span>
              </li>
              <li className="flex items-center justify-between border-b border-[#1c1c1c] pb-2">
                <span className="text-[#666666]">CSRF Protection:</span>
                <span className="text-emerald-400">Header x-csrf-token enforced</span>
              </li>
              <li className="flex items-center justify-between">
                <span className="text-[#666666]">Secrets Encryption:</span>
                <span className="text-purple-300">AES-256-GCM authenticated</span>
              </li>
            </ul>
          </Card>
        </div>

        {/* Cluster Architecture & Specifications */}
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server size={15} className="text-purple-400" />
                <span>Cluster Infrastructure Specs</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid grid-cols-[140px_1fr] gap-2 border-b border-[#1c1c1c] pb-2 font-mono text-[11px]">
                <span className="text-[#666666]">VPS Node IP:</span>
                <span className="text-white font-medium">201.18.206.78 (Hostinger)</span>
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-2 border-b border-[#1c1c1c] pb-2 font-mono text-[11px]">
                <span className="text-[#666666]">Orchestration:</span>
                <span className="text-white">k3s Lightweight Kubernetes</span>
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-2 border-b border-[#1c1c1c] pb-2 font-mono text-[11px]">
                <span className="text-[#666666]">Isolated Builder:</span>
                <span className="text-white">BuildKit on cloudlab-bk0 (10.88.0.0/16)</span>
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-2 border-b border-[#1c1c1c] pb-2 font-mono text-[11px]">
                <span className="text-[#666666]">Ingress Controller:</span>
                <span className="text-white">Project Contour (Envoy Proxy)</span>
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-2 border-b border-[#1c1c1c] pb-2 font-mono text-[11px]">
                <span className="text-[#666666]">TLS Automation:</span>
                <span className="text-white">Let's Encrypt via cert-manager</span>
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-2 font-mono text-[11px]">
                <span className="text-[#666666]">State Database:</span>
                <span className="text-white">SQLite WAL at /srv/cloudlab/cloudlab.db</span>
              </div>
            </CardContent>
          </Card>

          {/* Backup & Disaster Recovery Card */}
          <Card className="p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Database size={15} className="text-sky-400" />
              <span>State Backup Command</span>
            </div>
            <p className="text-xs text-[#888888] leading-relaxed">
              To produce a hot-backup of the Cloud Lab SQLite database directly on the Hostinger VPS:
            </p>
            <div className="rounded-md border border-[#222222] bg-[#050505] p-3 font-mono text-[11px] text-purple-300">
              kubectl -n cloudlab exec deploy/cloudlab-engine -- node -e "const s=require('node:sqlite');s.backup(new s.DatabaseSync('/data/cloudlab.db'),'/data/backup.db')"
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
