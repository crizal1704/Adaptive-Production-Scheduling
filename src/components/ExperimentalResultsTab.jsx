import React, { useState } from 'react';
import { EXPERIMENTAL_SCENARIOS } from '../simulation/constants';
import { runComparativeExperiment } from '../simulation/SimulationEngine';
import { Download, FlaskConical, Play, TrendingUp } from 'lucide-react';

function ComparisonBarChart({ title, metricKey, fixedVal, adaptiveVal, unit = '', lowerIsBetter = false }) {
  const maxVal = Math.max(1, fixedVal, adaptiveVal) * 1.15;
  const fPct = Math.min(100, (fixedVal / maxVal) * 100);
  const aPct = Math.min(100, (adaptiveVal / maxVal) * 100);

  const delta = fixedVal !== 0 ? ((adaptiveVal - fixedVal) / fixedVal) * 100 : 0;
  const improved = lowerIsBetter ? delta < 0 : delta > 0;
  const impVal = lowerIsBetter ? -delta : delta;

  return (
    <div className="exp-bar-card">
      <div className="exp-bar-head">
        <span>{title}</span>
        <span className={`delta-chip ${Math.abs(impVal) < 0.05 ? 'delta-neutral' : improved ? 'delta-good' : 'delta-bad'}`}>
          {impVal >= 0 ? `+${impVal.toFixed(1)}%` : `${impVal.toFixed(1)}%`} {improved ? 'better' : Math.abs(impVal) < 0.05 ? 'equal' : 'worse'}
        </span>
      </div>
      <div className="exp-bar-rows">
        <div className="exp-bar-row">
          <span className="exp-lbl">Fixed</span>
          <div className="exp-track">
            <div className="exp-fill fill-fixed" style={{ width: `${fPct}%` }} />
          </div>
          <strong className="exp-num">{fixedVal.toFixed(2)}{unit}</strong>
        </div>
        <div className="exp-bar-row">
          <span className="exp-lbl">Adaptive</span>
          <div className="exp-track">
            <div className="exp-fill fill-adaptive" style={{ width: `${aPct}%` }} />
          </div>
          <strong className="exp-num">{adaptiveVal.toFixed(2)}{unit}</strong>
        </div>
      </div>
    </div>
  );
}

