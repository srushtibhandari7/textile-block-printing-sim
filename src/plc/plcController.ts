import {
  ActuatorState,
  DefectType,
  FabricPiece,
  FaultInjectionFlags,
  InterlockStatus,
  MachineSnapshot,
  ManualCommands,
  OperatingMode,
  PLCState,
  PLC_STATE_LABELS,
  RejectionReason,
  SensorKey,
  SensorState,
  SimulationParameters,
  SortDecision,
  STATION_ZONES,
} from '../types/machineTypes';
import { AlarmManager } from './alarmManager';
import { FabricTracker } from './fabricTracker';
import { evaluateInterlocks } from './interlocks';
import { LadderEngine } from './ladderEngine';
import { simulateSensors } from './sensorSimulator';
import { evaluatePLCState } from './stateMachine';
import { DefectGenerator } from '../simulation/defectGenerator';
import { FabricGenerator } from '../simulation/fabricGenerator';
import { CountdownTimer } from '../simulation/processTimers';
import { PLCInputs } from '../types/ladderTypes';

const AMBIENT_TEMP_C = 25;
const ROLLER_CIRCUMFERENCE_M = 0.25;

export function createDefaultParameters(): SimulationParameters {
  return {
    conveyorSpeedMPerMin: 12,
    printingRollerRpm: 48,
    printingEnabled: true,
    heaterEnabled: true,
    dryerSetpointC: 120,
    dryingDurationMs: 2200,
    inspectionDelayMs: 550,
    sortingActuatorDelayMs: 350,
    fabricProductionIntervalMs: 3400,
    defectProbabilityPct: 15,
    injectedDefect: 'NONE',
    continuousDefectInjection: false,
    speedMultiplier: 1,
  };
}

export function createDefaultManualCommands(): ManualCommands {
  return {
    fabricFeedMotor: false,
    conveyorMotor: false,
    printingRollerMotor: false,
    dryerHeater: false,
    cameraTriggerPulse: false,
    goodSortingActuator: false,
    defectiveSortingActuator: false,
  };
}

export function createDefaultFaultInjection(): FaultInjectionFlags {
  return {
    failedSensor: null,
    cameraTimeoutFault: false,
    sortingActuatorTimeoutFault: false,
    heaterFault: false,
  };
}

export class PLCController {
  public readonly tracker = new FabricTracker();
  public readonly alarms = new AlarmManager();
  public readonly ladder = new LadderEngine();
  private readonly defectGenerator = new DefectGenerator();
  private readonly fabricGenerator = new FabricGenerator(
    this.tracker,
    this.defectGenerator
  );

  private mode: OperatingMode = 'AUTO';
  private running = false;
  private emergencyStopLatched = false;
  private emergencyStopReleased = true;
  private faultActive = false;
  private faultMessages: string[] = [];

  private actualDryerTempC = 25;
  private temperatureAlarm = false;
  private temperatureAlarmText: string | null = null;
  private inkLevelPct = 94;

  private encoderPulses = 0;
  private encoderDistanceAccumM = 0;
  private totalMetersFed = 0;
  private feedRollAngleDeg = 0;
  private printingRollerAngleDeg = 0;
  private conveyorOffsetPx = 0;

  private lastInspectionDecision: SortDecision = 'NONE';
  private lastDefectReason: RejectionReason = 'NONE';
  private lastInspectedPiece: FabricPiece | null = null;
  private inspectionCompleteSignal = false;

  private parameters: SimulationParameters = createDefaultParameters();
  private manualCommands: ManualCommands = createDefaultManualCommands();
  private faultInjection: FaultInjectionFlags = createDefaultFaultInjection();

  private simTimeMs = 0;
  private cycleCount = 0;

  // Momentary operator push-button signals for Ladder I0.0 / I0.1 / I0.3
  private startButtonPulse = false;
  private stopButtonPulse = false;
  private resetButtonPulse = false;
  private resetLadderCountersPending = false;

  // Timers & watchdogs
  private readonly decisionPulseTimer = new CountdownTimer();
  private readonly cycleCompletedPulseTimer = new CountdownTimer();
  private readonly goodSorterHoldTimer = new CountdownTimer();
  private readonly defectiveSorterHoldTimer = new CountdownTimer();
  private readonly goodBinPulseTimer = new CountdownTimer();
  private readonly rejectBinPulseTimer = new CountdownTimer();
  private readonly inspectionCompleteTimer = new CountdownTimer();
  private sensorMismatchWatchdogMs: Partial<Record<SensorKey, number>> = {};
  private sortActuatorTimeoutWatchdogMs = 0;

  private sensors: SensorState = simulateSensors({
    activePieces: [],
    encoderPulses: 0,
    goodBinPulseRemainingMs: 0,
    rejectBinPulseRemainingMs: 0,
    faultInjection: this.faultInjection,
  });

  private actuators: ActuatorState = {
    fabricFeedMotor: false,
    conveyorMotor: false,
    printingRollerMotor: false,
    dryerHeater: false,
    cameraTrigger: false,
    goodSortingActuator: false,
    defectiveSortingActuator: false,
  };

  private interlocks: InterlockStatus = evaluateInterlocks({
    emergencyStopLatched: false,
    faultActive: false,
    faultMessages: [],
    mode: 'AUTO',
    actuators: this.actuators,
    manualCommands: this.manualCommands,
    actualDryerTempC: this.actualDryerTempC,
    faultInjection: this.faultInjection,
  });

  private plcState: PLCState = PLCState.IDLE;

