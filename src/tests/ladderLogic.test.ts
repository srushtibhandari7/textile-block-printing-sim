import { describe, expect, it } from 'vitest';
import {
  createInitialInputs,
  LadderEngine,
  LadderScanContext,
} from '../plc/ladderEngine';
import {
  createCounter,
  createTimer,
  evalCTD,
  evalCTU,
  evalCTUD,
  evalTOF,
  evalTON,
  evalTP,
} from '../plc/ladderInstructions';
import { PLCController } from '../plc/plcController';
import { PLCState } from '../types/machineTypes';

function baseContext(overrides: Partial<LadderScanContext> = {}): LadderScanContext {
  return {
    dtMs: 50,
    inputs: createInitialInputs(),
    autoMode: true,
    printingEnabled: true,
    heaterDemand: true,
    fabricApproachingOrInPrint: false,
    pieceInDryer: false,
    dryerExitedReadyForCam: false,
    pieceInspecting: false,
    pieceAtCamOrSortHasDefect: false,
    pieceAtCamOrSortDriedOk: true,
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
      dryingDurationMs: 1000,
      inspectionDelayMs: 300,
      sortingDelayMs: 250,
      batchTarget: 10,
    },
    resetCounters: false,
    ...overrides,
  };
}

describe('IEC 61131-3 Ladder Instructions (TON, TOF, TP, CTU, CTD, CTUD)', () => {
  it('evaluates TON on-delay timer and resets when IN drops', () => {
    const t = createTimer('T1', 'TON', 'Test TON', 200);
    evalTON(t, true, 100);
    expect(t.q).toBe(false);
    expect(t.etMs).toBe(100);
    evalTON(t, true, 120);
    expect(t.q).toBe(true);
    expect(t.etMs).toBe(200);
    evalTON(t, false, 50);
    expect(t.q).toBe(false);
    expect(t.etMs).toBe(0);
  });

  it('evaluates TOF off-delay timer and TP pulse timer', () => {
    const tof = createTimer('T2', 'TOF', 'Test TOF', 150);
    evalTOF(tof, true, 50);
    expect(tof.q).toBe(true);
    evalTOF(tof, false, 100);
    expect(tof.q).toBe(true);
    evalTOF(tof, false, 60);
    expect(tof.q).toBe(false);

    const tp = createTimer('T3', 'TP', 'Test TP', 120);
    evalTP(tp, true, 40);
    expect(tp.q).toBe(true);
    evalTP(tp, false, 60);
    expect(tp.q).toBe(true);
    evalTP(tp, false, 70);
    expect(tp.q).toBe(false);
  });

  it('evaluates CTU, CTD, and CTUD counters with edge detection and reset', () => {
    const ctu = createCounter('C1', 'CTU', 'Up', 2);
    evalCTU(ctu, true, false);
    evalCTU(ctu, true, false); // still high, no second count
    expect(ctu.cv).toBe(1);
    evalCTU(ctu, false, false);
    evalCTU(ctu, true, false);
    expect(ctu.cv).toBe(2);
    expect(ctu.q).toBe(true);
    evalCTU(ctu, false, true);
    expect(ctu.cv).toBe(0);

    const ctd = createCounter('C2', 'CTD', 'Down', 2, 2);
    evalCTD(ctd, true, false);
    expect(ctd.cv).toBe(1);
    expect(ctd.q).toBe(false);
    evalCTD(ctd, false, false);
    evalCTD(ctd, true, false);
    expect(ctd.cv).toBe(0);
    expect(ctd.q).toBe(true);

    const ctud = createCounter('C3', 'CTUD', 'WIP', 3, 0);
    evalCTUD(ctud, true, false, false, false);
    expect(ctud.cv).toBe(1);
    evalCTUD(ctud, false, true, false, false);
    expect(ctud.cv).toBe(0);
  });
});

