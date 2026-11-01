import { useState, useEffect, useCallback } from 'react';
import { api, type ServerMetrics } from '../api';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { MetricChart } from '../components/ui/MetricChart';
import { useToast } from '../context/ToastContext';
import { RefreshCw } from 'lucide-react';

export function Monitoring() {
  const [range, setRange] = useState<'1h' | '6h' | '24h' | '7d'>('1h');
  const [metrics, setMetrics] = useState<ServerMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const toast = useToast();

  const loadMetrics = useCallback(async () => {
    try {
      const data = await api<ServerMetrics>(`/server/metrics?range=${range}`);
      setMetrics(data);
    } catch (e: any) {
      toast.error('Failed to load server metrics', e.message);
    } finally {
      setLoading(false);
    }
  }, [range, toast]);

  useEffect(() => {
    loadMetrics();
    if (!autoRefresh) return;
    const interval = setInterval(loadMetrics, 10000);
    return () => clearInterval(interval);
  }, [loadMetrics, autoRefresh]);

  const currentCpu = metrics?.cpu?.at(-1)?.[1] ?? 0;
  const currentRamMiB = metrics?.ram?.at(-1)?.[1] ?? 0;
  const totalRamMiB = metrics?.ramTotalMiB ?? 8192;
  const ramPercent = totalRamMiB ? (currentRamMiB / totalRamMiB) * 100 : 0;

  const currentLoad = metrics?.load?.at(-1)?.[1] ?? 0;
  const netIn = metrics?.net?.at(-1)?.[1] ?? 0;

  const diskUsed = metrics?.disk?.usedGiB ?? 0;
  const diskAvail = metrics?.disk?.availGiB ?? 0;
  const diskTotal = diskUsed + diskAvail;

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Header with Range Selector & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1c1c1c] pb-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">System Telemetry & Metrics</h1>
          <p className="mt-1 text-xs text-[#888888]">
            High-precision time series from Netdata daemon on Hostinger VPS (201.18.206.78)
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Time range selector */}
          <div className="flex items-center rounded-lg border border-[#222222] bg-[#0c0c0c] p-0.5 text-xs">
            {(['1h', '6h', '24h', '7d'] as const).map(r => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`rounded-md px-3 py-1 font-mono text-xs font-medium transition-colors ${
                  range === r
                    ? 'bg-[#222222] text-white'
                    : 'text-[#777777] hover:text-[#cccccc]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={loadMetrics}
            icon={<RefreshCw size={13} className={loading ? 'animate-spin' : ''} />}
          >
            Refresh
          </Button>

          <button
            onClick={() => setAutoRefresh(a => !a)}
            className={`rounded-md border px-2.5 py-1.5 text-xs font-mono transition-colors ${
              autoRefresh
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                : 'border-[#222222] bg-[#0c0c0c] text-[#777777]'
            }`}
          >
            {autoRefresh ? 'Live (10s)' : 'Paused'}
          </button>
        </div>
      </div>

      {/* Quick Specs Pill Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="p-3.5">
          <div className="text-[11px] text-[#777777] uppercase tracking-wider font-mono">CPU Compute</div>
          <div className="mt-1 text-lg font-bold text-white font-mono">
            {currentCpu.toFixed(1)}% <span className="text-xs font-normal text-[#666666]">({metrics?.cores || 4} vCPU)</span>
          </div>
        </Card>

        <Card className="p-3.5">
          <div className="text-[11px] text-[#777777] uppercase tracking-wider font-mono">Memory Used</div>
          <div className="mt-1 text-lg font-bold text-white font-mono">
            {(currentRamMiB / 1024).toFixed(1)} <span className="text-xs font-normal text-[#666666]">/ {(totalRamMiB / 1024).toFixed(0)} GiB ({ramPercent.toFixed(0)}%)</span>
          </div>
        </Card>

        <Card className="p-3.5">
          <div className="text-[11px] text-[#777777] uppercase tracking-wider font-mono">Load Average 1m</div>
          <div className="mt-1 text-lg font-bold text-white font-mono">
            {currentLoad.toFixed(2)}
          </div>
        </Card>

        <Card className="p-3.5">
          <div className="text-[11px] text-[#777777] uppercase tracking-wider font-mono">Network eth0</div>
          <div className="mt-1 text-lg font-bold text-white font-mono">
            {(netIn / 1024).toFixed(1)} <span className="text-xs font-normal text-[#666666]">MB/s in</span>
          </div>
        </Card>
      </div>

      {/* Grid of 6 High-Performance Metric Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* CPU */}
        <MetricChart
          title="CPU Utilization"
          subtitle="system.cpu total percentage"
          data={metrics?.cpu || []}
          unit="%"
          series1Name="CPU"
          height={160}
          badge="Cores"
        />

        {/* Memory */}
        <MetricChart
          title="RAM Memory Usage"
          subtitle="system.ram used MiB"
          data={metrics?.ram || []}
          unit="MiB"
          series1Name="Used RAM"
          height={160}
          badge="Memory"
        />

        {/* System Load */}
        <MetricChart
          title="System Load Average"
          subtitle="system.load (load1 active tasks)"
          data={metrics?.load || []}
          unit="tasks"
          series1Name="Load 1m"
          height={160}
          badge="Queue"
        />

        {/* Network In/Out */}
        <MetricChart
          title="Network Interface eth0"
          subtitle="net.eth0 ingress and egress throughput"
          data={metrics?.net || []}
          unit="KB/s"
          series1Name="Received"
          series2Name="Sent"
          height={160}
          badge="Bandwidth"
        />

        {/* Disk I/O */}
        <MetricChart
          title="Disk System I/O"
          subtitle="system.io read and write operations"
          data={metrics?.io || []}
          unit="ops"
          series1Name="Read"
          series2Name="Write"
          height={160}
          badge="Disk Ops"
        />

        {/* Disk Space Overview Card */}
        <div className="rounded-lg border border-[#222222] bg-[#0c0c0c] p-4 text-[#ededed] shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h4 className="text-xs font-semibold text-white">Disk Space Utilization (/)</h4>
              <span className="font-mono text-xs text-white">
                {diskUsed.toFixed(1)} / {diskTotal ? diskTotal.toFixed(1) : '–'} GiB
              </span>
            </div>
            <p className="text-[11px] text-[#666666]">
              Root filesystem mount space on Hostinger NVMe SSD
            </p>

            {/* Visual progress bar */}
            <div className="mt-4 h-3 w-full rounded-full bg-[#1c1c1c] overflow-hidden flex">
              <div
                className="bg-white h-full transition-all"
                style={{ width: `${diskTotal ? (diskUsed / diskTotal) * 100 : 0}%` }}
              />
              <div
                className="bg-[#38bdf8] h-full transition-all"
                style={{ width: `${diskTotal ? ((metrics?.disk?.reservedGiB || 0) / diskTotal) * 100 : 0}%` }}
              />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-xs font-mono">
              <div className="rounded border border-[#1f1f1f] bg-[#080808] p-2">
                <span className="text-[#666666] block text-[10px]">Used Space:</span>
                <span className="text-white font-medium">{diskUsed.toFixed(1)} GiB</span>
              </div>
              <div className="rounded border border-[#1f1f1f] bg-[#080808] p-2">
                <span className="text-[#666666] block text-[10px]">Available:</span>
                <span className="text-emerald-400 font-medium">{diskAvail.toFixed(1)} GiB</span>
              </div>
              <div className="rounded border border-[#1f1f1f] bg-[#080808] p-2">
                <span className="text-[#666666] block text-[10px]">Reserved Root:</span>
                <span className="text-sky-400 font-medium">{metrics?.disk?.reservedGiB || 0} GiB</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#1a1a1a] text-[11px] text-[#777777]">
            Telemetry collected via Netdata agent over Unix domain socket.
          </div>
        </div>
      </div>
    </div>
  );
}
