import { PLCController } from '../plc/plcController';
import { MachineSnapshot } from '../types/machineTypes';

export type SnapshotListener = (snapshot: MachineSnapshot) => void;

export class SimulationEngine {
  public readonly plc: PLCController;
  private rafId: number | null = null;
  private lastFrameTs: number | null = null;
  private listeners = new Set<SnapshotListener>();
  private lastUiEmitTs = 0;

  constructor() {
    this.plc = new PLCController();
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastFrameTs = performance.now();

    const tick = (now: number) => {
      const prev = this.lastFrameTs ?? now;
      const elapsedMs = Math.min(now - prev, 50);
      this.lastFrameTs = now;

      // Run PLC scan at fixed substeps for deterministic stability
      const substeps = elapsedMs > 20 ? 2 : 1;
      const stepMs = elapsedMs / substeps;
      for (let i = 0; i < substeps; i++) {
        this.plc.step(stepMs);
      }

      // Emit at ~30fps to keep React rendering smooth and responsive
      if (now - this.lastUiEmitTs >= 32) {
        this.lastUiEmitTs = now;
        this.notify();
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
      this.lastFrameTs = null;
    }
  }

  public subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.plc.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public notify(): void {
    const snap = this.plc.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public getSnapshot(): MachineSnapshot {
    return this.plc.getSnapshot();
  }
}
