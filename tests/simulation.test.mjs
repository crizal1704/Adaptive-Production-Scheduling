import assert from 'node:assert/strict';
import {
  DEFAULT_COMPATIBILITY,
  DEFAULT_PRODUCT_CONFIG,
  EXPERIMENTAL_SCENARIOS,
} from '../src/simulation/constants.js';
import {
  SimulationEngine,
  runComparativeExperiment,
} from '../src/simulation/SimulationEngine.js';

function testSimultaneousFeederMergeAndLifecycle() {
  const eng = new SimulationEngine({ schedulingMode: 'ADAPTIVE', autoFeed: false });
  eng.start();
  // Inject all 3 feeders on the exact same timestamp to stress simultaneous merge interlock
  eng.addProduct('A');
  eng.addProduct('B');
  eng.addProduct('C');
  assert.equal(eng.metrics.totalIntroduced, 3);

  let sawA = false;
  let sawB = false;
  let sawC = false;
  let sawFinish = false;
  let sawDiv1 = false;
  let sawDiv2 = false;

  for (let i = 0; i < 1600; i++) {
    eng.fixedTick(0.02);
    if (eng.plc.inputs['I0.3']) sawA = true;
    if (eng.plc.inputs['I0.4']) sawB = true;
    if (eng.plc.inputs['I0.5']) sawC = true;
    if (eng.plc.inputs['I1.4']) sawFinish = true;
    if (eng.plc.outputs['Q0.3']) sawDiv1 = true;
    if (eng.plc.outputs['Q0.4']) sawDiv2 = true;

    // Verify at most ONE product is in MERGING_IN at any instant (no simultaneous merge collision)
    const merging = eng.products.filter((p) => p.stage === 'MERGING_IN');
    assert.ok(merging.length <= 1, `Simultaneous merge collision detected: ${merging.length}`);
  }

  assert.ok(sawA && sawB && sawC && sawFinish, 'All product ID and finish sensors must trigger');
  assert.ok(sawDiv1 && sawDiv2, 'Diverter must route to both WS1 and WS2');
  assert.equal(eng.metrics.totalCompleted, 3);
  assert.equal(eng.metrics.completedByType.A, 1);
  assert.equal(eng.metrics.completedByType.B, 1);
  assert.equal(eng.metrics.completedByType.C, 1);
  assert.equal(eng.plc.counters.C1, 3);
  assert.equal(eng.plc.counters.C2, 3);
}

function testPriorityAndFcfsTieBreaking() {
  const eng = new SimulationEngine({ schedulingMode: 'ADAPTIVE', autoFeed: false });
  eng.start();
  eng.triggerBreakdown('WS1');
  eng.triggerBreakdown('WS2');

  // Feed Low C, Med B, High A1, High A2 while workstations are down so all accumulate in buffer
  eng.addProduct('C');
  for (let i = 0; i < 80; i++) eng.fixedTick(0.02);
  eng.addProduct('B');
  for (let i = 0; i < 80; i++) eng.fixedTick(0.02);
  eng.addProduct('A');
  for (let i = 0; i < 80; i++) eng.fixedTick(0.02);
  eng.addProduct('A');
  for (let i = 0; i < 400; i++) eng.fixedTick(0.02);

  assert.equal(eng.getBufferOccupancy(), 4);

  // Restore only WS2 so dispatches occur strictly one at a time in scheduling order
  eng.restoreWorkstation('WS2');
  for (let i = 0; i < 3000; i++) eng.fixedTick(0.02);

  assert.equal(eng.finishedArchive.length, 4);
  const dispatchOrder = eng.finishedArchive
    .slice()
    .sort((a, b) => a.dispatchTime - b.dispatchTime)
    .map((x) => x.id);

  // First A (A-003) -> Second A (A-004) -> B (B-002) -> C (C-001)
  assert.deepEqual(dispatchOrder, ['A-003', 'A-004', 'B-002', 'C-001']);
}

function testCompatibilityAndFixedVsAdaptive() {
  const compat = {
    WS1: { A: false, B: true, C: true },
    WS2: { A: true, B: true, C: true },
  };
  const eng = new SimulationEngine({
    schedulingMode: 'ADAPTIVE',
    compatibility: compat,
    autoFeed: false,
  });
  eng.start();
  assert.ok(eng.addProduct('A'));
  for (let i = 0; i < 30; i++) eng.fixedTick(0.02);
  assert.ok(eng.addProduct('A'));
  for (let i = 0; i < 2000; i++) eng.fixedTick(0.02);

  assert.equal(eng.finishedArchive.length, 2);
  assert.ok(eng.finishedArchive.every((j) => j.assignedWs === 'WS2'), 'A must only route to compatible WS2');

  // Verify Fixed vs Adaptive diverge as intended when WS1 fails
  const fixedEng = new SimulationEngine({ schedulingMode: 'FIXED', autoFeed: false });
  fixedEng.start();
  fixedEng.triggerBreakdown('WS1');
  fixedEng.addProduct('A'); // Fixed assigns A -> WS1, so it must wait!
  for (let i = 0; i < 800; i++) fixedEng.fixedTick(0.02);
  assert.equal(fixedEng.metrics.totalCompleted, 0, 'Fixed mode must wait when assigned WS1 is down');
  assert.equal(fixedEng.getBufferOccupancy(), 1);
  fixedEng.restoreWorkstation('WS1');
  for (let i = 0; i < 1200; i++) fixedEng.fixedTick(0.02);
  assert.equal(fixedEng.metrics.totalCompleted, 1);
}

