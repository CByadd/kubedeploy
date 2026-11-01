import { useState, type FormEvent } from 'react';
import { api, setCsrf } from '../api';
import { Button } from '../components/ui/Button';
import { Input, Label, ErrorBanner } from '../components/ui/Input';
import { CloudLabLogo } from '../components/ui/CloudLabLogo';
import { Lock, User, ArrowRight, Shield } from 'lucide-react';

interface LoginProps {
  onLogin: (username: string) => void;
}

export function Login({ onLogin }: LoginProps) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ username: string; csrf: string }>('/login', {
        method: 'POST',
        body: { username, password },
      });
      setCsrf(res.csrf);
      onLogin(res.username);
    } catch (err: any) {
      setError(err.message || 'Invalid username or password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-black px-4 text-[#ededed] selection:bg-white selection:text-black">
      <div className="w-full max-w-sm space-y-6">
        {/* Brand Header with New Cloud Lab Logo */}
        <div className="text-center space-y-3 flex flex-col items-center">
          <CloudLabLogo size={44} />
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">Sign in to Cloud Lab</h1>
            <p className="text-xs text-[#888888] mt-1">
              Enter your credentials to access the cloud management console
            </p>
          </div>
        </div>

        {/* Card Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#222222] bg-[#0c0c0c] p-6 shadow-2xl space-y-4"
        >
          <ErrorBanner message={error} />

          <div>
            <Label required>Username</Label>
            <Input
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="admin"
              autoComplete="username"
              icon={<User size={14} />}
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <Label required className="mb-0">Password</Label>
            </div>
            <Input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••••••"
              autoComplete="current-password"
              icon={<Lock size={14} />}
              required
              autoFocus
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            size="md"
            className="w-full justify-center"
            loading={busy}
            icon={!busy ? <ArrowRight size={14} /> : undefined}
          >
            {busy ? 'Authenticating…' : 'Continue'}
          </Button>

          <div className="pt-2 border-t border-[#1a1a1a] flex items-center justify-center gap-1.5 text-[11px] text-[#666666]">
            <Shield size={12} />
            <span>Encrypted session · Rate limited per IP</span>
          </div>
        </form>

        {/* Footer info */}
        <div className="text-center text-[11px] text-[#555555]">
          Cloud Lab v2.0 · Hostinger VPS · k3s & BuildKit
        </div>
      </div>
    </div>
  );
}
