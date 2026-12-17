import React from 'react';
import { MachineSnapshot } from '../types/machineTypes';

interface ProductionCountersProps {
  snapshot: MachineSnapshot;
}

export const ProductionCounters: React.FC<ProductionCountersProps> = ({
  snapshot,
}) => {
  const { counters, lastInspectedPiece, lastInspectionDecision, lastDefectReason } =
    snapshot;

  return (
    <section className="hmi-card">
      <div className="hmi-card-header">
        <h3>PRODUCTION COUNTERS & VISION FRAME</h3>
        <span className="status-pill pill-blue">
          CYCLES: {snapshot.cycleCount}
        </span>
      </div>

      <div className="counters-grid">
        <div className="counter-tile">
          <span className="counter-title">TOTAL PROCESSED</span>
          <span className="counter-val">{counters.totalProcessed}</span>
        </div>
        <div className="counter-tile tile-green">
          <span className="counter-title">GOOD PIECES</span>
          <span className="counter-val">{counters.goodCount}</span>
          <span className="counter-sub">{counters.goodPercentage.toFixed(1)}%</span>
        </div>
        <div className="counter-tile tile-red">
          <span className="counter-title">DEFECTIVE PIECES</span>
          <span className="counter-val">{counters.defectiveCount}</span>
          <span className="counter-sub">{counters.defectPercentage.toFixed(1)}%</span>
        </div>
      </div>

      {/* Yield Progress Bar */}
      <div className="yield-bar-wrap">
        <div className="yield-bar-labels">
          <span>Good Yield: {counters.goodPercentage.toFixed(1)}%</span>
          <span>Reject Rate: {counters.defectPercentage.toFixed(1)}%</span>
        </div>
        <div className="yield-bar-track">
          <div
            className="yield-bar-good"
            style={{ width: `${counters.goodPercentage}%` }}
          />
          <div
            className="yield-bar-bad"
            style={{ width: `${counters.defectPercentage}%` }}
          />
        </div>
      </div>

      {/* Simulated Vision Acquisition Frame */}
      <div className="vision-frame-box">
        <div className="vision-frame-header">
          <span>ACQUIRED CAMERA FRAME (RULE-BASED SIM)</span>
          <span
            className={`status-pill ${
              snapshot.inspectionBusy
                ? 'pill-yellow'
                : lastInspectionDecision === 'GOOD'
                ? 'pill-green'
                : lastInspectionDecision === 'DEFECTIVE'
                ? 'pill-red'
                : 'pill-grey'
            }`}
          >
            {snapshot.inspectionBusy
              ? 'SCANNING...'
              : lastInspectionDecision === 'NONE'
              ? 'NO FRAME'
              : `${lastInspectionDecision} (${lastDefectReason})`}
          </span>
        </div>

        <div className="vision-frame-body">
          {lastInspectedPiece ? (
            <div className="vision-details">
              <div>
                <strong>Piece:</strong> {lastInspectedPiece.label}
              </div>
              <div>
                <strong>Printed:</strong>{' '}
                {lastInspectedPiece.printed ? 'YES' : 'NO'} (
                {lastInspectedPiece.printDefect})
              </div>
              <div>
                <strong>Dried:</strong>{' '}
                {lastInspectedPiece.dried ? 'YES (Verified)' : 'NO (Incomplete)'}
              </div>
              <div>
                <strong>Decision:</strong> {lastInspectedPiece.sortDecision} —{' '}
                {lastInspectedPiece.defectReason}
              </div>
            </div>
          ) : (
            <div className="vision-empty">
              Waiting for first fabric sheet to reach inspection camera...
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
