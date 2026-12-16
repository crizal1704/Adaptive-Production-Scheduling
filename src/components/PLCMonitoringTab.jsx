import React from 'react';
import { PLC_INPUT_DEFS, PLC_OUTPUT_DEFS } from '../simulation/constants';
import { Cpu, Activity, ShieldAlert } from 'lucide-react';

function LadderContact({ label, tag, active, inverted = false }) {
  const energized = inverted ? !active : active;
  return (
    <div className={`ladder-elem ${energized ? 'elem-on' : 'elem-off'}`}>
      <div className="elem-addr">{label}</div>
      <div className="elem-sym">
        <span className="wire" />
        <span className="bars">{inverted ? '|/|' : '| |'}</span>
        <span className="wire" />
      </div>
      <div className="elem-tag">{tag}</div>
    </div>
  );
}

function LadderCoil({ label, tag, active, color = 'green' }) {
  return (
    <div className={`ladder-elem coil ${active ? `coil-on-${color}` : 'elem-off'}`}>
      <div className="elem-addr">{label}</div>
      <div className="elem-sym">
        <span className="wire" />
        <span className="coil-ring">( )</span>
        <span className="wire" />
      </div>
      <div className="elem-tag">{tag}</div>
    </div>
  );
}

function LadderBlock({ title, detail, active }) {
  return (
    <div className={`ladder-block ${active ? 'block-on' : ''}`}>
      <div className="block-title">{title}</div>
      <div className="block-detail">{detail}</div>
    </div>
  );
}

