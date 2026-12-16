import React, { useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Square,
  AlertOctagon,
  PlusCircle,
  Wrench,
  AlertTriangle,
  FlaskConical,
  Sliders,
  Zap,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { PRODUCT_TYPES } from '../simulation/constants';

export default function ControlPanel({
  simState,
  eStop,
  schedulingMode,
  autoFeed,
  speedMultiplier,
  wsSnapshot,
  productConfig,
  compatibility,
  onStart,
  onPause,
  onResume,
  onStop,
  onReset,
  onEmergencyStop,
  onAddProduct,
  onToggleAutoFeed,
  onBreakdown,
  onRestore,
  onSetSchedulingMode,
  onSetSpeed,
  onRunComparativeExperiment,
  onUpdateProductConfig,
  onSetCompatibility,
}) {
  const [showParams, setShowParams] = useState(false);

  const ws1Failed = wsSnapshot?.WS1?.failed;
  const ws2Failed = wsSnapshot?.WS2?.failed;

  return (
    <aside className="hmi-panel control-panel">
      <div className="panel-header">
        <Zap size={15} className="text-sky" />
        <span>OPERATOR HMI CONTROLS</span>
      </div>

      {/* System Execution */}
      <div className="control-section">
        <div className="section-label">SYSTEM EXECUTION</div>
        <div className="btn-grid-2">
          <button
            type="button"
            className={`hmi-btn btn-green ${simState === 'RUNNING' ? 'active-ring' : ''}`}
            onClick={onStart}
            disabled={eStop || simState === 'RUNNING'}
          >
            <Play size={14} /> Start
          </button>
          <button
            type="button"
            className="hmi-btn btn-amber"
            onClick={simState === 'PAUSED' ? onResume : onPause}
            disabled={eStop || (simState !== 'RUNNING' && simState !== 'PAUSED')}
          >
            <Pause size={14} /> {simState === 'PAUSED' ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            className="hmi-btn btn-slate"
            onClick={onStop}
            disabled={simState === 'IDLE' || simState === 'STOPPED'}
          >
            <Square size={14} /> Stop
          </button>
          <button type="button" className="hmi-btn btn-slate" onClick={onReset}>
            <RotateCcw size={14} /> Reset
          </button>
        </div>

        <button
          type="button"
          className={`hmi-btn estop-btn ${eStop ? 'estop-active' : ''}`}
          onClick={onEmergencyStop}
        >
          <AlertOctagon size={16} />
          <span>{eStop ? 'RELEASE E-STOP (RESET)' : 'EMERGENCY STOP'}</span>
        </button>
      </div>

      {/* Simulation Speed */}
      <div className="control-section">
        <div className="section-label">SIMULATION SPEED</div>
        <div className="speed-group">
          {[0.5, 1, 2, 5].map((spd) => (
            <button
              key={spd}
              type="button"
              className={`speed-btn ${speedMultiplier === spd ? 'active' : ''}`}
              onClick={() => onSetSpeed(spd)}
            >
              {spd}x
            </button>
          ))}
        </div>
      </div>

      {/* Scheduling Strategy */}
      <div className="control-section">
        <div className="section-label">SCHEDULING STRATEGY</div>
        <div className="mode-toggle-group">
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
        <button
          type="button"
          className="hmi-btn btn-cyan full-width"
          onClick={onRunComparativeExperiment}
        >
          <FlaskConical size={14} /> Run Comparative Experiment
        </button>
      </div>

      {/* Product Feeding */}
      <div className="control-section">
        <div className="section-label">PRODUCT FEEDING</div>
        <div className="feed-btn-stack">
          <button
            type="button"
            className="hmi-btn feed-a"
            onClick={() => onAddProduct('A')}
            disabled={eStop}
          >
            <PlusCircle size={14} /> Add Product A (Red · High)
          </button>
          <button
            type="button"
            className="hmi-btn feed-b"
            onClick={() => onAddProduct('B')}
            disabled={eStop}
          >
            <PlusCircle size={14} /> Add Product B (Blue · Med)
          </button>
          <button
            type="button"
            className="hmi-btn feed-c"
            onClick={() => onAddProduct('C')}
            disabled={eStop}
          >
            <PlusCircle size={14} /> Add Product C (Green · Low)
          </button>
        </div>

        <label className="toggle-row">
          <input
            type="checkbox"
            checked={autoFeed}
            onChange={(e) => onToggleAutoFeed(e.target.checked)}
          />
          <span className="toggle-track" />
          <span className="toggle-label">Automatic Product Feeding</span>
        </label>
      </div>

      {/* Workstation Fault & Recovery */}
      <div className="control-section">
        <div className="section-label">WORKSTATION FAULT CONTROL</div>
        <div className="btn-grid-2">
          <button
            type="button"
            className={`hmi-btn ${ws1Failed ? 'btn-red-active' : 'btn-outline-red'}`}
            onClick={() => onBreakdown('WS1')}
            disabled={ws1Failed}
          >
            <AlertTriangle size={13} /> WS1 Breakdown
          </button>
          <button
            type="button"
            className={`hmi-btn ${ws2Failed ? 'btn-red-active' : 'btn-outline-red'}`}
            onClick={() => onBreakdown('WS2')}
            disabled={ws2Failed}
          >
            <AlertTriangle size={13} /> WS2 Breakdown
          </button>
        </div>
        <button
          type="button"
          className="hmi-btn btn-emerald full-width"
          onClick={() => {
            if (ws1Failed) onRestore('WS1');
            if (ws2Failed) onRestore('WS2');
          }}
          disabled={!ws1Failed && !ws2Failed}
        >
          <Wrench size={14} /> Restore Workstation
        </button>
      </div>

      {/* Editable Product & Compatibility Parameters */}
      <div className="control-section">
        <button
          type="button"
          className="accordion-trigger"
          onClick={() => setShowParams((v) => !v)}
        >
          <span className="flex-row-gap">
            <Sliders size={13} /> Product & Station Config
          </span>
          {showParams ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>

        {showParams && (
          <div className="params-drawer">
            {PRODUCT_TYPES.map((type) => {
              const cfg = productConfig[type];
              return (
                <div key={type} className={`param-card border-${type.toLowerCase()}`}>
                  <div className="param-card-title">
                    <span className={`dot-badge badge-${type.toLowerCase()}`} />
                    Product {type}
                  </div>
                  <div className="param-grid">
                    <label>
                      <span>Priority</span>
                      <select
                        value={cfg.priority}
                        onChange={(e) =>
                          onUpdateProductConfig(type, { priority: Number(e.target.value) })
                        }
                      >
                        <option value={3}>High (3)</option>
                        <option value={2}>Medium (2)</option>
                        <option value={1}>Low (1)</option>
                      </select>
                    </label>
                    <label>
                      <span>Proc (s)</span>
                      <input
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
                    </label>
                    <label>
                      <span>Due (s)</span>
                      <input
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
                    </label>
                    <label>
                      <span>Interval (s)</span>
                      <input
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
                    </label>
                    <label>
                      <span>Target Qty</span>
                      <input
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
                    </label>
                    <div className="compat-checks">
                      <span>Compat:</span>
                      <label className="chk-inline">
                        <input
                          type="checkbox"
                          checked={compatibility.WS1[type]}
                          onChange={(e) => onSetCompatibility('WS1', type, e.target.checked)}
                        />
                        WS1
                      </label>
                      <label className="chk-inline">
                        <input
                          type="checkbox"
                          checked={compatibility.WS2[type]}
                          onChange={(e) => onSetCompatibility('WS2', type, e.target.checked)}
                        />
                        WS2
                      </label>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
