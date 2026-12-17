import React, { useState } from 'react';
import { AlarmEvent, AlarmSeverity } from '../types/machineTypes';

interface AlarmLogProps {
  alarms: AlarmEvent[];
  onAcknowledgeAll: () => void;
  onClearInfo: () => void;
}

export const AlarmLog: React.FC<AlarmLogProps> = ({
  alarms,
  onAcknowledgeAll,
  onClearInfo,
}) => {
  const [filter, setFilter] = useState<'ALL' | AlarmSeverity>('ALL');

  const filtered =
    filter === 'ALL' ? alarms : alarms.filter((a) => a.severity === filter);

  const unackedCount = alarms.filter((a) => !a.acknowledged).length;

  return (
    <section className="hmi-card">
      <div className="hmi-card-header">
        <h3>ALARM & EVENT LOG</h3>
        <div className="alarm-actions">
          <span className={`status-pill ${unackedCount > 0 ? 'pill-red' : 'pill-grey'}`}>
            UNACK: {unackedCount}
          </span>
          <button type="button" className="btn btn-xs btn-muted" onClick={onAcknowledgeAll}>
            ACK ALL
          </button>
          <button type="button" className="btn btn-xs btn-muted" onClick={onClearInfo}>
            CLEAR INFO
          </button>
        </div>
      </div>

      <div className="alarm-filters">
        {(['ALL', 'CRITICAL', 'WARNING', 'INFO'] as const).map((lvl) => (
          <button
            key={lvl}
            type="button"
            className={`btn btn-xs ${filter === lvl ? 'btn-blue-active' : 'btn-muted'}`}
            onClick={() => setFilter(lvl)}
          >
            {lvl}
          </button>
        ))}
      </div>

      <div className="alarm-table-wrap">
        {filtered.length === 0 ? (
          <div className="alarm-empty">No events matching filter.</div>
        ) : (
          <table className="alarm-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Sev</th>
                <th>Code</th>
                <th>Message</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 80).map((ev) => (
                <tr key={ev.id} className={`alarm-row sev-${ev.severity.toLowerCase()}`}>
                  <td className="mono">{ev.timestamp}</td>
                  <td>
                    <span className={`sev-badge sev-${ev.severity.toLowerCase()}`}>
                      {ev.severity}
                    </span>
                  </td>
                  <td className="mono">{ev.code}</td>
                  <td>{ev.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};
