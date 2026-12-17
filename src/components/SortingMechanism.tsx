import React from 'react';
import {
  ActuatorState,
  FabricPiece,
  ProductionCounters,
  SensorState,
} from '../types/machineTypes';

interface SortingMechanismProps {
  actuators: ActuatorState;
  sensors: SensorState;
  counters: ProductionCounters;
  recentBinnedPieces: FabricPiece[];
  emergencyStop: boolean;
  faultActive: boolean;
}

export const SortingMechanism: React.FC<SortingMechanismProps> = ({
  actuators,
  sensors,
  counters,
  recentBinnedPieces,
  emergencyStop,
  faultActive,
}) => {
  const statusColor =
    emergencyStop || faultActive
      ? '#ef4444'
      : actuators.goodSortingActuator
      ? '#22c55e'
      : actuators.defectiveSortingActuator
      ? '#ef4444'
      : '#3b82f6';

  // Diverter paddle rotation: neutral = 0, good = -22 deg (left/front chute), defective = +22 deg (right/rear chute)
  const paddleAngle = actuators.goodSortingActuator
    ? -26
    : actuators.defectiveSortingActuator
    ? 26
    : 0;

  const goodStacks = recentBinnedPieces
    .filter((p) => p.targetBin === 'GOOD_BIN')
    .slice(0, 6);
  const rejectStacks = recentBinnedPieces
    .filter((p) => p.targetBin === 'REJECT_BIN')
    .slice(0, 6);

  return (
    <g id="station-sorting-mechanism">
      {/* Station Frame Label */}
      <rect x="888" y="16" width="174" height="24" rx="4" fill="#1e293b" stroke="#475569" strokeWidth="1" />
      <circle cx="901" cy="28" r="5" fill={statusColor} />
      <text x="912" y="32" fill="#e2e8f0" fontSize="10.5" fontWeight="700" fontFamily="monospace">
        5. AUTO SORTING
      </text>

      {/* Pneumatic Diverter Cylinder Housing */}
      <g transform="translate(946, 154)">
        <rect x="-26" y="-20" width="52" height="36" rx="4" fill="#1e293b" stroke="#64748b" />
        <text x="0" y="-4" textAnchor="middle" fill="#94a3b8" fontSize="7.5" fontFamily="monospace">
          DIVERTER
        </text>
        <text
          x="0"
          y="9"
          textAnchor="middle"
          fill={
            actuators.goodSortingActuator
              ? '#4ade80'
              : actuators.defectiveSortingActuator
              ? '#f87171'
              : '#cbd5e1'
          }
          fontSize="8.5"
          fontWeight="800"
          fontFamily="monospace"
        >
          {actuators.goodSortingActuator
            ? '-> GOOD'
            : actuators.defectiveSortingActuator
            ? '-> REJECT'
            : 'NEUTRAL'}
        </text>
        {/* Actuator Piston Rod */}
        <rect x="-4" y="16" width="8" height="34" fill="#94a3b8" />
      </g>

      {/* Swinging Diverter Gate Arm */}
      <g transform={`translate(972, 224) rotate(${paddleAngle})`}>
        <rect
          x="-6"
          y="-4"
          width="52"
          height="10"
          rx="3"
          fill={
            actuators.goodSortingActuator
              ? '#22c55e'
              : actuators.defectiveSortingActuator
              ? '#ef4444'
              : '#64748b'
          }
          stroke="#e2e8f0"
          strokeWidth="1"
        />
        <circle cx="0" cy="1" r="5" fill="#cbd5e1" />
      </g>

      {/* Sorting Position Sensor */}
      <g transform="translate(936, 294)">
        <rect x="-28" y="0" width="56" height="22" rx="3" fill="#0f172a" stroke="#475569" />
        <circle cx="-17" cy="11" r="4" fill={sensors.sortingPositionSensor ? '#22c55e' : '#475569'} />
        <text x="8" y="14" textAnchor="middle" fill="#cbd5e1" fontSize="7.5" fontFamily="monospace">
          S6 SRT
        </text>
      </g>

      {/* Chute Guides */}
      <path d="M 1020 245 L 1046 296" stroke="#22c55e" strokeWidth="3" strokeDasharray="5 3" opacity="0.7" />
      <path d="M 1030 245 L 1140 296" stroke="#ef4444" strokeWidth="3" strokeDasharray="5 3" opacity="0.7" />

      {/* 6. GOOD FABRIC COLLECTION BIN (GREEN) */}
      <g id="good-fabric-bin" transform="translate(1002, 296)">
        <rect
          x="0"
          y="0"
          width="86"
          height="96"
          rx="5"
          fill="#052e16"
          stroke={sensors.goodBinSensor ? '#4ade80' : '#16a34a'}
          strokeWidth={sensors.goodBinSensor ? 3 : 2}
        />
        {/* Stacked good pieces inside bin */}
        {goodStacks.map((p, idx) => (
          <g key={p.id} transform={`translate(10, ${76 - idx * 9})`}>
            <rect x="0" y="0" width="66" height="7" rx="1.5" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.6" />
            <circle cx="14" cy="3.5" r="1.8" fill="#2563eb" />
            <circle cx="33" cy="3.5" r="1.8" fill="#2563eb" />
            <circle cx="52" cy="3.5" r="1.8" fill="#2563eb" />
          </g>
        ))}
        <rect x="0" y="-18" width="86" height="16" rx="3" fill="#14532d" stroke="#22c55e" />
        <text x="43" y="-7" textAnchor="middle" fill="#dcfce7" fontSize="8" fontWeight="800" fontFamily="monospace">
          6. GOOD ({counters.goodCount})
        </text>
        {/* Good Bin Sensor LED */}
        <circle cx="10" cy="12" r="4" fill={sensors.goodBinSensor ? '#4ade80' : '#166534'} />
        <text x="18" y="15" fill="#86efac" fontSize="7" fontFamily="monospace">
          S7 BIN
        </text>
      </g>

      {/* 7. DEFECTIVE FABRIC COLLECTION BIN (RED) */}
      <g id="defective-fabric-bin" transform="translate(1098, 296)">
        <rect
          x="0"
          y="0"
          width="86"
          height="96"
          rx="5"
          fill="#450a0a"
          stroke={sensors.rejectBinSensor ? '#f87171' : '#dc2626'}
          strokeWidth={sensors.rejectBinSensor ? 3 : 2}
        />
        {/* Stacked defective pieces inside bin */}
        {rejectStacks.map((p, idx) => (
          <g key={p.id} transform={`translate(10, ${76 - idx * 9})`}>
            <rect x="0" y="0" width="66" height="7" rx="1.5" fill="#f1f5f9" stroke="#fca5a5" strokeWidth="0.6" />
            <line x1="10" y1="3.5" x2="56" y2="3.5" stroke="#ef4444" strokeWidth="1.2" strokeDasharray="4 3" />
          </g>
        ))}
        <rect x="0" y="-18" width="86" height="16" rx="3" fill="#7f1d1d" stroke="#ef4444" />
        <text x="43" y="-7" textAnchor="middle" fill="#fee2e2" fontSize="8" fontWeight="800" fontFamily="monospace">
          7. REJECT ({counters.defectiveCount})
        </text>
        {/* Reject Bin Sensor LED */}
        <circle cx="10" cy="12" r="4" fill={sensors.rejectBinSensor ? '#f87171' : '#7f1d1d'} />
        <text x="18" y="15" fill="#fca5a5" fontSize="7" fontFamily="monospace">
          S8 BIN
        </text>
      </g>
    </g>
  );
};
