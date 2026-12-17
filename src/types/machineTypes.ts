import { LadderProgramSnapshot } from './ladderTypes';

export enum PLCState {
  IDLE = 0,
  FABRIC_FEEDING = 1,
  ROLLER_PRINTING = 2,
  AUTOMATIC_DRYING = 3,
  QUALITY_INSPECTION = 4,
  QUALITY_DECISION = 5,
  GOOD_FABRIC_SORTING = 6,
  DEFECTIVE_FABRIC_SORTING = 7,
  CYCLE_COMPLETED = 8,
  FAULT = 9,
  EMERGENCY_STOP = 10,
}

export const PLC_STATE_LABELS: Record<PLCState, string> = {
  [PLCState.IDLE]: 'IDLE',
  [PLCState.FABRIC_FEEDING]: 'FABRIC FEEDING',
  [PLCState.ROLLER_PRINTING]: 'ROLLER PRINTING',
  [PLCState.AUTOMATIC_DRYING]: 'AUTOMATIC DRYING',
  [PLCState.QUALITY_INSPECTION]: 'QUALITY INSPECTION',
  [PLCState.QUALITY_DECISION]: 'QUALITY DECISION',
  [PLCState.GOOD_FABRIC_SORTING]: 'GOOD FABRIC SORTING',
  [PLCState.DEFECTIVE_FABRIC_SORTING]: 'DEFECTIVE FABRIC SORTING',
  [PLCState.CYCLE_COMPLETED]: 'CYCLE COMPLETED',
  [PLCState.FAULT]: 'FAULT',
  [PLCState.EMERGENCY_STOP]: 'EMERGENCY STOP',
};

export type OperatingMode = 'AUTO' | 'MANUAL';

export type DefectType =
  | 'NONE'
  | 'MISSING_PRINT'
  | 'MISALIGNMENT'
  | 'INK_SMEARING'
  | 'INCOMPLETE_PATTERN';

export type RejectionReason =
  | 'NONE'
  | 'MISSING_PRINT'
  | 'MISALIGNMENT'
  | 'INK_SMEARING'
  | 'INCOMPLETE_PATTERN'
  | 'PRINTING_DISABLED'
  | 'DRYING_INCOMPLETE'
  | 'INSPECTION_TIMEOUT';

export type InspectionStatus = 'PENDING' | 'INSPECTING' | 'GOOD' | 'BAD' | 'TIMEOUT';

export type SortDecision = 'NONE' | 'GOOD' | 'DEFECTIVE';

export type TargetBin = 'NONE' | 'GOOD_BIN' | 'REJECT_BIN';

export interface FabricPiece {
  id: number;
  label: string;
  /** Center position along the production line in meters (0.0 to 3.6 m) */
  positionM: number;
  /** Length of the fabric sheet in meters */
  lengthM: number;
  /** 0..100% of floral pattern applied under roller */
  printedCoverage: number;
  /** Whether printing roller actually printed this piece */
  printed: boolean;
  /** Assigned or naturally occurring printing defect */
  printDefect: DefectType;
  /** Lateral/phase misalignment offset in px for visualization */
  misalignmentOffset: number;
  /** Accumulated effective drying time (ms) at valid chamber temperature */
  dryingTimeMs: number;
  /** 0..100% drying completion */
  dryingProgress: number;
  /** True only when required drying duration at valid temperature is satisfied */
  dried: boolean;
  /** Current inspection status */
  inspectionStatus: InspectionStatus;
  /** Elapsed inspection scan time in ms */
  inspectionElapsedMs: number;
  /** Retained quality decision for downstream sorting */
  sortDecision: SortDecision;
  /** Specific defect or rejection reason */
  defectReason: RejectionReason;
  /** True once sorting gate diverts this piece */
  sortingInitiated: boolean;
  /** True once piece has landed in a bin and updated counters exactly once */
  sorted: boolean;
  /** Assigned bin */
  targetBin: TargetBin;
  /** Diversion progress (0..1) while dropping into bin */
  binDropProgress: number;
  /** Timestamp (sim time ms) created */
  createdAtSimMs: number;
}

