import React from 'react';
import {
  BUFFER_CAPACITY,
  FIXED_WS_ALLOCATION,
  PRODUCT_TYPES,
} from '../simulation/constants';
import { GitBranch, Layers, Sliders, CheckCircle2, ArrowRight } from 'lucide-react';

export default function SchedulingAlgorithmTab({
  schedulingMode,
  onSetSchedulingMode,
  queuedProducts,
  bufferSlots,
  allProducts,
  wsSnapshot,
  productConfig,
  compatibility,
  onUpdateProductConfig,
  onSetCompatibility,
}) {
  // Determine which product would be selected next for educational transparency
  const ws1 = wsSnapshot?.WS1;
  const ws2 = wsSnapshot?.WS2;
  const ws1Avail = ws1 && ws1.status === 'IDLE' && !ws1.failed;
  const ws2Avail = ws2 && ws2.status === 'IDLE' && !ws2.failed;

  const sortedAdaptive = [...queuedProducts].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    if (a.arrivalTime !== b.arrivalTime) return a.arrivalTime - b.arrivalTime;
    return a.seq - b.seq;
  });

  const sortedFixed = [...queuedProducts].sort((a, b) => a.seq - b.seq);

  return (
    <div className="tab-page">
      <div className="tab-page-header">
        <div>
          <h2>Scheduling Algorithm & Accumulation Buffer Architecture</h2>
          <p>
            Live decision inspector comparing Conventional Fixed Allocation against Adaptive
            Priority-Driven Scheduling with due-date urgency tracking and compatibility interlocks.
          </p>
        </div>
        <div className="mode-toggle-group compact">
          <button
            type="button"
            className={`mode-btn ${schedulingMode === 'FIXED' ? 'active-fixed' : ''}`}
            onClick={() => onSetSchedulingMode('FIXED')}
          >
            Fixed Mode
          </button>
          <button
            type="button"
            className={`mode-btn ${schedulingMode === 'ADAPTIVE' ? 'active-adaptive' : ''}`}
            onClick={() => onSetSchedulingMode('ADAPTIVE')}
          >
            Adaptive Mode
          </button>
        </div>
      </div>

      {/* Strategy Comparison Cards */}
      <div className="algo-compare-grid">
        <div className={`card-surface ${schedulingMode === 'FIXED' ? 'card-highlight-amber' : ''}`}>
          <div className="card-title-bar">
            <GitBranch size={15} className="text-amber" />
            <span>CONVENTIONAL FIXED SCHEDULING</span>
          </div>
          <ul className="algo-list">
            <li><strong>Sequence Rule:</strong> Strict FIFO predetermined arrival order (ignores priority & due date).</li>
            <li><strong>Station Allocation:</strong> Static mapping (Product A → WS1, B → WS2, C → WS1).</li>
            <li><strong>Blocking Behavior:</strong> If assigned workstation is busy or failed, head-of-line waits even if the other workstation is idle.</li>
            <li><strong>Head-of-Line Candidate:</strong> {sortedFixed[0] ? `${sortedFixed[0].id} → ${FIXED_WS_ALLOCATION[sortedFixed[0].type]}` : 'Queue Empty'}</li>
          </ul>
        </div>

        <div className={`card-surface ${schedulingMode === 'ADAPTIVE' ? 'card-highlight-sky' : ''}`}>
          <div className="card-title-bar">
            <CheckCircle2 size={15} className="text-sky" />
            <span>ADAPTIVE PRIORITY SCHEDULING (EXPERIMENT 5)</span>
          </div>
          <ul className="algo-list">
            <li><strong>Sequence Rule:</strong> Highest eligible priority first (High &gt; Med &gt; Low), ties broken by FCFS arrival time.</li>
            <li><strong>Dynamic Allocation:</strong> Dispatches to any compatible &amp; idle workstation, balancing cumulative load.</li>
            <li><strong>Fault Resilience:</strong> Automatically reroutes waiting jobs to healthy station during a breakdown.</li>
            <li><strong>Top Priority Candidate:</strong> {sortedAdaptive[0] ? `${sortedAdaptive[0].id} (P${sortedAdaptive[0].priority}, Slack ${sortedAdaptive[0].slack.toFixed(1)}s)` : 'Queue Empty'}</li>
          </ul>
        </div>
      </div>

      {/* Live Selective Buffer Matrix */}
      <div className="card-surface">
        <div className="card-title-bar">
          <Layers size={15} className="text-sky" />
          <span>SELECTIVE SHUTTLE BUFFER MATRIX (6 PARALLEL SLOTS · ZERO OVERLAP)</span>
        </div>
        <div className="buffer-matrix-grid">
          {Array.from({ length: BUFFER_CAPACITY }, (_, idx) => {
            const id = bufferSlots?.[idx];
            const qp = queuedProducts.find((q) => q.id === id);
            const rawProd = id ? allProducts.find((p) => p.id === id) : null;
            const prod = qp || rawProd;
            const isNextAdaptive = sortedAdaptive[0]?.id === id;
            const isNextFixed = sortedFixed[0]?.id === id;

            return (
              <div
                key={idx}
                className={`matrix-slot ${prod ? `slot-border-${prod.type.toLowerCase()}` : 'slot-empty-border'}`}
              >
                <div className="matrix-slot-head">
                  <strong>SLOT B{idx + 1}</strong>
                  {prod ? (
                    <span className={`type-chip chip-${prod.type.toLowerCase()}`}>Type {prod.type}</span>
                  ) : (
                    <span className="type-chip chip-empty">EMPTY</span>
                  )}
                </div>
                {prod ? (
                  <div className="matrix-slot-body">
                    <div>ID: <strong>{prod.id}</strong></div>
                    <div>Priority: <strong>P{prod.priority}</strong></div>
                    <div>Arrival: {prod.arrivalTime.toFixed(1)}s</div>
                    <div>Due: {prod.dueDate.toFixed(1)}s</div>
                    {qp && (
                      <div className={`urg-pill urg-${qp.urgency.toLowerCase()}`}>
                        {qp.urgency} (Slack {qp.slack.toFixed(1)}s)
                      </div>
                    )}
                    {isNextAdaptive && schedulingMode === 'ADAPTIVE' && (
                      <div className="next-tag tag-sky">NEXT DISPATCH (ADAPTIVE)</div>
                    )}
                    {isNextFixed && schedulingMode === 'FIXED' && (
                      <div className="next-tag tag-amber">HEAD OF LINE (FIXED)</div>
                    )}
                  </div>
                ) : (
                  <div className="matrix-slot-empty">Available for infeed shuttle</div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Full Parameter & Workstation Compatibility Editor */}
      <div className="card-surface">
        <div className="card-title-bar">
          <Sliders size={15} className="text-emerald" />
          <span>PRODUCT PARAMETERS & WORKSTATION COMPATIBILITY MATRIX</span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Product Type</th>
                <th>Priority Level</th>
                <th>Processing Time (s)</th>
                <th>Due Date Allowance (s)</th>
                <th>Auto-Feed Interval (s)</th>
                <th>Target Auto Qty</th>
                <th>WS1 Compatible ({ws1Avail ? 'IDLE' : ws1?.status})</th>
                <th>WS2 Compatible ({ws2Avail ? 'IDLE' : ws2?.status})</th>
              </tr>
            </thead>
            <tbody>
              {PRODUCT_TYPES.map((type) => {
                const cfg = productConfig[type];
                return (
                  <tr key={type}>
                    <td>
                      <span className={`dot-badge badge-${type.toLowerCase()}`} />
                      <strong>{cfg.name}</strong>
                    </td>
                    <td>
                      <select
                        className="tbl-input"
                        value={cfg.priority}
                        onChange={(e) =>
                          onUpdateProductConfig(type, { priority: Number(e.target.value) })
                        }
                      >
                        <option value={3}>High (3)</option>
                        <option value={2}>Medium (2)</option>
                        <option value={1}>Low (1)</option>
                      </select>
                    </td>
                    <td>
                      <input
                        className="tbl-input"
                        type="number"
                        min={1}
                        max={30}
                        step={0.5}
                        value={cfg.processingTime}
                        onChange={(e) =>
                          onUpdateProductConfig(type, {
                            processingTime: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="tbl-input"
                        type="number"
                        min={5}
                        max={180}
                        value={cfg.dueDateAllowance}
                        onChange={(e) =>
                          onUpdateProductConfig(type, {
                            dueDateAllowance: Math.max(5, Number(e.target.value) || 10),
                          })
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="tbl-input"
                        type="number"
                        min={1.5}
                        max={30}
                        step={0.5}
                        value={cfg.arrivalInterval}
                        onChange={(e) =>
                          onUpdateProductConfig(type, {
                            arrivalInterval: Math.max(1.5, Number(e.target.value) || 2),
                          })
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="tbl-input"
                        type="number"
                        min={0}
                        max={100}
                        value={cfg.targetQuantity}
                        onChange={(e) =>
                          onUpdateProductConfig(type, {
                            targetQuantity: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                      />
                    </td>
                    <td>
                      <label className="chk-inline">
                        <input
                          type="checkbox"
                          checked={compatibility.WS1[type]}
                          onChange={(e) => onSetCompatibility('WS1', type, e.target.checked)}
                        />
                        {compatibility.WS1[type] ? 'Enabled' : 'Disabled'}
                      </label>
                    </td>
                    <td>
                      <label className="chk-inline">
                        <input
                          type="checkbox"
                          checked={compatibility.WS2[type]}
                          onChange={(e) => onSetCompatibility('WS2', type, e.target.checked)}
                        />
                        {compatibility.WS2[type] ? 'Enabled' : 'Disabled'}
                      </label>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 17-Step Loop Summary */}
      <div className="card-surface">
        <div className="card-title-bar">MANUFACTURING CONTROL & SCHEDULING FLOW</div>
        <div className="flow-strip">
          {[
            '1. Feeder Injection',
            '2. PE & Color ID Sensor',
            '3. Buffer Infeed Shuttle',
            '4. Priority & Urgency Eval',
            '5. Station Reservation',
            '6. Selective Release Gate',
            '7. Motorized Diverter',
            '8. CNC Machining & Timer',
            '9. Merge & Bin Collection',
          ].map((step, i, arr) => (
            <React.Fragment key={step}>
              <div className="flow-node">{step}</div>
              {i < arr.length - 1 && <ArrowRight size={14} className="text-sky" />}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}
