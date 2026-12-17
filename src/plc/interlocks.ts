import {
  ActuatorState,
  FaultInjectionFlags,
  InterlockStatus,
  ManualCommands,
  OperatingMode,
} from '../types/machineTypes';

export interface InterlockInput {
  emergencyStopLatched: boolean;
  faultActive: boolean;
  faultMessages: string[];
  mode: OperatingMode;
  actuators: ActuatorState;
  manualCommands: ManualCommands;
  actualDryerTempC: number;
  faultInjection: FaultInjectionFlags;
}

const MAX_SAFE_DRYER_TEMP_C = 195;

export function evaluateInterlocks(input: InterlockInput): InterlockStatus {
  const reasons: string[] = [];

  if (input.emergencyStopLatched) {
    reasons.push('E-STOP LATCHED: All motors, heater, and sorting actuators disabled');
  }
  if (input.faultActive) {
    reasons.push(
      `CRITICAL FAULT ACTIVE: ${input.faultMessages[0] ?? 'Reset required before start'}`
    );
  }
  if (input.faultInjection.heaterFault || input.actualDryerTempC >= MAX_SAFE_DRYER_TEMP_C) {
    reasons.push('DRYER OVER-TEMP / HEATER INTERLOCK: Heater locked out');
  }

  const safetyClear = !input.emergencyStopLatched && !input.faultActive;

  const canStartAuto = safetyClear && input.mode === 'AUTO';
  const canRunFeedMotor = safetyClear;
  const canRunConveyorMotor = safetyClear;

  // Printing roller must only rotate while conveyor is running to prevent fabric burn/ink pooling
  const conveyorCommanded =
    input.mode === 'AUTO'
      ? input.actuators.conveyorMotor
      : input.manualCommands.conveyorMotor;
  const canRunPrintingMotor = safetyClear && conveyorCommanded;
  if (safetyClear && input.mode === 'MANUAL' && input.manualCommands.printingRollerMotor && !conveyorCommanded) {
    reasons.push('PRINT INTERLOCK: Start Conveyor Motor before enabling Printing Roller');
  }

  const canRunDryerHeater =
    !input.emergencyStopLatched &&
    !input.faultInjection.heaterFault &&
    input.actualDryerTempC < MAX_SAFE_DRYER_TEMP_C;

  const canTriggerCamera = safetyClear;

  // Mutual exclusion between Good and Defective sorting actuators
  const manualConflict =
    input.mode === 'MANUAL' &&
    input.manualCommands.goodSortingActuator &&
    input.manualCommands.defectiveSortingActuator;
  if (manualConflict) {
    reasons.push('SORTER INTERLOCK: Good and Defective diverters cannot actuate simultaneously');
  }

  const canActuateGoodSorter =
    safetyClear && !(input.mode === 'MANUAL' && input.manualCommands.defectiveSortingActuator);
  const canActuateDefectiveSorter =
    safetyClear && !(input.mode === 'MANUAL' && input.manualCommands.goodSortingActuator);

  return {
    canStartAuto,
    canRunFeedMotor,
    canRunConveyorMotor,
    canRunPrintingMotor,
    canRunDryerHeater,
    canTriggerCamera,
    canActuateGoodSorter,
    canActuateDefectiveSorter,
    activeBlockReasons: reasons,
  };
}
