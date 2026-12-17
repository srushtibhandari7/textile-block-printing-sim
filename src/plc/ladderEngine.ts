import {
  LadderBlockNode,
  LadderCoilMode,
  LadderCoilNode,
  LadderContactNode,
  LadderOperand,
  LadderParallelBranch,
  LadderProgramSnapshot,
  LadderRung,
  LadderSeriesElement,
  LadderSeriesNode,
  PLCCounterState,
  PLCInputs,
  PLCMemory,
  PLCMemoryAddress,
  PLCOutputAddress,
  PLCOutputs,
  PLCTimerState,
} from '../types/ladderTypes';
import {
  createCounter,
  createTimer,
  evalCTD,
  evalCTU,
  evalCTUD,
  evalTOF,
  evalTON,
  evalTP,
} from './ladderInstructions';

export interface LadderScanContext {
  dtMs: number;
  inputs: PLCInputs;
  autoMode: boolean;
  printingEnabled: boolean;
  heaterDemand: boolean;
  fabricApproachingOrInPrint: boolean;
  pieceInDryer: boolean;
  dryerExitedReadyForCam: boolean;
  pieceInspecting: boolean;
  pieceAtCamOrSortHasDefect: boolean;
  pieceAtCamOrSortDriedOk: boolean;
  goodPieceAtSortGate: boolean;
  defectivePieceAtSortGate: boolean;
  processFaultLatched: boolean;
  manualCommands: {
    feed: boolean;
    conveyor: boolean;
    print: boolean;
    heater: boolean;
    camera: boolean;
    goodSort: boolean;
    rejectSort: boolean;
  };
  presets: {
    dryingDurationMs: number;
    inspectionDelayMs: number;
    sortingDelayMs: number;
    batchTarget: number;
  };
  resetCounters: boolean;
}

export function createInitialInputs(): PLCInputs {
  return {
    'I0.0': false,
    'I0.1': false,
    'I0.2': true, // Healthy safety chain by default
    'I0.3': false,
    'I0.4': false,
    'I0.5': false,
    'I0.6': false,
    'I0.7': false,
    'I1.0': false,
    'I1.1': false,
    'I1.2': false,
    'I1.3': false,
    'I1.4': false,
    'I1.5': false,
  };
}

export function createInitialOutputs(): PLCOutputs {
  return {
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
  };
}

export function createInitialMemory(): PLCMemory {
  return {
    'M0.0': false,
    'M0.1': true,
    'M0.2': false,
    'M0.3': false,
    'M0.4': false,
    'M0.5': false,
    'M0.6': false,
    'M0.7': false,
    'M1.0': false,
    'M1.1': false,
    'M1.2': false,
    'M1.3': false,
    'M1.4': true,
    'M1.5': true,
    'M1.6': false,
    'M1.7': false,
    'M2.0': false,
    'M2.1': false,
    'M2.2': false,
    'M2.3': false,
    'M2.4': false,
    'M2.5': false,
    'M2.6': false,
    'M2.7': false,
    'M3.0': false,
  };
}

export class LadderEngine {
  private scanCount = 0;
  private lastScanDurationMs = 0;
  private inputs: PLCInputs = createInitialInputs();
  private outputs: PLCOutputs = createInitialOutputs();
  private memory: PLCMemory = createInitialMemory();

  private timers: Record<string, PLCTimerState> = {
    TON_DRY: createTimer('TON_DRY', 'TON', 'Drying Dwell', 2200),
    TON_INSP: createTimer('TON_INSP', 'TON', 'Cam Scan', 550),
    TOF_GOOD_SORT: createTimer('TOF_GOOD_SORT', 'TOF', 'Good Gate', 350),
    TOF_REJ_SORT: createTimer('TOF_REJ_SORT', 'TOF', 'Reject Gate', 350),
    TP_CYCLE_DONE: createTimer('TP_CYCLE_DONE', 'TP', 'Cycle Pulse', 320),
  };

  private counters: Record<string, PLCCounterState> = {
    CTU_GOOD: createCounter('CTU_GOOD', 'CTU', 'Good Count', 100),
    CTU_REJECT: createCounter('CTU_REJECT', 'CTU', 'Reject Count', 100),
    CTU_TOTAL: createCounter('CTU_TOTAL', 'CTU', 'Total Sorted', 100),
    CTD_BATCH: createCounter('CTD_BATCH', 'CTD', 'Batch Rem', 20, 20),
    CTUD_WIP: createCounter('CTUD_WIP', 'CTUD', 'Line WIP', 10, 0),
  };

  private rungs: LadderRung[] = [];

