import { DefectGenerator } from './defectGenerator';
import { FabricTracker } from '../plc/fabricTracker';
import { FabricPiece, SimulationParameters } from '../types/machineTypes';

export class FabricGenerator {
  private elapsedSinceLastFeedMs = 0;

  constructor(
    private readonly tracker: FabricTracker,
    private readonly defectGenerator: DefectGenerator
  ) {}

  public reset(): void {
    this.elapsedSinceLastFeedMs = 0;
  }

  /**
   * Forces immediate feed on start if line is empty at entry, then feeds every interval.
   */
  public stepAutoFeed(
    dtMs: number,
    feedMotorActive: boolean,
    params: SimulationParameters,
    simTimeMs: number
  ): { spawned: FabricPiece | null; consumedOneShot: boolean } {
    if (!feedMotorActive) {
      return { spawned: null, consumedOneShot: false };
    }

    const active = this.tracker.getActivePieces();
    const minEntrySpacingM = 0.52;
    const entryBlocked = active.some((p) => p.positionM < minEntrySpacingM);

    this.elapsedSinceLastFeedMs += dtMs;

    const shouldSpawnInitial = active.length === 0 && this.elapsedSinceLastFeedMs >= 150;
    const shouldSpawnPeriodic =
      this.elapsedSinceLastFeedMs >= params.fabricProductionIntervalMs;

    if (!entryBlocked && (shouldSpawnInitial || shouldSpawnPeriodic)) {
      this.elapsedSinceLastFeedMs = 0;
      const { defect, consumedOneShot } = this.defectGenerator.nextDefect(params);
      const piece = this.tracker.spawnPiece(defect, simTimeMs, 0.14);
      return { spawned: piece, consumedOneShot };
    }

    return { spawned: null, consumedOneShot: false };
  }

  public spawnManualPiece(
    params: SimulationParameters,
    simTimeMs: number
  ): { spawned: FabricPiece; consumedOneShot: boolean } {
    const { defect, consumedOneShot } = this.defectGenerator.nextDefect(params);
    const piece = this.tracker.spawnPiece(defect, simTimeMs, 0.14);
    return { spawned: piece, consumedOneShot };
  }
}