function testBufferFullAndUnloadingBreakdownRecovery() {
  const eng = new SimulationEngine({ schedulingMode: 'ADAPTIVE', autoFeed: false });
  eng.start();
  eng.triggerBreakdown('WS1');
  eng.triggerBreakdown('WS2');

  for (let i = 0; i < 7; i++) {
    eng.addProduct(i % 3 === 0 ? 'A' : i % 3 === 1 ? 'B' : 'C');
    for (let t = 0; t < 45; t++) eng.fixedTick(0.02);
  }
  for (let t = 0; t < 500; t++) eng.fixedTick(0.02);

  assert.equal(eng.getBufferOccupancy(), 6);
  assert.equal(eng.plc.inputs['I0.6'], true, 'Buffer full sensor I0.6 must be TRUE');
  assert.equal(eng.plc.outputs['Q0.0'], false, 'Feeder motors Q0.0 must stop when buffer full');

  eng.restoreWorkstation('WS1');
  eng.restoreWorkstation('WS2');
  for (let t = 0; t < 3000; t++) eng.fixedTick(0.02);
  assert.equal(eng.metrics.totalCompleted, eng.metrics.totalIntroduced);

  // Test breakdown during UNLOADING phase restores cleanly to UNLOADING (not IDLE)
  const uEng = new SimulationEngine({ schedulingMode: 'ADAPTIVE', autoFeed: false });
  uEng.start();
  uEng.addProduct('A');
  let sawUnloadingFail = false;
  for (let t = 0; t < 1500; t++) {
    uEng.fixedTick(0.02);
    if (uEng.workstations.WS1.status === 'UNLOADING' && !sawUnloadingFail) {
      sawUnloadingFail = true;
      uEng.triggerBreakdown('WS1');
      assert.equal(uEng.workstations.WS1.prevStatusBeforeFail, 'UNLOADING');
      uEng.restoreWorkstation('WS1');
      assert.equal(uEng.workstations.WS1.status, 'UNLOADING');
    }
  }
  assert.ok(sawUnloadingFail, 'Should test breakdown during UNLOADING');
  assert.equal(uEng.metrics.totalCompleted, 1);
}

function testPlcControlsSpeedAndAutoFeedZero() {
  const eng = new SimulationEngine({ autoFeed: true, speedMultiplier: 5 });
  eng.updateProductConfig('A', { targetQuantity: 0 });
  eng.updateProductConfig('B', { targetQuantity: 0 });
  eng.updateProductConfig('C', { targetQuantity: 1 });
  eng.start();
  for (let t = 0; t < 150; t++) eng.step(0.05); // 150 * 0.05 * 5 = 37.5s
  assert.equal(eng.metrics.introducedByType.A, 0, 'Target qty 0 must feed 0 units');
  assert.equal(eng.metrics.introducedByType.B, 0, 'Target qty 0 must feed 0 units');
  assert.equal(eng.metrics.introducedByType.C, 1, 'Target qty 1 must feed exactly 1 unit');
  assert.equal(eng.metrics.totalCompleted, 1);

  eng.pause();
  assert.equal(eng.state, 'PAUSED');
  assert.equal(eng.plc.outputs['Q1.1'], true);
  eng.resume();
  assert.equal(eng.state, 'RUNNING');
  assert.equal(eng.plc.outputs['Q1.0'], true);

  eng.toggleEmergencyStop();
  assert.equal(eng.state, 'ESTOP');
  assert.equal(eng.plc.inputs['I0.2'], true);
  assert.equal(eng.plc.outputs['Q1.2'], true);
  assert.equal(eng.plc.outputs['Q1.3'], true);
  assert.equal(eng.start(), false, 'Must not start while E-Stop active');
  eng.toggleEmergencyStop();
  assert.equal(eng.resume(), true);

  eng.stop();
  assert.equal(eng.state, 'STOPPED');
  eng.reset();
  assert.equal(eng.state, 'IDLE');
  assert.equal(eng.metrics.totalIntroduced, 0);
}

function testExperimentalScenariosConsistency() {
  for (const sc of EXPERIMENTAL_SCENARIOS) {
    const res = runComparativeExperiment({
      scenario: sc,
      productConfig: DEFAULT_PRODUCT_CONFIG,
      compatibility: DEFAULT_COMPATIBILITY,
    });
    assert.equal(res.fixed.metrics.totalCompleted, sc.arrivals.length);
    assert.equal(res.adaptive.metrics.totalCompleted, sc.arrivals.length);
    assert.ok(res.fixed.metrics.makespan > 0 && res.adaptive.metrics.makespan > 0);
    assert.ok(res.fixed.metrics.throughput > 0 && res.adaptive.metrics.throughput > 0);
    assert.ok(res.adaptive.metrics.avgUtilization > 0 && res.adaptive.metrics.avgUtilization <= 100);
  }
}

testSimultaneousFeederMergeAndLifecycle();
testPriorityAndFcfsTieBreaking();
testCompatibilityAndFixedVsAdaptive();
testBufferFullAndUnloadingBreakdownRecovery();
testPlcControlsSpeedAndAutoFeedZero();
testExperimentalScenariosConsistency();
console.log('ALL_QA_SIMULATION_TESTS_PASSED');
