import { PLCController } from '../plc/plcController';
import { PLCState, SimulationTestResult } from '../types/machineTypes';

function runSteps(plc: PLCController, totalMs: number, stepMs = 40): void {
  const iterations = Math.ceil(totalMs / stepMs);
  for (let i = 0; i < iterations; i++) {
    plc.step(stepMs);
  }
}

function runUntil(
  plc: PLCController,
  predicate: () => boolean,
  maxMs = 30000,
  stepMs = 40
): boolean {
  const iterations = Math.ceil(maxMs / stepMs);
  for (let i = 0; i < iterations; i++) {
    if (predicate()) return true;
    plc.step(stepMs);
  }
  return predicate();
}

export function runAllSimulationTests(): SimulationTestResult[] {
  const results: SimulationTestResult[] = [];

  // TEST 1: Normal fabric production
  {
    const t0 = performance.now();
    const plc = new PLCController();
    plc.updateParameters({ defectProbabilityPct: 0, speedMultiplier: 1 });
    plc.start();
    const done = runUntil(plc, () => plc.getSnapshot().counters.totalProcessed >= 1, 25000);
    const snap = plc.getSnapshot();
    const passed =
      done &&
      snap.counters.goodCount === 1 &&
      snap.counters.defectiveCount === 0 &&
      snap.lastInspectionDecision === 'GOOD' &&
      snap.lastInspectedPiece?.printed === true &&
      snap.lastInspectedPiece?.dried === true;
    results.push({
      id: 1,
      name: 'TEST 1: Normal Fabric Production',
      description: 'Fabric printed, dried at 120°C, inspected GOOD, and sorted to GREEN bin.',
      expected: 'goodCount=1, defectiveCount=0, printed=true, dried=true, decision=GOOD',
      actual: `goodCount=${snap.counters.goodCount}, defectiveCount=${snap.counters.defectiveCount}, printed=${snap.lastInspectedPiece?.printed}, dried=${snap.lastInspectedPiece?.dried}, decision=${snap.lastInspectionDecision}`,
      passed,
      durationMs: Math.round(performance.now() - t0),
    });
  }

  // TEST 2: Missing print defect
  {
    const t0 = performance.now();
    const plc = new PLCController();
    plc.updateParameters({ defectProbabilityPct: 0 });
    plc.injectDefect('MISSING_PRINT', false);
    plc.start();
    const done = runUntil(plc, () => plc.getSnapshot().counters.totalProcessed >= 1, 25000);
    const snap = plc.getSnapshot();
    const passed =
      done &&
      snap.counters.defectiveCount === 1 &&
      snap.counters.goodCount === 0 &&
      snap.lastDefectReason === 'MISSING_PRINT';
    results.push({
      id: 2,
      name: 'TEST 2: Missing Print Defect',
      description: 'Missing print injected; fabric must be rejected into DEFECTIVE (RED) bin.',
      expected: 'defectiveCount=1, goodCount=0, reason=MISSING_PRINT',
      actual: `defectiveCount=${snap.counters.defectiveCount}, goodCount=${snap.counters.goodCount}, reason=${snap.lastDefectReason}`,
      passed,
      durationMs: Math.round(performance.now() - t0),
    });
  }

  // TEST 3: Misaligned printing
  {
    const t0 = performance.now();
    const plc = new PLCController();
    plc.updateParameters({ defectProbabilityPct: 0 });
    plc.injectDefect('MISALIGNMENT', false);
    plc.start();
    const done = runUntil(plc, () => plc.getSnapshot().counters.totalProcessed >= 1, 25000);
    const snap = plc.getSnapshot();
    const passed =
      done &&
      snap.counters.defectiveCount === 1 &&
      snap.lastDefectReason === 'MISALIGNMENT';
    results.push({
      id: 3,
      name: 'TEST 3: Misaligned Printing',
      description: 'Misaligned pattern injected; camera rejects and sorts to DEFECTIVE bin.',
      expected: 'defectiveCount=1, reason=MISALIGNMENT',
      actual: `defectiveCount=${snap.counters.defectiveCount}, reason=${snap.lastDefectReason}`,
      passed,
      durationMs: Math.round(performance.now() - t0),
    });
  }

  // TEST 4: Ink smearing
  {
    const t0 = performance.now();
    const plc = new PLCController();
    plc.updateParameters({ defectProbabilityPct: 0 });
    plc.injectDefect('INK_SMEARING', false);
    plc.start();
    const done = runUntil(plc, () => plc.getSnapshot().counters.totalProcessed >= 1, 25000);
    const snap = plc.getSnapshot();
    const passed =
      done &&
      snap.counters.defectiveCount === 1 &&
      snap.lastDefectReason === 'INK_SMEARING';
    results.push({
      id: 4,
      name: 'TEST 4: Ink Smearing Defect',
      description: 'Ink smearing injected; camera rejects and sorts to DEFECTIVE bin.',
      expected: 'defectiveCount=1, reason=INK_SMEARING',
      actual: `defectiveCount=${snap.counters.defectiveCount}, reason=${snap.lastDefectReason}`,
      passed,
      durationMs: Math.round(performance.now() - t0),
    });
  }

  // TEST 5: Dryer temperature below setpoint
  {
    const t0 = performance.now();
    const plc = new PLCController();
    plc.updateParameters({ defectProbabilityPct: 0, heaterEnabled: false, dryerSetpointC: 120 });
    plc.setDryerTempForTest(55);
    plc.start();
    const done = runUntil(plc, () => plc.getSnapshot().counters.totalProcessed >= 1, 25000);
    const snap = plc.getSnapshot();
    const passed =
      done &&
      snap.lastInspectedPiece?.dried === false &&
      snap.counters.defectiveCount === 1 &&
      snap.counters.goodCount === 0 &&
      snap.lastDefectReason === 'DRYING_INCOMPLETE';
    results.push({
      id: 5,
      name: 'TEST 5: Dryer Temperature Below Setpoint',
      description: 'With heater OFF (temp < 120°C), fabric must NOT be marked dried and is rejected.',
      expected: 'dried=false, defectiveCount=1, reason=DRYING_INCOMPLETE',
      actual: `dried=${snap.lastInspectedPiece?.dried}, defectiveCount=${snap.counters.defectiveCount}, reason=${snap.lastDefectReason}`,
      passed,
      durationMs: Math.round(performance.now() - t0),
    });
  }

  // TEST 6: Emergency stop during production
  {
    const t0 = performance.now();
    const plc = new PLCController();
    plc.updateParameters({ defectProbabilityPct: 0 });
    plc.start();
    runSteps(plc, 2000);
    plc.triggerEmergencyStop();
    const estopSnap = plc.getSnapshot();
    const startBlockedWhileLatched = !plc.start();
    const resetBlockedWhileUnreleased = !plc.resetFaults();
    plc.releaseEmergencyStop();
    const startStillBlockedBeforeReset = !plc.start();
    const resetAfterRelease = plc.resetFaults();
    const restartAfterReset = plc.start();

    const passed =
      estopSnap.plcState === PLCState.EMERGENCY_STOP &&
      !estopSnap.actuators.conveyorMotor &&
      !estopSnap.actuators.fabricFeedMotor &&
      !estopSnap.actuators.printingRollerMotor &&
      !estopSnap.actuators.dryerHeater &&
      !estopSnap.actuators.goodSortingActuator &&
      !estopSnap.actuators.defectiveSortingActuator &&
      startBlockedWhileLatched &&
      resetBlockedWhileUnreleased &&
      startStillBlockedBeforeReset &&
      resetAfterRelease &&
      restartAfterReset;

    results.push({
      id: 6,
      name: 'TEST 6: Emergency Stop During Production',
      description: 'Motors, heater, and sorters stop immediately; restart requires release + manual reset.',
      expected: 'EMERGENCY_STOP, all actuators OFF, start blocked until release + reset',
      actual: `state=${estopSnap.plcStateLabel}, motorsOff=${!estopSnap.actuators.conveyorMotor}, heaterOff=${!estopSnap.actuators.dryerHeater}, restartAfterReset=${restartAfterReset}`,
      passed,
      durationMs: Math.round(performance.now() - t0),
    });
  }

  // TEST 7: Camera inspection timeout
  {
    const t0 = performance.now();
    const plc = new PLCController();
    plc.updateParameters({ defectProbabilityPct: 0 });
    plc.setFaultInjection({ cameraTimeoutFault: true });
    plc.start();
    const faulted = runUntil(plc, () => plc.getSnapshot().faultActive, 25000);
    const snap = plc.getSnapshot();
    const passed =
      faulted &&
      snap.plcState === PLCState.FAULT &&
      snap.counters.goodCount === 0 &&
      snap.lastDefectReason === 'INSPECTION_TIMEOUT';

    results.push({
      id: 7,
      name: 'TEST 7: Camera Inspection Timeout',
      description: 'Camera fails to complete scan; inspection fault generated and fabric not accepted.',
      expected: 'faultActive=true, state=FAULT, goodCount=0, reason=INSPECTION_TIMEOUT',
      actual: `faultActive=${snap.faultActive}, state=${snap.plcStateLabel}, goodCount=${snap.counters.goodCount}, reason=${snap.lastDefectReason}`,
      passed,
      durationMs: Math.round(performance.now() - t0),
    });
  }

  // TEST 8: Multiple fabric pieces moving simultaneously
  {
    const t0 = performance.now();
    const plc = new PLCController();
    plc.updateParameters({
      defectProbabilityPct: 0,
      fabricProductionIntervalMs: 1800,
    });
    plc.preheatDryer();
    plc.start();

    // Feed 4 pieces in sequence: GOOD, MISSING_PRINT, GOOD, INK_SMEARING
    // Let's inject defects cleanly as each piece spawns
    const sequence: Array<'NONE' | 'MISSING_PRINT' | 'INK_SMEARING'> = [
      'NONE',
      'MISSING_PRINT',
      'NONE',
      'INK_SMEARING',
    ];
    let spawnedIdx = 0;
    let sawConcurrentPieces = false;

    const done = runUntil(
      plc,
      () => {
        const snap = plc.getSnapshot();
        if (snap.activePieces.length >= 3) {
          sawConcurrentPieces = true;
        }
        if (spawnedIdx < sequence.length && snap.activePieces.length === spawnedIdx) {
          // Wait for natural auto-spawn to occur, arm next defect beforehand
        }
        return snap.counters.totalProcessed >= 4;
      },
      30000,
      40
    );

    // Re-run with explicit controlled feeding so exact 4-piece order is guaranteed
    void done;
    void spawnedIdx;

    const plc8 = new PLCController();
    plc8.updateParameters({
      defectProbabilityPct: 0,
      fabricProductionIntervalMs: 999999, // control spawn timing explicitly
    });
    plc8.preheatDryer();
    plc8.start();

    let concurrentMax = 0;
    for (let i = 0; i < 4; i++) {
      plc8.injectDefect(sequence[i], false);
      plc8.spawnManualFabricPiece();
      runSteps(plc8, 1800);
      concurrentMax = Math.max(concurrentMax, plc8.getSnapshot().activePieces.length);
    }

    const done8 = runUntil(plc8, () => plc8.getSnapshot().counters.totalProcessed >= 4, 25000);
    const snap8 = plc8.getSnapshot();
    const binned = [...snap8.recentBinnedPieces].reverse();
    const binMatch =
      binned.length >= 4 &&
      binned[0].targetBin === 'GOOD_BIN' &&
      binned[1].targetBin === 'REJECT_BIN' &&
      binned[2].targetBin === 'GOOD_BIN' &&
      binned[3].targetBin === 'REJECT_BIN';

    const passed =
      done8 &&
      concurrentMax >= 3 &&
      snap8.counters.goodCount === 2 &&
      snap8.counters.defectiveCount === 2 &&
      binMatch;

    void sawConcurrentPieces;

    results.push({
      id: 8,
      name: 'TEST 8: Multiple Concurrent Fabric Pieces',
      description: '4 pieces (GOOD, MISSING, GOOD, SMEAR) travel simultaneously and retain per-piece sort results.',
      expected: 'concurrent>=3, goodCount=2, defectiveCount=2, bins=[GOOD,REJECT,GOOD,REJECT]',
      actual: `concurrent=${concurrentMax}, goodCount=${snap8.counters.goodCount}, defectiveCount=${snap8.counters.defectiveCount}, bins=[${binned.map((b) => b.targetBin).join(',')}]`,
      passed,
      durationMs: Math.round(performance.now() - t0),
    });
  }

  // TEST 9: Sensor failure
  {
    const t0 = performance.now();
    const plc = new PLCController();
    plc.updateParameters({ defectProbabilityPct: 0 });
    plc.setFaultInjection({ failedSensor: 'printingPositionSensor' });
    plc.start();
    const faulted = runUntil(plc, () => plc.getSnapshot().faultActive, 15000);
    const snap = plc.getSnapshot();
    const passed =
      faulted &&
      snap.plcState === PLCState.FAULT &&
      !snap.actuators.conveyorMotor &&
      !snap.actuators.printingRollerMotor;

    results.push({
      id: 9,
      name: 'TEST 9: Sensor Failure Safe Response',
      description: 'Printing position sensor stuck OFF; PLC detects sensor fault and stops motors safely.',
      expected: 'faultActive=true, state=FAULT, conveyorMotor=false',
      actual: `faultActive=${snap.faultActive}, state=${snap.plcStateLabel}, conveyorMotor=${snap.actuators.conveyorMotor}`,
      passed,
      durationMs: Math.round(performance.now() - t0),
    });
  }

  // TEST 10: Production counter verification
  {
    const t0 = performance.now();
    const plc = new PLCController();
    plc.updateParameters({
      defectProbabilityPct: 0,
      fabricProductionIntervalMs: 999999,
    });
    plc.preheatDryer();
    plc.start();

    // Feed 3 good + 2 defective pieces
    const seq: Array<'NONE' | 'INCOMPLETE_PATTERN' | 'MISALIGNMENT'> = [
      'NONE',
      'INCOMPLETE_PATTERN',
      'NONE',
      'NONE',
      'MISALIGNMENT',
    ];
    for (const d of seq) {
      plc.injectDefect(d, false);
      plc.spawnManualFabricPiece();
      runSteps(plc, 1600);
    }

    const done = runUntil(plc, () => plc.getSnapshot().counters.totalProcessed >= 5, 25000);
    // Attempt duplicate commit on an already-counted binned piece
    const binnedSample = plc.getSnapshot().recentBinnedPieces[0];
    const duplicateAllowed = binnedSample
      ? plc.tracker.commitSortedPiece({ ...binnedSample, sorted: false }, 'GOOD_BIN')
      : true;

    const snap = plc.getSnapshot();
    const passed =
      done &&
      !duplicateAllowed &&
      snap.counters.totalProcessed === 5 &&
      snap.counters.goodCount === 3 &&
      snap.counters.defectiveCount === 2 &&
      snap.counters.goodPercentage === 60 &&
      snap.counters.defectPercentage === 40 &&
      snap.counters.countedPieceIds.length === 5;

    results.push({
      id: 10,
      name: 'TEST 10: Production Counter Verification',
      description: 'Counts update exactly once per sorted piece; duplicate commits blocked; percentages accurate.',
      expected: 'total=5, good=3 (60%), defective=2 (40%), duplicateAllowed=false',
      actual: `total=${snap.counters.totalProcessed}, good=${snap.counters.goodCount} (${snap.counters.goodPercentage}%), defective=${snap.counters.defectiveCount} (${snap.counters.defectPercentage}%), duplicateAllowed=${duplicateAllowed}`,
      passed,
      durationMs: Math.round(performance.now() - t0),
    });
  }

  return results;
}