export interface SensorState {
  fabricPresenceSensor: boolean;
  conveyorEncoderPulse: boolean;
  printingPositionSensor: boolean;
  dryerEntrySensor: boolean;
  dryerExitSensor: boolean;
  cameraTriggerSensor: boolean;
  inspectionCompleteSensor: boolean;
  sortingPositionSensor: boolean;
  goodBinSensor: boolean;
  rejectBinSensor: boolean;
}

export type SensorKey = keyof SensorState;

export interface ActuatorState {
  fabricFeedMotor: boolean;
  conveyorMotor: boolean;
  printingRollerMotor: boolean;
  dryerHeater: boolean;
  cameraTrigger: boolean;
  goodSortingActuator: boolean;
  defectiveSortingActuator: boolean;
}

export interface ManualCommands {
  fabricFeedMotor: boolean;
  conveyorMotor: boolean;
  printingRollerMotor: boolean;
  dryerHeater: boolean;
  cameraTriggerPulse: boolean;
  goodSortingActuator: boolean;
  defectiveSortingActuator: boolean;
}

export interface SimulationParameters {
  /** Conveyor linear speed in meters per minute (4 - 30 m/min) */
  conveyorSpeedMPerMin: number;
  /** Printing roller speed in RPM (10 - 120 RPM) */
  printingRollerRpm: number;
  /** Whether roller printing is enabled */
  printingEnabled: boolean;
  /** Whether dryer heater power is enabled */
  heaterEnabled: boolean;
  /** Dryer temperature setpoint in °C (default 120°C) */
  dryerSetpointC: number;
  /** Required dwell time at valid temperature inside dryer (ms) */
  dryingDurationMs: number;
  /** Camera inspection scan duration (ms) */
  inspectionDelayMs: number;
  /** Sorting actuator hold/actuation delay (ms) */
  sortingActuatorDelayMs: number;
  /** Interval between newly fed fabric sheets in AUTO mode (ms) */
  fabricProductionIntervalMs: number;
  /** Random defect probability (0 - 100%) */
  defectProbabilityPct: number;
  /** Deterministic next-piece or continuous defect injection */
  injectedDefect: DefectType;
  /** Apply injected defect continuously vs single next piece */
  continuousDefectInjection: boolean;
  /** Simulation speed multiplier (0.25x .. 4x) */
  speedMultiplier: number;
}

export interface FaultInjectionFlags {
  /** Simulate a sensor failure (stuck OFF / open circuit) */
  failedSensor: SensorKey | null;
  /** Simulate camera inspection timeout */
  cameraTimeoutFault: boolean;
  /** Simulate sorting actuator jam / timeout */
  sortingActuatorTimeoutFault: boolean;
  /** Simulate dryer heater over-temperature or thermal runaway */
  heaterFault: boolean;
}

export type AlarmSeverity = 'INFO' | 'WARNING' | 'ALARM' | 'CRITICAL';

export type AlarmCategory =
  | 'SYSTEM'
  | 'PRODUCTION'
  | 'INSPECTION'
  | 'SORTING'
  | 'FAULT'
  | 'SAFETY';

export interface AlarmEvent {
  id: number;
  timestamp: string;
  simTimeMs: number;
  severity: AlarmSeverity;
  category: AlarmCategory;
  code: string;
  message: string;
  acknowledged: boolean;
}

export interface ProductionCounters {
  totalProcessed: number;
  goodCount: number;
  defectiveCount: number;
  goodPercentage: number;
  defectPercentage: number;
  /** Set of piece IDs already counted to prevent duplicate counting */
  countedPieceIds: number[];
}

export interface InterlockStatus {
  canStartAuto: boolean;
  canRunFeedMotor: boolean;
  canRunConveyorMotor: boolean;
  canRunPrintingMotor: boolean;
  canRunDryerHeater: boolean;
  canTriggerCamera: boolean;
  canActuateGoodSorter: boolean;
  canActuateDefectiveSorter: boolean;
  activeBlockReasons: string[];
}