export default function ExperimentalResultsTab({
  productConfig,
  compatibility,
  resultsMap,
  onStoreResult,
  onLoadScenarioIn3D,
}) {
  const [selectedId, setSelectedId] = useState(EXPERIMENTAL_SCENARIOS[0].id);

  const runScenario = (scenario) => {
    const res = runComparativeExperiment({
      scenario,
      productConfig,
      compatibility,
    });
    onStoreResult(scenario.id, res);
  };

  const runAllScenarios = () => {
    EXPERIMENTAL_SCENARIOS.forEach((sc) => runScenario(sc));
  };

  const selectedScenario = EXPERIMENTAL_SCENARIOS.find((s) => s.id === selectedId) || EXPERIMENTAL_SCENARIOS[0];
  const activeResult = resultsMap[selectedScenario.id];

  const downloadCsvReport = () => {
    const rows = [
      [
        'Scenario',
        'Metric',
        'Fixed_Scheduling',
        'Adaptive_Scheduling',
        'Improvement_Pct',
        'Unit',
      ],
    ];

    const targets = Object.values(resultsMap);
    const listToExport = targets.length > 0 ? targets : [runComparativeExperiment({ scenario: selectedScenario, productConfig, compatibility })];

    listToExport.forEach((res) => {
      const f = res.fixed.metrics;
      const a = res.adaptive.metrics;
      const c = res.comparisons;
      const pushRow = (metric, fv, av, imp, unit) => {
        rows.push([`"${res.scenario.name}"`, metric, fv.toFixed(3), av.toFixed(3), imp.toFixed(2), unit]);
      };
      pushRow('Makespan', f.makespan, a.makespan, c.makespan.improvement, 's');
      pushRow('Throughput', f.throughput, a.throughput, c.throughput.improvement, 'parts/min');
      pushRow('Average_Waiting_Time', f.avgWaitTime, a.avgWaitTime, c.avgWaitTime.improvement, 's');
      pushRow('WS1_Utilization', f.ws1Utilization, a.ws1Utilization, 0, '%');
      pushRow('WS2_Utilization', f.ws2Utilization, a.ws2Utilization, 0, '%');
      pushRow('Avg_Workstation_Utilization', f.avgUtilization, a.avgUtilization, c.avgUtilization.improvement, '%');
      pushRow('Machine_Idle_Time', f.machineIdleTime, a.machineIdleTime, c.machineIdleTime.improvement, 's');
      pushRow('Schedule_Adherence', f.scheduleAdherence, a.scheduleAdherence, c.scheduleAdherence.improvement, '%');
      pushRow('On_Time_Completion', f.onTimePercentage, a.onTimePercentage, c.onTimePercentage.improvement, '%');
    });

    const csvContent = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ME_Exp5_Scheduling_Comparison_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const metricRows = activeResult
    ? [
        {
          label: 'Total Makespan',
          key: 'makespan',
          fixed: activeResult.fixed.metrics.makespan,
          adaptive: activeResult.adaptive.metrics.makespan,
          imp: activeResult.comparisons.makespan.improvement,
          unit: 's',
          lowerIsBetter: true,
        },
        {
          label: 'Production Throughput',
          key: 'throughput',
          fixed: activeResult.fixed.metrics.throughput,
          adaptive: activeResult.adaptive.metrics.throughput,
          imp: activeResult.comparisons.throughput.improvement,
          unit: ' parts/min',
          lowerIsBetter: false,
        },
        {
          label: 'Average Waiting Time',
          key: 'avgWaitTime',
          fixed: activeResult.fixed.metrics.avgWaitTime,
          adaptive: activeResult.adaptive.metrics.avgWaitTime,
          imp: activeResult.comparisons.avgWaitTime.improvement,
          unit: 's',
          lowerIsBetter: true,
        },
        {
          label: 'Avg Workstation Utilization',
          key: 'avgUtilization',
          fixed: activeResult.fixed.metrics.avgUtilization,
          adaptive: activeResult.adaptive.metrics.avgUtilization,
          imp: activeResult.comparisons.avgUtilization.improvement,
          unit: '%',
          lowerIsBetter: false,
        },
        {
          label: 'Total Machine Idle Time',
          key: 'machineIdleTime',
          fixed: activeResult.fixed.metrics.machineIdleTime,
          adaptive: activeResult.adaptive.metrics.machineIdleTime,
          imp: activeResult.comparisons.machineIdleTime.improvement,
          unit: 's',
          lowerIsBetter: true,
        },
        {
          label: 'Schedule Adherence',
          key: 'scheduleAdherence',
          fixed: activeResult.fixed.metrics.scheduleAdherence,
          adaptive: activeResult.adaptive.metrics.scheduleAdherence,
          imp: activeResult.comparisons.scheduleAdherence.improvement,
          unit: '%',
          lowerIsBetter: false,
        },
        {
          label: 'On-Time Completion',
          key: 'onTimePercentage',
          fixed: activeResult.fixed.metrics.onTimePercentage,
          adaptive: activeResult.adaptive.metrics.onTimePercentage,
          imp: activeResult.comparisons.onTimePercentage.improvement,
          unit: '%',
          lowerIsBetter: false,
        },
      ]
    : [];

  return (
    <div className="tab-page">
      <div className="tab-page-header">
        <div>
          <h2>Experimental Validation: Fixed vs Adaptive Scheduling</h2>
          <p>
            Deterministic paired trials using identical product arrival timestamps, processing times,
            workstation compatibility, and breakdown schedules.
          </p>
        </div>
        <div className="exp-header-actions">
          <button type="button" className="hmi-btn btn-cyan" onClick={runAllScenarios}>
            <FlaskConical size={15} /> Run All 3 Scenarios
          </button>
          <button type="button" className="hmi-btn btn-emerald" onClick={downloadCsvReport}>
            <Download size={15} /> Download CSV Report
          </button>
        </div>
      </div>

      {/* Scenario Selector Cards */}
      <div className="scenario-cards-grid">
        {EXPERIMENTAL_SCENARIOS.map((sc) => {
          const done = Boolean(resultsMap[sc.id]);
          return (
            <div
              key={sc.id}
              className={`scenario-card ${selectedId === sc.id ? 'scenario-active' : ''}`}
              onClick={() => setSelectedId(sc.id)}
            >
              <div className="scenario-card-top">
                <strong>{sc.name}</strong>
                <span className={`sc-status ${done ? 'sc-done' : ''}`}>
                  {done ? 'MEASURED' : 'READY'}
                </span>
              </div>
              <p className="scenario-desc">{sc.description}</p>
              <div className="scenario-meta">
                <span>Jobs: {sc.arrivals.length}</span>
                <span>Breakdowns: {sc.breakdowns.length}</span>
              </div>
              <div className="scenario-btn-row" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="hmi-btn btn-cyan"
                  onClick={() => {
                    setSelectedId(sc.id);
                    runScenario(sc);
                  }}
                >
                  <TrendingUp size={13} /> Run Comparison
                </button>
                <button
                  type="button"
                  className="hmi-btn btn-slate"
                  onClick={() => onLoadScenarioIn3D(sc, 'FIXED')}
                  title="Watch Fixed Mode execute this scenario in 3D"
                >
                  <Play size={13} /> 3D Fixed
                </button>
                <button
                  type="button"
                  className="hmi-btn btn-green"
                  onClick={() => onLoadScenarioIn3D(sc, 'ADAPTIVE')}
                  title="Watch Adaptive Mode execute this scenario in 3D"
                >
                  <Play size={13} /> 3D Adaptive
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Scenario Results */}
      {activeResult ? (
        <>
          <div className="card-surface">
            <div className="card-title-bar">
              <span>COMPARATIVE METRICS TABLE — {activeResult.scenario.name.toUpperCase()}</span>
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Performance Metric</th>
                    <th>Fixed Scheduling</th>
                    <th>Adaptive Scheduling</th>
                    <th>Relative Performance (% Change)</th>
                  </tr>
                </thead>
                <tbody>
                  {metricRows.map((r) => {
                    const cls =
                      Math.abs(r.imp) < 0.05
                        ? 'delta-neutral'
                        : r.imp > 0
                        ? 'delta-good'
                        : 'delta-bad';
                    return (
                      <tr key={r.key}>
                        <td><strong>{r.label}</strong></td>
                        <td>{r.fixed.toFixed(2)}{r.unit}</td>
                        <td>{r.adaptive.toFixed(2)}{r.unit}</td>
                        <td>
                          <span className={`delta-chip ${cls}`}>
                            {r.imp >= 0 ? `+${r.imp.toFixed(2)}%` : `${r.imp.toFixed(2)}%`}
                            {Math.abs(r.imp) < 0.05 ? ' (No change)' : r.imp > 0 ? ' Improvement' : ' Deterioration'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  <tr>
                    <td><strong>WS1 / WS2 Individual Utilization</strong></td>
                    <td>
                      {activeResult.fixed.metrics.ws1Utilization.toFixed(1)}% /{' '}
                      {activeResult.fixed.metrics.ws2Utilization.toFixed(1)}%
                    </td>
                    <td>
                      {activeResult.adaptive.metrics.ws1Utilization.toFixed(1)}% /{' '}
                      {activeResult.adaptive.metrics.ws2Utilization.toFixed(1)}%
                    </td>
                    <td>Load balance comparison</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="exp-bars-grid">
            <ComparisonBarChart
              title="Makespan (Lower is Better)"
              metricKey="makespan"
              fixedVal={activeResult.fixed.metrics.makespan}
              adaptiveVal={activeResult.adaptive.metrics.makespan}
              unit="s"
              lowerIsBetter
            />
            <ComparisonBarChart
              title="Throughput (Higher is Better)"
              metricKey="throughput"
              fixedVal={activeResult.fixed.metrics.throughput}
              adaptiveVal={activeResult.adaptive.metrics.throughput}
              unit="/m"
            />
            <ComparisonBarChart
              title="Average Waiting Time (Lower is Better)"
              metricKey="avgWaitTime"
              fixedVal={activeResult.fixed.metrics.avgWaitTime}
              adaptiveVal={activeResult.adaptive.metrics.avgWaitTime}
              unit="s"
              lowerIsBetter
            />
            <ComparisonBarChart
              title="Workstation Utilization (Higher is Better)"
              metricKey="avgUtilization"
              fixedVal={activeResult.fixed.metrics.avgUtilization}
              adaptiveVal={activeResult.adaptive.metrics.avgUtilization}
              unit="%"
            />
            <ComparisonBarChart
              title="Machine Idle Time (Lower is Better)"
              metricKey="machineIdleTime"
              fixedVal={activeResult.fixed.metrics.machineIdleTime}
              adaptiveVal={activeResult.adaptive.metrics.machineIdleTime}
              unit="s"
              lowerIsBetter
            />
            <ComparisonBarChart
              title="Schedule Adherence (Higher is Better)"
              metricKey="scheduleAdherence"
              fixedVal={activeResult.fixed.metrics.scheduleAdherence}
              adaptiveVal={activeResult.adaptive.metrics.scheduleAdherence}
              unit="%"
            />
          </div>
        </>
      ) : (
        <div className="card-surface empty-state-box">
          <FlaskConical size={24} />
          <span>Click "Run Comparison" or "Run All 3 Scenarios" to execute deterministic experiments.</span>
        </div>
      )}
    </div>
  );
}
