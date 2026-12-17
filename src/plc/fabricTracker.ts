import {
  DefectType,
  FabricPiece,
  ProductionCounters,
  TargetBin,
} from '../types/machineTypes';

export class FabricTracker {
  private activePieces: FabricPiece[] = [];
  private recentBinnedPieces: FabricPiece[] = [];
  private nextPieceId = 1;
  private countedIds = new Set<number>();
  private goodCount = 0;
  private defectiveCount = 0;

  public spawnPiece(
    printDefect: DefectType,
    simTimeMs: number,
    initialPositionM = 0.12
  ): FabricPiece {
    const id = this.nextPieceId++;
    const misalignmentOffset =
      printDefect === 'MISALIGNMENT' ? ((id % 2 === 0 ? 1 : -1) * 7) : 0;

    const piece: FabricPiece = {
      id,
      label: `FAB-${String(id).padStart(4, '0')}`,
      positionM: initialPositionM,
      lengthM: 0.34,
      printedCoverage: 0,
      printed: false,
      printDefect,
      misalignmentOffset,
      dryingTimeMs: 0,
      dryingProgress: 0,
      dried: false,
      inspectionStatus: 'PENDING',
      inspectionElapsedMs: 0,
      sortDecision: 'NONE',
      defectReason: 'NONE',
      sortingInitiated: false,
      sorted: false,
      targetBin: 'NONE',
      binDropProgress: 0,
      createdAtSimMs: simTimeMs,
    };

    this.activePieces.push(piece);
    return piece;
  }

  public getActivePieces(): FabricPiece[] {
    return this.activePieces;
  }

  public getRecentBinnedPieces(): FabricPiece[] {
    return this.recentBinnedPieces;
  }

  public setActivePieces(pieces: FabricPiece[]): void {
    this.activePieces = pieces;
  }

  /**
   * Records a piece entering its final collection bin exactly once.
   * Prevents duplicate sorting and duplicate counter increments.
   */
  public commitSortedPiece(piece: FabricPiece, targetBin: TargetBin): boolean {
    if (piece.sorted || this.countedIds.has(piece.id) || targetBin === 'NONE') {
      return false;
    }
    if (piece.sortDecision !== 'GOOD' && piece.sortDecision !== 'DEFECTIVE') {
      return false;
    }

    piece.sorted = true;
    piece.targetBin = targetBin;
    this.countedIds.add(piece.id);

    if (targetBin === 'GOOD_BIN') {
      this.goodCount += 1;
    } else if (targetBin === 'REJECT_BIN') {
      this.defectiveCount += 1;
    }

    this.recentBinnedPieces = [
      { ...piece },
      ...this.recentBinnedPieces,
    ].slice(0, 16);

    return true;
  }

  public removeSortedCompletedPieces(): void {
    this.activePieces = this.activePieces.filter((p) => !p.sorted);
  }

  public getCounters(): ProductionCounters {
    const totalProcessed = this.goodCount + this.defectiveCount;
    const goodPercentage =
      totalProcessed > 0
        ? Number(((this.goodCount / totalProcessed) * 100).toFixed(1))
        : 0;
    const defectPercentage =
      totalProcessed > 0
        ? Number(((this.defectiveCount / totalProcessed) * 100).toFixed(1))
        : 0;

    return {
      totalProcessed,
      goodCount: this.goodCount,
      defectiveCount: this.defectiveCount,
      goodPercentage,
      defectPercentage,
      countedPieceIds: Array.from(this.countedIds),
    };
  }

  public reset(): void {
    this.activePieces = [];
    this.recentBinnedPieces = [];
    this.nextPieceId = 1;
    this.countedIds.clear();
    this.goodCount = 0;
    this.defectiveCount = 0;
  }
}
