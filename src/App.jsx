import React, { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_COMPATIBILITY,
  DEFAULT_PRODUCT_CONFIG,
  EXPERIMENTAL_SCENARIOS,
} from './simulation/constants';
import { SimulationEngine, runComparativeExperiment } from './simulation/SimulationEngine';
import FactoryScene3D from './components/FactoryScene3D';
import ControlPanel from './components/ControlPanel';
import StatsSidebar from './components/StatsSidebar';
import LiveChartsBar from './components/LiveChartsBar';
import PLCMonitoringTab from './components/PLCMonitoringTab';
import SchedulingAlgorithmTab from './components/SchedulingAlgorithmTab';
import PerformanceAnalysisTab from './components/PerformanceAnalysisTab';
import ExperimentalResultsTab from './components/ExperimentalResultsTab';
import {
  Box,
  Cpu,
  GitBranch,
  BarChart3,
  FlaskConical,
  Factory,
} from 'lucide-react';

const TABS = [
  { id: 'sim3d', label: '3D Factory Simulation', icon: Box },
  { id: 'plc', label: 'PLC Monitoring', icon: Cpu },
  { id: 'algo', label: 'Scheduling Algorithm', icon: GitBranch },
  { id: 'perf', label: 'Performance Analysis', icon: BarChart3 },
  { id: 'exp', label: 'Experimental Results', icon: FlaskConical },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('sim3d');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [productConfig, setProductConfig] = useState(() =>
    JSON.parse(JSON.stringify(DEFAULT_PRODUCT_CONFIG))
  );
  const [compatibility, setCompatibility] = useState(() =>
    JSON.parse(JSON.stringify(DEFAULT_COMPATIBILITY))
  );
  const [schedulingMode, setSchedulingMode] = useState('ADAPTIVE');
  const [autoFeed, setAutoFeed] = useState(true);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [activeScenarioName, setActiveScenarioName] = useState(null);

  const engineRef = useRef(null);
  if (!engineRef.current) {
    engineRef.current = new SimulationEngine({
      productConfig: DEFAULT_PRODUCT_CONFIG,
      compatibility: DEFAULT_COMPATIBILITY,
      schedulingMode: 'ADAPTIVE',
      autoFeed: true,
      speedMultiplier: 1,
    });
  }

  const [uiTick, setUiTick] = useState(0);
  const [expResultsMap, setExpResultsMap] = useState({});

  // Sync React UI state from simulation engine at 10 Hz
  useEffect(() => {
    const id = setInterval(() => {
      setUiTick((t) => (t + 1) % 1000000);
    }, 100);
    return () => clearInterval(id);
  }, []);

  const engine = engineRef.current;
  const metrics = engine.getMetricsSnapshot();
  const queuedProducts = engine.getQueuedProducts();
  const wsSnapshot = {
    WS1: { ...engine.workstations.WS1 },
    WS2: { ...engine.workstations.WS2 },
  };

  const handleStart = () => {
    engine.start();
    setUiTick((t) => t + 1);
  };

  const handlePause = () => {
    engine.pause();
    setUiTick((t) => t + 1);
  };

  const handleResume = () => {
    engine.resume();
    setUiTick((t) => t + 1);
  };

  const handleStop = () => {
    engine.stop();
    setUiTick((t) => t + 1);
  };

  const handleReset = () => {
    setActiveScenarioName(null);
    engine.scheduledArrivals = null;
    engine.scheduledBreakdowns = null;
    engine.reset();
    setUiTick((t) => t + 1);
  };

  const handleEmergencyStop = () => {
    engine.toggleEmergencyStop();
    setUiTick((t) => t + 1);
  };

  const handleAddProduct = (type) => {
    engine.addProduct(type);
    if (engine.state === 'IDLE') {
      engine.start();
    }
    setUiTick((t) => t + 1);
  };

  const handleToggleAutoFeed = (enabled) => {
    setAutoFeed(enabled);
    engine.setAutoFeed(enabled);
    setUiTick((t) => t + 1);
  };

  const handleBreakdown = (wsId) => {
    engine.triggerBreakdown(wsId);
    setUiTick((t) => t + 1);
  };

  const handleRestore = (wsId) => {
    engine.restoreWorkstation(wsId);
    setUiTick((t) => t + 1);
  };

  const handleSetSchedulingMode = (mode) => {
    setSchedulingMode(mode);
    engine.setSchedulingMode(mode);
    setUiTick((t) => t + 1);
  };

  const handleSetSpeed = (spd) => {
    setSpeedMultiplier(spd);
    engine.speedMultiplier = spd;
    setUiTick((t) => t + 1);
  };

  const handleUpdateProductConfig = (type, patch) => {
    setProductConfig((prev) => {
      const next = {
        ...prev,
        [type]: {
          ...prev[type],
          ...patch,
          priorityLabel:
            patch.priority !== undefined
              ? patch.priority >= 3
                ? 'High'
                : patch.priority === 2
                ? 'Medium'
                : 'Low'
              : prev[type].priorityLabel,
        },
      };
      engine.updateProductConfig(type, patch);
      return next;
    });
  };

  const handleSetCompatibility = (wsId, type, allowed) => {
    setCompatibility((prev) => ({
      ...prev,
      [wsId]: {
        ...prev[wsId],
        [type]: allowed,
      },
    }));
    engine.setCompatibility(wsId, type, allowed);
    setUiTick((t) => t + 1);
  };

  const handleRunComparativeExperiment = () => {
    const nextResults = {};
    EXPERIMENTAL_SCENARIOS.forEach((sc) => {
      nextResults[sc.id] = runComparativeExperiment({
        scenario: sc,
        productConfig,
        compatibility,
      });
    });
    setExpResultsMap(nextResults);
    setActiveTab('exp');
  };

  const handleLoadScenarioIn3D = (scenario, mode) => {
    setSchedulingMode(mode);
    setAutoFeed(false);
    setActiveScenarioName(`${scenario.shortName} (${mode})`);
    engine.schedulingMode = mode;
    engine.autoFeed = false;
    engine.scheduledArrivals = JSON.parse(JSON.stringify(scenario.arrivals));
    engine.scheduledBreakdowns = JSON.parse(JSON.stringify(scenario.breakdowns || []));
    engine.reset();
    engine.logEvent('SCENARIO', `Loaded ${scenario.name} in ${mode} mode.`);
    engine.start();
    setActiveTab('sim3d');
    setUiTick((t) => t + 1);
  };

  return (
    <div className={`app-shell ${isFullscreen ? 'fullscreen-mode' : ''}`}>
      {/* Header Navigation Bar */}
      <header className="top-navbar">
        <div className="brand-block">
          <div className="brand-icon">
            <Factory size={20} />
          </div>
          <div>
            <h1>Adaptive Production Scheduling Digital Twin</h1>
            <p className="brand-sub">
              ME Open-Ended Experiment 5 · Multi-Product CNC Cell ·{' '}
              {activeScenarioName ? (
                <span className="text-sky">Scenario: {activeScenarioName}</span>
              ) : (
                <span>Interactive Mode</span>
              )}
            </p>
          </div>
        </div>

        <nav className="nav-tabs" aria-label="Dashboard Sections">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                className={`nav-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Mini Tower Lamp Status in Header */}
        <div className="header-tower">
          <div className="tower-pill" title="PLC Tower Indicator Lamps">
            <span className={`tl-dot tl-g ${engine.plc.outputs['Q1.0'] ? 'on' : ''}`} />
            <span className={`tl-dot tl-y ${engine.plc.outputs['Q1.1'] ? 'on' : ''}`} />
            <span className={`tl-dot tl-r ${engine.plc.outputs['Q1.2'] ? 'on' : ''}`} />
          </div>
          <div className="sim-clock">t = {metrics.simTime.toFixed(1)}s</div>
        </div>
      </header>

      {/* Main Content Area */}
      {/* Keep FactoryScene3D mounted or visible on sim3d tab */}
      <main className="main-workspace" style={{ display: activeTab === 'sim3d' ? 'grid' : 'none' }}>
        {!isFullscreen && (
          <ControlPanel
            simState={engine.state}
            eStop={engine.eStop}
            schedulingMode={schedulingMode}
            autoFeed={autoFeed}
            speedMultiplier={speedMultiplier}
            wsSnapshot={wsSnapshot}
            productConfig={productConfig}
            compatibility={compatibility}
            onStart={handleStart}
            onPause={handlePause}
            onResume={handleResume}
            onStop={handleStop}
            onReset={handleReset}
            onEmergencyStop={handleEmergencyStop}
            onAddProduct={handleAddProduct}
            onToggleAutoFeed={handleToggleAutoFeed}
            onBreakdown={handleBreakdown}
            onRestore={handleRestore}
            onSetSchedulingMode={handleSetSchedulingMode}
            onSetSpeed={handleSetSpeed}
            onRunComparativeExperiment={handleRunComparativeExperiment}
            onUpdateProductConfig={handleUpdateProductConfig}
            onSetCompatibility={handleSetCompatibility}
          />
        )}

        <div className="center-stage">
          <FactoryScene3D
            engineRef={engineRef}
            uiTick={uiTick}
            wsSnapshot={wsSnapshot}
            simState={engine.state}
            schedulingMode={schedulingMode}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((f) => !f)}
          />
          {!isFullscreen && <LiveChartsBar history={engine.history} metrics={metrics} />}
        </div>

        {!isFullscreen && (
          <StatsSidebar
            metrics={metrics}
            bufferSlots={engine.bufferSlots}
            queuedProducts={queuedProducts}
            eventLog={engine.eventLog}
            allProducts={engine.products}
          />
        )}
      </main>

      {activeTab === 'plc' && (
        <PLCMonitoringTab
          plc={engine.plc}
          simState={engine.state}
          eStop={engine.eStop}
          wsSnapshot={wsSnapshot}
        />
      )}

      {activeTab === 'algo' && (
        <SchedulingAlgorithmTab
          schedulingMode={schedulingMode}
          onSetSchedulingMode={handleSetSchedulingMode}
          queuedProducts={queuedProducts}
          bufferSlots={engine.bufferSlots}
          allProducts={engine.products}
          wsSnapshot={wsSnapshot}
          productConfig={productConfig}
          compatibility={compatibility}
          onUpdateProductConfig={handleUpdateProductConfig}
          onSetCompatibility={handleSetCompatibility}
        />
      )}

      {activeTab === 'perf' && (
        <PerformanceAnalysisTab
          metrics={metrics}
          history={engine.history}
          finishedArchive={engine.finishedArchive}
        />
      )}

      {activeTab === 'exp' && (
        <ExperimentalResultsTab
          productConfig={productConfig}
          compatibility={compatibility}
          resultsMap={expResultsMap}
          onStoreResult={(id, res) =>
            setExpResultsMap((prev) => ({ ...prev, [id]: res }))
          }
          onLoadScenarioIn3D={handleLoadScenarioIn3D}
        />
      )}
    </div>
  );
}