describe('PLC Ladder Logic Engine (12 Rungs)', () => {
  it('Rung 1-3: latches M0.0 on START (I0.0), drives Q0.0/Q0.1/Q0.7, drops on STOP (I0.1)', () => {
    const engine = new LadderEngine();
    const startInputs = createInitialInputs();
    startInputs['I0.0'] = true;

    let out = engine.executeScanCycle(baseContext({ inputs: startInputs }));
    expect(out['Q0.0']).toBe(true);
    expect(out['Q0.1']).toBe(true);
    expect(out['Q0.7']).toBe(true);
    expect(engine.getSnapshot().rungs[0].powerFlow).toBe(true);

    // Release START button: seal-in M0.0 keeps machine running
    const runInputs = createInitialInputs();
    out = engine.executeScanCycle(baseContext({ inputs: runInputs }));
    expect(out['Q0.0']).toBe(true);
    expect(out['Q0.1']).toBe(true);

    // Press STOP button (I0.1)
    const stopInputs = createInitialInputs();
    stopInputs['I0.1'] = true;
    out = engine.executeScanCycle(baseContext({ inputs: stopInputs }));
    expect(out['Q0.0']).toBe(false);
    expect(out['Q0.1']).toBe(false);
    expect(out['Q0.7']).toBe(false);
  });

  it('Rung 9 & 10: enforces mutual exclusion between Good (Q0.5) and Reject (Q0.6) sorters', () => {
    const engine = new LadderEngine();
    const inputs = createInitialInputs();
    inputs['I1.2'] = true; // Sorting position sensor ON

    const out = engine.executeScanCycle(
      baseContext({
        inputs,
        goodPieceAtSortGate: true,
        defectivePieceAtSortGate: true,
      })
    );
    expect(out['Q0.5']).toBe(true);
    expect(out['Q0.6']).toBe(false);
  });

  it('Rung 12: E-Stop (I0.2=FALSE) clears outputs, lights Q1.0, and requires Reset (I0.3)', () => {
    const engine = new LadderEngine();
    const startInputs = createInitialInputs();
    startInputs['I0.0'] = true;
    engine.executeScanCycle(baseContext({ inputs: startInputs }));

    // Trip E-Stop
    const estopInputs = createInitialInputs();
    estopInputs['I0.2'] = false;
    let out = engine.executeScanCycle(baseContext({ inputs: estopInputs }));
    expect(out['Q0.0']).toBe(false);
    expect(out['Q0.1']).toBe(false);
    expect(out['Q0.3']).toBe(false);
    expect(out['Q1.0']).toBe(true);

    // Release E-Stop without pressing Reset: START still blocked by M1.6
    const unreleasedReset = createInitialInputs();
    unreleasedReset['I0.0'] = true;
    unreleasedReset['I0.2'] = true;
    out = engine.executeScanCycle(baseContext({ inputs: unreleasedReset }));
    expect(out['Q0.1']).toBe(false);
    expect(out['Q1.0']).toBe(true);

    // Press Reset (I0.3) then START (I0.0)
    const resetInputs = createInitialInputs();
    resetInputs['I0.3'] = true;
    engine.executeScanCycle(baseContext({ inputs: resetInputs }));
    out = engine.executeScanCycle(baseContext({ inputs: startInputs }));
    expect(out['Q0.1']).toBe(true);
    expect(out['Q1.0']).toBe(false);
  });
});

describe('Integrated PLCController Controlled by Ladder Logic', () => {
  it('executes full production cycle through live Ladder rungs, timers, and counters', () => {
    const plc = new PLCController();
    plc.updateParameters({ defectProbabilityPct: 0 });
    expect(plc.start()).toBe(true);

    let sawPrintRung = false;
    let sawDryRung = false;
    let sawCamRung = false;
    let sawSortGoodRung = false;

    for (let i = 0; i < 650; i++) {
      plc.step(40);
      const snap = plc.getSnapshot();
      if (snap.ladder.rungs[3].powerFlow) sawPrintRung = true;
      if (snap.ladder.outputs['Q0.3']) sawDryRung = true;
      if (snap.ladder.outputs['Q0.4']) sawCamRung = true;
      if (snap.ladder.outputs['Q0.5']) sawSortGoodRung = true;
      if (snap.counters.totalProcessed >= 1 && snap.ladder.counters.CTU_GOOD.cv >= 1) {
        break;
      }
    }

    const finalSnap = plc.getSnapshot();
    expect(sawPrintRung).toBe(true);
    expect(sawDryRung).toBe(true);
    expect(sawCamRung).toBe(true);
    expect(sawSortGoodRung).toBe(true);
    expect(finalSnap.counters.goodCount).toBe(1);
    expect(finalSnap.ladder.counters.CTU_GOOD.cv).toBe(1);
    expect(finalSnap.ladder.scanCount).toBeGreaterThan(10);
    expect(finalSnap.plcState).not.toBe(PLCState.FAULT);
  });
});