  constructor() {
    this.alarms.log(
      'INFO',
      'SYSTEM',
      'PLC-INIT',
      'PLC Control System initialized in IDLE state (Software Simulation)',
      0
    );
  }

  // ---- Operator & Test Controls ----

  public start(): boolean {
    if (this.emergencyStopLatched) {
      this.alarms.log(
        'WARNING',
        'SAFETY',
        'START-BLK-ESTOP',
        'Start blocked: Emergency Stop is latched. Release E-Stop and press RESET.',
        this.simTimeMs
      );
      return false;
    }

    if (this.faultActive) {
      this.alarms.log(
        'WARNING',
        'FAULT',
        'START-BLK-FAULT',
        `Start blocked: Active fault (${this.faultMessages[0] ?? 'Unknown'}). Press RESET first.`,
        this.simTimeMs
      );
      return false;
    }

    if (this.mode !== 'AUTO') {
      this.alarms.log(
        'WARNING',
        'SYSTEM',
        'START-BLK-MODE',
        'Start command applies to AUTO mode. Switch selector to AUTO or use Manual controls.',
        this.simTimeMs
      );
      return false;
    }

    if (!this.running) {
      this.startButtonPulse = true;
      this.refreshControlOutputs(0);
      this.startButtonPulse = false;
      this.alarms.log(
        'INFO',
        'SYSTEM',
        'SYS-START',
        'Production line STARTED in AUTOMATIC mode via PLC Ladder Logic (M0.0 latched).',
        this.simTimeMs
      );
    } else {
      this.refreshControlOutputs(0);
    }
    return this.running;
  }

  public stop(): void {
    if (this.running || this.mode === 'MANUAL') {
      this.stopButtonPulse = true;
      this.manualCommands = createDefaultManualCommands();
      this.refreshControlOutputs(0);
      this.stopButtonPulse = false;
      this.alarms.log(
        'INFO',
        'SYSTEM',
        'SYS-STOP',
        'Machine STOP commanded (I0.1). Ladder latch M0.0 reset and motors de-energized.',
        this.simTimeMs
      );
    }
  }

  public triggerEmergencyStop(): void {
    const alreadyLatched = this.emergencyStopLatched;
    this.emergencyStopLatched = true;
    this.emergencyStopReleased = false;
    this.running = false;
    this.manualCommands = createDefaultManualCommands();
    this.goodSorterHoldTimer.reset();
    this.defectiveSorterHoldTimer.reset();

    if (!alreadyLatched) {
      this.alarms.log(
        'CRITICAL',
        'SAFETY',
        'E-STOP',
        'EMERGENCY STOP ACTIVATED (I0.2=FALSE): Ladder Rung 12 tripped; motors, heater, and sorters OFF.',
        this.simTimeMs
      );
    }
    this.refreshControlOutputs(0);
  }

  public releaseEmergencyStop(): void {
    if (this.emergencyStopLatched && !this.emergencyStopReleased) {
      this.emergencyStopReleased = true;
      this.alarms.log(
        'WARNING',
        'SAFETY',
        'E-STOP-REL',
        'Emergency Stop mushroom released (I0.2=TRUE). Manual RESET (I0.3) required before restart.',
        this.simTimeMs
      );
      this.refreshControlOutputs(0);
    }
  }

  public resetFaults(): boolean {
    if (this.emergencyStopLatched && !this.emergencyStopReleased) {
      this.alarms.log(
        'WARNING',
        'SAFETY',
        'RESET-BLK',
        'Reset blocked: Physical E-Stop button must be released before resetting.',
        this.simTimeMs
      );
      return false;
    }

    const hadIssues =
      this.emergencyStopLatched || this.faultActive || this.faultMessages.length > 0;

    this.emergencyStopLatched = false;
    this.emergencyStopReleased = true;
    this.faultActive = false;
    this.faultMessages = [];
    this.sensorMismatchWatchdogMs = {};
    this.sortActuatorTimeoutWatchdogMs = 0;

    // Clear active fault injections that caused latch only if explicitly cleared or keep non-destructive
    if (this.faultInjection.heaterFault) {
      this.faultInjection = { ...this.faultInjection, heaterFault: false };
    }

    this.resetButtonPulse = true;
    this.refreshControlOutputs(0);
    this.resetButtonPulse = false;

    if (hadIssues) {
      this.alarms.log(
        'INFO',
        'SYSTEM',
        'PLC-RESET',
        'PLC fault & E-Stop interlocks reset (I0.3). System ready in IDLE.',
        this.simTimeMs
      );
    }

    return true;
  }

