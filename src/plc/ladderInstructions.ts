import {
  CounterType,
  PLCCounterState,
  PLCTimerState,
  TimerType,
} from '../types/ladderTypes';

export function createTimer(
  id: string,
  type: TimerType,
  label: string,
  ptMs: number
): PLCTimerState {
  return {
    id,
    type,
    label,
    in: false,
    q: false,
    etMs: 0,
    ptMs,
    prevIn: false,
  };
}

export function createCounter(
  id: string,
  type: CounterType,
  label: string,
  pv: number,
  initialCv = 0
): PLCCounterState {
  return {
    id,
    type,
    label,
    cu: false,
    cd: false,
    r: false,
    ld: false,
    q: type === 'CTD' ? initialCv <= 0 : initialCv >= pv,
    qu: initialCv >= pv,
    qd: initialCv <= 0,
    cv: initialCv,
    pv,
    prevCu: false,
    prevCd: false,
  };
}

/**
 * IEC 61131-3 TON (On-Delay Timer):
 * Q becomes TRUE after IN has been continuously TRUE for PT milliseconds.
 */
export function evalTON(
  timer: PLCTimerState,
  inSignal: boolean,
  dtMs: number,
  ptMs?: number
): PLCTimerState {
  if (ptMs !== undefined) {
    timer.ptMs = ptMs;
  }
  timer.in = inSignal;

  if (!inSignal) {
    timer.etMs = 0;
    timer.q = false;
  } else {
    timer.etMs = Math.min(timer.ptMs, timer.etMs + dtMs);
    timer.q = timer.etMs >= timer.ptMs;
  }

  timer.prevIn = inSignal;
  return timer;
}

/**
 * IEC 61131-3 TOF (Off-Delay Timer):
 * Q becomes TRUE immediately on IN=TRUE; when IN goes FALSE, Q remains TRUE for PT ms.
 */
export function evalTOF(
  timer: PLCTimerState,
  inSignal: boolean,
  dtMs: number,
  ptMs?: number,
  forceReset = false
): PLCTimerState {
  if (ptMs !== undefined) {
    timer.ptMs = ptMs;
  }
  timer.in = inSignal;

  if (forceReset) {
    timer.q = false;
    timer.etMs = 0;
    timer.prevIn = false;
    return timer;
  }

  if (inSignal) {
    timer.q = true;
    timer.etMs = 0;
  } else if (timer.q) {
    timer.etMs = Math.min(timer.ptMs, timer.etMs + dtMs);
    if (timer.etMs >= timer.ptMs) {
      timer.q = false;
    }
  }

  timer.prevIn = inSignal;
  return timer;
}

/**
 * IEC 61131-3 TP (Pulse Timer):
 * Rising edge on IN starts a fixed-duration pulse Q=TRUE for PT milliseconds.
 */
export function evalTP(
  timer: PLCTimerState,
  inSignal: boolean,
  dtMs: number,
  ptMs?: number,
  forceReset = false
): PLCTimerState {
  if (ptMs !== undefined) {
    timer.ptMs = ptMs;
  }
  timer.in = inSignal;

  if (forceReset) {
    timer.q = false;
    timer.etMs = 0;
    timer.prevIn = inSignal;
    return timer;
  }

  const risingEdge = inSignal && !timer.prevIn;

  if (risingEdge && !timer.q) {
    timer.q = true;
    timer.etMs = 0;
  } else if (timer.q) {
    timer.etMs = Math.min(timer.ptMs, timer.etMs + dtMs);
    if (timer.etMs >= timer.ptMs) {
      timer.q = false;
      if (!inSignal) {
        timer.etMs = 0;
      }
    }
  } else if (!inSignal) {
    timer.etMs = 0;
  }

  timer.prevIn = inSignal;
  return timer;
}

/**
 * IEC 61131-3 CTU (Count Up):
 * Increments CV on rising edge of CU; resets CV=0 when R is TRUE; Q = (CV >= PV).
 */
export function evalCTU(
  counter: PLCCounterState,
  cu: boolean,
  r: boolean,
  pv?: number
): PLCCounterState {
  if (pv !== undefined) {
    counter.pv = pv;
  }
  counter.cu = cu;
  counter.r = r;

  if (r) {
    counter.cv = 0;
  } else if (cu && !counter.prevCu) {
    counter.cv += 1;
  }

  counter.q = counter.cv >= counter.pv;
  counter.qu = counter.q;
  counter.prevCu = cu;
  return counter;
}

/**
 * IEC 61131-3 CTD (Count Down):
 * Decrements CV on rising edge of CD (down to 0); loads CV=PV when LD is TRUE; Q = (CV <= 0).
 */
export function evalCTD(
  counter: PLCCounterState,
  cd: boolean,
  ld: boolean,
  pv?: number
): PLCCounterState {
  if (pv !== undefined) {
    counter.pv = pv;
  }
  counter.cd = cd;
  counter.ld = ld;

  if (ld) {
    counter.cv = counter.pv;
  } else if (cd && !counter.prevCd && counter.cv > 0) {
    counter.cv -= 1;
  }

  counter.q = counter.cv <= 0;
  counter.qd = counter.q;
  counter.prevCd = cd;
  return counter;
}

/**
 * IEC 61131-3 CTUD (Count Up/Down):
 * Tracks live Work-In-Progress (WIP): +1 on CU rising edge, -1 on CD rising edge.
 */
export function evalCTUD(
  counter: PLCCounterState,
  cu: boolean,
  cd: boolean,
  r: boolean,
  ld: boolean,
  pv?: number
): PLCCounterState {
  if (pv !== undefined) {
    counter.pv = pv;
  }
  counter.cu = cu;
  counter.cd = cd;
  counter.r = r;
  counter.ld = ld;

  if (r) {
    counter.cv = 0;
  } else if (ld) {
    counter.cv = counter.pv;
  } else {
    if (cu && !counter.prevCu) {
      counter.cv += 1;
    }
    if (cd && !counter.prevCd && counter.cv > 0) {
      counter.cv -= 1;
    }
  }

  counter.qu = counter.cv >= counter.pv;
  counter.qd = counter.cv <= 0;
  counter.q = counter.qu;
  counter.prevCu = cu;
  counter.prevCd = cd;
  return counter;
}
