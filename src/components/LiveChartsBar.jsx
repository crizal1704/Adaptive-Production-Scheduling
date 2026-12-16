import React from 'react';

function MiniLineChart({ title, series, data, yMax, unit = '', height = 108 }) {
  const width = 300;
  const padL = 32;
  const padR = 10;
  const padT = 10;
  const padB = 20;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const points = data.length > 0 ? data : [{ time: 0 }];
  const maxVal =
    yMax ??
    Math.max(
      1,
      ...points.flatMap((d) => series.map((s) => Number(d[s.key] || 0)))
    );

  const minT = points[0]?.time ?? 0;
  const maxT = Math.max(minT + 1, points[points.length - 1]?.time ?? 1);

  const mapX = (t) => padL + ((t - minT) / (maxT - minT)) * innerW;
  const mapY = (v) => padT + innerH - (Math.min(maxVal, Math.max(0, v)) / maxVal) * innerH;

  return (
    <div className="chart-card">
      <div className="chart-head">
        <span className="chart-title">{title}</span>
        <div className="chart-legend">
          {series.map((s) => {
            const latest = points[points.length - 1]?.[s.key] ?? 0;
            return (
              <span key={s.key} className="legend-item">
                <i style={{ background: s.color }} />
                {s.label}: <strong>{Number(latest).toFixed(1)}{unit}</strong>
              </span>
            );
          })}
        </div>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="mini-svg">
        {/* Horizontal grid lines */}
        {[0, 0.5, 1].map((frac) => {
          const y = padT + innerH * (1 - frac);
          const val = (maxVal * frac).toFixed(maxVal >= 10 ? 0 : 1);
          return (
            <g key={frac}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#1e293b" strokeWidth="1" />
              <text x={padL - 4} y={y + 3} textAnchor="end" fill="#64748b" fontSize="9">
                {val}
              </text>
            </g>
          );
        })}

        {/* Series paths */}
        {series.map((s) => {
          if (points.length < 2) return null;
          const d = points
            .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${mapX(pt.time).toFixed(1)} ${mapY(pt[s.key] || 0).toFixed(1)}`)
            .join(' ');
          return (
            <path
              key={s.key}
              d={d}
              fill="none"
              stroke={s.color}
              strokeWidth="2"
              strokeLinejoin="round"
            />
          );
        })}

        <text x={padL} y={height - 4} fill="#64748b" fontSize="9">
          {minT.toFixed(0)}s
        </text>
        <text x={width - padR} y={height - 4} textAnchor="end" fill="#64748b" fontSize="9">
          {maxT.toFixed(0)}s
        </text>
      </svg>
    </div>
  );
}

function ProductCompletionChart({ metrics }) {
  const bars = [
    { label: 'Prod A', val: metrics.completedA, color: '#ef4444' },
    { label: 'Prod B', val: metrics.completedB, color: '#3b82f6' },
    { label: 'Prod C', val: metrics.completedC, color: '#22c55e' },
  ];
  const maxVal = Math.max(4, ...bars.map((b) => b.val));

  return (
    <div className="chart-card">
      <div className="chart-head">
        <span className="chart-title">Product Completion Breakdown</span>
        <span className="legend-item">
          Total: <strong>{metrics.totalCompleted}</strong>
        </span>
      </div>
      <div className="mini-bars-wrap">
        {bars.map((b) => (
          <div key={b.label} className="mini-bar-row">
            <span className="mini-bar-lbl">{b.label}</span>
            <div className="mini-bar-track">
              <div
                className="mini-bar-fill"
                style={{
                  width: `${(b.val / maxVal) * 100}%`,
                  background: b.color,
                }}
              />
            </div>
            <strong className="mini-bar-val">{b.val}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function LiveChartsBar({ history, metrics }) {
  return (
    <section className="live-charts-bar">
      <MiniLineChart
        title="Throughput (parts/min)"
        data={history}
        series={[{ key: 'throughput', label: 'Rate', color: '#38bdf8' }]}
        unit="/m"
      />
      <MiniLineChart
        title="Buffer Queue Length (Slots)"
        data={history}
        yMax={6}
        series={[
          { key: 'queueLength', label: 'Queue', color: '#f59e0b' },
          { key: 'bufferOccupancy', label: 'Occ', color: '#a855f7' },
        ]}
      />
      <MiniLineChart
        title="Machine Utilization (%)"
        data={history}
        yMax={100}
        series={[
          { key: 'ws1Util', label: 'WS1', color: '#22c55e' },
          { key: 'ws2Util', label: 'WS2', color: '#6366f1' },
        ]}
        unit="%"
      />
      <ProductCompletionChart metrics={metrics} />
    </section>
  );
}