  constructor() {
    this.rungs = this.evaluateAndBuildRungs(0, {
      dtMs: 0,
      inputs: this.inputs,
      autoMode: true,
      printingEnabled: true,
      heaterDemand: true,
      fabricApproachingOrInPrint: false,
      pieceInDryer: false,
      dryerExitedReadyForCam: false,
      pieceInspecting: false,
      pieceAtCamOrSortHasDefect: false,
      pieceAtCamOrSortDriedOk: false,
      goodPieceAtSortGate: false,
      defectivePieceAtSortGate: false,
      processFaultLatched: false,
      manualCommands: {
        feed: false,
        conveyor: false,
        print: false,
        heater: false,
        camera: false,
        goodSort: false,
        rejectSort: false,
      },
      presets: {
        dryingDurationMs: 2200,
        inspectionDelayMs: 550,
        sortingDelayMs: 350,
        batchTarget: 20,
      },
      resetCounters: false,
    });
  }

  public reset(): void {
    this.scanCount = 0;
    this.lastScanDurationMs = 0;
    this.inputs = createInitialInputs();
    this.outputs = createInitialOutputs();
    this.memory = createInitialMemory();
    this.timers = {
      TON_DRY: createTimer('TON_DRY', 'TON', 'Drying Dwell', 2200),
      TON_INSP: createTimer('TON_INSP', 'TON', 'Cam Scan', 550),
      TOF_GOOD_SORT: createTimer('TOF_GOOD_SORT', 'TOF', 'Good Gate', 350),
      TOF_REJ_SORT: createTimer('TOF_REJ_SORT', 'TOF', 'Reject Gate', 350),
      TP_CYCLE_DONE: createTimer('TP_CYCLE_DONE', 'TP', 'Cycle Pulse', 320),
    };
    this.counters = {
      CTU_GOOD: createCounter('CTU_GOOD', 'CTU', 'Good Count', 100),
      CTU_REJECT: createCounter('CTU_REJECT', 'CTU', 'Reject Count', 100),
      CTU_TOTAL: createCounter('CTU_TOTAL', 'CTU', 'Total Sorted', 100),
      CTD_BATCH: createCounter('CTD_BATCH', 'CTD', 'Batch Rem', 20, 20),
      CTUD_WIP: createCounter('CTUD_WIP', 'CTUD', 'Line WIP', 10, 0),
    };
  }

  public executeScanCycle(ctx: LadderScanContext): PLCOutputs {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.scanCount += 1;
    this.inputs = { ...ctx.inputs };

    // Sync mode, process, and manual bit image into PLC internal memory
    this.memory['M0.1'] = ctx.autoMode;
    this.memory['M1.2'] = ctx.processFaultLatched;
    this.memory['M1.4'] = ctx.printingEnabled;
    this.memory['M1.5'] = ctx.heaterDemand;
    this.memory['M1.7'] = ctx.fabricApproachingOrInPrint;
    this.memory['M2.0'] = ctx.pieceAtCamOrSortHasDefect;
    this.memory['M2.1'] = ctx.pieceAtCamOrSortDriedOk;
    this.memory['M2.2'] = ctx.manualCommands.feed;
    this.memory['M2.3'] = ctx.manualCommands.conveyor;
    this.memory['M2.4'] = ctx.manualCommands.print;
    this.memory['M2.5'] = ctx.manualCommands.heater;
    this.memory['M2.6'] = ctx.manualCommands.camera;
    this.memory['M2.7'] = ctx.manualCommands.goodSort;
    this.memory['M3.0'] = ctx.manualCommands.rejectSort;

    // Reset recovery handling on I0.3 when E-Stop safety chain I0.2 is healthy
    if (this.inputs['I0.3'] && this.inputs['I0.2'] && !this.memory['M1.2']) {
      this.memory['M1.6'] = false;
    }
    if (!this.inputs['I0.2'] || this.memory['M1.2']) {
      this.memory['M1.6'] = true;
    }

    this.rungs = this.evaluateAndBuildRungs(ctx.dtMs, ctx);

    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.lastScanDurationMs = Number(Math.max(0.01, t1 - t0).toFixed(2));
    return { ...this.outputs };
  }

