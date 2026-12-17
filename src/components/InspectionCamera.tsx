import React from 'react';
import {
  ActuatorState,
  RejectionReason,
  SensorState,
  SortDecision,
} from '../types/machineTypes';

interface InspectionCameraProps {
  inspectionBusy: boolean;
  inspectionComplete: boolean;
  lastDecision: SortDecision;
  lastReason: RejectionReason;
  actuators: ActuatorState;
  sensors: SensorState;
  emergencyStop: boolean;
  faultActive: boolean;
  simTimeMs: number;
}

export const InspectionCamera: React.FC<InspectionCameraProps> = ({
  inspectionBusy,
  inspectionComplete,
  lastDecision,
  lastReason,
  sensors,
  emergencyStop,
  faultActive,
  simTimeMs,
}) => {
  const statusColor =
    emergencyStop || faultActive
      ? '#ef4444'
      : inspectionBusy
      ? '#eab308'
      : lastDecision === 'GOOD'
      ? '#22c55e'
      : lastDecision === 'DEFECTIVE'
      ? '#ef4444'
      : '#3b82f6';

  const scanOffset = inspectionBusy
    ? Math.sin(simTimeMs / 75) * 28
    : 0;

  return (
    <g id="station-inspection-camera">
      {/* Station Frame Label */}
      <rect x="676" y="16" width="180" height="24" rx="4" fill="#1e293b" stroke="#475569" strokeWidth="1" />
      <circle cx="689" cy="28" r="5" fill={statusColor} />
      <text x="700" y="32" fill="#e2e8f0" fontSize="10.5" fontWeight="700" fontFamily="monospace">
        4. VISION CAMERA
      </text>

      {/* Camera Gantry Mast */}
      <rect x="758" y="110" width="14" height="72" fill="#475569" stroke="#64748b" />
      <rect x="716" y="102" width="98" height="14" rx="3" fill="#334155" stroke="#64748b" />

      {/* Inspection Result Banner */}
      <g transform="translate(698, 52)">
        <rect
          x="0"
          y="0"
          width="134"
          height="42"
          rx="4"
          fill="#0f172a"
          stroke={statusColor}
          strokeWidth="1.5"
        />
        <text x="8" y="15" fill="#94a3b8" fontSize="7.5" fontFamily="monospace">
          {inspectionBusy ? 'SCANNING FABRIC...' : 'QUALITY DECISION'}
        </text>
        <text
          x="8"
          y="31"
          fill={
            inspectionBusy
              ? '#facc15'
              : lastDecision === 'GOOD'
              ? '#4ade80'
              : lastDecision === 'DEFECTIVE'
              ? '#f87171'
              : '#94a3b8'
          }
          fontSize="11"
          fontWeight="800"
          fontFamily="monospace"
        >
          {inspectionBusy
            ? 'INSPECTING'
            : lastDecision === 'GOOD'
            ? 'GOOD / ACCEPT'
            : lastDecision === 'DEFECTIVE'
            ? `REJECT: ${lastReason.slice(0, 11)}`
            : 'STANDBY'}
        </text>
      </g>

      {/* Industrial Camera Body + Ring Light */}
      <g transform="translate(765, 166)">
        <rect x="-20" y="-14" width="40" height="26" rx="4" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.5" />
        <rect x="-12" y="12" width="24" height="8" rx="2" fill="#0f172a" stroke="#64748b" />
        <circle cx="0" cy="-1" r="6" fill={inspectionBusy ? '#38bdf8' : '#334155'} />
        {/* LED Ring Light Bar */}
        <rect
          x="-28"
          y="20"
          width="56"
          height="5"
          rx="2"
          fill={inspectionBusy ? '#e0f2fe' : '#475569'}
        />
      </g>

      {/* Camera Scanning Cone & Sweeping Laser Beam */}
      {inspectionBusy && (
        <g>
          <polygon
            points="742,191 788,191 818,248 712,248"
            fill="#38bdf8"
            opacity="0.16"
          />
          <line
            x1={765 + scanOffset}
            y1="192"
            x2={765 + scanOffset}
            y2="250"
            stroke="#22d3ee"
            strokeWidth="2.5"
          />
        </g>
      )}

      {/* Camera Trigger & Complete Sensors */}
      <g transform="translate(765, 294)">
        <rect x="-54" y="0" width="108" height="22" rx="3" fill="#0f172a" stroke="#475569" />
        <circle cx="-42" cy="11" r="4" fill={sensors.cameraTriggerSensor ? '#22c55e' : '#475569'} />
        <text x="-18" y="14" textAnchor="middle" fill="#cbd5e1" fontSize="7.5" fontFamily="monospace">
          S5 TRG
        </text>
        <circle cx="14" cy="11" r="4" fill={inspectionComplete ? '#38bdf8' : '#475569'} />
        <text x="36" y="14" textAnchor="middle" fill="#cbd5e1" fontSize="7.5" fontFamily="monospace">
          DONE
        </text>
      </g>
    </g>
  );
};
