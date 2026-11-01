import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { AlertTriangle, ArrowDownToLine, Download, OctagonX, Pause, Play, Search, Trash2 } from 'lucide-react';

type Level = 'error' | 'warn' | 'info';
interface LogLine { pod: string; ts: string; line: string; system?: boolean; level: Level; probe: boolean }

interface LiveLogModalProps {
  title: string;
  /** SSE endpoint, e.g. /api/convobox/cbserver/logs/stream */
  url: string;
  /** Pod to show first; the stream still carries every pod of the workload. */
  initialPod?: string;
  onClose: () => void;
}

const MAX_LINES = 5000;
// Categorical slots (dark) from the dataviz palette, assigned to pods in arrival order.
const POD_COLORS = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#9085e9'];
const shortPod = (pod: string) => pod.split('-').slice(-2).join('-');
const clock = (ts: string) => (ts ? new Date(ts).toLocaleTimeString([], { hour12: false }) : '');

// Keywords, JSON loggers (pino/bunyan numeric or string levels) and HTTP access-log status codes.
const ERROR_RE = /\b(error|err|exception|fatal|panic|unhandled|uncaught|crash(ed)?|ECONNREFUSED|ETIMEDOUT)\b|"level":\s*(50|60|"(error|fatal)")|\s5\d\d\s+[\d.]+\s*ms/i;
const WARN_RE = /\b(warn(ing)?|deprecated)\b|\w+Warning\b|"level":\s*(40|"warn")|\s4\d\d\s+[\d.]+\s*ms/i;
const PROBE_RE = /\b(GET|HEAD) \/(ready|readyz|health|healthz|livez|ping)\b/;
const levelOf = (l: string): Level => (ERROR_RE.test(l) ? 'error' : WARN_RE.test(l) ? 'warn' : 'info');

const LEVEL_STYLE: Record<Level, string> = {
  error: 'border-l-2 border-red-500 bg-red-500/[0.07] text-red-300',
  warn: 'border-l-2 border-amber-400 bg-amber-400/[0.05] text-amber-200',
  info: 'border-l-2 border-transparent text-[#d4d4d4]',
};