export interface MachineSnapshot {
  plcState: PLCState;
  plcStateLabel: string;
  mode: OperatingMode;
  running: boolean;
  emergencyStopLatched: boolean;
  emergencyStopReleased: boolean;
  faultActive: boolean;
  faultMessages: string[];
  /** Actual drying chamber temperature in °C */
  actualDryerTempC: number;
  /** Temperature alarm active (under-temp during run or over-temp) */
  temperatureAlarm: boolean;
  temperatureAlarmText: string | null;
  /** Roller sync ratio & status */
  printingSynchronized: boolean;
  inkLevelPct: number;
  /** Encoder metrics */
  encoderPulses: number;
  totalMetersFed: number;
  /** Visual animation phase angles/offsets */
  feedRollAngleDeg: number;
  printingRollerAngleDeg: number;
  conveyorOffsetPx: number;
  /** Inspection live telemetry */
  inspectionBusy: boolean;
  inspectionCompleteSignal: boolean;
  lastInspectionDecision: SortDecision;
  lastDefectReason: RejectionReason;
  lastInspectedPiece: FabricPiece | null;
  /** Active pieces on conveyor & recently binned pieces */
  activePieces: FabricPiece[];
  recentBinnedPieces: FabricPiece[];
  sensors: SensorState;
  actuators: ActuatorState;
  manualCommands: ManualCommands;
  parameters: SimulationParameters;
  faultInjection: FaultInjectionFlags;
  interlocks: InterlockStatus;
  counters: ProductionCounters;
  alarms: AlarmEvent[];
  simTimeMs: number;
  cycleCount: number;
  ladder: LadderProgramSnapshot;
}

export interface StationZones {
  lineLengthM: number;
  feedStartM: number;
  feedEndM: number;
  presenceSensorMinM: number;
  presenceSensorMaxM: number;
  printZoneStartM: number;
  printZoneEndM: number;
  rollerCenterM: number;
  printSensorMinM: number;
  printSensorMaxM: number;
  dryerStartM: number;
  dryerEndM: number;
  dryerEntrySensorMinM: number;
  dryerEntrySensorMaxM: number;
  dryerExitSensorMinM: number;
  dryerExitSensorMaxM: number;
  cameraZoneStartM: number;
  cameraZoneEndM: number;
  cameraCenterM: number;
  cameraTriggerMinM: number;
  cameraTriggerMaxM: number;
  sortZoneStartM: number;
  sortZoneEndM: number;
  sortSensorMinM: number;
  sortSensorMaxM: number;
  binLineM: number;
}

export const STATION_ZONES: StationZones = {
  lineLengthM: 3.6,
  feedStartM: 0.05,
  feedEndM: 0.55,
  presenceSensorMinM: 0.14,
  presenceSensorMaxM: 0.44,
  printZoneStartM: 0.62,
  printZoneEndM: 1.08,
  rollerCenterM: 0.85,
  printSensorMinM: 0.70,
  printSensorMaxM: 1.00,
  dryerStartM: 1.20,
  dryerEndM: 2.00,
  dryerEntrySensorMinM: 1.16,
  dryerEntrySensorMaxM: 1.36,
  dryerExitSensorMinM: 1.84,
  dryerExitSensorMaxM: 2.04,
  cameraZoneStartM: 2.15,
  cameraZoneEndM: 2.55,
  cameraCenterM: 2.35,
  cameraTriggerMinM: 2.20,
  cameraTriggerMaxM: 2.48,
  sortZoneStartM: 2.76,
  sortZoneEndM: 3.12,
  sortSensorMinM: 2.74,
  sortSensorMaxM: 3.06,
  binLineM: 3.22,
};

export interface SimulationTestResult {
  id: number;
  name: string;
  description: string;
  expected: string;
  actual: string;
  passed: boolean;
  durationMs: number;
}
