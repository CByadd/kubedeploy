export type DeploymentStatus = 'queued' | 'building' | 'deploying' | 'ready' | 'failed';

interface StatusBadgeProps {
  status: DeploymentStatus | string;
  size?: 'sm' | 'md';
}

export function StatusBadge({ status, size = 'sm' }: StatusBadgeProps) {
  const s = status.toLowerCase();

  const config: Record<string, { bg: string; text: string; dot: string; pulse?: boolean; label: string }> = {
    ready: {
      bg: 'bg-emerald-500/10 border-emerald-500/20',
      text: 'text-emerald-400',
      dot: 'bg-emerald-400',
      label: 'Ready',
    },
    building: {
      bg: 'bg-amber-500/10 border-amber-500/20',
      text: 'text-amber-400',
      dot: 'bg-amber-400',
      pulse: true,
      label: 'Building',
    },
    deploying: {
      bg: 'bg-sky-500/10 border-sky-500/20',
      text: 'text-sky-400',
      dot: 'bg-sky-400',
      pulse: true,
      label: 'Deploying',
    },
    queued: {
      bg: 'bg-neutral-500/10 border-neutral-500/20',
      text: 'text-neutral-400',
      dot: 'bg-neutral-400',
      label: 'Queued',
    },
    failed: {
      bg: 'bg-rose-500/10 border-rose-500/20',
      text: 'text-rose-400',
      dot: 'bg-rose-400',
      label: 'Failed',
    },
    running: {
      bg: 'bg-emerald-500/10 border-emerald-500/20',
      text: 'text-emerald-400',
      dot: 'bg-emerald-400',
      label: 'Running',
    },
    pending: {
      bg: 'bg-amber-500/10 border-amber-500/20',
      text: 'text-amber-400',
      dot: 'bg-amber-400',
      pulse: true,
      label: 'Pending',
    },
  };

  const current = config[s] || {
    bg: 'bg-neutral-500/10 border-neutral-500/20',
    text: 'text-neutral-400',
    dot: 'bg-neutral-400',
    label: status,
  };

  const isSmall = size === 'sm';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 font-medium tracking-tight ${current.bg} ${current.text} ${
        isSmall ? 'py-0.5 text-[11px]' : 'py-1 text-xs'
      }`}
    >
      <span
        className={`rounded-full shrink-0 ${current.dot} ${isSmall ? 'w-1.5 h-1.5' : 'w-2 h-2'} ${
          current.pulse ? 'animate-pulse' : ''
        }`}
      />
      <span className="capitalize">{current.label}</span>
    </span>
  );
}

export function TargetBadge({ target, live = false }: { target: 'production' | 'preview' | string; live?: boolean }) {
  const isProd = target.toLowerCase() === 'production';

  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-mono tracking-tight font-medium ${
          isProd ? 'bg-purple-950/40 text-purple-300 border border-purple-800/40' : 'bg-neutral-900 text-sky-300 border border-neutral-800'
        }`}
      >
        {target}
      </span>
      {live && (
        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          Live
        </span>
      )}
    </span>
  );
}
