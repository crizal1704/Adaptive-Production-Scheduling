// Core constants, product defaults, factory layout coordinates, and experimental scenarios

export const PRODUCT_TYPES = ['A', 'B', 'C'];

export const DEFAULT_PRODUCT_CONFIG = {
  A: {
    type: 'A',
    name: 'Product A (Shaft Housing)',
    color: '#ef4444',
    emissive: '#7f1d1d',
    priority: 3, // High
    priorityLabel: 'High',
    processingTime: 4, // seconds
    dueDateAllowance: 20, // seconds
    arrivalInterval: 6.0, // seconds (auto-feed mode)
    targetQuantity: 8,
  },
  B: {
    type: 'B',
    name: 'Product B (Gear Flange)',
    color: '#3b82f6',
    emissive: '#1e3a8a',
    priority: 2, // Medium
    priorityLabel: 'Medium',
    processingTime: 6,
    dueDateAllowance: 35,
    arrivalInterval: 7.5,
    targetQuantity: 6,
  },
  C: {
    type: 'C',
    name: 'Product C (Valve Block)',
    color: '#22c55e',
    emissive: '#14532d',
    priority: 1, // Low
    priorityLabel: 'Low',
    processingTime: 8,
    dueDateAllowance: 50,
    arrivalInterval: 9.0,
    targetQuantity: 6,
  },
};

export const DEFAULT_COMPATIBILITY = {
  WS1: { A: true, B: true, C: true },
  WS2: { A: true, B: true, C: true },
};

// Fixed scheduling predetermined static allocation
export const FIXED_WS_ALLOCATION = {
  A: 'WS1',
  B: 'WS2',
  C: 'WS1',
};

export const PRIORITY_LABELS = {
  3: 'High',
  2: 'Medium',
  1: 'Low',
};

export const BUFFER_CAPACITY = 6;
export const BUFFER_SLOT_Z = [-1.75, -1.05, -0.35, 0.35, 1.05, 1.75];

export const LAYOUT = {
  FEEDER_START_X: -11.3,
  FEEDER_MERGE_START_X: -6.8,
  FEEDER_MERGE_END_X: -5.6,
  FEEDER_Z: { A: -2.0, B: 0.0, C: 2.0 },
  SENSOR_PE_X: -5.1,
  SENSOR_ID_X: -4.5,
  INFEED_SHUTTLE_X: -3.5,
  BUFFER_SLOT_X: -2.1,
  OUTFEED_SHUTTLE_X: -0.7,
  DISPATCH_START_X: -0.1,
  DIVERTER_X: 2.2,
  BRANCH_END_X: 4.3,
  WS_ENTRY_X: 4.9,
  WS_CENTER_X: 6.1,
  WS_EXIT_X: 7.3,
  WS_Z: { WS1: -2.2, WS2: 2.2 },
  MERGE_JOIN_X: 9.2,
  SENSOR_FINISH_X: 10.6,
  MERGE_END_X: 11.2,
  BIN_X: 12.1,
  BIN_Z: { A: -1.2, B: 0.0, C: 1.2 },
};

export const CONVEYOR_SPEED = 2.0; // m/s at 1x speed
export const SHUTTLE_Z_SPEED = 4.6; // m/s
export const SHUTTLE_X_SPEED = 2.4; // m/s
export const DIVERTER_ANGULAR_SPEED = 180; // deg/s
export const MIN_PRODUCT_SPACING = 0.85; // meters (prevents overlap)