  public fullSystemReset(): void {
    this.running = false;
    this.emergencyStopLatched = false;
    this.emergencyStopReleased = true;
    this.faultActive = false;
    this.faultMessages = [];
    this.actualDryerTempC = AMBIENT_TEMP_C;
    this.temperatureAlarm = false;
    this.temperatureAlarmText = null;
    this.inkLevelPct = 94;
    this.encoderPulses = 0;
    this.encoderDistanceAccumM = 0;
    this.totalMetersFed = 0;
    this.feedRollAngleDeg = 0;
    this.printingRollerAngleDeg = 0;
    this.conveyorOffsetPx = 0;
    this.lastInspectionDecision = 'NONE';
    this.lastDefectReason = 'NONE';
    this.lastInspectedPiece = null;
    this.inspectionCompleteSignal = false;
    this.manualCommands = createDefaultManualCommands();
    this.faultInjection = createDefaultFaultInjection();
    this.simTimeMs = 0;
    this.cycleCount = 0;
    this.sensorMismatchWatchdogMs = {};
    this.sortActuatorTimeoutWatchdogMs = 0;
    this.decisionPulseTimer.reset();
    this.cycleCompletedPulseTimer.reset();
    this.goodSorterHoldTimer.reset();
    this.defectiveSorterHoldTimer.reset();
    this.goodBinPulseTimer.reset();
    this.rejectBinPulseTimer.reset();
    this.inspectionCompleteTimer.reset();
    this.tracker.reset();
    this.fabricGenerator.reset();
    this.defectGenerator.resetSeed();
    this.ladder.reset();
    this.alarms.reset();
    this.alarms.log(
      'INFO',
      'SYSTEM',
      'SYS-REINIT',
      'Full simulation & PLC ladder logic reset completed.',
      0
    );
    this.resetButtonPulse = true;
    this.resetLadderCountersPending = true;
    this.refreshControlOutputs(0);
    this.resetButtonPulse = false;
    this.resetLadderCountersPending = false;
  }

  public setMode(mode: OperatingMode): void {
    if (this.mode === mode) return;
    this.running = false;
    this.manualCommands = createDefaultManualCommands();
    this.mode = mode;
    this.alarms.log(
      'INFO',
      'SYSTEM',
      'MODE-CHG',
      `Operating mode switched to ${mode}.`,
      this.simTimeMs
    );
    this.refreshControlOutputs();
  }

  public updateParameters(patch: Partial<SimulationParameters>): void {
    this.parameters = { ...this.parameters, ...patch };
    // Auto-sync roller RPM if user adjusts conveyor speed unless explicitly overridden in same patch
    if (
      patch.conveyorSpeedMPerMin !== undefined &&
      patch.printingRollerRpm === undefined
    ) {
      this.parameters.printingRollerRpm = Math.round(
        patch.conveyorSpeedMPerMin / ROLLER_CIRCUMFERENCE_M
      );
    }
  }

  public setManualCommand<K extends keyof ManualCommands>(
    key: K,
    value: ManualCommands[K]
  ): void {
    if (this.mode !== 'MANUAL') return;
    if (this.emergencyStopLatched || this.faultActive) {
      this.alarms.log(
        'WARNING',
        'SAFETY',
        'MAN-INTERLOCK',
        `Manual command "${key}" blocked by active safety interlock.`,
        this.simTimeMs
      );
      return;
    }

    // Enforce mutual exclusion between manual sorters
    if (key === 'goodSortingActuator' && value) {
      this.manualCommands.defectiveSortingActuator = false;
    } else if (key === 'defectiveSortingActuator' && value) {
      this.manualCommands.goodSortingActuator = false;
    }

    this.manualCommands[key] = value;

    // If conveyor stopped in manual mode, stop printing roller via interlock
    if (key === 'conveyorMotor' && !value && this.manualCommands.printingRollerMotor) {
      this.manualCommands.printingRollerMotor = false;
      this.alarms.log(
        'INFO',
        'SYSTEM',
        'PRINT-INTERLOCK',
        'Printing roller stopped automatically because conveyor stopped.',
        this.simTimeMs
      );
    }

    // Manual camera trigger scans piece currently in camera zone
    if (key === 'cameraTriggerPulse' && value) {
      const piece = this.tracker
        .getActivePieces()
        .find(
          (p) =>
            p.positionM >= STATION_ZONES.cameraZoneStartM &&
            p.positionM <= STATION_ZONES.cameraZoneEndM &&
            p.inspectionStatus === 'PENDING'
        );
      if (piece) {
        piece.inspectionStatus = 'INSPECTING';
        piece.inspectionElapsedMs = 0;
        this.alarms.log(
          'INFO',
          'INSPECTION',
          'CAM-MAN',
          `Manual camera trigger initiated for ${piece.label}.`,
          this.simTimeMs
        );
      }
    }

    this.refreshControlOutputs();
  }

  public spawnManualFabricPiece(): void {
    if (this.emergencyStopLatched || this.faultActive) return;
    const { spawned, consumedOneShot } = this.fabricGenerator.spawnManualPiece(
      this.parameters,
      this.simTimeMs
    );
    if (consumedOneShot) {
      this.parameters.injectedDefect = 'NONE';
    }
    this.alarms.log(
      'INFO',
      'PRODUCTION',
      'FAB-FEED-MAN',
      `Manual fabric sheet ${spawned.label} fed onto conveyor.`,
      this.simTimeMs
    );
    this.refreshControlOutputs();
  }

  public setFaultInjection(patch: Partial<FaultInjectionFlags>): void {
    this.faultInjection = { ...this.faultInjection, ...patch };
    if (patch.heaterFault) {
      this.raiseFault('HTR-FAULT', 'Dryer heater thermal fault detected.');
    }
    this.refreshControlOutputs();
  }

  public injectDefect(defect: DefectType, continuous = false): void {
    this.parameters.injectedDefect = defect;
    this.parameters.continuousDefectInjection = continuous;
    this.alarms.log(
      'WARNING',
      'PRODUCTION',
      'DEF-INJECT',
      defect === 'NONE'
        ? 'Defect injection cleared (Normal print mode).'
        : `Defect injection armed (${continuous ? 'Continuous' : 'Next piece'}): ${defect}.`,
      this.simTimeMs
    );
  }

  public setDryerTempForTest(tempC: number): void {
    this.actualDryerTempC = tempC;
  }

  public preheatDryer(): void {
    this.actualDryerTempC = this.parameters.dryerSetpointC;
  }