/** Live `kubectl logs -f` for every pod of a workload, streamed from the engine over SSE. */
export function LiveLogModal({ title, url, initialPod, onClose }: LiveLogModalProps) {
  const [lines, setLines] = useState<LogLine[]>([]);
  const [pods, setPods] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(initialPod ?? null); // null = all pods
  const [level, setLevel] = useState<'all' | 'warn' | 'error'>('all');
  const [hideProbes, setHideProbes] = useState(true);
  const [query, setQuery] = useState('');
  const [follow, setFollow] = useState(true);
  const [status, setStatus] = useState<'connecting' | 'live' | 'reconnecting'>('connecting');
  const scroller = useRef<HTMLDivElement>(null);
  // Colour follows the pod, in arrival order, and is never reassigned when the pod list changes.
  const [colors, setColors] = useState<Record<string, string>>({});

  useEffect(() => {
    const lastTs = new Map<string, string>(); // EventSource reconnects replay the tail; drop what we already have
    let pending: LogLine[] = [];
    let frame = 0;
    const flush = () => {
      frame = 0;
      const batch = pending;
      pending = [];
      setLines(prev => {
        const next = prev.concat(batch);
        return next.length > MAX_LINES ? next.slice(next.length - MAX_LINES) : next;
      });
    };
    const es = new EventSource(url);
    es.onopen = () => setStatus('live');
    es.onerror = () => setStatus('reconnecting');
    es.addEventListener('pods', e => {
      const list: string[] = JSON.parse((e as MessageEvent).data);
      setPods(list);
      setColors(prev => {
        const next = { ...prev };
        for (const p of list) if (!next[p]) next[p] = POD_COLORS[Object.keys(next).length % POD_COLORS.length];
        return next;
      });
    });
    es.onmessage = e => {
      const raw: Omit<LogLine, 'level' | 'probe'> = JSON.parse(e.data);
      const seen = lastTs.get(raw.pod);
      if (!raw.system && seen && raw.ts && raw.ts <= seen) return;
      if (raw.ts && !raw.system) lastTs.set(raw.pod, raw.ts);
      pending.push({ ...raw, level: raw.system ? 'warn' : levelOf(raw.line), probe: PROBE_RE.test(raw.line) });
      if (!frame) frame = requestAnimationFrame(flush);
    };
    return () => { es.close(); cancelAnimationFrame(frame); };
  }, [url]);

  const colorOf = (pod: string) => colors[pod] ?? '#555555';

  // Pod + probe filter first, so the level counts describe what you'd see.
  const scoped = useMemo(
    () => lines.filter(l => (!selected || l.pod === selected) && !(hideProbes && l.probe && l.level === 'info')),
    [lines, selected, hideProbes],
  );
  const counts = useMemo(() => ({
    error: scoped.filter(l => l.level === 'error').length,
    warn: scoped.filter(l => l.level !== 'info').length,
  }), [scoped]);
  const visible = useMemo(() => {
    const q = query.toLowerCase();
    return scoped.filter(l =>
      (level === 'all' || (level === 'error' ? l.level === 'error' : l.level !== 'info'))
      && (!q || l.line.toLowerCase().includes(q)));
  }, [scoped, level, query]);

  useEffect(() => {
    if (follow && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [visible, follow]);

  // Scrolling up pauses follow; scrolling back to the bottom resumes it.
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
    if (atBottom !== follow) setFollow(atBottom);
  };

  const download = () => {
    const text = visible.map(l => `${l.ts} [${l.pod}] ${l.line}`).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = `${title.replace(/[^\w-]+/g, '_')}.log`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const chip = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors ${
      active ? 'border-[#4a4a4a] bg-[#1c1c1c] text-[#ededed]' : 'border-[#262626] text-[#8a8a8a] hover:text-[#dddddd]'}`;
  const seg = (active: boolean) =>
    `inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium transition-colors ${
      active ? 'bg-[#232323] text-[#f5f5f5]' : 'text-[#8a8a8a] hover:text-[#dddddd]'}`;

  return (
    <Modal title={title} description="Live tail of every pod in this workload: last 200 lines per pod, then streaming" onClose={onClose} maxWidth="screen">
      <div className="space-y-3">
        {/* Row 1: status, level filter, search, actions */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#262626] px-2 py-1 text-[11px] font-mono text-[#a3a3a3]" role="status">
            <span className={`h-2 w-2 rounded-full ${status === 'live' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
            {status === 'live' ? 'Live' : status === 'connecting' ? 'Connecting…' : 'Reconnecting…'}
          </span>

          <div className="inline-flex overflow-hidden rounded-md border border-[#262626] divide-x divide-[#262626]" role="radiogroup" aria-label="Log level">
            <button role="radio" aria-checked={level === 'all'} className={seg(level === 'all')} onClick={() => setLevel('all')}>All</button>
            <button role="radio" aria-checked={level === 'warn'} className={seg(level === 'warn')} onClick={() => setLevel('warn')}>
              <AlertTriangle size={12} className="text-amber-400" /> Warnings &amp; errors <span className="font-mono text-[#8a8a8a]">{counts.warn}</span>
            </button>
            <button role="radio" aria-checked={level === 'error'} className={seg(level === 'error')} onClick={() => setLevel('error')}>
              <OctagonX size={12} className="text-red-400" /> Errors only <span className="font-mono text-[#8a8a8a]">{counts.error}</span>
            </button>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#a3a3a3]">
            <input type="checkbox" checked={hideProbes} onChange={e => setHideProbes(e.target.checked)} className="accent-neutral-300" />
            Hide health checks
          </label>

          <div className="relative ml-auto min-w-[180px] flex-1 sm:flex-none">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6b6b6b]" />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search logs"
              aria-label="Search log lines"
              className="h-8 w-full rounded-md border border-[#262626] bg-[#0a0a0a] pl-8 pr-2 text-xs text-[#ededed] placeholder:text-[#5c5c5c] focus:border-[#4a4a4a] focus:outline-none sm:w-64"
            />
          </div>
          <Button variant="outline" size="xs" onClick={() => setFollow(f => !f)} icon={follow ? <Pause size={12} /> : <Play size={12} />}>
            {follow ? 'Pause' : 'Follow'}
          </Button>
          <Button variant="outline" size="xs" onClick={() => setLines([])} icon={<Trash2 size={12} />}>Clear</Button>
          <Button variant="outline" size="xs" onClick={download} icon={<Download size={12} />}>Download</Button>
        </div>

        {/* Row 2: pods */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Pods">
          <button className={chip(selected === null)} onClick={() => setSelected(null)}>All pods ({pods.length})</button>
          {pods.map(p => (
            <button key={p} className={chip(selected === p)} onClick={() => setSelected(selected === p ? null : p)} title={p}>
              <span className="h-2 w-2 rounded-full" style={{ background: colorOf(p) }} />
              {shortPod(p)}
            </button>
          ))}
          <span className="ml-auto font-mono text-[11px] text-[#6b6b6b]">{visible.length} of {lines.length} lines</span>
        </div>

        {/* Log body */}
        <div className="relative">
          <div
            ref={scroller}
            onScroll={onScroll}
            className="h-[70vh] min-h-[320px] overflow-auto rounded-lg border border-[#262626] bg-[#050505] py-2 font-mono text-[12.5px] leading-[1.6] select-text"
          >
            {visible.length === 0 && (
              <div className="px-4 py-2 text-[#6b6b6b]">
                {status !== 'live' ? 'Connecting to pods…' : level !== 'all' ? `No ${level === 'error' ? 'errors' : 'warnings or errors'} in the current window.` : 'Waiting for output…'}
              </div>
            )}
            {visible.map((l, i) => (
              <div key={i} className={`flex gap-3 whitespace-pre-wrap break-words px-3 hover:bg-white/[0.03] ${LEVEL_STYLE[l.level]}`}>
                <span className="shrink-0 select-none text-[#6b6b6b]">{clock(l.ts)}</span>
                {!selected && (
                  <span className="w-[86px] shrink-0 truncate select-none text-[#8a8a8a]" title={l.pod}>
                    <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: colorOf(l.pod) }} />
                    {shortPod(l.pod)}
                  </span>
                )}
                <span className={`min-w-0 ${l.system ? 'italic text-[#8a8a8a]' : ''}`}>{l.line}</span>
              </div>
            ))}
          </div>
          {!follow && (
            <button
              onClick={() => setFollow(true)}
              className="absolute bottom-4 right-5 inline-flex items-center gap-1.5 rounded-md border border-[#3a3a3a] bg-[#151515] px-3 py-1.5 text-[11px] text-[#ededed] shadow-lg hover:bg-[#1f1f1f]"
            >
              <ArrowDownToLine size={12} /> Jump to live
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