export const EXPERIMENTAL_SCENARIOS = [
  {
    id: 'scenario_1',
    name: 'Scenario 1: Normal Mixed Production',
    shortName: 'Normal Mixed',
    description:
      'Balanced mixed arrivals (6 A, 6 B, 6 C) every 3.2s with healthy workstations. Evaluates baseline scheduling efficiency and load balancing.',
    arrivals: (() => {
      const seq = ['B', 'C', 'A', 'B', 'A', 'C', 'B', 'A', 'C', 'A', 'B', 'C', 'A', 'B', 'C', 'A', 'B', 'C'];
      return seq.map((type, idx) => ({ time: Number((0.6 + idx * 3.2).toFixed(2)), type }));
    })(),
    breakdowns: [],
    productOverrides: {},
  },
  {
    id: 'scenario_2',
    name: 'Scenario 2: High-Demand Product A Surge',
    shortName: 'High-Demand Surge',
    description:
      'Heavy arrival burst (12 A, 6 B, 6 C) every 2.1s causing buffer congestion. Tests priority preemption, due-date urgency, and queue throughput.',
    arrivals: (() => {
      const seq = [
        'C', 'B', 'C', 'B', 'A', 'A', 'A', 'B', 'A', 'A', 'C', 'A',
        'B', 'A', 'A', 'C', 'A', 'A', 'B', 'C', 'A', 'B', 'A', 'C',
      ];
      return seq.map((type, idx) => ({ time: Number((0.5 + idx * 2.1).toFixed(2)), type }));
    })(),
    breakdowns: [],
    productOverrides: {},
  },
  {
    id: 'scenario_3',
    name: 'Scenario 3: Unexpected Workstation 1 Breakdown',
    shortName: 'WS1 Breakdown',
    description:
      '18 mixed products (8 A, 5 B, 5 C) with an unexpected Workstation 1 breakdown from t = 16s to t = 40s. Tests fault tolerance and dynamic rerouting.',
    arrivals: (() => {
      const seq = ['A', 'B', 'C', 'A', 'A', 'B', 'A', 'C', 'A', 'B', 'C', 'A', 'B', 'A', 'C', 'A', 'B', 'C'];
      return seq.map((type, idx) => ({ time: Number((0.5 + idx * 2.8).toFixed(2)), type }));
    })(),
    breakdowns: [{ wsId: 'WS1', startTime: 16, endTime: 40 }],
    productOverrides: {},
  },
];

export const PLC_INPUT_DEFS = [
  { addr: 'I0.0', label: 'Start Push Button', tag: 'PB_START' },
  { addr: 'I0.1', label: 'Stop Push Button', tag: 'PB_STOP' },
  { addr: 'I0.2', label: 'Emergency Stop', tag: 'ESTOP_NC' },
  { addr: 'I0.3', label: 'Product A ID Sensor', tag: 'COL_SENS_A' },
  { addr: 'I0.4', label: 'Product B ID Sensor', tag: 'COL_SENS_B' },
  { addr: 'I0.5', label: 'Product C ID Sensor', tag: 'COL_SENS_C' },
  { addr: 'I0.6', label: 'Buffer Full Sensor', tag: 'BUF_FULL' },
  { addr: 'I0.7', label: 'Buffer Occupancy Sensor', tag: 'BUF_OCC' },
  { addr: 'I1.0', label: 'WS1 Ready/Busy Signal', tag: 'WS1_RDY' },
  { addr: 'I1.1', label: 'WS2 Ready/Busy Signal', tag: 'WS2_RDY' },
  { addr: 'I1.2', label: 'WS1 Processing Complete', tag: 'WS1_DONE' },
  { addr: 'I1.3', label: 'WS2 Processing Complete', tag: 'WS2_DONE' },
  { addr: 'I1.4', label: 'Finished Product Sensor', tag: 'PE_FINISH' },
];

export const PLC_OUTPUT_DEFS = [
  { addr: 'Q0.0', label: 'Feeder Conveyor Motors', tag: 'MTR_FEED' },
  { addr: 'Q0.1', label: 'Main Conveyor Motor', tag: 'MTR_MAIN' },
  { addr: 'Q0.2', label: 'Buffer Release Mechanism', tag: 'ACT_BUF_REL' },
  { addr: 'Q0.3', label: 'Diverter Towards WS1', tag: 'DIV_WS1' },
  { addr: 'Q0.4', label: 'Diverter Towards WS2', tag: 'DIV_WS2' },
  { addr: 'Q0.5', label: 'Workstation 1 Start/Stop', tag: 'CMD_WS1' },
  { addr: 'Q0.6', label: 'Workstation 2 Start/Stop', tag: 'CMD_WS2' },
  { addr: 'Q0.7', label: 'Merge Conveyor Motor', tag: 'MTR_MERGE' },
  { addr: 'Q1.0', label: 'Green Running Indicator', tag: 'LAMP_GRN' },
  { addr: 'Q1.1', label: 'Yellow Waiting Indicator', tag: 'LAMP_YEL' },
  { addr: 'Q1.2', label: 'Red Fault Indicator', tag: 'LAMP_RED' },
  { addr: 'Q1.3', label: 'Alarm Buzzer Indicator', tag: 'ALM_BUZZ' },
];