  // ---- Main PLC Scan Cycle ----

  public step(rawDtMs: number): void {
    const dtMs = Math.min(Math.max(rawDtMs, 0), 100) * this.parameters.speedMultiplier;
    if (dtMs <= 0) return;

    const dtSec = dtMs / 1000;
    this.simTimeMs += dtMs;

    // Tick internal pulse/hold timers
    this.decisionPulseTimer.tick(dtMs);
    this.cycleCompletedPulseTimer.tick(dtMs);
    this.goodSorterHoldTimer.tick(dtMs);
    this.defectiveSorterHoldTimer.tick(dtMs);
    this.goodBinPulseTimer.tick(dtMs);
    this.rejectBinPulseTimer.tick(dtMs);
    this.inspectionCompleteTimer.tick(dtMs);
    this.inspectionCompleteSignal = this.inspectionCompleteTimer.isActive();

    // Reset momentary manual camera trigger pulse after one scan
    if (this.mode === 'MANUAL' && this.manualCommands.cameraTriggerPulse) {
      this.manualCommands.cameraTriggerPulse = false;
    }

    // 1. Evaluate Interlocks & Ladder Logic scan (pre-step)
    this.refreshControlOutputs(0);

    // 2. Update Dryer Thermal Model (runs even when motors stopped)
    this.updateDryerTemperature(dtSec);

    // 3. Auto Fabric Feeding driven by PLC Output Q0.0 (actuators.fabricFeedMotor)
    if (this.mode === 'AUTO' && this.running && this.actuators.fabricFeedMotor) {
      const { spawned, consumedOneShot } = this.fabricGenerator.stepAutoFeed(
        dtMs,
        this.actuators.fabricFeedMotor,
        this.parameters,
        this.simTimeMs
      );
      if (consumedOneShot) {
        this.parameters.injectedDefect = 'NONE';
      }
      if (spawned) {
        this.alarms.log(
          'INFO',
          'PRODUCTION',
          'FAB-DET',
          `Fabric detected at feeder: ${spawned.label}`,
          this.simTimeMs
        );
      }
    }

    // 4. Advance Conveyor, Rollers, and Process Stations driven by Q0.0, Q0.1, Q0.2
    const speedMPerSec = this.actuators.conveyorMotor
      ? this.parameters.conveyorSpeedMPerMin / 60
      : 0;
    const deltaM = speedMPerSec * dtSec;

    if (deltaM > 0) {
      this.totalMetersFed += deltaM;
      this.encoderDistanceAccumM += deltaM;
      while (this.encoderDistanceAccumM >= 0.05) {
        this.encoderPulses += 1;
        this.encoderDistanceAccumM -= 0.05;
      }
      this.conveyorOffsetPx = (this.conveyorOffsetPx + deltaM * 250) % 40;
    }

    if (this.actuators.fabricFeedMotor && deltaM > 0) {
      this.feedRollAngleDeg = (this.feedRollAngleDeg + deltaM * 180) % 360;
    }

    if (this.actuators.printingRollerMotor) {
      const degPerSec = (this.parameters.printingRollerRpm / 60) * 360;
      this.printingRollerAngleDeg =
        (this.printingRollerAngleDeg + degPerSec * dtSec) % 360;
    }

    // 5. Process every active FabricPiece independently along the line
    this.processPieces(dtMs, deltaM);

    // 6. Simulate physical sensors (after piece movements)
    this.sensors = simulateSensors({
      activePieces: this.tracker.getActivePieces(),
      encoderPulses: this.encoderPulses,
      goodBinPulseRemainingMs: this.goodBinPulseTimer.getRemainingMs(),
      rejectBinPulseRemainingMs: this.rejectBinPulseTimer.getRemainingMs(),
      faultInjection: this.faultInjection,
    });

    // 7. Monitor Sensor Failures & Watchdogs
    this.monitorSensorHealth(dtMs);

    // 8. Execute full Ladder Logic Scan Cycle (advances TON/TOF/TP/CTU/CTD/CTUD) & update State Machine
    this.refreshControlOutputs(dtMs);
  }

  private updateDryerTemperature(dtSec: number): void {
    const heaterActive =
      this.actuators.dryerHeater &&
      (this.mode === 'MANUAL' || this.parameters.heaterEnabled);

    if (heaterActive) {
      // Realistic thermal approach toward setpoint + slight overshoot margin
      const target = this.parameters.dryerSetpointC;
      const diff = target - this.actualDryerTempC;
      const rate = diff > 15 ? 20 : Math.max(diff * 1.4, 0);
      this.actualDryerTempC = Math.min(target + 0.4, this.actualDryerTempC + rate * dtSec);
    } else {
      // Natural cooling toward ambient 25°C
      const coolingDiff = this.actualDryerTempC - AMBIENT_TEMP_C;
      if (coolingDiff > 0.05) {
        const coolRate = Math.max(coolingDiff * 0.08, 1.2);
        this.actualDryerTempC = Math.max(
          AMBIENT_TEMP_C,
          this.actualDryerTempC - coolRate * dtSec
        );
      }
    }

    // Temperature alarm checks
    const pieceInDryer = this.tracker
      .getActivePieces()
      .some(
        (p) =>
          p.positionM >= STATION_ZONES.dryerStartM &&
          p.positionM <= STATION_ZONES.dryerEndM
      );

    if (this.faultInjection.heaterFault || this.actualDryerTempC >= 195) {
      this.temperatureAlarm = true;
      this.temperatureAlarmText = 'OVER-TEMP / HEATER FAULT';
    } else if (
      (this.running || pieceInDryer) &&
      this.actualDryerTempC < this.parameters.dryerSetpointC - 5
    ) {
      this.temperatureAlarm = true;
      this.temperatureAlarmText = `LOW TEMP (${this.actualDryerTempC.toFixed(1)}°C < ${this.parameters.dryerSetpointC}°C)`;
    } else {
      this.temperatureAlarm = false;
      this.temperatureAlarmText = null;
    }
  }

