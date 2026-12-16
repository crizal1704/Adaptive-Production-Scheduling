import React from 'react';
import { Activity, Clock, Cpu, Layers, ListChecks } from 'lucide-react';
import { BUFFER_CAPACITY } from '../simulation/constants';

export default function StatsSidebar({
  metrics,
  bufferSlots,
  queuedProducts,
  eventLog,
  allProducts,
}) {
  const m = metrics;
  const slotsArray = Array.from({ length: BUFFER_CAPACITY }, (_, i) => {
    const id = bufferSlots?.[i];
    const prod = id ? allProducts.find((p) => p.id === id) : null;
    return { index: i, id, prod };
  });

  return (
    <aside className="hmi-panel stats-sidebar">
      <div className="panel-header">
        <Activity size={15} className="text-emerald" />
        <span>LIVE PRODUCTION TELEMETRY</span>
      </div>

      {/* Primary KPI Grid */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Introduced</span>
          <strong className="kpi-val">{m.totalIntroduced}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Completed</span>
          <strong className="kpi-val text-emerald">{m.totalCompleted}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Makespan</span>
          <strong className="kpi-val">{m.makespan.toFixed(1)}s</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Throughput</span>
          <strong className="kpi-val text-sky">{m.throughput.toFixed(1)}/m</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Avg Wait Time</span>
          <strong className="kpi-val">{m.avgWaitTime.toFixed(2)}s</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Machine Idle</span>
          <strong className="kpi-val">{m.machineIdleTime.toFixed(1)}s</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Sched. Adherence</span>
          <strong className="kpi-val text-amber">{m.scheduleAdherence.toFixed(1)}%</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">On-Time %</span>
          <strong className="kpi-val text-emerald">{m.onTimePercentage.toFixed(1)}%</strong>
        </div>
      </div>

      {/* Product Completion Breakdown */}
      <div className="stat-block">
        <div className="section-label">COMPLETED BY PRODUCT</div>
        <div className="prod-counts-row">
          <div className="prod-pill pill-a">
            <span>Prod A</span>
            <strong>{m.completedA}</strong>
          </div>
          <div className="prod-pill pill-b">
            <span>Prod B</span>
            <strong>{m.completedB}</strong>
          </div>
          <div className="prod-pill pill-c">
            <span>Prod C</span>
            <strong>{m.completedC}</strong>
          </div>
        </div>
      </div>

      {/* Workstation Utilization */}
      <div className="stat-block">
        <div className="section-label">
          <Cpu size={12} /> WORKSTATION UTILIZATION
        </div>
        <div className="util-bar-row">
          <div className="util-meta">
            <span>WS1 Utilization</span>
            <strong>{m.ws1Utilization.toFixed(1)}%</strong>
          </div>
          <div className="util-track">
            <div className="util-fill fill-sky" style={{ width: `${m.ws1Utilization}%` }} />
          </div>
        </div>
        <div className="util-bar-row">
          <div className="util-meta">
            <span>WS2 Utilization</span>
            <strong>{m.ws2Utilization.toFixed(1)}%</strong>
          </div>
          <div className="util-track">
            <div className="util-fill fill-indigo" style={{ width: `${m.ws2Utilization}%` }} />
          </div>
        </div>
      </div>

      {/* Accumulation Buffer Visual Slots */}
      <div className="stat-block">
        <div className="section-label-row">
          <span className="flex-row-gap">
            <Layers size={12} /> BUFFER ({m.bufferOccupancy}/{m.bufferCapacity})
          </span>
          <span className="queue-tag">Queue: {m.waitingInQueue}</span>
        </div>
        <div className="buffer-slots-grid">
          {slotsArray.map((slot) => (
            <div
              key={slot.index}
              className={`buffer-slot-box ${
                slot.prod ? `slot-${slot.prod.type.toLowerCase()}` : 'slot-empty'
              }`}
            >
              <span className="slot-idx">B{slot.index + 1}</span>
              <strong className="slot-id">{slot.prod ? slot.prod.id : 'FREE'}</strong>
            </div>
          ))}
        </div>
      </div>

      {/* Due-Date Urgency Queue */}
      <div className="stat-block">
        <div className="section-label">
          <Clock size={12} /> DUE-DATE URGENCY QUEUE
        </div>
        <div className="urgency-list">
          {queuedProducts.length === 0 ? (
            <div className="empty-note">Buffer queue empty</div>
          ) : (
            queuedProducts
              .slice()
              .sort((a, b) => b.priority - a.priority || a.arrivalTime - b.arrivalTime)
              .map((p) => (
                <div key={p.id} className="urgency-item">
                  <span className={`dot-badge badge-${p.type.toLowerCase()}`} />
                  <span className="urg-id">{p.id}</span>
                  <span className="urg-prio">P{p.priority}</span>
                  <span className={`urg-badge urg-${p.urgency.toLowerCase()}`}>
                    {p.remainingDue >= 0 ? `${p.remainingDue.toFixed(1)}s` : 'LATE'}
                  </span>
                </div>
              ))
          )}
        </div>
      </div>

      {/* Live Event Stream */}
      <div className="stat-block flex-grow-log">
        <div className="section-label">
          <ListChecks size={12} /> SYSTEM EVENT LOG
        </div>
        <div className="event-log-list">
          {(eventLog || []).slice(0, 14).map((ev) => (
            <div key={ev.id} className="event-log-row">
              <span className="ev-time">{ev.time.toFixed(1)}s</span>
              <span className={`ev-cat cat-${ev.category.toLowerCase()}`}>{ev.category}</span>
              <span className="ev-msg">{ev.message}</span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
