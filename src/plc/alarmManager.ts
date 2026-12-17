import { AlarmCategory, AlarmEvent, AlarmSeverity } from '../types/machineTypes';

const MAX_ALARMS = 200;

export class AlarmManager {
  private events: AlarmEvent[] = [];
  private nextId = 1;

  public log(
    severity: AlarmSeverity,
    category: AlarmCategory,
    code: string,
    message: string,
    simTimeMs: number
  ): AlarmEvent {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    const simSec = (simTimeMs / 1000).toFixed(1).padStart(6, '0');

    const event: AlarmEvent = {
      id: this.nextId++,
      timestamp: `${hh}:${mm}:${ss} [T+${simSec}s]`,
      simTimeMs,
      severity,
      category,
      code,
      message,
      acknowledged: severity === 'INFO',
    };

    this.events = [event, ...this.events].slice(0, MAX_ALARMS);
    return event;
  }

  public acknowledgeAll(): void {
    this.events = this.events.map((ev) => ({ ...ev, acknowledged: true }));
  }

  public clearInfoEvents(): void {
    this.events = this.events.filter((ev) => ev.severity !== 'INFO');
  }

  public reset(): void {
    this.events = [];
    this.nextId = 1;
  }

  public getEvents(): AlarmEvent[] {
    return this.events;
  }
}