  private processPieces(dtMs: number, deltaM: number): void {
    const pieces = this.tracker.getActivePieces();

    for (const piece of pieces) {
      // Advance along conveyor if not already diverting into bin
      if (!piece.sortingInitiated) {
        piece.positionM += deltaM;
      }

      // ---- STATION 2: PATTERNED ROLLER PRINTING ----
      if (
        piece.positionM >= STATION_ZONES.printZoneStartM &&
        piece.positionM <= STATION_ZONES.printZoneEndM
      ) {
        if (this.actuators.printingRollerMotor && this.parameters.printingEnabled) {
          const zoneSpan = STATION_ZONES.printZoneEndM - STATION_ZONES.printZoneStartM;
          const progressPct = Math.min(
            100,
            Math.max(
              0,
              ((piece.positionM - STATION_ZONES.printZoneStartM) / (zoneSpan * 0.78)) * 100
            )
          );
          piece.printedCoverage = Math.max(piece.printedCoverage, progressPct);

          if (!piece.printed && piece.printedCoverage >= 95) {
            piece.printed = true;
            this.inkLevelPct = Math.max(5, Number((this.inkLevelPct - 0.3).toFixed(1)));
            // If roller speed is heavily out of sync, induce misalignment automatically
            if (!this.isPrintingSynchronized() && piece.printDefect === 'NONE') {
              piece.printDefect = 'MISALIGNMENT';
              piece.misalignmentOffset = 7;
            }
            this.alarms.log(
              'INFO',
              'PRODUCTION',
              'PRINT-DONE',
              `Printing completed for ${piece.label}${piece.printDefect !== 'NONE' ? ` (${piece.printDefect})` : ''}.`,
              this.simTimeMs
            );
          }
        }
      }

      // ---- STATION 3: AUTOMATIC DRYING ----
      if (
        piece.positionM >= STATION_ZONES.dryerStartM &&
        piece.positionM <= STATION_ZONES.dryerEndM
      ) {
        const tempValid =
          this.actualDryerTempC >= this.parameters.dryerSetpointC - 5 &&
          !this.faultInjection.heaterFault;

        if (tempValid && deltaM >= 0) {
          piece.dryingTimeMs += dtMs;
          piece.dryingProgress = Math.min(
            100,
            (piece.dryingTimeMs / Math.max(this.parameters.dryingDurationMs, 100)) * 100
          );

          if (!piece.dried && piece.dryingTimeMs >= this.parameters.dryingDurationMs) {
            piece.dried = true;
            this.alarms.log(
              'INFO',
              'PRODUCTION',
              'DRY-DONE',
              `Drying completed for ${piece.label} at ${this.actualDryerTempC.toFixed(1)}°C.`,
              this.simTimeMs
            );
          }
        }
      }

      // ---- STATION 4 & 5: QUALITY INSPECTION CAMERA & DECISION ----
      if (
        piece.positionM >= STATION_ZONES.cameraZoneStartM &&
        piece.positionM <= STATION_ZONES.sortZoneStartM
      ) {
        if (
          piece.inspectionStatus === 'PENDING' &&
          piece.positionM >= STATION_ZONES.cameraTriggerMinM &&
          (this.mode === 'AUTO' || this.manualCommands.cameraTriggerPulse)
        ) {
          piece.inspectionStatus = 'INSPECTING';
          piece.inspectionElapsedMs = 0;
        }

        if (piece.inspectionStatus === 'INSPECTING') {
          piece.inspectionElapsedMs += dtMs;
          const timeoutLimitMs = Math.max(this.parameters.inspectionDelayMs * 3, 1800);

          if (
            this.faultInjection.cameraTimeoutFault &&
            piece.inspectionElapsedMs >= timeoutLimitMs
          ) {
            piece.inspectionStatus = 'TIMEOUT';
            piece.sortDecision = 'DEFECTIVE';
            piece.defectReason = 'INSPECTION_TIMEOUT';
            this.lastInspectionDecision = 'DEFECTIVE';
            this.lastDefectReason = 'INSPECTION_TIMEOUT';
            this.lastInspectedPiece = { ...piece };
            this.raiseFault(
              'CAM-TIMEOUT',
              `Camera inspection timeout on ${piece.label}. Fabric rejected and line halted.`
            );
          } else if (
            !this.faultInjection.cameraTimeoutFault &&
            piece.inspectionElapsedMs >= this.parameters.inspectionDelayMs
          ) {
            this.evaluatePieceQuality(piece);
          }
        }
      }

      // ---- STATION 6 & 7: AUTOMATIC SORTING MECHANISM ----
      if (piece.positionM >= STATION_ZONES.sortZoneStartM && !piece.sortingInitiated) {
        // Interlock: sorting must only happen after valid inspection decision
        if (piece.sortDecision !== 'GOOD' && piece.sortDecision !== 'DEFECTIVE') {
          if (piece.positionM >= STATION_ZONES.sortZoneEndM) {
            piece.sortDecision = 'DEFECTIVE';
            piece.defectReason =
              piece.inspectionStatus === 'TIMEOUT'
                ? 'INSPECTION_TIMEOUT'
                : 'DRYING_INCOMPLETE';
            this.raiseFault(
              'SORT-NO-DECISION',
              `Safety interlock: ${piece.label} reached sorting gate without valid inspection decision.`
            );
          }
          continue;
        }

        if (this.faultInjection.sortingActuatorTimeoutFault) {
          this.sortActuatorTimeoutWatchdogMs += dtMs;
          if (
            this.sortActuatorTimeoutWatchdogMs >=
            this.parameters.sortingActuatorDelayMs + 500
          ) {
            this.raiseFault(
              'SORT-ACT-TIMEOUT',
              `Sorting actuator timeout while attempting to sort ${piece.label}.`
            );
          }
          continue;
        }

        this.sortActuatorTimeoutWatchdogMs = 0;
        piece.sortingInitiated = true;
        piece.targetBin =
          piece.sortDecision === 'GOOD' ? 'GOOD_BIN' : 'REJECT_BIN';

        if (piece.targetBin === 'GOOD_BIN') {
          this.goodSorterHoldTimer.trigger(this.parameters.sortingActuatorDelayMs);
        } else {
          this.defectiveSorterHoldTimer.trigger(this.parameters.sortingActuatorDelayMs);
        }
      }

      if (piece.sortingInitiated && !piece.sorted) {
        const dropDuration = Math.max(this.parameters.sortingActuatorDelayMs, 220);
        piece.binDropProgress = Math.min(1, piece.binDropProgress + dtMs / dropDuration);

        if (piece.binDropProgress >= 1) {
          const committed = this.tracker.commitSortedPiece(piece, piece.targetBin);
          if (committed) {
            this.cycleCount += 1;
            this.cycleCompletedPulseTimer.trigger(300);

            if (piece.targetBin === 'GOOD_BIN') {
              this.goodBinPulseTimer.trigger(320);
              this.alarms.log(
                'INFO',
                'SORTING',
                'SORT-GOOD',
                `${piece.label} diverted to GOOD Fabric Bin (GREEN).`,
                this.simTimeMs
              );
            } else {
              this.rejectBinPulseTimer.trigger(320);
              this.alarms.log(
                'WARNING',
                'SORTING',
                'SORT-REJECT',
                `${piece.label} diverted to DEFECTIVE Fabric Bin (RED) — Reason: ${piece.defectReason}.`,
                this.simTimeMs
              );
            }
          }
        }
      }
    }

    this.tracker.removeSortedCompletedPieces();
  }

