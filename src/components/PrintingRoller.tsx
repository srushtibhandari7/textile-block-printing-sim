import React from 'react';
import { ActuatorState, SensorState } from '../types/machineTypes';

interface PrintingRollerProps {
  rollerAngleDeg: number;
  rollerRpm: number;
  printingEnabled: boolean;
  synchronized: boolean;
  inkLevelPct: number;
  actuators: ActuatorState;
  sensors: SensorState;
  emergencyStop: boolean;
  faultActive: boolean;
}

export const PrintingRoller: React.FC<PrintingRollerProps> = ({
  rollerAngleDeg,
  rollerRpm,
  printingEnabled,
  synchronized,
  inkLevelPct,
  actuators,
  sensors,
  emergencyStop,
  faultActive,
}) => {
  const statusColor =
    emergencyStop || faultActive
      ? '#ef4444'
      : !printingEnabled
      ? '#64748b'
      : actuators.printingRollerMotor
      ? synchronized
        ? '#3b82f6'
        : '#eab308'
      : '#64748b';

  const inkFillHeight = Math.max(2, (inkLevelPct / 100) * 24);

  return (
    <g id="station-printing-unit">
      {/* Station Frame Label */}
      <rect x="234" y="16" width="174" height="24" rx="4" fill="#1e293b" stroke="#475569" strokeWidth="1" />
      <circle cx="247" cy="28" r="5" fill={statusColor} />
      <text x="257" y="32" fill="#e2e8f0" fontSize="10.5" fontWeight="700" fontFamily="monospace">
        2. ROLLER PRINTING
      </text>

      {/* Overhead Gantry Support */}
      <rect x="262" y="112" width="12" height="122" fill="#475569" stroke="#64748b" />
      <rect x="356" y="112" width="12" height="122" fill="#475569" stroke="#64748b" />
      <rect x="256" y="102" width="118" height="16" rx="3" fill="#334155" stroke="#64748b" />

      {/* Blue Ink Reservoir Tank */}
      <g transform="translate(274, 120)">
        <rect x="0" y="0" width="44" height="30" rx="3" fill="#0f172a" stroke="#64748b" />
        <rect
          x="3"
          y={27 - inkFillHeight}
          width="38"
          height={inkFillHeight}
          rx="1"
          fill="#2563eb"
          opacity="0.85"
        />
        <text x="22" y="18" textAnchor="middle" fill="#e2e8f0" fontSize="8" fontWeight="700" fontFamily="monospace">
          INK {inkLevelPct.toFixed(0)}%
        </text>
      </g>

      {/* Upper Ink Transfer Roller */}
      <g transform={`translate(328, 152) rotate(${-rollerAngleDeg * 1.2})`}>
        <circle r="15" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="2" />
        <line x1="-12" y1="0" x2="12" y2="0" stroke="#93c5fd" strokeWidth="1.5" />
        <circle r="4" fill="#cbd5e1" />
      </g>

      {/* Engraved Patterned Block Printing Roller */}
      <g transform={`translate(315, 206) rotate(${rollerAngleDeg})`}>
        <circle r="24" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="3" />
        {/* Engraved floral block teeth around cylinder */}
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <g key={deg} transform={`rotate(${deg})`}>
            <rect x="-3" y="-27" width="6" height="5" rx="1" fill="#3b82f6" />
            <circle cx="0" cy="-16" r="2.2" fill="#93c5fd" />
          </g>
        ))}
        <circle r="8" fill="#475569" stroke="#e2e8f0" strokeWidth="1.5" />
      </g>

      {/* Lower Pressure Backing Roller under Conveyor */}
      <g transform={`translate(315, 270) rotate(${-rollerAngleDeg})`}>
        <circle r="11" fill="#475569" stroke="#94a3b8" strokeWidth="2" />
        <line x1="-8" y1="0" x2="8" y2="0" stroke="#cbd5e1" strokeWidth="1.5" />
      </g>

      {/* Printing Motor & Sync Badge */}
      <g transform="translate(260, 52)">
        <rect x="0" y="0" width="110" height="40" rx="4" fill="#0f172a" stroke="#475569" />
        <circle
          cx="14"
          cy="14"
          r="5"
          fill={actuators.printingRollerMotor ? '#3b82f6' : '#475569'}
        />
        <text x="25" y="17" fill="#e2e8f0" fontSize="8.5" fontWeight="700" fontFamily="monospace">
          {printingEnabled ? `${rollerRpm} RPM` : 'BYPASS'}
        </text>
        <rect
          x="8"
          y="24"
          width="94"
          height="11"
          rx="2"
          fill={
            !printingEnabled
              ? '#334155'
              : synchronized
              ? '#14532d'
              : '#713f12'
          }
        />
        <text
          x="55"
          y="32"
          textAnchor="middle"
          fill={
            !printingEnabled
              ? '#94a3b8'
              : synchronized
              ? '#4ade80'
              : '#facc15'
          }
          fontSize="7.5"
          fontWeight="700"
          fontFamily="monospace"
        >
          {!printingEnabled
            ? 'PRINT DISABLED'
            : synchronized
            ? 'SYNC LOCKED'
            : 'SYNC MISMATCH'}
        </text>
      </g>

      {/* Printing Position Sensor */}
      <g transform="translate(315, 294)">
        <rect x="-24" y="0" width="48" height="22" rx="3" fill="#0f172a" stroke="#475569" />
        <circle
          cx="-14"
          cy="11"
          r="4"
          fill={sensors.printingPositionSensor ? '#22c55e' : '#475569'}
        />
        <text x="7" y="14" textAnchor="middle" fill="#cbd5e1" fontSize="7.5" fontFamily="monospace">
          S2 PRT
        </text>
      </g>
    </g>
  );
};
