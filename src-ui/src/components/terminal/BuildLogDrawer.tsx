import { useState, useEffect, useRef } from 'react';
import { X, Copy, Check, ArrowDown, Search, Maximize2, Minimize2, Terminal } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

interface BuildLogDrawerProps {
  deploymentId: number;
  onClose: () => void;
}

export function BuildLogDrawer({ deploymentId, onClose }: BuildLogDrawerProps) {
  const [lines, setLines] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const toast = useToast();

  useEffect(() => {
    const es = new EventSource(`/api/deployments/${deploymentId}/logs`);
    es.onmessage = e => {
      setLines(prev => [...prev, e.data]);
    };
    es.addEventListener('end', () => {
      setDone(true);
      es.close();
    });
    es.onerror = () => {
      setDone(true);
      es.close();
    };
    return () => es.close();
  }, [deploymentId]);

  useEffect(() => {
    if (autoScroll && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [lines, autoScroll]);

  const handleCopy = () => {
    navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    toast.success('Logs copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const filteredLines = searchQuery
    ? lines.filter(l => l.toLowerCase().includes(searchQuery.toLowerCase()))
    : lines;

  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-50 flex flex-col border-t border-[#262626] bg-[#050505] text-[#ededed] shadow-2xl transition-all duration-200 ${
        isExpanded ? 'h-[90vh]' : 'h-[50vh] sm:h-[45vh]'
      }`}
    >
      {/* Terminal Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1c1c1c] bg-[#0a0a0a] px-4 py-2 text-xs">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 font-mono font-medium">
            <Terminal size={14} className="text-[#888888]" />
            <span>Deployment #{deploymentId}</span>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-mono font-medium border ${
              done
                ? 'bg-[#181818] border-[#2e2e2e] text-[#888888]'
                : 'bg-amber-500/10 border-amber-500/20 text-amber-400'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                done ? 'bg-[#555555]' : 'bg-amber-400 animate-pulse'
              }`}
            />
            {done ? 'Finished' : 'Streaming live'}
          </span>

          <span className="text-[11px] text-[#555555] font-mono hidden md:inline">
            {lines.length} lines
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Search box inside logs */}
          <div className="relative">
            <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-[#555555]" />
            <input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Filter logs..."
              className="h-6 w-28 sm:w-40 rounded border border-[#222222] bg-[#111111] pl-6 pr-2 text-[11px] text-[#ededed] placeholder:text-[#555555] focus:outline-none focus:border-[#444444]"
            />
          </div>

          {/* Auto scroll toggle */}
          <button
            onClick={() => setAutoScroll(a => !a)}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] transition-colors border ${
              autoScroll
                ? 'bg-neutral-800 text-white border-neutral-700'
                : 'bg-transparent text-[#666666] border-[#222222] hover:text-[#ededed]'
            }`}
            title="Auto-scroll"
          >
            <ArrowDown size={12} className={autoScroll ? 'animate-bounce' : ''} />
            <span className="hidden sm:inline">Auto-scroll</span>
          </button>

          {/* Copy button */}
          <button
            onClick={handleCopy}
            className="flex items-center gap-1 rounded border border-[#222222] bg-[#111111] px-2 py-1 text-[11px] text-[#a1a1a1] hover:text-white hover:border-[#383838] transition-colors"
            title="Copy all logs"
          >
            {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
            <span className="hidden sm:inline">Copy</span>
          </button>

          {/* Expand toggle */}
          <button
            onClick={() => setIsExpanded(e => !e)}
            className="rounded border border-[#222222] bg-[#111111] p-1 text-[#a1a1a1] hover:text-white transition-colors"
            title={isExpanded ? 'Minimize' : 'Maximize'}
          >
            {isExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>

          {/* Close button */}
          <button
            onClick={onClose}
            className="rounded border border-[#222222] bg-[#111111] p-1 text-[#a1a1a1] hover:text-white hover:border-rose-900/40 hover:bg-rose-950/20 hover:text-rose-400 transition-colors"
            aria-label="Close build log drawer"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Terminal Content */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-auto p-4 font-mono text-[11px] leading-relaxed text-[#cccccc] select-text"
      >
        {filteredLines.length === 0 ? (
          <div className="flex h-full items-center justify-center text-[#555555]">
            {searchQuery ? `No logs matching "${searchQuery}"` : 'Initializing build container...'}
          </div>
        ) : (
          filteredLines.map((line, idx) => {
            const isError = /ERROR|failed|exception|fatal|ERR!/i.test(line);
            const isSuccess = /Ready:|Success|Successfully|built in|FINISHED/i.test(line);
            const isWarning = /WARN|warning/i.test(line);
            const isStep = /^#[0-9]+|^Step \d+\/\d+/i.test(line);

            return (
              <div
                key={idx}
                className={`py-0.5 whitespace-pre-wrap break-all ${
                  isError
                    ? 'text-rose-400 font-semibold'
                    : isSuccess
                    ? 'text-emerald-400 font-semibold'
                    : isWarning
                    ? 'text-amber-400'
                    : isStep
                    ? 'text-[#888888] font-medium'
                    : 'text-[#cccccc]'
                }`}
              >
                <span className="inline-block w-8 text-[#444444] select-none text-[10px]">
                  {idx + 1}
                </span>
                {line}
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