  private evaluatePieceQuality(piece: FabricPiece): void {
    let reason: RejectionReason = 'NONE';

    if (!piece.printed) {
      reason = 'PRINTING_DISABLED';
    } else if (piece.printDefect !== 'NONE') {
      reason = piece.printDefect;
    } else if (!piece.dried) {
      reason = 'DRYING_INCOMPLETE';
    }

    if (reason === 'NONE') {
      piece.inspectionStatus = 'GOOD';
      piece.sortDecision = 'GOOD';
      piece.defectReason = 'NONE';
      this.alarms.log(
        'INFO',
        'INSPECTION',
        'INSP-GOOD',
        `Inspection GOOD / ACCEPT for ${piece.label}.`,
        this.simTimeMs
      );
    } else {
      piece.inspectionStatus = 'BAD';
      piece.sortDecision = 'DEFECTIVE';
      piece.defectReason = reason;
      this.alarms.log(
        'WARNING',
        'INSPECTION',
        'INSP-BAD',
        `Inspection BAD / REJECT for ${piece.label}: ${reason}.`,
        this.simTimeMs
      );
    }

    this.lastInspectionDecision = piece.sortDecision;
    this.lastDefectReason = reason;
    this.lastInspectedPiece = { ...piece };
    this.inspectionCompleteTimer.trigger(380);
    this.decisionPulseTimer.trigger(320);
  }

  private monitorSensorHealth(dtMs: number): void {
    if (!this.actuators.conveyorMotor && !this.running) return;

    const pieces = this.tracker.getActivePieces();
    const checks: Array<{ key: SensorKey; minM: number; maxM: number; label: string }> = [
      {
        key: 'fabricPresenceSensor',
        minM: STATION_ZONES.presenceSensorMinM + 0.04,
        maxM: STATION_ZONES.presenceSensorMaxM - 0.04,
        label: 'Fabric Presence Sensor',
      },
      {
        key: 'printingPositionSensor',
        minM: STATION_ZONES.printSensorMinM + 0.04,
        maxM: STATION_ZONES.printSensorMaxM - 0.04,
        label: 'Printing Position Sensor',
      },
      {
        key: 'dryerEntrySensor',
        minM: STATION_ZONES.dryerEntrySensorMinM + 0.03,
        maxM: STATION_ZONES.dryerEntrySensorMaxM - 0.03,
        label: 'Dryer Entry Sensor',
      },
      {
        key: 'dryerExitSensor',
        minM: STATION_ZONES.dryerExitSensorMinM + 0.03,
        maxM: STATION_ZONES.dryerExitSensorMaxM - 0.03,
        label: 'Dryer Exit Sensor',
      },
      {
        key: 'cameraTriggerSensor',
        minM: STATION_ZONES.cameraTriggerMinM + 0.03,
        maxM: STATION_ZONES.cameraTriggerMaxM - 0.03,
        label: 'Camera Trigger Sensor',
      },
      {
        key: 'sortingPositionSensor',
        minM: STATION_ZONES.sortSensorMinM + 0.03,
        maxM: STATION_ZONES.sortSensorMaxM - 0.03,
        label: 'Sorting Position Sensor',
      },
    ];

    for (const check of checks) {
      const pieceExpected = pieces.some(
        (p) => !p.sortingInitiated && p.positionM >= check.minM && p.positionM <= check.maxM
      );

      if (pieceExpected && !this.sensors[check.key]) {
        const prev = this.sensorMismatchWatchdogMs[check.key] ?? 0;
        const next = prev + dtMs;
        this.sensorMismatchWatchdogMs[check.key] = next;
        if (next >= 120) {
          this.raiseFault(
            'SNS-FAIL',
            `Sensor fault: ${check.label} (${check.key}) failed to activate while fabric present.`
          );
          break;
        }
      } else {
        this.sensorMismatchWatchdogMs[check.key] = 0;
      }
    }
  }

