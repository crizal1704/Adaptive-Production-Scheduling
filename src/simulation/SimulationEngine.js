import {
  BUFFER_CAPACITY,
  BUFFER_SLOT_Z,
  CONVEYOR_SPEED,
  DEFAULT_COMPATIBILITY,
  DEFAULT_PRODUCT_CONFIG,
  DIVERTER_ANGULAR_SPEED,
  FIXED_WS_ALLOCATION,
  LAYOUT,
  MIN_PRODUCT_SPACING,
  PRODUCT_TYPES,
  SHUTTLE_X_SPEED,
  SHUTTLE_Z_SPEED,
} from './constants.js';

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export class SimulationEngine {
  constructor(options = {}) {
    this.productConfig = deepClone(options.productConfig || DEFAULT_PRODUCT_CONFIG);
    this.compatibility = deepClone(options.compatibility || DEFAULT_COMPATIBILITY);
    this.schedulingMode = options.schedulingMode || 'ADAPTIVE'; // 'ADAPTIVE' | 'FIXED'
    this.autoFeed = options.autoFeed !== undefined ? options.autoFeed : false;
    this.speedMultiplier = options.speedMultiplier || 1;

    // Optional deterministic scenario schedule
    this.scheduledArrivals = options.scheduledArrivals ? deepClone(options.scheduledArrivals) : null;
    this.scheduledBreakdowns = options.scheduledBreakdowns ? deepClone(options.scheduledBreakdowns) : null;

    this.reset();
  }

  reset() {
    this.simTime = 0;
    this.state = 'IDLE'; // 'IDLE' | 'RUNNING' | 'PAUSED' | 'STOPPED' | 'ESTOP'
    this.eStop = false;

    this.nextSeq = 1;
    this.products = []; // all active + recently finished visual products
    this.finishedArchive = []; // lightweight summary of all completed products

    // Track auto-feed next spawn timers per product type
    this.autoFeedTimers = { A: 0.2, B: 1.4, C: 2.8 };
    this.autoFeedCounts = { A: 0, B: 0, C: 0 };

    // Scenario cursor tracking
    this.arrivalCursor = 0;
    this.breakdownTriggered = new Set();
    this.breakdownRestored = new Set();

    // Belt animation offsets
    this.beltOffsetMain = 0;
    this.beltOffsetFeeder = 0;
    this.beltOffsetMerge = 0;

    // Buffer slots: null or product.id (also tracks 'RESERVED_IN' for incoming item)
    this.bufferSlots = new Array(BUFFER_CAPACITY).fill(null);
    this.bufferGates = new Array(BUFFER_CAPACITY).fill(0); // 0 closed, 1 open

    // Infeed & Outfeed shuttles
    this.infeedShuttle = {
      z: 0,
      targetZ: 0,
      state: 'IDLE', // 'IDLE' | 'TO_MAIN' | 'LOADING' | 'TO_SLOT' | 'PUSHING'
      productId: null,
      targetSlot: -1,
    };

    this.outfeedShuttle = {
      z: 0,
      targetZ: 0,
      state: 'IDLE', // 'IDLE' | 'TO_SLOT' | 'PULLING' | 'TO_DISPATCH' | 'RELEASING'
      productId: null,
      sourceSlot: -1,
    };

    // Motorized diverter
    this.diverter = {
      angle: 0, // degrees (+28 = WS1, -28 = WS2, 0 = neutral)
      targetAngle: 0,
      direction: 'NONE', // 'WS1' | 'WS2' | 'NONE'
    };

    // Workstations
    this.workstations = {
      WS1: {
        id: 'WS1',
        name: 'CNC Workstation 1',
        status: 'IDLE', // 'IDLE' | 'RESERVED' | 'PROCESSING' | 'FAILED'
        failed: false,
        prevStatusBeforeFail: 'IDLE',
        reservedForId: null,
        processingProductId: null,
        processingElapsed: 0,
        processingTotal: 0,
        doorOpen: 0, // 0 closed, 1 open
        spindleAngle: 0,
        spindleZ: 0,
        busyTime: 0,
        downTime: 0,
        completedCount: 0,
        completePulseTimer: 0,
      },
      WS2: {
        id: 'WS2',
        name: 'CNC Workstation 2',
        status: 'IDLE',
        failed: false,
        prevStatusBeforeFail: 'IDLE',
        reservedForId: null,
        processingProductId: null,
        processingElapsed: 0,
        processingTotal: 0,
        doorOpen: 0,
        spindleAngle: 0,
        spindleZ: 0,
        busyTime: 0,
        downTime: 0,
        completedCount: 0,
        completePulseTimer: 0,
      },
    };

    // Sensor pulse timers (for LED glow)
    this.sensorPulses = {
      PE_MAIN: 0,
      COL_A: 0,
      COL_B: 0,
      COL_C: 0,
      PE_FINISH: 0,
    };

    // Virtual PLC state
    this.plc = {
      inputs: {
        'I0.0': false,
        'I0.1': false,
        'I0.2': false,
        'I0.3': false,
        'I0.4': false,
        'I0.5': false,
        'I0.6': false,
        'I0.7': false,
        'I1.0': true,
        'I1.1': true,
        'I1.2': false,
        'I1.3': false,
        'I1.4': false,
      },
      outputs: {
        'Q0.0': false,
        'Q0.1': false,
        'Q0.2': false,
        'Q0.3': false,
        'Q0.4': false,
        'Q0.5': false,
        'Q0.6': false,
        'Q0.7': false,
        'Q1.0': false,
        'Q1.1': false,
        'Q1.2': false,
        'Q1.3': false,
      },
      timers: {
        T1: { pt: 0, et: 0, dn: false },
        T2: { pt: 0, et: 0, dn: false },
        T3: { pt: 0.3, et: 0, dn: false },
      },
      counters: {
        C1: 0,
        C2: 0,
        C3: 0,
      },
      startButtonPulse: 0,
      stopButtonPulse: 0,
    };

    // Metrics
    this.metrics = {
      totalIntroduced: 0,
      totalCompleted: 0,
      completedByType: { A: 0, B: 0, C: 0 },
      introducedByType: { A: 0, B: 0, C: 0 },
      totalWaitTime: 0,
      dispatchedCount: 0,
      onTimeCount: 0,
      adherentDispatches: 0,
      firstArrivalTime: null,
      lastCompletionTime: 0,
      maxQueueLength: 0,
    };

    // Event log & time-series history
    this.eventLog = [];
    this.history = [];
    this.nextHistorySample = 0;

    // Bin visual counts (max 12 rendered cubes per bin so scene stays crisp)
    this.binVisualSlots = { A: [], B: [], C: [] };

    this.mergeTurn = 0; // round-robin index for feeder merge
    this.outMergeTurn = 0;

    this.logEvent('SYSTEM', 'Digital twin initialized. Ready for production.');
  }

  logEvent(category, message) {
    this.eventLog.unshift({
      id: `${this.simTime.toFixed(2)}-${Math.random().toString(36).slice(2, 6)}`,
      time: Number(this.simTime.toFixed(2)),
      category,
      message,
    });
    if (this.eventLog.length > 100) {
      this.eventLog.length = 100;
    }
  }

  // --- Controls ---
  start() {
    if (this.eStop) {
      this.logEvent('FAULT', 'Cannot start: Emergency Stop is engaged. Reset E-Stop first.');
      return false;
    }
    if (this.state === 'IDLE' || this.state === 'STOPPED' || this.state === 'PAUSED') {
      this.state = 'RUNNING';
      this.plc.startButtonPulse = 0.5;
      this.updatePLCState(0);
      this.logEvent('PLC', `Simulation STARTED (${this.schedulingMode} scheduling).`);
      return true;
    }
    return false;
  }

  pause() {
    if (this.state === 'RUNNING') {
      this.state = 'PAUSED';
      this.updatePLCState(0);
      this.logEvent('PLC', 'Simulation PAUSED by operator.');
    }
  }

  resume() {
    if (this.eStop) {
      this.logEvent('FAULT', 'Cannot resume while Emergency Stop is active.');
      return false;
    }
    if (this.state === 'PAUSED') {
      this.state = 'RUNNING';
      this.plc.startButtonPulse = 0.4;
      this.updatePLCState(0);
      this.logEvent('PLC', 'Simulation RESUMED.');
      return true;
    }
    return false;
  }

  stop() {
    this.state = 'STOPPED';
    this.plc.stopButtonPulse = 0.5;
    this.updatePLCState(0);
    this.logEvent('PLC', 'Simulation STOPPED by operator.');
  }

  toggleEmergencyStop() {
    if (!this.eStop) {
      this.eStop = true;
      this.state = 'ESTOP';
      this.updatePLCState(0);
      this.logEvent('ESTOP', 'EMERGENCY STOP ACTIVATED! All drives halted.');
    } else {
      this.eStop = false;
      this.state = 'PAUSED';
      this.updatePLCState(0);
      this.logEvent('ESTOP', 'Emergency Stop cleared. Press Resume or Start to continue.');
    }
  }

  setSchedulingMode(mode) {
    if (mode !== 'ADAPTIVE' && mode !== 'FIXED') return;
    if (this.schedulingMode !== mode) {
      this.schedulingMode = mode;
      this.logEvent('SCHED', `Scheduling strategy switched to ${mode} mode.`);
    }
  }

  setAutoFeed(enabled) {
    this.autoFeed = enabled;
    this.logEvent('FEED', `Automatic product feeding ${enabled ? 'ENABLED' : 'DISABLED'}.`);
  }

  updateProductConfig(type, patch) {
    this.productConfig[type] = { ...this.productConfig[type], ...patch };
    // Update priorityLabel if numeric priority changed
    if (patch.priority !== undefined) {
      this.productConfig[type].priorityLabel =
        patch.priority >= 3 ? 'High' : patch.priority === 2 ? 'Medium' : 'Low';
    }
  }

  setCompatibility(wsId, type, allowed) {
    // Ensure at least one station or user choice is saved
    this.compatibility[wsId][type] = allowed;
    this.logEvent(
      'CONFIG',
      `${wsId} compatibility for Product ${type} set to ${allowed ? 'ENABLED' : 'DISABLED'}.`
    );
  }

  triggerBreakdown(wsId) {
    const ws = this.workstations[wsId];
    if (!ws || ws.failed) return;
    ws.prevStatusBeforeFail = ws.status;
    ws.failed = true;
    ws.status = 'FAILED';
    this.updatePLCState(0);
    this.logEvent(
      'FAULT',
      `${wsId} BREAKDOWN! Station halted. ${
        this.schedulingMode === 'ADAPTIVE'
          ? 'Adaptive scheduler rerouting waiting jobs.'
          : 'Fixed mode waiting for repair.'
      }`
    );
  }

  restoreWorkstation(wsId) {
    const ws = this.workstations[wsId];
    if (!ws || !ws.failed) return;
    ws.failed = false;
    if (ws.processingProductId && ws.prevStatusBeforeFail === 'PROCESSING') {
      ws.status = 'PROCESSING';
      this.updatePLCState(0);
      this.logEvent('REPAIR', `${wsId} RESTORED! Resuming paused machining task.`);
    } else if (ws.processingProductId && ws.prevStatusBeforeFail === 'UNLOADING') {
      ws.status = 'UNLOADING';
      this.updatePLCState(0);
      this.logEvent('REPAIR', `${wsId} RESTORED! Resuming finished part unload.`);
    } else if (ws.reservedForId) {
      ws.status = 'RESERVED';
      this.updatePLCState(0);
      this.logEvent('REPAIR', `${wsId} RESTORED! Resuming reserved job entry.`);
    } else {
      ws.status = 'IDLE';
      this.updatePLCState(0);
      this.logEvent('REPAIR', `${wsId} RESTORED! Station ready for dispatch.`);
    }
  }

  addProduct(type, customSpawn = false) {
    if (!PRODUCT_TYPES.includes(type)) return null;
    if (this.eStop) {
      if (!customSpawn) this.logEvent('FAULT', 'Cannot add product while Emergency Stop is active.');
      return null;
    }

    // Check spacing at feeder start to prevent overlapping spawn
    const feederZ = LAYOUT.FEEDER_Z[type];
    const blocked = this.products.some(
      (p) =>
        p.stage === 'ON_FEEDER' &&
        p.type === type &&
        p.x < LAYOUT.FEEDER_START_X + MIN_PRODUCT_SPACING
    );
    if (blocked) {
      return null;
    }

    const cfg = this.productConfig[type];
    const seq = this.nextSeq++;
    const id = `${type}-${String(seq).padStart(3, '0')}`;
    const product = {
      id,
      seq,
      type,
      color: cfg.color,
      priority: cfg.priority,
      processingTime: cfg.processingTime,
      dueDateAllowance: cfg.dueDateAllowance,
      spawnTime: this.simTime,
      arrivalTime: this.simTime, // updated precisely at ID sensor
      dueDate: this.simTime + cfg.dueDateAllowance,
      bufferEnterTime: null,
      dispatchTime: null,
      machiningStartTime: null,
      completionTime: null,
      x: LAYOUT.FEEDER_START_X,
      y: 0,
      z: feederZ,
      stage: 'ON_FEEDER',
      // Stages:
      // ON_FEEDER -> MERGING_IN -> ON_MAIN -> WAIT_BUFFER_ENTRY -> INFEED_SHUTTLE
      // -> IN_BUFFER -> OUTFEED_SHUTTLE -> ON_DISPATCH -> ON_BRANCH_IN
      // -> IN_WS -> ON_BRANCH_OUT -> ON_MERGE -> TO_BIN -> FINISHED
      bufferSlot: -1,
      assignedWs: null,
      identified: false,
      countedFinished: false,
      binSlotIndex: -1,
      binDropped: false,
    };

    this.products.push(product);
    this.metrics.totalIntroduced += 1;
    this.metrics.introducedByType[type] += 1;
    this.plc.counters.C1 = this.metrics.totalIntroduced;
    if (this.metrics.firstArrivalTime === null) {
      this.metrics.firstArrivalTime = this.simTime;
    }

    this.logEvent('ARRIVAL', `${id} (Priority ${cfg.priorityLabel}) entered Feeder ${type}.`);
    return product;
  }

  // --- Queries & Metrics ---
  getBufferOccupancy() {
    let count = 0;
    for (let i = 0; i < BUFFER_CAPACITY; i++) {
      if (this.bufferSlots[i] !== null) count++;
    }
    return count;
  }

  isBufferFull() {
    // Full if all 6 slots occupied or reserved for incoming product
    return this.getBufferOccupancy() >= BUFFER_CAPACITY;
  }

  getFreeBufferSlot() {
    for (let i = 0; i < BUFFER_CAPACITY; i++) {
      if (this.bufferSlots[i] === null) return i;
    }
    return -1;
  }

  getProductById(id) {
    return this.products.find((p) => p.id === id) || null;
  }

  getQueuedProducts() {
    return this.products
      .filter((p) => p.stage === 'IN_BUFFER')
      .map((p) => {
        const remainingDue = p.dueDate - this.simTime;
        const slack = remainingDue - p.processingTime;
        let urgency = 'ON_TRACK';
        if (remainingDue < 0) urgency = 'OVERDUE';
        else if (slack <= 4) urgency = 'CRITICAL';
        else if (slack <= 10) urgency = 'AT_RISK';
        return { ...p, remainingDue, slack, urgency };
      });
  }

  getMetricsSnapshot() {
    const t = Math.max(this.simTime, 0.001);
    const completed = this.metrics.totalCompleted;
    const makespan =
      completed > 0 &&
      completed === this.metrics.totalIntroduced &&
      this.products.every((p) => p.countedFinished)
        ? this.metrics.lastCompletionTime
        : this.simTime;
    const effectiveTime = Math.max(makespan, 0.001);
    const throughput = completed > 0 ? (completed / effectiveTime) * 60 : 0; // parts/min
    const avgWaitTime =
      this.metrics.dispatchedCount > 0
        ? this.metrics.totalWaitTime / this.metrics.dispatchedCount
        : 0;
    const ws1Util = (this.workstations.WS1.busyTime / t) * 100;
    const ws2Util = (this.workstations.WS2.busyTime / t) * 100;
    const totalIdleTime =
      Math.max(0, this.simTime - this.workstations.WS1.busyTime) +
      Math.max(0, this.simTime - this.workstations.WS2.busyTime);
    const onTimePct = completed > 0 ? (this.metrics.onTimeCount / completed) * 100 : 100;
    const scheduleAdherence =
      this.metrics.dispatchedCount > 0
        ? (this.metrics.adherentDispatches / this.metrics.dispatchedCount) * 100
        : 100;
    const bufferOcc = this.getBufferOccupancy();
    const queueCount = this.products.filter((p) => p.stage === 'IN_BUFFER').length;

    return {
      simTime: this.simTime,
      makespan,
      totalIntroduced: this.metrics.totalIntroduced,
      totalCompleted: completed,
      completedA: this.metrics.completedByType.A,
      completedB: this.metrics.completedByType.B,
      completedC: this.metrics.completedByType.C,
      waitingInQueue: queueCount,
      bufferOccupancy: bufferOcc,
      bufferCapacity: BUFFER_CAPACITY,
      ws1Utilization: Math.min(100, ws1Util),
      ws2Utilization: Math.min(100, ws2Util),
      avgUtilization: Math.min(100, (ws1Util + ws2Util) / 2),
      avgWaitTime,
      throughput,
      machineIdleTime: totalIdleTime,
      scheduleAdherence,
      onTimePercentage: onTimePct,
    };
  }

  // --- Core Simulation Step ---
  step(realDt) {
    // Decay visual pulses even when paused? No, only when running (except E-stop flash handled in 3D)
    if (this.state !== 'RUNNING' || this.eStop) {
      this.updatePLCState(0);
      return;
    }

    const totalSimDt = Math.min(realDt, 0.1) * this.speedMultiplier;
    const fixedStep = 0.02;
    let remaining = totalSimDt;
    while (remaining > 1e-6) {
      const dt = Math.min(fixedStep, remaining);
      this.fixedTick(dt);
      remaining -= dt;
    }
  }

  fixedTick(dt) {
    this.simTime += dt;

    // 1. Handle scheduled scenario arrivals & breakdowns
    this.processScheduledEvents();

    // 2. Handle automatic product feeding (if enabled & not scenario-locked)
    if (this.autoFeed && !this.scheduledArrivals) {
      this.processAutoFeed(dt);
    }

    // 3. Decay sensor pulses & button pulses
    for (const k of Object.keys(this.sensorPulses)) {
      if (this.sensorPulses[k] > 0) this.sensorPulses[k] = Math.max(0, this.sensorPulses[k] - dt);
    }
    if (this.plc.startButtonPulse > 0) this.plc.startButtonPulse = Math.max(0, this.plc.startButtonPulse - dt);
    if (this.plc.stopButtonPulse > 0) this.plc.stopButtonPulse = Math.max(0, this.plc.stopButtonPulse - dt);
    for (const wsId of ['WS1', 'WS2']) {
      if (this.workstations[wsId].completePulseTimer > 0) {
        this.workstations[wsId].completePulseTimer = Math.max(0, this.workstations[wsId].completePulseTimer - dt);
      }
    }

    // 4. Advance belt visuals based on PLC motor outputs
    const bufferFull = this.isBufferFull();
    if (!bufferFull) {
      this.beltOffsetFeeder = (this.beltOffsetFeeder + CONVEYOR_SPEED * dt) % 1;
    }
    this.beltOffsetMain = (this.beltOffsetMain + CONVEYOR_SPEED * dt) % 1;
    this.beltOffsetMerge = (this.beltOffsetMerge + CONVEYOR_SPEED * dt) % 1;

    // 5. Update workstations (timers, spindle, doors)
    this.updateWorkstations(dt);

    // 6. Run Scheduling Decision (if outfeed shuttle is free & buffer has items)
    this.runScheduler();

    // 7. Update Shuttles & Gates
    this.updateInfeedShuttle(dt);
    this.updateOutfeedShuttle(dt);
    this.updateBufferGates(dt);

    // 8. Update Diverter mechanics
    this.updateDiverter(dt);

    // 9. Advance all moving products with collision & interlock checks
    this.updateProducts(dt, bufferFull);

    // 10. Update PLC I/O, Timers, Counters
    this.updatePLCState(dt);

    // 11. Sample time-series history every 1.0s
    if (this.simTime >= this.nextHistorySample) {
      const m = this.getMetricsSnapshot();
      this.history.push({
        time: Number(this.simTime.toFixed(1)),
        throughput: Number(m.throughput.toFixed(2)),
        queueLength: m.waitingInQueue,
        bufferOccupancy: m.bufferOccupancy,
        ws1Util: Number(m.ws1Utilization.toFixed(1)),
        ws2Util: Number(m.ws2Utilization.toFixed(1)),
        completed: m.totalCompleted,
        completedA: m.completedA,
        completedB: m.completedB,
        completedC: m.completedC,
      });
      if (this.history.length > 240) this.history.shift();
      this.nextHistorySample += 1.0;
    }
  }

  processScheduledEvents() {
    if (this.scheduledArrivals) {
      while (
        this.arrivalCursor < this.scheduledArrivals.length &&
        this.simTime >= this.scheduledArrivals[this.arrivalCursor].time
      ) {
        const item = this.scheduledArrivals[this.arrivalCursor];
        const added = this.addProduct(item.type, true);
        if (added) {
          this.arrivalCursor++;
        } else {
          // If feeder start is momentarily crowded, wait a tiny fraction and retry
          break;
        }
      }
    }

    if (this.scheduledBreakdowns) {
      this.scheduledBreakdowns.forEach((bd, idx) => {
        if (this.simTime >= bd.startTime && !this.breakdownTriggered.has(idx)) {
          this.breakdownTriggered.add(idx);
          this.triggerBreakdown(bd.wsId);
        }
        if (bd.endTime !== undefined && this.simTime >= bd.endTime && !this.breakdownRestored.has(idx)) {
          this.breakdownRestored.add(idx);
          this.restoreWorkstation(bd.wsId);
        }
      });
    }
  }

  processAutoFeed(dt) {
    if (this.isBufferFull()) return;
    for (const type of PRODUCT_TYPES) {
      const cfg = this.productConfig[type];
      if (this.autoFeedCounts[type] >= cfg.targetQuantity) continue;
      this.autoFeedTimers[type] -= dt;
      if (this.autoFeedTimers[type] <= 0) {
        const added = this.addProduct(type, true);
        if (added) {
          this.autoFeedCounts[type] += 1;
          this.autoFeedTimers[type] = Math.max(1.5, cfg.arrivalInterval);
        } else {
          this.autoFeedTimers[type] = 0.4;
        }
      }
    }
  }

  updateWorkstations(dt) {
    for (const wsId of ['WS1', 'WS2']) {
      const ws = this.workstations[wsId];
      if (ws.failed) {
        ws.downTime += dt;
        // Door remains closed during breakdown
        ws.doorOpen = Math.max(0, ws.doorOpen - dt * 2.5);
        continue;
      }

      if (ws.status === 'PROCESSING') {
        ws.busyTime += dt;
        ws.processingElapsed += dt;
        ws.doorOpen = Math.max(0, ws.doorOpen - dt * 3.0);
        ws.spindleAngle = (ws.spindleAngle + dt * 18) % (Math.PI * 2);
        ws.spindleZ = Math.sin(ws.processingElapsed * 3.5) * 0.14;

        if (ws.processingElapsed >= ws.processingTotal) {
          const prod = this.getProductById(ws.processingProductId);
          ws.processingElapsed = ws.processingTotal;
          ws.completePulseTimer = 0.7;
          ws.completedCount += 1;
          ws.status = 'UNLOADING';
          ws.doorOpen = 0.1;
          if (prod) {
            prod.stage = 'WS_EXITING';
            this.logEvent('DONE', `${prod.id} machining complete at ${wsId} (${ws.processingTotal}s).`);
          }
        }
      } else if (ws.status === 'UNLOADING') {
        ws.busyTime += dt;
        ws.doorOpen = Math.min(1, ws.doorOpen + dt * 3.0);
        const prod = this.getProductById(ws.processingProductId);
        if (!prod || prod.x >= LAYOUT.WS_EXIT_X) {
          ws.processingProductId = null;
          ws.reservedForId = null;
          ws.processingElapsed = 0;
          ws.processingTotal = 0;
          ws.status = 'IDLE';
        }
      } else if (ws.status === 'RESERVED') {
        // Open door when product approaches entry
        const prod = this.getProductById(ws.reservedForId);
        if (prod && prod.x >= LAYOUT.BRANCH_END_X - 0.5) {
          ws.doorOpen = Math.min(1, ws.doorOpen + dt * 3.0);
        } else {
          ws.doorOpen = Math.max(0, ws.doorOpen - dt * 2.0);
        }
      } else {
        // IDLE
        ws.doorOpen = Math.max(0, ws.doorOpen - dt * 2.5);
      }
    }
  }

  isWsCompatible(wsId, type) {
    return Boolean(this.compatibility[wsId]?.[type]);
  }

  runScheduler() {
    if (this.outfeedShuttle.state !== 'IDLE') return;

    const queued = this.products.filter((p) => p.stage === 'IN_BUFFER');
    if (queued.length === 0) return;

    const ws1 = this.workstations.WS1;
    const ws2 = this.workstations.WS2;
    const ws1Avail = ws1.status === 'IDLE' && !ws1.failed;
    const ws2Avail = ws2.status === 'IDLE' && !ws2.failed;

    if (!ws1Avail && !ws2Avail) return;

    let selectedProduct = null;
    let selectedWsId = null;

    if (this.schedulingMode === 'ADAPTIVE') {
      // Adaptive: filter products that have at least one compatible available workstation
      const eligible = queued.filter((p) => {
        const can1 = ws1Avail && this.isWsCompatible('WS1', p.type);
        const can2 = ws2Avail && this.isWsCompatible('WS2', p.type);
        return can1 || can2;
      });

      if (eligible.length === 0) return;

      // Sort by highest priority, tie-break by FCFS (earliest arrivalTime, then seq)
      eligible.sort((a, b) => {
        if (b.priority !== a.priority) return b.priority - a.priority;
        if (a.arrivalTime !== b.arrivalTime) return a.arrivalTime - b.arrivalTime;
        return a.seq - b.seq;
      });

      selectedProduct = eligible[0];

      const can1 = ws1Avail && this.isWsCompatible('WS1', selectedProduct.type);
      const can2 = ws2Avail && this.isWsCompatible('WS2', selectedProduct.type);

      if (can1 && can2) {
        // Load-balance to workstation with lower cumulative busyTime
        selectedWsId = ws1.busyTime <= ws2.busyTime ? 'WS1' : 'WS2';
      } else {
        selectedWsId = can1 ? 'WS1' : 'WS2';
      }
    } else {
      // FIXED SCHEDULING:
      // Strict predetermined FIFO sequence + predefined fixed allocation (A->WS1, B->WS2, C->WS1)
      const fifo = [...queued].sort((a, b) => a.seq - b.seq);
      const head = fifo[0];
      let targetWs = FIXED_WS_ALLOCATION[head.type];

      // If user explicitly disabled compatibility for that static station, fallback to compatible station
      if (!this.isWsCompatible(targetWs, head.type)) {
        const other = targetWs === 'WS1' ? 'WS2' : 'WS1';
        if (this.isWsCompatible(other, head.type)) targetWs = other;
        else return;
      }

      const targetAvailable = targetWs === 'WS1' ? ws1Avail : ws2Avail;
      if (!targetAvailable) {
        // Fixed mode waits when assigned workstation is busy or failed!
        return;
      }
      selectedProduct = head;
      selectedWsId = targetWs;
    }

    if (!selectedProduct || !selectedWsId) return;

    // Step 10: Reserve workstation BEFORE releasing from buffer!
    const ws = this.workstations[selectedWsId];
    ws.status = 'RESERVED';
    ws.reservedForId = selectedProduct.id;

    selectedProduct.assignedWs = selectedWsId;
    selectedProduct.dispatchTime = this.simTime;
    const wait = Math.max(0, this.simTime - (selectedProduct.bufferEnterTime ?? selectedProduct.arrivalTime));
    this.metrics.totalWaitTime += wait;
    this.metrics.dispatchedCount += 1;

    // Adherent if no higher-priority eligible job was bypassed (always true in adaptive; in fixed may invert) & due-date feasible
    const higherPriorityWaiting = queued.some(
      (q) => q.id !== selectedProduct.id && q.priority > selectedProduct.priority
    );
    const slackAtDispatch = selectedProduct.dueDate - this.simTime - selectedProduct.processingTime;
    if (!higherPriorityWaiting && slackAtDispatch >= 0) {
      this.metrics.adherentDispatches += 1;
    }

    // Command outfeed shuttle to retrieve from selectedProduct.bufferSlot
    selectedProduct.stage = 'OUTFEED_WAIT_SHUTTLE';
    this.outfeedShuttle.state = 'TO_SLOT';
    this.outfeedShuttle.productId = selectedProduct.id;
    this.outfeedShuttle.sourceSlot = selectedProduct.bufferSlot;
    this.outfeedShuttle.targetZ = BUFFER_SLOT_Z[selectedProduct.bufferSlot];

    // Pre-orient diverter toward reserved workstation
    this.diverter.direction = selectedWsId;
    this.diverter.targetAngle = selectedWsId === 'WS1' ? 28 : -28;

    this.logEvent(
      'SCHED',
      `[${this.schedulingMode}] Dispatched ${selectedProduct.id} (P${selectedProduct.priority}) from Buffer B${
        selectedProduct.bufferSlot + 1
      } → ${selectedWsId} (wait ${wait.toFixed(1)}s).`
    );
  }

  updateInfeedShuttle(dt) {
    const sh = this.infeedShuttle;
    if (sh.state === 'IDLE') {
      // Check if shuttle should return to Z=0 or pick up a waiting product at main end
      const waitingProd = this.products.find((p) => p.stage === 'WAIT_BUFFER_ENTRY');
      if (waitingProd) {
        const freeSlot = this.getFreeBufferSlot();
        if (freeSlot !== -1) {
          this.bufferSlots[freeSlot] = waitingProd.id;
          sh.productId = waitingProd.id;
          sh.targetSlot = freeSlot;
          sh.targetZ = 0;
          sh.state = 'TO_MAIN';
        }
      } else if (Math.abs(sh.z) > 0.01) {
        sh.targetZ = 0;
        const dir = Math.sign(sh.targetZ - sh.z);
        sh.z += dir * Math.min(Math.abs(sh.targetZ - sh.z), SHUTTLE_Z_SPEED * dt);
      }
      return;
    }

    const prod = this.getProductById(sh.productId);
    if (!prod) {
      sh.state = 'IDLE';
      sh.productId = null;
      return;
    }

    if (sh.state === 'TO_MAIN') {
      const diff = 0 - sh.z;
      if (Math.abs(diff) <= SHUTTLE_Z_SPEED * dt) {
        sh.z = 0;
        sh.state = 'LOADING';
        prod.stage = 'INFEED_LOADING';
      } else {
        sh.z += Math.sign(diff) * SHUTTLE_Z_SPEED * dt;
      }
    } else if (sh.state === 'LOADING') {
      prod.x += SHUTTLE_X_SPEED * dt;
      if (prod.x >= LAYOUT.INFEED_SHUTTLE_X) {
        prod.x = LAYOUT.INFEED_SHUTTLE_X;
        prod.z = sh.z;
        sh.state = 'TO_SLOT';
        sh.targetZ = BUFFER_SLOT_Z[sh.targetSlot];
        prod.stage = 'INFEED_CARRY';
      }
    } else if (sh.state === 'TO_SLOT') {
      const diff = sh.targetZ - sh.z;
      if (Math.abs(diff) <= SHUTTLE_Z_SPEED * dt) {
        sh.z = sh.targetZ;
        prod.z = sh.z;
        sh.state = 'PUSHING';
        prod.stage = 'INFEED_PUSH';
      } else {
        sh.z += Math.sign(diff) * SHUTTLE_Z_SPEED * dt;
        prod.z = sh.z;
      }
    } else if (sh.state === 'PUSHING') {
      prod.x += SHUTTLE_X_SPEED * dt;
      if (prod.x >= LAYOUT.BUFFER_SLOT_X) {
        prod.x = LAYOUT.BUFFER_SLOT_X;
        prod.z = BUFFER_SLOT_Z[sh.targetSlot];
        prod.bufferSlot = sh.targetSlot;
        prod.bufferEnterTime = this.simTime;
        prod.stage = 'IN_BUFFER';
        const occ = this.getBufferOccupancy();
        if (occ > this.metrics.maxQueueLength) this.metrics.maxQueueLength = occ;
        this.logEvent('BUFFER', `${prod.id} stored in Buffer Position B${sh.targetSlot + 1} (${occ}/${BUFFER_CAPACITY}).`);
        sh.state = 'IDLE';
        sh.productId = null;
        sh.targetSlot = -1;
      }
    }
  }

  updateOutfeedShuttle(dt) {
    const sh = this.outfeedShuttle;
    if (sh.state === 'IDLE') return;

    const prod = this.getProductById(sh.productId);
    if (!prod) {
      sh.state = 'IDLE';
      sh.productId = null;
      return;
    }

    if (sh.state === 'TO_SLOT') {
      const diff = sh.targetZ - sh.z;
      if (Math.abs(diff) <= SHUTTLE_Z_SPEED * dt) {
        sh.z = sh.targetZ;
        sh.state = 'PULLING';
        prod.stage = 'OUTFEED_PULL';
      } else {
        sh.z += Math.sign(diff) * SHUTTLE_Z_SPEED * dt;
      }
    } else if (sh.state === 'PULLING') {
      prod.x += SHUTTLE_X_SPEED * dt;
      if (prod.x >= LAYOUT.OUTFEED_SHUTTLE_X) {
        prod.x = LAYOUT.OUTFEED_SHUTTLE_X;
        // Free buffer slot now that product physically left the slot
        if (sh.sourceSlot >= 0 && this.bufferSlots[sh.sourceSlot] === prod.id) {
          this.bufferSlots[sh.sourceSlot] = null;
        }
        prod.bufferSlot = -1;
        sh.state = 'TO_DISPATCH';
        sh.targetZ = 0;
        prod.stage = 'OUTFEED_CARRY';
      }
    } else if (sh.state === 'TO_DISPATCH') {
      const diff = 0 - sh.z;
      if (Math.abs(diff) <= SHUTTLE_Z_SPEED * dt) {
        sh.z = 0;
        prod.z = 0;
        sh.state = 'RELEASING';
        prod.stage = 'OUTFEED_RELEASE';
      } else {
        sh.z += Math.sign(diff) * SHUTTLE_Z_SPEED * dt;
        prod.z = sh.z;
      }
    } else if (sh.state === 'RELEASING') {
      // Ensure dispatch entry is clear
      const blocked = this.products.some(
        (other) =>
          other.id !== prod.id &&
          other.stage === 'ON_DISPATCH' &&
          other.x < LAYOUT.DISPATCH_START_X + MIN_PRODUCT_SPACING
      );
      if (!blocked) {
        prod.x += SHUTTLE_X_SPEED * dt;
        if (prod.x >= LAYOUT.DISPATCH_START_X) {
          prod.x = LAYOUT.DISPATCH_START_X;
          prod.stage = 'ON_DISPATCH';
          sh.state = 'IDLE';
          sh.productId = null;
          sh.sourceSlot = -1;
        }
      }
    }
  }

  updateBufferGates(dt) {
    for (let i = 0; i < BUFFER_CAPACITY; i++) {
      const opening =
        this.outfeedShuttle.sourceSlot === i &&
        (this.outfeedShuttle.state === 'PULLING' || this.outfeedShuttle.state === 'TO_SLOT');
      if (opening) {
        this.bufferGates[i] = Math.min(1, this.bufferGates[i] + dt * 5);
      } else {
        this.bufferGates[i] = Math.max(0, this.bufferGates[i] - dt * 5);
      }
    }
  }

  updateDiverter(dt) {
    // Keep diverter pointed toward any product approaching or crossing it
    const activeDispatch = this.products
      .filter((p) => p.stage === 'ON_DISPATCH' || p.stage === 'OUTFEED_RELEASE')
      .sort((a, b) => b.x - a.x)[0];

    if (activeDispatch && activeDispatch.assignedWs) {
      this.diverter.direction = activeDispatch.assignedWs;
      this.diverter.targetAngle = activeDispatch.assignedWs === 'WS1' ? 28 : -28;
    }

    const diff = this.diverter.targetAngle - this.diverter.angle;
    if (Math.abs(diff) <= DIVERTER_ANGULAR_SPEED * dt) {
      this.diverter.angle = this.diverter.targetAngle;
    } else {
      this.diverter.angle += Math.sign(diff) * DIVERTER_ANGULAR_SPEED * dt;
    }
  }

  canAdvanceOnLine(prod, nextX, stages, sameZCheck = false) {
    for (const other of this.products) {
      if (other.id === prod.id) continue;
      if (!stages.includes(other.stage)) continue;
      if (sameZCheck && Math.abs(other.z - prod.z) > 0.45) continue;
      if (other.x > prod.x && other.x - nextX < MIN_PRODUCT_SPACING) {
        return false;
      }
    }
    return true;
  }

  updateProducts(dt, bufferFull) {
    // Process products front-to-back (highest X first) so spacing checks stay accurate
    const ordered = [...this.products].sort((a, b) => b.x - a.x);
    let mergeOccupied = this.products.some((p) => p.stage === 'MERGING_IN');

    for (const p of ordered) {
      if (p.stage === 'ON_FEEDER') {
        if (bufferFull) continue; // PLC Q0.0 stops feeders when buffer is full!
        const nextX = p.x + CONVEYOR_SPEED * dt;
        // Same-feeder spacing
        const aheadBlocked = this.products.some(
          (o) =>
            o.id !== p.id &&
            o.stage === 'ON_FEEDER' &&
            o.type === p.type &&
            o.x > p.x &&
            o.x - nextX < MIN_PRODUCT_SPACING
        );
        if (aheadBlocked) continue;

        if (nextX >= LAYOUT.FEEDER_MERGE_START_X) {
          // Interlock at feeder merge entry
          const mainEntryBusy =
            mergeOccupied ||
            this.products.some(
              (o) =>
                o.id !== p.id &&
                (o.stage === 'ON_MAIN' || o.stage === 'WAIT_BUFFER_ENTRY') &&
                o.x < LAYOUT.FEEDER_MERGE_END_X + MIN_PRODUCT_SPACING
            );
          if (!mainEntryBusy) {
            p.x = LAYOUT.FEEDER_MERGE_START_X;
            p.stage = 'MERGING_IN';
            mergeOccupied = true;
          } else {
            p.x = LAYOUT.FEEDER_MERGE_START_X;
          }
        } else {
          p.x = nextX;
        }
      } else if (p.stage === 'MERGING_IN') {
        const nextX = p.x + CONVEYOR_SPEED * dt;
        const progress = Math.min(
          1,
          (nextX - LAYOUT.FEEDER_MERGE_START_X) / (LAYOUT.FEEDER_MERGE_END_X - LAYOUT.FEEDER_MERGE_START_X)
        );
        const startZ = LAYOUT.FEEDER_Z[p.type];
        p.x = nextX;
        p.z = startZ * (1 - progress);
        if (p.x >= LAYOUT.FEEDER_MERGE_END_X) {
          p.x = LAYOUT.FEEDER_MERGE_END_X;
          p.z = 0;
          p.stage = 'ON_MAIN';
        }
      } else if (p.stage === 'ON_MAIN') {
        const nextX = p.x + CONVEYOR_SPEED * dt;

        // Photoelectric Sensor PE-01
        if (p.x < LAYOUT.SENSOR_PE_X && nextX >= LAYOUT.SENSOR_PE_X) {
          this.sensorPulses.PE_MAIN = 0.35;
        }

        // Color Identification Sensor
        if (!p.identified && nextX >= LAYOUT.SENSOR_ID_X) {
          p.identified = true;
          p.arrivalTime = this.simTime;
          p.dueDate = this.simTime + p.dueDateAllowance;
          this.sensorPulses[`COL_${p.type}`] = 0.55;
          this.logEvent(
            'SENSOR',
            `Identified ${p.id} (Type ${p.type}, Due @ ${p.dueDate.toFixed(1)}s).`
          );
        }

        if (
          !this.canAdvanceOnLine(
            p,
            nextX,
            ['ON_MAIN', 'WAIT_BUFFER_ENTRY', 'INFEED_LOADING'],
            false
          )
        ) {
          continue;
        }

        const waitStopX = LAYOUT.INFEED_SHUTTLE_X - 0.55;
        if (nextX >= waitStopX) {
          p.x = waitStopX;
          p.stage = 'WAIT_BUFFER_ENTRY';
        } else {
          p.x = nextX;
        }
      } else if (p.stage === 'ON_DISPATCH') {
        const nextX = p.x + CONVEYOR_SPEED * dt;
        if (
          !this.canAdvanceOnLine(p, nextX, ['ON_DISPATCH', 'ON_BRANCH_IN'], true)
        ) {
          continue;
        }
        if (nextX >= LAYOUT.DIVERTER_X) {
          // Check if assigned WS broke down before crossing diverter; in Adaptive mode try reroute!
          if (p.assignedWs && this.workstations[p.assignedWs].failed && this.schedulingMode === 'ADAPTIVE') {
            const other = p.assignedWs === 'WS1' ? 'WS2' : 'WS1';
            const otherWs = this.workstations[other];
            if (!otherWs.failed && otherWs.status === 'IDLE' && this.isWsCompatible(other, p.type)) {
              this.workstations[p.assignedWs].reservedForId = null;
              otherWs.status = 'RESERVED';
              otherWs.reservedForId = p.id;
              p.assignedWs = other;
              this.diverter.direction = other;
              this.diverter.targetAngle = other === 'WS1' ? 28 : -28;
              this.logEvent('SCHED', `[Adaptive Reroute] ${p.id} diverted mid-line to ${other}!`);
            }
          }
          // Wait until diverter arm reaches target angle
          if (Math.abs(this.diverter.angle - this.diverter.targetAngle) < 8) {
            p.x = LAYOUT.DIVERTER_X;
            p.stage = 'ON_BRANCH_IN';
          }
        } else {
          p.x = nextX;
        }
      } else if (p.stage === 'ON_BRANCH_IN') {
        const wsId = p.assignedWs || 'WS1';
        const targetZ = LAYOUT.WS_Z[wsId];
        const ws = this.workstations[wsId];
        const nextX = p.x + CONVEYOR_SPEED * dt;

        // If workstation failed while product was on branch, hold cleanly at WS entry gate
        if (ws.failed && nextX >= LAYOUT.WS_ENTRY_X - 0.25) {
          p.x = Math.min(p.x, LAYOUT.WS_ENTRY_X - 0.25);
          p.z = targetZ;
          continue;
        }

        if (nextX <= LAYOUT.BRANCH_END_X) {
          const t = (nextX - LAYOUT.DIVERTER_X) / (LAYOUT.BRANCH_END_X - LAYOUT.DIVERTER_X);
          p.x = nextX;
          p.z = targetZ * Math.min(1, Math.max(0, t));
        } else if (nextX < LAYOUT.WS_CENTER_X) {
          p.x = nextX;
          p.z = targetZ;
        } else {
          // Arrived inside workstation! Start processing timer (Step 12)
          p.x = LAYOUT.WS_CENTER_X;
          p.z = targetZ;
          p.stage = 'IN_WS';
          p.machiningStartTime = this.simTime;
          ws.status = 'PROCESSING';
          ws.reservedForId = null;
          ws.processingProductId = p.id;
          ws.processingElapsed = 0;
          ws.processingTotal = p.processingTime;
          this.logEvent('CNC', `${p.id} entered ${wsId}. Machining started (${p.processingTime}s).`);
        }
      } else if (p.stage === 'WS_EXITING') {
        const wsId = p.assignedWs || 'WS1';
        if (this.workstations[wsId]?.failed) continue;
        const nextX = p.x + CONVEYOR_SPEED * dt;
        // Wait if branch outfeed immediately ahead is occupied
        const blocked = this.products.some(
          (o) =>
            o.id !== p.id &&
            o.stage === 'ON_BRANCH_OUT' &&
            o.assignedWs === wsId &&
            o.x < LAYOUT.WS_EXIT_X + MIN_PRODUCT_SPACING
        );
        if (!blocked) {
          p.x = nextX;
          if (p.x >= LAYOUT.WS_EXIT_X) {
            p.x = LAYOUT.WS_EXIT_X;
            p.stage = 'ON_BRANCH_OUT';
          }
        }
      } else if (p.stage === 'ON_BRANCH_OUT') {
        const wsId = p.assignedWs || 'WS1';
        const startZ = LAYOUT.WS_Z[wsId];
        const nextX = p.x + CONVEYOR_SPEED * dt;
        const mergeGuardX = LAYOUT.MERGE_JOIN_X - 0.4;

        // Prevent simultaneous merge collision between WS1 & WS2
        if (p.x < mergeGuardX && nextX >= mergeGuardX) {
          const mergeBusy = this.products.some(
            (o) =>
              o.id !== p.id &&
              ((o.stage === 'ON_BRANCH_OUT' && o.x >= mergeGuardX) ||
                (o.stage === 'ON_MERGE' && o.x < LAYOUT.MERGE_JOIN_X + MIN_PRODUCT_SPACING))
          );
          if (mergeBusy) {
            p.x = mergeGuardX - 0.05;
            continue;
          }
        }

        if (nextX >= LAYOUT.MERGE_JOIN_X) {
          p.x = LAYOUT.MERGE_JOIN_X;
          p.z = 0;
          p.stage = 'ON_MERGE';
        } else {
          const t = Math.max(0, (nextX - LAYOUT.WS_EXIT_X) / (LAYOUT.MERGE_JOIN_X - LAYOUT.WS_EXIT_X));
          p.x = nextX;
          p.z = startZ * (1 - t);
        }
      } else if (p.stage === 'ON_MERGE') {
        const nextX = p.x + CONVEYOR_SPEED * dt;
        if (!this.canAdvanceOnLine(p, nextX, ['ON_MERGE'], true)) {
          continue;
        }
        p.x = nextX;

        // Finished Product Detection Sensor I1.4
        if (!p.countedFinished && p.x >= LAYOUT.SENSOR_FINISH_X) {
          p.countedFinished = true;
          p.completionTime = this.simTime;
          this.sensorPulses.PE_FINISH = 0.45;
          this.metrics.totalCompleted += 1;
          this.metrics.completedByType[p.type] += 1;
          this.metrics.lastCompletionTime = this.simTime;
          this.plc.counters.C2 = this.metrics.totalCompleted;

          const onTime = p.completionTime <= p.dueDate;
          if (onTime) this.metrics.onTimeCount += 1;

          this.finishedArchive.push({
            id: p.id,
            type: p.type,
            priority: p.priority,
            assignedWs: p.assignedWs,
            arrivalTime: p.arrivalTime,
            dispatchTime: p.dispatchTime,
            completionTime: p.completionTime,
            dueDate: p.dueDate,
            waitTime: (p.dispatchTime ?? p.arrivalTime) - (p.bufferEnterTime ?? p.arrivalTime),
            onTime,
          });

          this.logEvent(
            'FINISH',
            `${p.id} completed (${onTime ? 'ON TIME' : 'LATE'}) @ t=${this.simTime.toFixed(1)}s.`
          );
        }

        if (p.x >= LAYOUT.MERGE_END_X) {
          p.x = LAYOUT.MERGE_END_X;
          p.stage = 'TO_BIN';
        }
      } else if (p.stage === 'TO_BIN') {
        const targetZ = LAYOUT.BIN_Z[p.type];
        const nextX = p.x + CONVEYOR_SPEED * dt;
        const progress = Math.min(
          1,
          (nextX - LAYOUT.MERGE_END_X) / (LAYOUT.BIN_X - LAYOUT.MERGE_END_X)
        );
        p.x = nextX;
        p.z = targetZ * progress;
        p.y = -0.25 * progress * progress; // slight drop into bin

        if (p.x >= LAYOUT.BIN_X) {
          p.stage = 'FINISHED';
          const visualList = this.binVisualSlots[p.type];
          p.binSlotIndex = visualList.length;
          visualList.push(p.id);
          // Keep max 12 visible parts inside each bin (neatly arranged 2x2x3)
          if (visualList.length > 12) {
            const removedId = visualList.shift();
            this.products = this.products.filter((item) => item.id !== removedId);
            // Re-index remaining visual slots in bin
            visualList.forEach((vid, idx) => {
              const vp = this.getProductById(vid);
              if (vp) vp.binSlotIndex = idx;
            });
          }
        }
      }
    }
  }

  updatePLCState(dt) {
    const bufferOcc = this.getBufferOccupancy();
    const bufferFull = bufferOcc >= BUFFER_CAPACITY;
    const ws1 = this.workstations.WS1;
    const ws2 = this.workstations.WS2;
    const running = this.state === 'RUNNING' && !this.eStop;
    const pausedOrWaiting =
      !this.eStop && (this.state === 'PAUSED' || (running && bufferFull));
    const fault = this.eStop || ws1.failed || ws2.failed;

    // Inputs
    const inp = this.plc.inputs;
    inp['I0.0'] = this.plc.startButtonPulse > 0 || running;
    inp['I0.1'] = this.plc.stopButtonPulse > 0 || this.state === 'STOPPED';
    inp['I0.2'] = this.eStop;
    inp['I0.3'] = this.sensorPulses.COL_A > 0;
    inp['I0.4'] = this.sensorPulses.COL_B > 0;
    inp['I0.5'] = this.sensorPulses.COL_C > 0;
    inp['I0.6'] = bufferFull;
    inp['I0.7'] = bufferOcc > 0;
    inp['I1.0'] = ws1.status === 'IDLE' && !ws1.failed;
    inp['I1.1'] = ws2.status === 'IDLE' && !ws2.failed;
    inp['I1.2'] = ws1.completePulseTimer > 0;
    inp['I1.3'] = ws2.completePulseTimer > 0;
    inp['I1.4'] = this.sensorPulses.PE_FINISH > 0;

    // Outputs
    const out = this.plc.outputs;
    out['Q0.0'] = running && !bufferFull;
    out['Q0.1'] = running;
    out['Q0.2'] = running && this.outfeedShuttle.state !== 'IDLE';
    out['Q0.3'] = running && this.diverter.direction === 'WS1';
    out['Q0.4'] = running && this.diverter.direction === 'WS2';
    out['Q0.5'] = running && ws1.status === 'PROCESSING' && !ws1.failed;
    out['Q0.6'] = running && ws2.status === 'PROCESSING' && !ws2.failed;
    out['Q0.7'] = running;
    out['Q1.0'] = running && !fault;
    out['Q1.1'] = pausedOrWaiting;
    out['Q1.2'] = fault;
    out['Q1.3'] = this.eStop;

    // Timers & Counters
    this.plc.timers.T1 = {
      pt: ws1.processingTotal,
      et: Number(ws1.processingElapsed.toFixed(2)),
      dn: ws1.completePulseTimer > 0,
    };
    this.plc.timers.T2 = {
      pt: ws2.processingTotal,
      et: Number(ws2.processingElapsed.toFixed(2)),
      dn: ws2.completePulseTimer > 0,
    };
    if (running && this.diverter.direction !== 'NONE') {
      this.plc.timers.T3.et = Math.min(0.3, this.plc.timers.T3.et + dt);
      this.plc.timers.T3.dn = this.plc.timers.T3.et >= 0.3;
    } else {
      this.plc.timers.T3.et = 0;
      this.plc.timers.T3.dn = false;
    }
    this.plc.counters.C3 = bufferOcc;
  }
}

