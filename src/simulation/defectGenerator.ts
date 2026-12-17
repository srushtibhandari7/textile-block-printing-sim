import { DefectType, SimulationParameters } from '../types/machineTypes';

const DEFECT_TYPES: DefectType[] = [
  'MISSING_PRINT',
  'MISALIGNMENT',
  'INK_SMEARING',
  'INCOMPLETE_PATTERN',
];

export class DefectGenerator {
  private prngSeed = 1337;

  public nextDefect(params: SimulationParameters): {
    defect: DefectType;
    consumedOneShot: boolean;
  } {
    if (params.injectedDefect !== 'NONE') {
      return {
        defect: params.injectedDefect,
        consumedOneShot: !params.continuousDefectInjection,
      };
    }

    if (params.defectProbabilityPct <= 0) {
      return { defect: 'NONE', consumedOneShot: false };
    }

    // Deterministic LCG PRNG so simulation & tests are reproducible
    this.prngSeed = (this.prngSeed * 1664525 + 1013904223) >>> 0;
    const roll = (this.prngSeed / 4294967296) * 100;

    if (roll < params.defectProbabilityPct) {
      this.prngSeed = (this.prngSeed * 1664525 + 1013904223) >>> 0;
      const idx = this.prngSeed % DEFECT_TYPES.length;
      return { defect: DEFECT_TYPES[idx], consumedOneShot: false };
    }

    return { defect: 'NONE', consumedOneShot: false };
  }

  public resetSeed(seed = 1337): void {
    this.prngSeed = seed;
  }
}
