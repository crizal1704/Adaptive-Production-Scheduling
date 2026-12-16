import React from 'react';
import { BarChart3, CheckCircle, Clock } from 'lucide-react';

function LargeTrendChart({ title, data, series, yMax, unit = '' }) {
  const width = 560;
  const height = 210;
  const padL = 42;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const pts = data.length > 0 ? data : [{ time: 0 }];
  const maxVal =
    yMax ??
    Math.max(1, ...pts.flatMap((d) => series.map((s) => Number(d[s.key] || 0))));
  const minT = pts[0]?.time ?? 0;
  const maxT = Math.max(minT + 1, pts[pts.length - 1]?.time ?? 1);

  const mapX = (t) => padL + ((t - minT) / (maxT - minT)) * innerW;
  const mapY = (v) => padT + innerH - (Math.min(maxVal, Math.max(0, v)) / maxVal) * innerH;

  return (
    <div className="card-surface">
      <div className="chart-head">
        <span className="chart-title">{title}</span>
        <div className="chart-legend">
          {series.map((s) => {
            const latest = pts[pts.length - 1]?.[s.key] ?? 0;
            return (
              <span key={s.key} className="legend-item">
                <i style={{ background: s.color }} />
                {s.label}: <strong>{Number(latest).toFixed(1)}{unit}</strong>
              </span>
            );
          })}
        </div>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="large-svg">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = padT + innerH * (1 - f);
          return (
            <g key={f}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#1e293b" strokeWidth="1" />
              <text x={padL - 6} y={y + 3} textAnchor="end" fill="#64748b" fontSize="10">
                {(maxVal * f).toFixed(maxVal >= 10 ? 0 : 1)}
              </text>
            </g>
          );
        })}

        {series.map((s) => {
          if (pts.length < 2) return null;
          const d = pts
            .map(
              (pt, idx) =>
                `${idx === 0 ? 'M' : 'L'} ${mapX(pt.time).toFixed(1)} ${mapY(pt[s.key] || 0).toFixed(1)}`
            )
            .join(' ');
          return (
            <path
              key={s.key}
              d={d}
              fill="none"
              stroke={s.color}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          );
        })}

        <text x={padL} y={height - 6} fill="#64748b" fontSize="10">
          t = {minT.toFixed(0)}s
        </text>
        <text x={width / 2} y={height - 6} textAnchor="middle" fill="#64748b" fontSize="10">
          Simulation Time (s)
        </text>
        <text x={width - padR} y={height - 6} textAnchor="end" fill="#64748b" fontSize="10">
          t = {maxT.toFixed(0)}s
        </text>
      </svg>
    </div>
  );
}

export default function PerformanceAnalysisTab({ metrics, history, finishedArchive }) {
  return (
    <div className="tab-page">
      <div className="tab-page-header">
        <div>
          <h2>Live Performance Analysis & Event Telemetry</h2>
          <p>
            Every KPI and time-series trace is calculated directly from discrete-event timestamps
            (arrival, buffer entry, dispatch, machining, and finish sensor triggers).
          </p>
        </div>
        <div className="kpi-pill-strip">
          <span>Introduced: <strong>{metrics.totalIntroduced}</strong></span>
          <span>Completed: <strong className="text-emerald">{metrics.totalCompleted}</strong></span>
          <span>Makespan: <strong>{metrics.makespan.toFixed(1)}s</strong></span>
          <span>On-Time: <strong className="text-sky">{metrics.onTimePercentage.toFixed(1)}%</strong></span>
        </div>
      </div>

      {/* Large Charts Grid */}
      <div className="perf-charts-grid">
        <LargeTrendChart
          title="Production Throughput Over Time (parts/min)"
          data={history}
          series={[{ key: 'throughput', label: 'Throughput', color: '#38bdf8' }]}
          unit="/m"
        />
        <LargeTrendChart
          title="Workstation Utilization (%)"
          data={history}
          yMax={100}
          series={[
            { key: 'ws1Util', label: 'WS1', color: '#22c55e' },
            { key: 'ws2Util', label: 'WS2', color: '#818cf8' },
          ]}
          unit="%"
        />
        <LargeTrendChart
          title="Queue Length & Buffer Occupancy (Slots)"
          data={history}
          yMax={6}
          series={[
            { key: 'queueLength', label: 'Waiting in Buffer', color: '#f59e0b' },
            { key: 'bufferOccupancy', label: 'Reserved + Occupied', color: '#c084fc' },
          ]}
        />
        <LargeTrendChart
          title="Cumulative Product Completions by Type"
          data={history}
          series={[
            { key: 'completedA', label: 'Product A', color: '#ef4444' },
            { key: 'completedB', label: 'Product B', color: '#3b82f6' },
            { key: 'completedC', label: 'Product C', color: '#22c55e' },
          ]}
        />
      </div>

      {/* Completed Job Trace Table */}
      <div className="card-surface">
        <div className="card-title-bar">
          <BarChart3 size={15} className="text-sky" />
          <span>COMPLETED PRODUCT EVENT LOG ({finishedArchive.length} JOBS)</span>
        </div>
        {finishedArchive.length === 0 ? (
          <div className="empty-state-box">
            <Clock size={22} />
            <span>Start the simulation and feed products to record live completion metrics.</span>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product ID</th>
                  <th>Type</th>
                  <th>Priority</th>
                  <th>Workstation</th>
                  <th>Arrival (s)</th>
                  <th>Dispatch (s)</th>
                  <th>Wait Time (s)</th>
                  <th>Completion (s)</th>
                  <th>Due Date (s)</th>
                  <th>Schedule Status</th>
                </tr>
              </thead>
              <tbody>
                {finishedArchive
                  .slice()
                  .reverse()
                  .map((row) => (
                    <tr key={row.id}>
                      <td><strong>{row.id}</strong></td>
                      <td>
                        <span className={`dot-badge badge-${row.type.toLowerCase()}`} />
                        {row.type}
                      </td>
                      <td>P{row.priority}</td>
                      <td>{row.assignedWs}</td>
                      <td>{row.arrivalTime.toFixed(2)}</td>
                      <td>{(row.dispatchTime ?? 0).toFixed(2)}</td>
                      <td>{row.waitTime.toFixed(2)}</td>
                      <td>{row.completionTime.toFixed(2)}</td>
                      <td>{row.dueDate.toFixed(2)}</td>
                      <td>
                        <span className={`status-pill ${row.onTime ? 'pill-ontime' : 'pill-late'}`}>
                          {row.onTime ? (
                            <>
                              <CheckCircle size={12} /> ON TIME
                            </>
                          ) : (
                            'OVERDUE'
                          )}
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