/**
 * Runs a deterministic comparative experiment headlessly using the exact same
 * SimulationEngine under identical arrival timestamps, processing times,
 * priorities, due dates, compatibility matrix, and breakdown events.
 */
export function runComparativeExperiment({
  scenario,
  productConfig,
  compatibility,
}) {
  const effectiveConfig = deepClone(productConfig || DEFAULT_PRODUCT_CONFIG);
  if (scenario.productOverrides) {
    for (const [type, patch] of Object.entries(scenario.productOverrides)) {
      effectiveConfig[type] = { ...effectiveConfig[type], ...patch };
    }
  }

  const runSingle = (mode) => {
    const engine = new SimulationEngine({
      productConfig: effectiveConfig,
      compatibility,
      schedulingMode: mode,
      autoFeed: false,
      scheduledArrivals: scenario.arrivals,
      scheduledBreakdowns: scenario.breakdowns,
    });
    engine.start();

    const targetCount = scenario.arrivals.length;
    const maxSimSeconds = 600;
    const dt = 0.02;

    while (
      engine.simTime < maxSimSeconds &&
      engine.metrics.totalCompleted < targetCount
    ) {
      engine.fixedTick(dt);
    }

    const metrics = engine.getMetricsSnapshot();
    return {
      mode,
      metrics,
      completedLog: engine.finishedArchive,
      history: engine.history,
    };
  };

  const fixed = runSingle('FIXED');
  const adaptive = runSingle('ADAPTIVE');

  const pctDiff = (fixedVal, adaptiveVal, lowerIsBetter = false) => {
    if (fixedVal === 0 && adaptiveVal === 0) return { raw: 0, improvement: 0 };
    if (fixedVal === 0) return { raw: 0, improvement: 0 };
    const rawDelta = ((adaptiveVal - fixedVal) / fixedVal) * 100;
    const improvement = lowerIsBetter ? -rawDelta : rawDelta;
    return {
      raw: Number(rawDelta.toFixed(2)),
      improvement: Number(improvement.toFixed(2)),
    };
  };

  const comparisons = {
    makespan: pctDiff(fixed.metrics.makespan, adaptive.metrics.makespan, true),
    throughput: pctDiff(fixed.metrics.throughput, adaptive.metrics.throughput, false),
    avgWaitTime: pctDiff(fixed.metrics.avgWaitTime, adaptive.metrics.avgWaitTime, true),
    avgUtilization: pctDiff(fixed.metrics.avgUtilization, adaptive.metrics.avgUtilization, false),
    machineIdleTime: pctDiff(fixed.metrics.machineIdleTime, adaptive.metrics.machineIdleTime, true),
    scheduleAdherence: pctDiff(fixed.metrics.scheduleAdherence, adaptive.metrics.scheduleAdherence, false),
    onTimePercentage: pctDiff(fixed.metrics.onTimePercentage, adaptive.metrics.onTimePercentage, false),
  };

  return {
    scenario,
    fixed,
    adaptive,
    comparisons,
    timestamp: new Date().toISOString(),
  };
}