  private evaluateAndBuildRungs(
    dtMs: number,
    ctx: LadderScanContext
  ): LadderRung[] {
    const I = this.inputs;
    const M = this.memory;
    const Q = this.outputs;

    // Helper AST constructors that compute live power flow left-to-right
    const no = (
      address: LadderOperand,
      label: string,
      value: boolean,
      powerIn: boolean
    ): LadderContactNode => ({
      kind: 'CONTACT',
      contactType: 'NO',
      address,
      label,
      value,
      energized: powerIn && value,
    });

    const nc = (
      address: LadderOperand,
      label: string,
      value: boolean,
      powerIn: boolean
    ): LadderContactNode => ({
      kind: 'CONTACT',
      contactType: 'NC',
      address,
      label,
      value,
      energized: powerIn && !value,
    });

    const evalSeries = (
      powerIn: boolean,
      builders: Array<(pwr: boolean) => LadderSeriesElement>
    ): LadderSeriesNode => {
      let cur = powerIn;
      const elements: LadderSeriesElement[] = [];
      for (const build of builders) {
        const el = build(cur);
        elements.push(el);
        cur = el.energized;
      }
      return { energized: cur, elements };
    };

    const evalParallel = (
      powerIn: boolean,
      branchBuilders: Array<Array<(pwr: boolean) => LadderSeriesElement>>
    ): LadderParallelBranch => {
      const branches = branchBuilders.map((b) => evalSeries(powerIn, b));
      return {
        kind: 'PARALLEL',
        energized: branches.some((b) => b.energized),
        branches,
      };
    };

    const makeCoil = (
      address: PLCOutputAddress | PLCMemoryAddress,
      label: string,
      coilMode: LadderCoilMode,
      energized: boolean
    ): LadderCoilNode => ({
      kind: 'COIL',
      coilMode,
      address,
      label,
      energized,
    });

    const formatTimerSummary = (t: PLCTimerState): string =>
      `${Math.round(t.etMs)}/${t.ptMs}ms`;

    // =========================================================================
    // RUNG 1: MASTER START / STOP LATCH
    // [(I0.0 START OR M0.0 SEAL-IN) AND M0.1 AUTO AND NOT I0.1 STOP AND I0.2 ESTOP_OK AND NOT M1.2 FAULT AND NOT M1.6 RESET_REQ] -> (M0.0, Q0.7)
    // =========================================================================
    const rung1Series = evalSeries(true, [
      (pwr) =>
        evalParallel(pwr, [
          [(p) => no('I0.0', 'START PB', I['I0.0'], p)],
          [(p) => no('M0.0', 'RUN LATCH', M['M0.0'], p)],
        ]),
      (pwr) => no('M0.1', 'AUTO MODE', M['M0.1'], pwr),
      (pwr) => nc('I0.1', 'STOP PB', I['I0.1'], pwr),
      (pwr) => no('I0.2', 'E-STOP OK', I['I0.2'], pwr),
      (pwr) => nc('M1.2', 'NO FAULT', M['M1.2'], pwr),
      (pwr) => nc('M1.6', 'NO RST REQ', M['M1.6'], pwr),
    ]);
    M['M0.0'] = rung1Series.energized;

    const anyManualActuator =
      !M['M0.1'] &&
      I['I0.2'] &&
      !M['M1.2'] &&
      (M['M2.2'] || M['M2.3'] || M['M2.4'] || M['M2.5'] || M['M2.6'] || M['M2.7'] || M['M3.0']);
    Q['Q0.7'] = M['M0.0'] || anyManualActuator;

    const rung1: LadderRung = {
      rungNumber: 1,
      title: 'MASTER START / STOP SEAL-IN LATCH',
      description:
        'Latches M0.0 & Q0.7 on START (I0.0) in AUTO mode (M0.1); drops out on STOP (I0.1), E-Stop (I0.2=0), Fault (M1.2), or pending Reset (M1.6).',
      powerFlow: rung1Series.energized,
      series: rung1Series,
      coils: [
        makeCoil('M0.0', 'RUN LATCH', 'COIL', M['M0.0']),
        makeCoil('Q0.7', 'RUN IND', 'COIL', Q['Q0.7']),
      ],
    };

    // =========================================================================
    // RUNG 2: FABRIC FEEDING
    // AUTO: M0.0 AND M0.1 AND NOT M1.2 AND I0.2 | MANUAL: NOT M0.1 AND I0.2 AND NOT M1.2 AND M2.2 -> (M0.2, Q0.0)
    // =========================================================================
    const rung2Series = evalSeries(true, [
      (pwr) =>
        evalParallel(pwr, [
          [
            (p) => no('M0.0', 'RUN LATCH', M['M0.0'], p),
            (p) => no('M0.1', 'AUTO MODE', M['M0.1'], p),
            (p) => no('I0.2', 'E-STOP OK', I['I0.2'], p),
            (p) => nc('M1.2', 'NO FAULT', M['M1.2'], p),
          ],
          [
            (p) => nc('M0.1', 'MANUAL', M['M0.1'], p),
            (p) => no('I0.2', 'E-STOP OK', I['I0.2'], p),
            (p) => nc('M1.2', 'NO FAULT', M['M1.2'], p),
            (p) => no('M2.2', 'MAN FEED', M['M2.2'], p),
          ],
        ]),
    ]);
    M['M0.2'] = rung2Series.energized;
    Q['Q0.0'] = rung2Series.energized;

    const rung2: LadderRung = {
      rungNumber: 2,
      title: 'FABRIC FEEDING MOTOR CONTROL',
      description:
        'Energizes Fabric Feed Motor (Q0.0) & M0.2 when Machine Running in AUTO with healthy safety chain, or via Manual Feed command.',
      powerFlow: rung2Series.energized,
      series: rung2Series,
      coils: [
        makeCoil('M0.2', 'FEED ACT', 'COIL', M['M0.2']),
        makeCoil('Q0.0', 'FEED MTR', 'COIL', Q['Q0.0']),
      ],
    };

    // =========================================================================
    // RUNG 3: CONVEYOR CONTROL
    // AUTO: M0.0 AND I0.2 AND NOT M1.2 | MANUAL: NOT M0.1 AND I0.2 AND NOT M1.2 AND M2.3 -> (Q0.1)
    // =========================================================================
    const rung3Series = evalSeries(true, [
      (pwr) =>
        evalParallel(pwr, [
          [
            (p) => no('M0.0', 'RUN LATCH', M['M0.0'], p),
            (p) => no('I0.2', 'E-STOP OK', I['I0.2'], p),
            (p) => nc('M1.2', 'NO FAULT', M['M1.2'], p),
          ],
          [
            (p) => nc('M0.1', 'MANUAL', M['M0.1'], p),
            (p) => no('I0.2', 'E-STOP OK', I['I0.2'], p),
            (p) => nc('M1.2', 'NO FAULT', M['M1.2'], p),
            (p) => no('M2.3', 'MAN CONV', M['M2.3'], p),
          ],
        ]),
    ]);
    Q['Q0.1'] = rung3Series.energized;

    const rung3: LadderRung = {
      rungNumber: 3,
      title: 'CONVEYOR DRIVE CONTROL',
      description:
        'Energizes Conveyor Motor (Q0.1) while Machine Run Latch is active with healthy E-Stop and no active fault.',
      powerFlow: rung3Series.energized,
      series: rung3Series,
      coils: [makeCoil('Q0.1', 'CONV MTR', 'COIL', Q['Q0.1'])],
    };

    // =========================================================================
    // RUNG 4: PRINTING ROLLER CONTROL
    // AUTO: (I0.4 OR M1.7) AND M0.0 AND Q0.1 AND I0.5 AND M1.4 | MANUAL: NOT M0.1 AND Q0.1 AND I0.2 AND NOT M1.2 AND M2.4 -> (M0.3, Q0.2)
    // =========================================================================
    const rung4Series = evalSeries(true, [
      (pwr) =>
        evalParallel(pwr, [
          [
            (p) =>
              evalParallel(p, [
                [(p2) => no('I0.4', 'PRESENCE', I['I0.4'], p2)],
                [(p2) => no('M1.7', 'IN PRINT', M['M1.7'], p2)],
              ]),
            (p) => no('M0.0', 'RUN LATCH', M['M0.0'], p),
            (p) => no('Q0.1', 'CONV ON', Q['Q0.1'], p),
            (p) => no('I0.5', 'PRINT POS', I['I0.5'], p),
            (p) => no('M1.4', 'PRINT EN', M['M1.4'], p),
          ],
          [
            (p) => nc('M0.1', 'MANUAL', M['M0.1'], p),
            (p) => no('I0.2', 'E-STOP OK', I['I0.2'], p),
            (p) => nc('M1.2', 'NO FAULT', M['M1.2'], p),
            (p) => no('Q0.1', 'CONV ON', Q['Q0.1'], p),
            (p) => no('M2.4', 'MAN PRINT', M['M2.4'], p),
          ],
        ]),
    ]);
    M['M0.3'] = rung4Series.energized;
    Q['Q0.2'] = rung4Series.energized;

    const rung4: LadderRung = {
      rungNumber: 4,
      title: 'PATTERNED ROLLER PRINTING CONTROL',
      description:
        'Energizes Printing Roller Motor (Q0.2) & M0.3 when fabric presence is tracked to Printing Position (I0.5) with Conveyor (Q0.1) running.',
      powerFlow: rung4Series.energized,
      series: rung4Series,
      coils: [
        makeCoil('M0.3', 'PRINT ACT', 'COIL', M['M0.3']),
        makeCoil('Q0.2', 'PRINT MTR', 'COIL', Q['Q0.2']),
      ],
    };

    // =========================================================================
    // RUNG 5: AUTOMATIC DRYING UNIT + TON_DRY TIMER
    // Dryer Active M0.4 tracks fabric inside drying chamber; TON_DRY runs when M0.4 & I1.5 (Temp OK).
    // =========================================================================
    M['M0.4'] = (I['I0.6'] || ctx.pieceInDryer) && !M['M1.2'] && I['I0.2'];
    const dryTimerIn = M['M0.4'] && I['I1.5'] && (Q['Q0.1'] || M['M0.0']);
    const dryTimer = evalTON(
      this.timers.TON_DRY,
      dryTimerIn,
      dtMs,
      ctx.presets.dryingDurationMs
    );

    const rung5Series = evalSeries(true, [
      (pwr) =>
        evalParallel(pwr, [
          [
            (p) =>
              evalParallel(p, [
                [(p2) => no('I0.6', 'DRY ENTRY', I['I0.6'], p2)],
                [(p2) => no('M0.4', 'DRYING', M['M0.4'], p2)],
                [(p2) => no('M0.0', 'PREHEAT', M['M0.0'], p2)],
              ]),
            (p) => no('I0.2', 'E-STOP OK', I['I0.2'], p),
            (p) => nc('M1.2', 'NO FAULT', M['M1.2'], p),
            (p) => no('M1.5', 'HTR DEMAND', M['M1.5'], p),
          ],
          [
            (p) => nc('M0.1', 'MANUAL', M['M0.1'], p),
            (p) => no('I0.2', 'E-STOP OK', I['I0.2'], p),
            (p) => nc('M1.2', 'NO FAULT', M['M1.2'], p),
            (p) => no('M2.5', 'MAN HTR', M['M2.5'], p),
          ],
        ]),
      (pwr) => {
        const blk: LadderBlockNode = {
          kind: 'TIMER',
          instruction: 'TON',
          id: 'TON_DRY',
          label: 'TON DRYING',
          energized: pwr,
          q: dryTimer.q,
          summary: `${dryTimer.in ? 'RUN' : 'IDLE'} ${formatTimerSummary(dryTimer)}`,
        };
        return blk;
      },
    ]);
    // Heater Q0.3 follows the heater demand interlock branch (not gated by TON_DRY completion)
    const heaterBranchEnergized = (rung5Series.elements[0] as LadderParallelBranch).energized;
    Q['Q0.3'] = heaterBranchEnergized;

    const rung5: LadderRung = {
      rungNumber: 5,
      title: 'DRYING CHAMBER HEATER & DWELL TIMER (TON)',
      description:
        'Energizes Dryer Heater (Q0.3) when heating is required with healthy safety chain; TON_DRY times dwell duration only while Temp OK (I1.5).',
      powerFlow: heaterBranchEnergized,
      series: rung5Series,
      coils: [
        makeCoil('M0.4', 'DRY ACT', 'COIL', M['M0.4']),
        makeCoil('Q0.3', 'DRYER HTR', 'COIL', Q['Q0.3']),
      ],
    };

    // =========================================================================
    // RUNG 6: QUALITY INSPECTION CAMERA + TON_INSP TIMER
    // Conditions: (I0.7 Dryer Exited / Ready) AND I1.0 Cam Trigger AND M0.0 AND I0.2 AND NOT M1.2
    // =========================================================================
    const inspScanActive = ctx.pieceInspecting && I['I0.2'] && !M['M1.2'];
    const inspTimer = evalTON(
      this.timers.TON_INSP,
      inspScanActive,
      dtMs,
      ctx.presets.inspectionDelayMs
    );

    const rung6Series = evalSeries(true, [
      (pwr) =>
        evalParallel(pwr, [
          [
            (p) =>
              evalParallel(p, [
                [(p2) => no('I0.7', 'DRY EXIT', I['I0.7'], p2)],
                [(p2) => no('I1.0', 'CAM TRIG', I['I1.0'], p2)],
                [(p2) => no('M0.5', 'INSP ACT', inspScanActive, p2)],
              ]),
            (p) => no('I1.0', 'CAM ZONE', I['I1.0'] || inspScanActive, p),
            (p) => no('M0.0', 'RUN LATCH', M['M0.0'], p),
            (p) => no('I0.2', 'E-STOP OK', I['I0.2'], p),
            (p) => nc('M1.2', 'NO FAULT', M['M1.2'], p),
          ],
          [
            (p) => nc('M0.1', 'MANUAL', M['M0.1'], p),
            (p) => no('I0.2', 'E-STOP OK', I['I0.2'], p),
            (p) => nc('M1.2', 'NO FAULT', M['M1.2'], p),
            (p) => no('M2.6', 'MAN CAM', M['M2.6'] || inspScanActive, p),
          ],
        ]),
      (_pwr) => {
        const blk: LadderBlockNode = {
          kind: 'TIMER',
          instruction: 'TON',
          id: 'TON_INSP',
          label: 'TON SCAN',
          energized: inspScanActive,
          q: inspTimer.q,
          summary: `${inspTimer.in ? 'SCAN' : 'IDLE'} ${formatTimerSummary(inspTimer)}`,
        };
        return blk;
      },
    ]);
    M['M0.5'] = inspScanActive;
    Q['Q0.4'] = M['M0.5'] || (!M['M0.1'] && I['I0.2'] && !M['M1.2'] && M['M2.6']);

    const rung6: LadderRung = {
      rungNumber: 6,
      title: 'CAMERA INSPECTION & SCAN TIMER (TON)',
      description:
        'Triggers Inspection Camera (Q0.4) & M0.5 when printed/dried fabric reaches Camera Trigger (I1.0); TON_INSP times image acquisition.',
      powerFlow: Q['Q0.4'],
      series: rung6Series,
      coils: [
        makeCoil('M0.5', 'INSP ACT', 'COIL', M['M0.5']),
        makeCoil('Q0.4', 'CAMERA', 'COIL', Q['Q0.4']),
      ],
    };

    // =========================================================================
    // RUNG 7: GOOD QUALITY DETECTION
    // I1.1 (Inspection Complete) AND NOT M2.0 (No Print Defect) AND M2.1 (Properly Dried) -> (M0.6)
    // =========================================================================
    const rung7Series = evalSeries(true, [
      (pwr) => no('I1.1', 'INSP DONE', I['I1.1'], pwr),
      (pwr) => nc('M2.0', 'NO DEFECT', M['M2.0'], pwr),
      (pwr) => no('M2.1', 'DRIED OK', M['M2.1'], pwr),
    ]);

    // =========================================================================
    // RUNG 8: DEFECTIVE QUALITY DETECTION
    // I1.1 (Inspection Complete) AND (M2.0 Print Defect OR NOT M2.1 Drying Incomplete) -> (M0.7)
    // =========================================================================
    const rung8Series = evalSeries(true, [
      (pwr) => no('I1.1', 'INSP DONE', I['I1.1'], pwr),
      (pwr) =>
        evalParallel(pwr, [
          [(p) => no('M2.0', 'PRT DEFECT', M['M2.0'], p)],
          [(p) => nc('M2.1', 'NOT DRIED', M['M2.1'], p)],
        ]),
    ]);

    if (I['I1.1']) {
      if (rung7Series.energized) {
        M['M0.6'] = true;
        M['M0.7'] = false;
      } else if (rung8Series.energized) {
        M['M0.6'] = false;
        M['M0.7'] = true;
      }
    }

    // For concurrent production: when a piece reaches sorting gate, evaluate its own retained quality bit
    const sortGoodCondition = ctx.goodPieceAtSortGate;
    const sortDefectiveCondition = ctx.defectivePieceAtSortGate;

    const rung7: LadderRung = {
      rungNumber: 7,
      title: 'GOOD QUALITY EVALUATION',
      description:
        'Sets M0.6 (GOOD QUALITY) when Inspection Complete (I1.1), no printing defects (NOT M2.0), and drying verified (M2.1).',
      powerFlow: rung7Series.energized,
      series: rung7Series,
      coils: [makeCoil('M0.6', 'GOOD QUAL', 'SET', M['M0.6'])],
    };

    const rung8: LadderRung = {
      rungNumber: 8,
      title: 'DEFECTIVE QUALITY EVALUATION',
      description:
        'Sets M0.7 (DEFECTIVE QUALITY) when Inspection Complete (I1.1) detects print defect (M2.0) or incomplete drying (NOT M2.1).',
      powerFlow: rung8Series.energized,
      series: rung8Series,
      coils: [makeCoil('M0.7', 'DEF QUAL', 'SET', M['M0.7'])],
    };

    // =========================================================================
    // RUNG 9: GOOD FABRIC SORTING + TOF_GOOD_SORT
    // Mutual exclusion with Q0.6; holds actuator for sortingDelayMs via TOF
    // =========================================================================
    const forceSorterOff = !I['I0.2'] || M['M1.2'];
    const goodSortDriveIn =
      (M['M0.1'] && sortGoodCondition && I['I1.2'] && I['I0.2'] && !M['M1.2'] && !Q['Q0.6']) ||
      (!M['M0.1'] && M['M2.7'] && I['I0.2'] && !M['M1.2'] && !M['M3.0']);

    const tofGood = evalTOF(
      this.timers.TOF_GOOD_SORT,
      goodSortDriveIn,
      dtMs,
      ctx.presets.sortingDelayMs,
      forceSorterOff
    );

    const rung9Series = evalSeries(true, [
      (pwr) =>
        evalParallel(pwr, [
          [
            (p) => no('M0.6', 'GOOD QUAL', sortGoodCondition, p),
            (p) => no('I1.2', 'SORT POS', I['I1.2'], p),
            (p) => no('I0.2', 'E-STOP OK', I['I0.2'], p),
            (p) => nc('M1.2', 'NO FAULT', M['M1.2'], p),
            (p) => nc('Q0.6', 'NOT REJ', Q['Q0.6'], p),
          ],
          [
            (p) => nc('M0.1', 'MANUAL', M['M0.1'], p),
            (p) => no('I0.2', 'E-STOP OK', I['I0.2'], p),
            (p) => nc('M1.2', 'NO FAULT', M['M1.2'], p),
            (p) => no('M2.7', 'MAN GOOD', M['M2.7'], p),
            (p) => nc('M3.0', 'NOT MAN REJ', M['M3.0'], p),
          ],
        ]),
      (pwr) => ({
        kind: 'TIMER',
        instruction: 'TOF',
        id: 'TOF_GOOD_SORT',
        label: 'TOF GOOD GATE',
        energized: pwr || tofGood.q,
        q: tofGood.q,
        summary: `${tofGood.q ? 'HOLD' : 'IDLE'} ${formatTimerSummary(tofGood)}`,
      }),
    ]);
    M['M1.0'] = tofGood.q && !forceSorterOff;
    Q['Q0.5'] = M['M1.0'];

    const rung9: LadderRung = {
      rungNumber: 9,
      title: 'GOOD FABRIC SORTING + OFF-DELAY (TOF)',
      description:
        'Energizes Good Sorting Actuator (Q0.5) & M1.0 for GOOD piece at Sort Sensor (I1.2); interlocked against Reject Sorter (Q0.6).',
      powerFlow: Q['Q0.5'],
      series: rung9Series,
      coils: [
        makeCoil('M1.0', 'GOOD SRT', 'COIL', M['M1.0']),
        makeCoil('Q0.5', 'GOOD ACT', 'COIL', Q['Q0.5']),
      ],
    };

    // =========================================================================
    // RUNG 10: DEFECTIVE FABRIC SORTING + TOF_REJ_SORT
    // Mutual exclusion with Q0.5; holds actuator for sortingDelayMs via TOF
    // =========================================================================
    const rejSortDriveIn =
      (M['M0.1'] && sortDefectiveCondition && I['I1.2'] && I['I0.2'] && !M['M1.2'] && !Q['Q0.5']) ||
      (!M['M0.1'] && M['M3.0'] && I['I0.2'] && !M['M1.2'] && !Q['Q0.5']);

    const tofRej = evalTOF(
      this.timers.TOF_REJ_SORT,
      rejSortDriveIn,
      dtMs,
      ctx.presets.sortingDelayMs,
      forceSorterOff
    );

    const rung10Series = evalSeries(true, [
      (pwr) =>
        evalParallel(pwr, [
          [
            (p) => no('M0.7', 'DEF QUAL', sortDefectiveCondition, p),
            (p) => no('I1.2', 'SORT POS', I['I1.2'], p),
            (p) => no('I0.2', 'E-STOP OK', I['I0.2'], p),
            (p) => nc('M1.2', 'NO FAULT', M['M1.2'], p),
            (p) => nc('Q0.5', 'NOT GOOD', Q['Q0.5'], p),
          ],
          [
            (p) => nc('M0.1', 'MANUAL', M['M0.1'], p),
            (p) => no('I0.2', 'E-STOP OK', I['I0.2'], p),
            (p) => nc('M1.2', 'NO FAULT', M['M1.2'], p),
            (p) => no('M3.0', 'MAN REJ', M['M3.0'], p),
            (p) => nc('Q0.5', 'NOT GOOD', Q['Q0.5'], p),
          ],
        ]),
      (pwr) => ({
        kind: 'TIMER',
        instruction: 'TOF',
        id: 'TOF_REJ_SORT',
        label: 'TOF REJ GATE',
        energized: pwr || tofRej.q,
        q: tofRej.q,
        summary: `${tofRej.q ? 'HOLD' : 'IDLE'} ${formatTimerSummary(tofRej)}`,
      }),
    ]);
    M['M1.1'] = tofRej.q && !forceSorterOff;
    Q['Q0.6'] = M['M1.1'];

    const rung10: LadderRung = {
      rungNumber: 10,
      title: 'DEFECTIVE FABRIC SORTING + OFF-DELAY (TOF)',
      description:
        'Energizes Reject Sorting Actuator (Q0.6) & M1.1 for DEFECTIVE piece at Sort Sensor (I1.2); interlocked against Good Sorter (Q0.5).',
      powerFlow: Q['Q0.6'],
      series: rung10Series,
      coils: [
        makeCoil('M1.1', 'REJ SRT', 'COIL', M['M1.1']),
        makeCoil('Q0.6', 'REJ ACT', 'COIL', Q['Q0.6']),
      ],
    };

    // =========================================================================
    // RUNG 11: CYCLE COMPLETION + COUNTERS (CTU, CTD, CTUD) + TP_CYCLE_DONE
    // =========================================================================
    const binDetected = I['I1.3'] || I['I1.4'];
    const ctuGood = evalCTU(this.counters.CTU_GOOD, I['I1.3'], ctx.resetCounters);
    const ctuRej = evalCTU(this.counters.CTU_REJECT, I['I1.4'], ctx.resetCounters);
    const ctuTotal = evalCTU(this.counters.CTU_TOTAL, binDetected, ctx.resetCounters);
    const ctdBatch = evalCTD(
      this.counters.CTD_BATCH,
      binDetected,
      ctx.resetCounters || I['I0.3'] && this.counters.CTD_BATCH.cv === 0,
      ctx.presets.batchTarget
    );
    const ctudWip = evalCTUD(
      this.counters.CTUD_WIP,
      I['I0.4'],
      binDetected,
      ctx.resetCounters,
      false
    );
    const tpCycle = evalTP(
      this.timers.TP_CYCLE_DONE,
      binDetected,
      dtMs,
      320,
      ctx.resetCounters
    );

    const rung11Series = evalSeries(true, [
      (pwr) =>
        evalParallel(pwr, [
          [(p) => no('I1.3', 'GOOD BIN', I['I1.3'], p)],
          [(p) => no('I1.4', 'REJ BIN', I['I1.4'], p)],
        ]),
      (pwr) => ({
        kind: 'COUNTER',
        instruction: 'CTU',
        id: 'CTU_TOTAL',
        label: 'CTU GOOD/REJ',
        energized: pwr,
        q: ctuTotal.q,
        summary: `G:${ctuGood.cv} R:${ctuRej.cv}`,
      }),
      (pwr) => ({
        kind: 'COUNTER',
        instruction: 'CTUD',
        id: 'CTUD_WIP',
        label: 'CTUD WIP',
        energized: pwr || ctudWip.cv > 0,
        q: ctudWip.qu,
        summary: `WIP:${ctudWip.cv} BAT:${ctdBatch.cv}`,
      }),
      (pwr) => ({
        kind: 'TIMER',
        instruction: 'TP',
        id: 'TP_CYCLE_DONE',
        label: 'TP CYCLE IND',
        energized: pwr || tpCycle.q,
        q: tpCycle.q,
        summary: `${tpCycle.q ? 'PULSE' : 'IDLE'} ${formatTimerSummary(tpCycle)}`,
      }),
    ]);
    M['M1.3'] = tpCycle.q;
    Q['Q1.1'] = tpCycle.q;

    const rung11: LadderRung = {
      rungNumber: 11,
      title: 'CYCLE COMPLETION, COUNTERS (CTU/CTD/CTUD) & PULSE (TP)',
      description:
        'Counts sorted pieces on Good/Reject Bin Sensors (I1.3/I1.4), updates WIP & Batch Countdown, and pulses Cycle Complete (M1.3 / Q1.1).',
      powerFlow: binDetected || tpCycle.q,
      series: rung11Series,
      coils: [
        makeCoil('M1.3', 'CYC DONE', 'COIL', M['M1.3']),
        makeCoil('Q1.1', 'CYCLE IND', 'COIL', Q['Q1.1']),
      ],
    };

    // =========================================================================
    // RUNG 12: FAULT AND EMERGENCY STOP
    // (NOT I0.2 OR M1.2) -> Reset M0.0, Disable Q0.0..Q0.6, Set M1.6 & Q1.0
    // =========================================================================
    const rung12Series = evalSeries(true, [
      (pwr) =>
        evalParallel(pwr, [
          [(p) => nc('I0.2', 'E-STOP TRIP', I['I0.2'], p)],
          [(p) => no('M1.2', 'PROC FAULT', M['M1.2'], p)],
        ]),
    ]);

    if (rung12Series.energized) {
      M['M0.0'] = false;
      M['M0.2'] = false;
      M['M0.3'] = false;
      M['M0.5'] = false;
      M['M1.0'] = false;
      M['M1.1'] = false;
      M['M1.6'] = true;
      Q['Q0.0'] = false;
      Q['Q0.1'] = false;
      Q['Q0.2'] = false;
      Q['Q0.3'] = false;
      Q['Q0.4'] = false;
      Q['Q0.5'] = false;
      Q['Q0.6'] = false;
      Q['Q0.7'] = false;
      Q['Q1.0'] = true;
    } else {
      Q['Q1.0'] = M['M1.6'];
    }

    const rung12: LadderRung = {
      rungNumber: 12,
      title: 'SAFETY INTERLOCK, FAULT & EMERGENCY STOP',
      description:
        'Immediately resets Run Latch (M0.0), de-energizes all hazardous outputs (Q0.0..Q0.6), latches Reset Required (M1.6), and lights Fault Indicator (Q1.0).',
      powerFlow: rung12Series.energized,
      series: rung12Series,
      coils: [
        makeCoil('M0.0', 'RUN LATCH', 'RESET', rung12Series.energized),
        makeCoil('M1.6', 'RST REQ', 'SET', M['M1.6']),
        makeCoil('Q1.0', 'FAULT IND', 'COIL', Q['Q1.0']),
      ],
    };

    return [
      rung1,
      rung2,
      rung3,
      rung4,
      rung5,
      rung6,
      rung7,
      rung8,
      rung9,
      rung10,
      rung11,
      rung12,
    ];
  }

  public getSnapshot(): LadderProgramSnapshot {
    const scanStatus: LadderProgramSnapshot['scanStatus'] = !this.inputs['I0.2']
      ? 'E-STOP'
      : this.memory['M1.2'] || this.memory['M1.6']
      ? 'FAULT'
      : this.outputs['Q0.7']
      ? 'RUN'
      : 'STOP';

    const timersCopy: Record<string, PLCTimerState> = {};
    for (const [k, v] of Object.entries(this.timers)) {
      timersCopy[k] = { ...v };
    }

    const countersCopy: Record<string, PLCCounterState> = {};
    for (const [k, v] of Object.entries(this.counters)) {
      countersCopy[k] = { ...v };
    }

    return {
      scanCount: this.scanCount,
      lastScanDurationMs: this.lastScanDurationMs,
      scanStatus,
      inputs: { ...this.inputs },
      outputs: { ...this.outputs },
      memory: { ...this.memory },
      timers: timersCopy,
      counters: countersCopy,
      rungs: this.rungs,
    };
  }
}
