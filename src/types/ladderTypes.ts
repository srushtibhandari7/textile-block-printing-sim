export interface PLCInputs {
  /** I0.0: START Push Button (momentary/command pulse) */
  'I0.0': boolean;
  /** I0.1: STOP Push Button (TRUE when pressed) */
  'I0.1': boolean;
  /** I0.2: Emergency Stop Healthy Safety Chain (TRUE = healthy, FALSE = E-Stop active) */
  'I0.2': boolean;
  /** I0.3: Reset Push Button (TRUE when pressed) */
  'I0.3': boolean;
  /** I0.4: Fabric Presence Sensor */
  'I0.4': boolean;
  /** I0.5: Printing Position Sensor */
  'I0.5': boolean;
  /** I0.6: Dryer Entry Sensor */
  'I0.6': boolean;
  /** I0.7: Dryer Exit Sensor */
  'I0.7': boolean;
  /** I1.0: Inspection Camera Trigger Sensor */
  'I1.0': boolean;
  /** I1.1: Inspection Complete Signal */
  'I1.1': boolean;
  /** I1.2: Sorting Position Sensor */
  'I1.2': boolean;
  /** I1.3: Good Bin Sensor */
  'I1.3': boolean;
  /** I1.4: Reject Bin Sensor */
  'I1.4': boolean;
  /** I1.5: Dryer Temperature OK */
  'I1.5': boolean;
}

export type PLCInputAddress = keyof PLCInputs;

export interface PLCOutputs {
  /** Q0.0: Fabric Feeding Motor */
  'Q0.0': boolean;
  /** Q0.1: Conveyor Motor */
  'Q0.1': boolean;
  /** Q0.2: Printing Roller Motor */
  'Q0.2': boolean;
  /** Q0.3: Dryer Heater */
  'Q0.3': boolean;
  /** Q0.4: Inspection Camera */
  'Q0.4': boolean;
  /** Q0.5: Good Fabric Sorting Actuator */
  'Q0.5': boolean;
  /** Q0.6: Defective Fabric Sorting Actuator */
  'Q0.6': boolean;
  /** Q0.7: Machine Running Indicator */
  'Q0.7': boolean;
  /** Q1.0: Machine Fault Indicator */
  'Q1.0': boolean;
  /** Q1.1: Cycle Complete Indicator */
  'Q1.1': boolean;
}

export type PLCOutputAddress = keyof PLCOutputs;

export interface PLCMemory {
  /** M0.0: Machine Run Latch */
  'M0.0': boolean;
  /** M0.1: Automatic Mode (TRUE = AUTO, FALSE = MANUAL) */
  'M0.1': boolean;
  /** M0.2: Fabric Feed Active */
  'M0.2': boolean;
  /** M0.3: Printing Active */
  'M0.3': boolean;
  /** M0.4: Drying Active */
  'M0.4': boolean;
  /** M0.5: Inspection Active */
  'M0.5': boolean;
  /** M0.6: Good Quality Result */
  'M0.6': boolean;
  /** M0.7: Defective Quality Result */
  'M0.7': boolean;
  /** M1.0: Good Sorting Active */
  'M1.0': boolean;
  /** M1.1: Reject Sorting Active */
  'M1.1': boolean;
  /** M1.2: Process Fault */
  'M1.2': boolean;
  /** M1.3: Cycle Completed */
  'M1.3': boolean;
  /** M1.4: Printing Unit Enabled */
  'M1.4': boolean;
  /** M1.5: Dryer Heater Enabled & Below Setpoint Demand */
  'M1.5': boolean;
  /** M1.6: Safety Recovery / Reset Required Latch */
  'M1.6': boolean;
  /** M1.7: Fabric In Print Feed Approach (from I0.4 until print completion) */
  'M1.7': boolean;
  /** M2.0: Print Defect or Incomplete Drying Present on Inspected Piece */
  'M2.0': boolean;
  /** M2.1: Piece Properly Dried Flag */
  'M2.1': boolean;
  /** M2.2: Manual Mode Feed Command */
  'M2.2': boolean;
  /** M2.3: Manual Mode Conveyor Command */
  'M2.3': boolean;
  /** M2.4: Manual Mode Printing Command */
  'M2.4': boolean;
  /** M2.5: Manual Mode Heater Command */
  'M2.5': boolean;
  /** M2.6: Manual Mode Camera Command */
  'M2.6': boolean;
  /** M2.7: Manual Mode Good Sorter Command */
  'M2.7': boolean;
  /** M3.0: Manual Mode Reject Sorter Command */
  'M3.0': boolean;
}

export type PLCMemoryAddress = keyof PLCMemory;

export type TimerType = 'TON' | 'TOF' | 'TP';

export interface PLCTimerState {
  id: string;
  type: TimerType;
  label: string;
  in: boolean;
  q: boolean;
  etMs: number;
  ptMs: number;
  prevIn: boolean;
}

export type CounterType = 'CTU' | 'CTD' | 'CTUD';

