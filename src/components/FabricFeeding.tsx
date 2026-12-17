import React from 'react';
import { ActuatorState, SensorState } from '../types/machineTypes';

interface FabricFeedingProps {
  feedRollAngleDeg: number;
  conveyorOffsetPx: number;
  conveyorSpeedMPerMin: number;
  actuators: ActuatorState;
  sensors: SensorState;
  emergencyStop: boolean;
  faultActive: boolean;
}

export const FabricFeeding: React.FC<FabricFeedingProps> = ({
  feedRollAngleDeg,
  conveyorSpeedMPerMin,
  actuators,
  sensors,
  emergencyStop,
  faultActive,
}) => {
  const statusColor =
    emergencyStop || faultActive
      ? '#ef4444'
      : actuators.fabricFeedMotor
      ? '#22c55e'
      : '#64748b';

  const encoderColor = sensors.conveyorEncoderPulse ? '#38bdf8' : '#334155';

  return (
    <g id="station-fabric-feeding">
      {/* Station Frame Label */}
      <rect x="20" y="16" width="192" height="24" rx="4" fill="#1e293b" stroke="#475569" strokeWidth="1" />
      <circle cx="33" cy="28" r="5" fill={statusColor} />
      <text x="44" y="32" fill="#e2e8f0" fontSize="10.5" fontWeight="700" fontFamily="monospace">
        1. FABRIC FEEDING
      </text>

      {/* Metallic A-Frame Roll Stand */}
      <path
        d="M 42 330 L 66 170 L 90 170 L 114 330 M 52 275 L 104 275"
        fill="none"
        stroke="#64748b"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="34" y="328" width="88" height="10" rx="2" fill="#334155" stroke="#475569" />

      {/* Unwinding Fabric Web from Roll to Conveyor */}
      <path
        d="M 110 174 Q 116 218 128 232 L 175 232"
        fill="none"
        stroke="#f8fafc"
        strokeWidth="6"
        strokeLinecap="round"
      />

      {/* Rotating Fabric Roll */}
      <g transform={`translate(78, 174) rotate(${feedRollAngleDeg})`}>
        <circle r="38" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="3" />
        <circle r="28" fill="none" stroke="#e2e8f0" strokeWidth="1.5" strokeDasharray="6 4" />
        <circle r="18" fill="none" stroke="#cbd5e1" strokeWidth="1.5" />
        <line x1="-34" y1="0" x2="34" y2="0" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 6" />
        <line x1="0" y1="-34" x2="0" y2="34" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 6" />
        <circle r="9" fill="#475569" stroke="#1e293b" strokeWidth="2" />
        <circle r="3" fill="#cbd5e1" />
      </g>

      {/* Feed Motor Housing */}
      <g transform="translate(22, 224)">
        <rect x="0" y="0" width="32" height="24" rx="4" fill="#334155" stroke="#64748b" />
        <circle cx="16" cy="12" r="7" fill={actuators.fabricFeedMotor ? '#22c55e' : '#475569'} />
        <text x="16" y="36" textAnchor="middle" fill="#94a3b8" fontSize="8" fontFamily="monospace">
          FEED MTR
        </text>
      </g>

      {/* Conveyor Drive Motor & Encoder */}
      <g transform="translate(120, 294)">
        <rect x="0" y="0" width="54" height="26" rx="4" fill="#1e293b" stroke="#475569" />
        <circle
          cx="14"
          cy="13"
          r="6"
          fill={actuators.conveyorMotor ? '#22c55e' : '#475569'}
        />
        <text x="36" y="11" textAnchor="middle" fill="#cbd5e1" fontSize="7.5" fontFamily="monospace">
          CONV
        </text>
        <text x="36" y="21" textAnchor="middle" fill="#38bdf8" fontSize="8" fontWeight="700" fontFamily="monospace">
          {actuators.conveyorMotor ? `${conveyorSpeedMPerMin.toFixed(0)}m/m` : '0 m/m'}
        </text>
      </g>

      {/* Rotary Encoder */}
      <g transform="translate(192, 294)">
        <rect x="0" y="0" width="44" height="26" rx="4" fill="#0f172a" stroke="#475569" />
        <circle cx="12" cy="13" r="5" fill={encoderColor} />
        <text x="30" y="16" textAnchor="middle" fill="#cbd5e1" fontSize="7.5" fontFamily="monospace">
          ENC
        </text>
      </g>

      {/* Fabric Presence Sensor */}
      <g transform="translate(148, 212)">
        <rect x="-12" y="-16" width="24" height="14" rx="3" fill="#0f172a" stroke="#64748b" />
        <circle
          cx="0"
          cy="-9"
          r="4"
          fill={sensors.fabricPresenceSensor ? '#22c55e' : '#475569'}
        />
        {sensors.fabricPresenceSensor && (
          <line x1="0" y1="-2" x2="0" y2="20" stroke="#22c55e" strokeWidth="1.5" strokeDasharray="3 2" />
        )}
        <text x="0" y="-21" textAnchor="middle" fill="#94a3b8" fontSize="8" fontFamily="monospace">
          S1 PRESENCE
        </text>
      </g>
    </g>
  );
};