  private raiseFault(code: string, message: string): void {
    this.faultActive = true;
    this.running = false;
    if (!this.faultMessages.includes(message)) {
      this.faultMessages = [message, ...this.faultMessages];
      this.alarms.log('CRITICAL', 'FAULT', code, message, this.simTimeMs);
    }
  }

  private isPrintingSynchronized(): boolean {
    if (!this.parameters.printingEnabled) return true;
    const expectedRpm =
      this.parameters.conveyorSpeedMPerMin / ROLLER_CIRCUMFERENCE_M;
    if (expectedRpm <= 0) return true;
    return (
      Math.abs(this.parameters.printingRollerRpm - expectedRpm) <=
      expectedRpm * 0.25
    );
  }

  private buildPLCInputs(): PLCInputs {
    const dryerTempOk =
      this.actualDryerTempC >= this.parameters.dryerSetpointC - 5 &&
      !this.faultInjection.heaterFault &&
      this.actualDryerTempC < 195;

    return {
      'I0.0': this.startButtonPulse,
      'I0.1': this.stopButtonPulse,
      'I0.2': !this.emergencyStopLatched || this.emergencyStopReleased ? !this.emergencyStopLatched || this.emergencyStopReleased : false,
      'I0.3': this.resetButtonPulse,
      'I0.4': this.sensors.fabricPresenceSensor,
      'I0.5': this.sensors.printingPositionSensor,
      'I0.6': this.sensors.dryerEntrySensor,
      'I0.7': this.sensors.dryerExitSensor,
      'I1.0': this.sensors.cameraTriggerSensor,
      'I1.1': this.sensors.inspectionCompleteSensor || this.inspectionCompleteSignal,
      'I1.2': this.sensors.sortingPositionSensor,
      'I1.3': this.sensors.goodBinSensor,
      'I1.4': this.sensors.rejectBinSensor,
      'I1.5': dryerTempOk,
    };
  }