export interface PLCCounterState {
  id: string;
  type: CounterType;
  label: string;
  cu: boolean;
  cd: boolean;
  r: boolean;
  ld: boolean;
  q: boolean;
  qu: boolean;
  qd: boolean;
  cv: number;
  pv: number;
  prevCu: boolean;
  prevCd: boolean;
}

export type LadderContactKind = 'NO' | 'NC';

export type LadderOperand =
  | PLCInputAddress
  | PLCOutputAddress
  | PLCMemoryAddress
  | string;

export interface LadderContactNode {
  kind: 'CONTACT';
  contactType: LadderContactKind;
  address: LadderOperand;
  label: string;
  value: boolean;
  energized: boolean;
}

export interface LadderBlockNode {
  kind: 'TIMER' | 'COUNTER';
  instruction: TimerType | CounterType;
  id: string;
  label: string;
  energized: boolean;
  q: boolean;
  summary: string;
}

export interface LadderParallelBranch {
  kind: 'PARALLEL';
  energized: boolean;
  branches: LadderSeriesNode[];
}

export type LadderSeriesElement =
  | LadderContactNode
  | LadderBlockNode
  | LadderParallelBranch;

export interface LadderSeriesNode {
  energized: boolean;
  elements: LadderSeriesElement[];
}

export type LadderCoilMode = 'COIL' | 'SET' | 'RESET';

export interface LadderCoilNode {
  kind: 'COIL';
  coilMode: LadderCoilMode;
  address: PLCOutputAddress | PLCMemoryAddress;
  label: string;
  energized: boolean;
}

export interface LadderRung {
  rungNumber: number;
  title: string;
  description: string;
  powerFlow: boolean;
  series: LadderSeriesNode;
  coils: LadderCoilNode[];
}

export interface LadderProgramSnapshot {
  scanCount: number;
  lastScanDurationMs: number;
  scanStatus: 'RUN' | 'STOP' | 'FAULT' | 'E-STOP';
  inputs: PLCInputs;
  outputs: PLCOutputs;
  memory: PLCMemory;
  timers: Record<string, PLCTimerState>;
  counters: Record<string, PLCCounterState>;
  rungs: LadderRung[];
}

export const PLC_INPUT_META: Array<{ address: PLCInputAddress; label: string }> = [
  { address: 'I0.0', label: 'START Push Button' },
  { address: 'I0.1', label: 'STOP Push Button' },
  { address: 'I0.2', label: 'Emergency Stop (Healthy)' },
  { address: 'I0.3', label: 'Reset Push Button' },
  { address: 'I0.4', label: 'Fabric Presence Sensor' },
  { address: 'I0.5', label: 'Printing Position Sensor' },
  { address: 'I0.6', label: 'Dryer Entry Sensor' },
  { address: 'I0.7', label: 'Dryer Exit Sensor' },
  { address: 'I1.0', label: 'Inspection Camera Trigger' },
  { address: 'I1.1', label: 'Inspection Complete' },
  { address: 'I1.2', label: 'Sorting Position Sensor' },
  { address: 'I1.3', label: 'Good Bin Sensor' },
  { address: 'I1.4', label: 'Reject Bin Sensor' },
  { address: 'I1.5', label: 'Dryer Temperature OK' },
];

export const PLC_OUTPUT_META: Array<{ address: PLCOutputAddress; label: string }> = [
  { address: 'Q0.0', label: 'Fabric Feeding Motor' },
  { address: 'Q0.1', label: 'Conveyor Motor' },
  { address: 'Q0.2', label: 'Printing Roller Motor' },
  { address: 'Q0.3', label: 'Dryer Heater' },
  { address: 'Q0.4', label: 'Inspection Camera' },
  { address: 'Q0.5', label: 'Good Fabric Sorting Actuator' },
  { address: 'Q0.6', label: 'Defective Fabric Sorting Actuator' },
  { address: 'Q0.7', label: 'Machine Running Indicator' },
  { address: 'Q1.0', label: 'Machine Fault Indicator' },
  { address: 'Q1.1', label: 'Cycle Complete Indicator' },
];

export const PLC_MEMORY_META: Array<{ address: PLCMemoryAddress; label: string }> = [
  { address: 'M0.0', label: 'Machine Run Latch' },
  { address: 'M0.1', label: 'Automatic Mode' },
  { address: 'M0.2', label: 'Fabric Feed Active' },
  { address: 'M0.3', label: 'Printing Active' },
  { address: 'M0.4', label: 'Drying Active' },
  { address: 'M0.5', label: 'Inspection Active' },
  { address: 'M0.6', label: 'Good Quality Result' },
  { address: 'M0.7', label: 'Defective Quality Result' },
  { address: 'M1.0', label: 'Good Sorting Active' },
  { address: 'M1.1', label: 'Reject Sorting Active' },
  { address: 'M1.2', label: 'Process Fault' },
  { address: 'M1.3', label: 'Cycle Completed' },
];
