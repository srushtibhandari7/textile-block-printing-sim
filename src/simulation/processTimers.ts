export class CountdownTimer {
  private remainingMs = 0;

  public trigger(durationMs: number): void {
    this.remainingMs = Math.max(this.remainingMs, durationMs);
  }

  public tick(dtMs: number): void {
    if (this.remainingMs > 0) {
      this.remainingMs = Math.max(0, this.remainingMs - dtMs);
    }
  }

  public getRemainingMs(): number {
    return this.remainingMs;
  }

  public isActive(): boolean {
    return this.remainingMs > 0;
  }

  public reset(): void {
    this.remainingMs = 0;
  }
}
