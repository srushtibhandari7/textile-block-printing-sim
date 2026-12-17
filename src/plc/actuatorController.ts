import {
  ActuatorState,
  FabricPiece,
  InterlockStatus,
  ManualCommands,
  OperatingMode,
  SimulationParameters,
  STATION_ZONES,
} from '../types/machineTypes';

export interface ActuatorComputeInput {
  mode: OperatingMode;
  running: boolean;
  emergencyStopLatched: boolean;
  faultActive: boolean;
  interlocks: InterlockStatus;
  manualCommands: ManualCommands;
  parameters: SimulationParameters;
  actualDryerTempC: number;
  activePieces: FabricPiece[];
  goodSorterHoldMs: number;
  defectiveSorterHoldMs: number;
}

export function computeActuators(input: ActuatorComputeInput): ActuatorState {
  // Safety invariant: E-stop immediately kills all motors, heaters, and sorters
  if (input.emergencyStopLatched) {
    return {
      fabricFeedMotor: false,
      conveyorMotor: false,
      printingRollerMotor: false,
      dryerHeater: false,
      cameraTrigger: false,
      goodSortingActuator: false,
      defectiveSortingActuator: false,
    };
  }

  if (input.mode === 'MANUAL') {
    const { manualCommands, interlocks } = input;
    return {
      fabricFeedMotor: interlocks.canRunFeedMotor && manualCommands.fabricFeedMotor,
      conveyorMotor: interlocks.canRunConveyorMotor && manualCommands.conveyorMotor,
      printingRollerMotor:
        interlocks.canRunPrintingMotor &&
        manualCommands.printingRollerMotor &&
        manualCommands.conveyorMotor,
      dryerHeater: interlocks.canRunDryerHeater && manualCommands.dryerHeater,
      cameraTrigger: interlocks.canTriggerCamera && manualCommands.cameraTriggerPulse,
      goodSortingActuator:
        interlocks.canActuateGoodSorter && manualCommands.goodSortingActuator,
      defectiveSortingActuator:
        interlocks.canActuateDefectiveSorter && manualCommands.defectiveSortingActuator,
    };
  }

  // AUTO mode
  if (input.faultActive || !input.running) {
    // When stopped (not E-stop, not heater fault), heater can remain controlled only if explicitly running;
    // when machine is stopped or faulted, turn heater OFF safely as well.
    return {
      fabricFeedMotor: false,
      conveyorMotor: false,
      printingRollerMotor: false,
      dryerHeater: false,
      cameraTrigger: false,
      goodSortingActuator: false,
      defectiveSortingActuator: false,
    };
  }

  const { interlocks, parameters, actualDryerTempC, activePieces } = input;

  // Hysteresis thermostat control around setpoint
  const heaterNeeded = actualDryerTempC < parameters.dryerSetpointC + 1.0;

  const inspectingPiece = activePieces.some(
    (p) =>
      p.inspectionStatus === 'INSPECTING' &&
      p.positionM >= STATION_ZONES.cameraZoneStartM &&
      p.positionM <= STATION_ZONES.sortZoneStartM
  );

  const goodSorterActive =
    interlocks.canActuateGoodSorter &&
    (input.goodSorterHoldMs > 0 ||
      activePieces.some(
        (p) =>
          p.sortingInitiated &&
          p.targetBin === 'GOOD_BIN' &&
          !p.sorted
      ));

  const defectiveSorterActive =
    interlocks.canActuateDefectiveSorter &&
    !goodSorterActive &&
    (input.defectiveSorterHoldMs > 0 ||
      activePieces.some(
        (p) =>
          p.sortingInitiated &&
          p.targetBin === 'REJECT_BIN' &&
          !p.sorted
      ));

  return {
    fabricFeedMotor: interlocks.canRunFeedMotor,
    conveyorMotor: interlocks.canRunConveyorMotor,
    printingRollerMotor:
      interlocks.canRunConveyorMotor && parameters.printingEnabled,
    dryerHeater: interlocks.canRunDryerHeater && heaterNeeded,
    cameraTrigger: interlocks.canTriggerCamera && inspectingPiece,
    goodSortingActuator: goodSorterActive,
    defectiveSortingActuator: defectiveSorterActive,
  };
}
