import {
  ActuatorState,
  FabricPiece,
  OperatingMode,
  PLCState,
  SensorState,
  STATION_ZONES,
} from '../types/machineTypes';

export interface StateMachineInput {
  emergencyStopLatched: boolean;
  faultActive: boolean;
  mode: OperatingMode;
  running: boolean;
  sensors: SensorState;
  actuators: ActuatorState;
  activePieces: FabricPiece[];
  decisionPulseMs: number;
  cycleCompletedPulseMs: number;
}

export function evaluatePLCState(input: StateMachineInput): PLCState {
  if (input.emergencyStopLatched) {
    return PLCState.EMERGENCY_STOP;
  }

  if (input.faultActive) {
    return PLCState.FAULT;
  }

  const anyActuatorActive =
    input.actuators.fabricFeedMotor ||
    input.actuators.conveyorMotor ||
    input.actuators.printingRollerMotor ||
    input.actuators.dryerHeater ||
    input.actuators.cameraTrigger ||
    input.actuators.goodSortingActuator ||
    input.actuators.defectiveSortingActuator;

  if (input.mode === 'AUTO' && !input.running) {
    return PLCState.IDLE;
  }

  if (input.mode === 'MANUAL' && !anyActuatorActive) {
    return PLCState.IDLE;
  }

  if (input.actuators.goodSortingActuator) {
    return PLCState.GOOD_FABRIC_SORTING;
  }

  if (input.actuators.defectiveSortingActuator) {
    return PLCState.DEFECTIVE_FABRIC_SORTING;
  }

  if (input.cycleCompletedPulseMs > 0) {
    return PLCState.CYCLE_COMPLETED;
  }

  if (input.decisionPulseMs > 0) {
    return PLCState.QUALITY_DECISION;
  }

  if (
    input.actuators.cameraTrigger ||
    input.activePieces.some((p) => p.inspectionStatus === 'INSPECTING')
  ) {
    return PLCState.QUALITY_INSPECTION;
  }

  if (
    input.activePieces.some(
      (p) =>
        p.positionM >= STATION_ZONES.dryerStartM &&
        p.positionM <= STATION_ZONES.dryerEndM
    )
  ) {
    return PLCState.AUTOMATIC_DRYING;
  }

  if (
    input.sensors.printingPositionSensor ||
    input.activePieces.some(
      (p) =>
        p.positionM >= STATION_ZONES.printZoneStartM &&
        p.positionM <= STATION_ZONES.printZoneEndM
    )
  ) {
    return PLCState.ROLLER_PRINTING;
  }

  return PLCState.FABRIC_FEEDING;
}