export default function PLCMonitoringTab({ plc, simState, eStop, wsSnapshot }) {
  const inputs = plc?.inputs || {};
  const outputs = plc?.outputs || {};
  const timers = plc?.timers || { T1: { pt: 0, et: 0, dn: false }, T2: { pt: 0, et: 0, dn: false }, T3: { pt: 0.3, et: 0, dn: false } };
  const counters = plc?.counters || { C1: 0, C2: 0, C3: 0 };

  const systemRun = simState === 'RUNNING' && !eStop;
  const ws1Failed = wsSnapshot?.WS1?.failed;
  const ws2Failed = wsSnapshot?.WS2?.failed;

  return (
    <div className="tab-page plc-page">
      <div className="tab-page-header">
        <div>
          <h2>Virtual PLC Control System & Ladder Logic Monitor</h2>
          <p>
            Real-time 50 Hz PLC scan cycle monitoring digital inputs (I0.0–I1.4), outputs (Q0.0–Q1.3),
            TON timers, CTU/CTUD counters, and hardware interlocks.
          </p>
        </div>
        <div className={`plc-scan-badge ${eStop ? 'badge-fault' : systemRun ? 'badge-run' : 'badge-idle'}`}>
          <Cpu size={15} />
          <span>PLC CPU: {eStop ? 'FAULT / E-STOP' : systemRun ? 'RUN (20ms SCAN)' : simState}</span>
        </div>
      </div>

      {/* Top Grid: Digital Inputs & Outputs */}
      <div className="plc-io-grid">
        <div className="card-surface">
          <div className="card-title-bar">
            <Activity size={15} className="text-sky" />
            <span>DIGITAL INPUTS (SENSORS & PUSHBUTTONS)</span>
          </div>
          <div className="io-table">
            {PLC_INPUT_DEFS.map((def) => {
              const val = Boolean(inputs[def.addr]);
              return (
                <div key={def.addr} className={`io-row ${val ? 'io-active-in' : ''}`}>
                  <span className={`io-led ${val ? 'led-green' : 'led-off'}`} />
                  <span className="io-addr">{def.addr}</span>
                  <span className="io-tag">{def.tag}</span>
                  <span className="io-label">{def.label}</span>
                  <span className="io-state">{val ? '1 (TRUE)' : '0 (FALSE)'}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card-surface">
          <div className="card-title-bar">
            <ShieldAlert size={15} className="text-amber" />
            <span>DIGITAL OUTPUTS (ACTUATORS, MOTORS & LAMPS)</span>
          </div>
          <div className="io-table">
            {PLC_OUTPUT_DEFS.map((def) => {
              const val = Boolean(outputs[def.addr]);
              const isFaultOut = def.addr === 'Q1.2' || def.addr === 'Q1.3';
              return (
                <div key={def.addr} className={`io-row ${val ? 'io-active-out' : ''}`}>
                  <span
                    className={`io-led ${
                      val ? (isFaultOut ? 'led-red' : 'led-amber') : 'led-off'
                    }`}
                  />
                  <span className="io-addr">{def.addr}</span>
                  <span className="io-tag">{def.tag}</span>
                  <span className="io-label">{def.label}</span>
                  <span className="io-state">{val ? 'ON' : 'OFF'}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Timers & Counters */}
      <div className="plc-tc-grid">
        <div className="card-surface">
          <div className="card-title-bar">VIRTUAL PLC TIMERS (IEC 61131-3 TON)</div>
          <div className="tc-cards">
            <div className="tc-box">
              <div className="tc-head">
                <strong>T1 · WS1 Machining TON</strong>
                <span className={`tc-dn ${timers.T1.dn ? 'dn-on' : ''}`}>DN: {timers.T1.dn ? '1' : '0'}</span>
              </div>
              <div className="tc-vals">
                <span>PT: {timers.T1.pt.toFixed(1)}s</span>
                <span>ET: {timers.T1.et.toFixed(2)}s</span>
              </div>
            </div>
            <div className="tc-box">
              <div className="tc-head">
                <strong>T2 · WS2 Machining TON</strong>
                <span className={`tc-dn ${timers.T2.dn ? 'dn-on' : ''}`}>DN: {timers.T2.dn ? '1' : '0'}</span>
              </div>
              <div className="tc-vals">
                <span>PT: {timers.T2.pt.toFixed(1)}s</span>
                <span>ET: {timers.T2.et.toFixed(2)}s</span>
              </div>
            </div>
            <div className="tc-box">
              <div className="tc-head">
                <strong>T3 · Diverter Settle TON</strong>
                <span className={`tc-dn ${timers.T3.dn ? 'dn-on' : ''}`}>DN: {timers.T3.dn ? '1' : '0'}</span>
              </div>
              <div className="tc-vals">
                <span>PT: {timers.T3.pt.toFixed(1)}s</span>
                <span>ET: {timers.T3.et.toFixed(2)}s</span>
              </div>
            </div>
          </div>
        </div>

        <div className="card-surface">
          <div className="card-title-bar">VIRTUAL PLC COUNTERS (CTU / CTUD)</div>
          <div className="tc-cards">
            <div className="tc-box">
              <div className="tc-head">
                <strong>C1 · Total Introduced (CTU)</strong>
              </div>
              <div className="tc-big">{counters.C1}</div>
            </div>
            <div className="tc-box">
              <div className="tc-head">
                <strong>C2 · Finished Products (CTU)</strong>
              </div>
              <div className="tc-big text-emerald">{counters.C2}</div>
            </div>
            <div className="tc-box">
              <div className="tc-head">
                <strong>C3 · Buffer Occupancy (CTUD)</strong>
              </div>
              <div className="tc-big text-sky">{counters.C3} / 6</div>
            </div>
          </div>
        </div>
      </div>

      {/* Live Ladder Logic Diagram */}
      <div className="card-surface">
        <div className="card-title-bar">LIVE LADDER LOGIC DIAGRAM (REAL-TIME POWER FLOW)</div>
        <div className="ladder-container">
          {/* Rung 1 */}
          <div className="ladder-rung">
            <div className="rung-num">RUNG 01<br /><span>Master Latch</span></div>
            <div className={`power-rail ${systemRun ? 'rail-hot' : ''}`} />
            <div className="rung-elems">
              <LadderContact label="I0.0" tag="PB_START" active={inputs['I0.0']} />
              <LadderContact label="I0.1" tag="PB_STOP" active={inputs['I0.1']} inverted />
              <LadderContact label="I0.2" tag="ESTOP_NC" active={inputs['I0.2']} inverted />
              <div className="rung-spacer" />
              <LadderCoil label="M0.0" tag="SYS_RUN" active={systemRun} color="green" />
            </div>
            <div className="power-rail right" />
          </div>

          {/* Rung 2 */}
          <div className="ladder-rung">
            <div className="rung-num">RUNG 02<br /><span>Feeder Interlock</span></div>
            <div className={`power-rail ${outputs['Q0.0'] ? 'rail-hot' : ''}`} />
            <div className="rung-elems">
              <LadderContact label="M0.0" tag="SYS_RUN" active={systemRun} />
              <LadderContact label="I0.6" tag="BUF_FULL" active={inputs['I0.6']} inverted />
              <div className="rung-spacer" />
              <LadderCoil label="Q0.0" tag="MTR_FEED" active={outputs['Q0.0']} color="amber" />
              <LadderCoil label="Q0.1" tag="MTR_MAIN" active={outputs['Q0.1']} color="amber" />
            </div>
            <div className="power-rail right" />
          </div>

          {/* Rung 3 */}
          <div className="ladder-rung">
            <div className="rung-num">RUNG 03<br /><span>Buffer & Diverter</span></div>
            <div className={`power-rail ${outputs['Q0.2'] || outputs['Q0.3'] || outputs['Q0.4'] ? 'rail-hot' : ''}`} />
            <div className="rung-elems">
              <LadderContact label="M0.0" tag="SYS_RUN" active={systemRun} />
              <LadderContact label="I0.7" tag="BUF_OCC" active={inputs['I0.7']} />
              <LadderBlock title="SCHED" detail="Priority / Fixed" active={outputs['Q0.2']} />
              <LadderCoil label="Q0.2" tag="BUF_REL" active={outputs['Q0.2']} color="amber" />
              <LadderCoil label="Q0.3" tag="DIV_WS1" active={outputs['Q0.3']} color="amber" />
              <LadderCoil label="Q0.4" tag="DIV_WS2" active={outputs['Q0.4']} color="amber" />
            </div>
            <div className="power-rail right" />
          </div>

          {/* Rung 4 */}
          <div className="ladder-rung">
            <div className="rung-num">RUNG 04<br /><span>CNC WS1 Cycle</span></div>
            <div className={`power-rail ${outputs['Q0.5'] ? 'rail-hot' : ''}`} />
            <div className="rung-elems">
              <LadderContact label="M0.0" tag="SYS_RUN" active={systemRun} />
              <LadderContact label="I1.0" tag="WS1_BUSY" active={!inputs['I1.0']} />
              <LadderContact label="FLT_1" tag="WS1_FLT" active={ws1Failed} inverted />
              <LadderBlock
                title="TON T1"
                detail={`${timers.T1.et.toFixed(1)} / ${timers.T1.pt.toFixed(1)}s`}
                active={outputs['Q0.5']}
              />
              <LadderCoil label="Q0.5" tag="CMD_WS1" active={outputs['Q0.5']} color="green" />
              <LadderCoil label="I1.2" tag="WS1_DONE" active={inputs['I1.2']} color="green" />
            </div>
            <div className="power-rail right" />
          </div>

          {/* Rung 5 */}
          <div className="ladder-rung">
            <div className="rung-num">RUNG 05<br /><span>CNC WS2 Cycle</span></div>
            <div className={`power-rail ${outputs['Q0.6'] ? 'rail-hot' : ''}`} />
            <div className="rung-elems">
              <LadderContact label="M0.0" tag="SYS_RUN" active={systemRun} />
              <LadderContact label="I1.1" tag="WS2_BUSY" active={!inputs['I1.1']} />
              <LadderContact label="FLT_2" tag="WS2_FLT" active={ws2Failed} inverted />
              <LadderBlock
                title="TON T2"
                detail={`${timers.T2.et.toFixed(1)} / ${timers.T2.pt.toFixed(1)}s`}
                active={outputs['Q0.6']}
              />
              <LadderCoil label="Q0.6" tag="CMD_WS2" active={outputs['Q0.6']} color="green" />
              <LadderCoil label="I1.3" tag="WS2_DONE" active={inputs['I1.3']} color="green" />
            </div>
            <div className="power-rail right" />
          </div>

          {/* Rung 6 */}
          <div className="ladder-rung">
            <div className="rung-num">RUNG 06<br /><span>Tower & Alarm</span></div>
            <div className={`power-rail ${outputs['Q1.2'] || outputs['Q1.0'] ? 'rail-hot' : ''}`} />
            <div className="rung-elems">
              <LadderContact label="I0.2" tag="ESTOP" active={inputs['I0.2']} />
              <div className="rung-spacer" />
              <LadderCoil label="Q1.0" tag="LAMP_GRN" active={outputs['Q1.0']} color="green" />
              <LadderCoil label="Q1.1" tag="LAMP_YEL" active={outputs['Q1.1']} color="amber" />
              <LadderCoil label="Q1.2" tag="LAMP_RED" active={outputs['Q1.2']} color="red" />
              <LadderCoil label="Q1.3" tag="ALM_BUZZ" active={outputs['Q1.3']} color="red" />
            </div>
            <div className="power-rail right" />
          </div>
        </div>
      </div>
    </div>
  );
}
