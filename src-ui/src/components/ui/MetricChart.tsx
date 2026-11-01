import React, { useState, useRef, useMemo } from 'react';

export interface DataPoint {
  time: number;
  value: number;
  value2?: number;
}

interface MetricChartProps {
  title: string;
  subtitle?: string;
  data: [number, number, number?][]; // [timestamp, val1, optional val2]
  unit?: string;
  series1Name?: string;
  series2Name?: string;
  height?: number;
  formatValue?: (v: number) => string;
  badge?: string;
  className?: string;
}

export function MetricChart({
  title,
  subtitle,
  data = [],
  unit = '%',
  series1Name = 'Value',
  series2Name,
  height = 90,
  formatValue,
  badge,
  className = '',
}: MetricChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const points = useMemo<DataPoint[]>(() => {
    return (data || []).map(d => ({
      time: d[0] * 1000, // Netdata epoch seconds to ms
      value: Math.max(0, d[1] || 0),
      value2: d[2] !== undefined ? Math.max(0, d[2]) : undefined,
    }));
  }, [data]);

  const hasTwoSeries = points.some(p => p.value2 !== undefined);

  const stats = useMemo(() => {
    if (!points.length) return { current: 0, current2: 0, max: 0, min: 0, avg: 0 };
    const values1 = points.map(p => p.value);
    const max1 = Math.max(...values1, 1);
    const min1 = Math.min(...values1);
    const avg1 = values1.reduce((a, b) => a + b, 0) / (values1.length || 1);
    const current1 = points[points.length - 1]?.value ?? 0;

    let max2 = 0;
    let current2 = 0;
    if (hasTwoSeries) {
      const values2 = points.map(p => p.value2 || 0);
      max2 = Math.max(...values2, 0);
      current2 = points[points.length - 1]?.value2 ?? 0;
    }

    const overallMax = Math.max(max1, max2);
    return {
      current: current1,
      current2,
      max: overallMax,
      min: min1,
      avg: avg1,
    };
  }, [points, hasTwoSeries]);

  const format = (v: number) => {
    if (formatValue) return formatValue(v);
    if (unit === '%') return `${v.toFixed(1)}%`;
    if (unit === 'MiB') return v >= 1024 ? `${(v / 1024).toFixed(2)} GiB` : `${Math.round(v)} MiB`;
    if (unit === 'KB/s') return v >= 1024 ? `${(v / 1024).toFixed(2)} MB/s` : `${Math.round(v)} KB/s`;
    if (unit === 'ops') return `${v.toFixed(1)} ops/s`;
    return `${v.toFixed(2)} ${unit}`;
  };

  const width = 600; // SVG coordinate viewBox width
  const svgHeight = height;
  const paddingBottom = 20;
  const paddingTop = 10;
  const chartHeight = svgHeight - paddingBottom - paddingTop;

  const yMax = Math.max(stats.max * 1.15, 0.1);

  const getCoordinates = (index: number, val: number) => {
    const x = (index / (points.length - 1 || 1)) * width;
    const y = paddingTop + chartHeight - (val / yMax) * chartHeight;
    return { x, y };
  };

  const path1 = useMemo(() => {
    if (points.length < 2) return '';
    return points.reduce((acc, p, i) => {
      const { x, y } = getCoordinates(i, p.value);
      return `${acc} ${i === 0 ? 'M' : 'L'} ${x.toFixed(1)},${y.toFixed(1)}`;
    }, '');
  }, [points, yMax]);

  const area1 = useMemo(() => {
    if (points.length < 2) return '';
    const bottomY = paddingTop + chartHeight;
    return `${path1} L ${width},${bottomY} L 0comma${bottomY} Z`.replace('0comma', '0,');
  }, [path1, width, chartHeight, paddingTop]);

  const path2 = useMemo(() => {
    if (!hasTwoSeries || points.length < 2) return '';
    return points.reduce((acc, p, i) => {
      const { x, y } = getCoordinates(i, p.value2 || 0);
      return `${acc} ${i === 0 ? 'M' : 'L'} ${x.toFixed(1)},${y.toFixed(1)}`;
    }, '');
  }, [points, hasTwoSeries, yMax]);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!containerRef.current || points.length === 0) return;
    const rect = containerRef.current.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const pct = Math.max(0, Math.min(1, clientX / rect.width));
    const idx = Math.round(pct * (points.length - 1));
    setHoverIndex(idx);
  };

  const activePoint = hoverIndex !== null && points[hoverIndex] ? points[hoverIndex] : null;

  return (
    <div className={`rounded-lg border border-[#222222] bg-[#0c0c0c] p-2.5 sm:p-3 text-[#ededed] shadow-sm ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-2 mb-1.5">
        <div>
          <div className="flex items-center gap-1.5">
            <h4 className="text-xs font-semibold tracking-tight text-[#ededed]">{title}</h4>
            {badge && (
              <span className="rounded bg-[#1a1a1a] px-1.5 py-0.2 text-[9px] font-mono text-[#888888] border border-[#262626]">
                {badge}
              </span>
            )}
          </div>
          {subtitle && <p className="text-[10px] text-[#666666] mt-0.5">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-3 text-right">
          {activePoint ? (
            <div>
              <div className="text-xs font-mono font-medium text-white">
                {series1Name}: {format(activePoint.value)}
                {hasTwoSeries && activePoint.value2 !== undefined && (
                  <span className="text-sky-400 ml-2">
                    {series2Name}: {format(activePoint.value2)}
                  </span>
                )}
              </div>
              <div className="text-[10px] text-[#666666] font-mono">
                {new Date(activePoint.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </div>
            </div>
          ) : (
            <div>
              <div className="text-xs font-mono font-medium text-white">
                {format(stats.current)}
                {hasTwoSeries && <span className="text-sky-400 ml-2">/ {format(stats.current2)}</span>}
              </div>
              <div className="text-[10px] text-[#666666]">
                Avg: <span className="font-mono text-[#888888]">{format(stats.avg)}</span> · Max: <span className="font-mono text-[#888888]">{format(stats.max)}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div ref={containerRef} className="relative w-full overflow-hidden select-none">
        {points.length === 0 ? (
          <div
            className="relative flex flex-col items-center justify-center border border-dashed border-[#1f1f1f] rounded-md bg-[#080808]/50 p-2 text-center"
            style={{ height: Math.max(54, height - 15) }}
          >
            <div className="flex items-center gap-2 text-[10px] font-mono text-[#777777]">
              <span className="w-1.5 h-1.5 rounded-full bg-neutral-600 animate-pulse" />
              <span>Awaiting telemetry stream (Netdata / 1h)</span>
            </div>
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${svgHeight}`}
            className="w-full overflow-visible"
            style={{ height }}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoverIndex(null)}
          >
            <defs>
              <linearGradient id={`grad-${title.replace(/\s+/g, '')}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.12" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Horizontal Grid lines */}
            {[0, 0.5, 1].map((pct, i) => {
              const y = paddingTop + chartHeight * (1 - pct);
              return (
                <line
                  key={i}
                  x1="0"
                  y1={y}
                  x2={width}
                  y2={y}
                  stroke="#1c1c1c"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
              );
            })}

            {/* Area fill */}
            <path d={area1} fill={`url(#grad-${title.replace(/\s+/g, '')})`} />

            {/* Series 1 line */}
            <path
              d={path1}
              fill="none"
              stroke="#ededed"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Series 2 line if present */}
            {hasTwoSeries && path2 && (
              <path
                d={path2}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Hover cursor line */}
            {hoverIndex !== null && points[hoverIndex] && (
              <>
                {(() => {
                  const { x, y } = getCoordinates(hoverIndex, points[hoverIndex].value);
                  return (
                    <>
                      <line
                        x1={x}
                        y1={paddingTop}
                        x2={x}
                        y2={paddingTop + chartHeight}
                        stroke="#444444"
                        strokeWidth="1"
                        strokeDasharray="2 2"
                      />
                      <circle cx={x} cy={y} r="3" fill="#ffffff" stroke="#000000" strokeWidth="1.5" />
                      {hasTwoSeries && points[hoverIndex].value2 !== undefined && (
                        <circle
                          cx={x}
                          cy={getCoordinates(hoverIndex, points[hoverIndex].value2!).y}
                          r="3"
                          fill="#38bdf8"
                          stroke="#000000"
                          strokeWidth="1.5"
                        />
                      )}
                    </>
                  );
                })()}
              </>
            )}
          </svg>
        )}
      </div>

      {hasTwoSeries && (
        <div className="mt-2 flex items-center justify-end gap-3 text-[11px] text-[#777777]">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-[2px] bg-[#ededed] inline-block rounded" />
            {series1Name}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-[2px] bg-sky-400 inline-block rounded" />
            {series2Name}
          </span>
        </div>
      )}
    </div>
  );
}