  private refreshControlOutputs(dtMs = 0): void {
    const activePieces = this.tracker.getActivePieces();
    const inputs = this.buildPLCInputs();

    // Note: I0.2 is TRUE only when safety chain is healthy (not tripped/unreleased).
    // When E-Stop mushroom is pressed (emergencyStopLatched && !emergencyStopReleased), I0.2 is FALSE.
    // Once released, I0.2 is TRUE again while M1.6 (Reset Required Latch) blocks Rung 1 until I0.3 Reset!
    inputs['I0.2'] = !(this.emergencyStopLatched && !this.emergencyStopReleased);

    const heaterDemand =
      this.parameters.heaterEnabled &&
      this.actualDryerTempC < this.parameters.dryerSetpointC + 1.0 &&
      !this.faultInjection.heaterFault &&
      this.actualDryerTempC < 195;

    const fabricApproachingOrInPrint = activePieces.some(
      (p) =>
        p.positionM >= STATION_ZONES.presenceSensorMinM &&
        p.positionM <= STATION_ZONES.printZoneEndM
    );

    const pieceInDryer = activePieces.some(
      (p) =>
        p.positionM >= STATION_ZONES.dryerStartM &&
        p.positionM <= STATION_ZONES.dryerEndM
    );

    const dryerExitedReadyForCam = activePieces.some(
      (p) =>
        p.positionM >= STATION_ZONES.dryerExitSensorMinM &&
        p.positionM <= STATION_ZONES.cameraZoneEndM
    );

    const pieceInspecting = activePieces.some(
      (p) =>
        p.inspectionStatus === 'INSPECTING' &&
        p.positionM >= STATION_ZONES.cameraZoneStartM &&
        p.positionM <= STATION_ZONES.sortZoneStartM
    );

    const pieceInCamOrSort =
      activePieces.find(
        (p) =>
          p.positionM >= STATION_ZONES.cameraZoneStartM &&
          p.positionM <= STATION_ZONES.sortZoneEndM &&
          (p.inspectionStatus === 'GOOD' || p.inspectionStatus === 'BAD')
      ) ?? this.lastInspectedPiece;

    const pieceAtCamOrSortHasDefect = pieceInCamOrSort
      ? !pieceInCamOrSort.printed || pieceInCamOrSort.printDefect !== 'NONE'
      : false;
    const pieceAtCamOrSortDriedOk = pieceInCamOrSort ? pieceInCamOrSort.dried : false;

    const pieceAtSort = activePieces.find(
      (p) =>
        !p.sorted &&
        p.positionM >= STATION_ZONES.sortSensorMinM &&
        p.positionM <= STATION_ZONES.sortZoneEndM
    );

    const goodPieceAtSortGate =
      pieceAtSort?.sortDecision === 'GOOD' ||
      activePieces.some((p) => p.sortingInitiated && p.targetBin === 'GOOD_BIN' && !p.sorted);
    const defectivePieceAtSortGate =
      pieceAtSort?.sortDecision === 'DEFECTIVE' ||
      activePieces.some((p) => p.sortingInitiated && p.targetBin === 'REJECT_BIN' && !p.sorted);

    // Execute deterministic IEC 61131-3 PLC Ladder Logic scan cycle
    const ladderOut = this.ladder.executeScanCycle({
      dtMs,
      inputs,
      autoMode: this.mode === 'AUTO',
      printingEnabled: this.parameters.printingEnabled,
      heaterDemand,
      fabricApproachingOrInPrint,
      pieceInDryer,
      dryerExitedReadyForCam,
      pieceInspecting,
      pieceAtCamOrSortHasDefect,
      pieceAtCamOrSortDriedOk,
      goodPieceAtSortGate,
      defectivePieceAtSortGate,
      processFaultLatched: this.faultActive,
      manualCommands: {
        feed: this.manualCommands.fabricFeedMotor,
        conveyor: this.manualCommands.conveyorMotor,
        print: this.manualCommands.printingRollerMotor,
        heater: this.manualCommands.dryerHeater,
        camera: this.manualCommands.cameraTriggerPulse,
        goodSort: this.manualCommands.goodSortingActuator,
        rejectSort: this.manualCommands.defectiveSortingActuator,
      },
      presets: {
        dryingDurationMs: this.parameters.dryingDurationMs,
        inspectionDelayMs: this.parameters.inspectionDelayMs,
        sortingDelayMs: this.parameters.sortingActuatorDelayMs,
        batchTarget: 20,
      },
      resetCounters: this.resetLadderCountersPending,
    });

    const ladderSnap = this.ladder.getSnapshot();
    this.running = this.mode === 'AUTO' && ladderSnap.memory['M0.0'];

    // Single source of truth: machine actuators come directly from Ladder Logic outputs Q0.0..Q0.6
    this.actuators = {
      fabricFeedMotor: ladderOut['Q0.0'],
      conveyorMotor: ladderOut['Q0.1'],
      printingRollerMotor: ladderOut['Q0.2'],
      dryerHeater: ladderOut['Q0.3'],
      cameraTrigger: ladderOut['Q0.4'],
      goodSortingActuator: ladderOut['Q0.5'],
      defectiveSortingActuator: ladderOut['Q0.6'],
    };

    this.interlocks = evaluateInterlocks({
      emergencyStopLatched: this.emergencyStopLatched,
      faultActive: this.faultActive,
      faultMessages: this.faultMessages,
      mode: this.mode,
      actuators: this.actuators,
      manualCommands: this.manualCommands,
      actualDryerTempC: this.actualDryerTempC,
      faultInjection: this.faultInjection,
    });

    this.plcState = evaluatePLCState({
      emergencyStopLatched: this.emergencyStopLatched,
      faultActive: this.faultActive,
      mode: this.mode,
      running: this.running,
      sensors: this.sensors,
      actuators: this.actuators,
      activePieces,
      decisionPulseMs: this.decisionPulseTimer.getRemainingMs(),
      cycleCompletedPulseMs: this.cycleCompletedPulseTimer.getRemainingMs(),
    });
  }

  public getSnapshot(): MachineSnapshot {
    return {
      plcState: this.plcState,
      plcStateLabel: PLC_STATE_LABELS[this.plcState],
      mode: this.mode,
      running: this.running,
      emergencyStopLatched: this.emergencyStopLatched,
      emergencyStopReleased: this.emergencyStopReleased,
      faultActive: this.faultActive,
      faultMessages: [...this.faultMessages],
      actualDryerTempC: Number(this.actualDryerTempC.toFixed(1)),
      temperatureAlarm: this.temperatureAlarm,
      temperatureAlarmText: this.temperatureAlarmText,
      printingSynchronized: this.isPrintingSynchronized(),
      inkLevelPct: this.inkLevelPct,
      encoderPulses: this.encoderPulses,
      totalMetersFed: Number(this.totalMetersFed.toFixed(2)),
      feedRollAngleDeg: this.feedRollAngleDeg,
      printingRollerAngleDeg: this.printingRollerAngleDeg,
      conveyorOffsetPx: this.conveyorOffsetPx,
      inspectionBusy: this.tracker
        .getActivePieces()
        .some((p) => p.inspectionStatus === 'INSPECTING'),
      inspectionCompleteSignal: this.inspectionCompleteSignal,
      lastInspectionDecision: this.lastInspectionDecision,
      lastDefectReason: this.lastDefectReason,
      lastInspectedPiece: this.lastInspectedPiece
        ? { ...this.lastInspectedPiece }
        : null,
      activePieces: this.tracker.getActivePieces().map((p) => ({ ...p })),
      recentBinnedPieces: this.tracker
        .getRecentBinnedPieces()
        .map((p) => ({ ...p })),
      sensors: { ...this.sensors },
      actuators: { ...this.actuators },
      manualCommands: { ...this.manualCommands },
      parameters: { ...this.parameters },
      faultInjection: { ...this.faultInjection },
      interlocks: { ...this.interlocks },
      counters: this.tracker.getCounters(),
      alarms: [...this.alarms.getEvents()],
      simTimeMs: Math.round(this.simTimeMs),
      cycleCount: this.cycleCount,
      ladder: this.ladder.getSnapshot(),
    };
  }
}
