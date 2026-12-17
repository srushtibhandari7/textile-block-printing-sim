import React from 'react';
import { ActuatorState, SensorState } from '../types/machineTypes';

interface DryingUnitProps {
  actualTempC: number;
  setpointC: number;
  heaterOn: boolean;
  temperatureAlarm: boolean;
  actuators: ActuatorState;
  sensors: SensorState;
  emergencyStop: boolean;
  faultActive: boolean;
}

export const DryingUnit: React.FC<DryingUnitProps> = ({
  actualTempC,
  setpointC,
  heaterOn,
  temperatureAlarm,
  sensors,
  emergencyStop,
  faultActive,
}) => {
  const tempRatio = Math.min(1, Math.max(0, (actualTempC - 25) / 120));
  const chamberReady = actualTempC >= setpointC - 5;

  const statusColor =
    emergencyStop || faultActive
      ? '#ef4444'
      : temperatureAlarm
      ? '#eab308'
      : heaterOn || chamberReady
      ? '#3b82f6'
      : '#64748b';

  const coilColor = heaterOn
    ? '#f97316'
    : tempRatio > 0.35
    ? '#b45309'
    : '#475569';

  return (
    <g id="station-drying-unit">
      {/* Station Frame Label */}
      <rect x="444" y="16" width="192" height="24" rx="4" fill="#1e293b" stroke="#475569" strokeWidth="1" />
      <circle cx="457" cy="28" r="5" fill={statusColor} />
      <text x="468" y="32" fill="#e2e8f0" fontSize="10.5" fontWeight="700" fontFamily="monospace">
        3. AUTOMATIC DRYING
      </text>

      {/* Temperature Gauge Hood */}
      <g transform="translate(466, 52)">
        <rect
          x="0"
          y="0"
          width="148"
          height="52"
          rx="5"
          fill="#0f172a"
          stroke={temperatureAlarm ? '#eab308' : '#475569'}
          strokeWidth={temperatureAlarm ? 2 : 1}
        />
        <text x="10" y="16" fill="#94a3b8" fontSize="8" fontFamily="monospace">
          CHAMBER TEMP / SP {setpointC}°C
        </text>
        <text
          x="10"
          y="36"
          fill={temperatureAlarm ? '#facc15' : chamberReady ? '#4ade80' : '#fb923c'}
          fontSize="16"
          fontWeight="800"
          fontFamily="monospace"
        >
          {actualTempC.toFixed(1)}°C
        </text>
        <rect
          x="92"
          y="22"
          width="48"
          height="16"
          rx="3"
          fill={heaterOn ? '#7c2d12' : '#1e293b'}
          stroke={heaterOn ? '#f97316' : '#475569'}
        />
        <text
          x="116"
          y="33"
          textAnchor="middle"
          fill={heaterOn ? '#fdba74' : '#94a3b8'}
          fontSize="8"
          fontWeight="700"
          fontFamily="monospace"
        >
          {heaterOn ? 'HTR ON' : 'HTR OFF'}
        </text>
        <text x="10" y="47" fill={chamberReady ? '#4ade80' : '#facc15'} fontSize="7.5" fontFamily="monospace">
          {chamberReady ? 'DRYING TEMP READY' : 'BELOW SETPOINT'}
        </text>
      </g>

      {/* Insulated Drying Chamber Outer Shell */}
      <rect
        x="420"
        y="118"
        width="240"
        height="112"
        rx="6"
        fill="#1e293b"
        stroke="#64748b"
        strokeWidth="2.5"
      />
      {/* Chamber Heat Glow Window */}
      <rect
        x="432"
        y="128"
        width="216"
        height="72"
        rx="4"
        fill="#ea580c"
        opacity={0.08 + tempRatio * 0.25}
      />
      <rect
        x="432"
        y="128"
        width="216"
        height="72"
        rx="4"
        fill="none"
        stroke="#475569"
        strokeWidth="1.5"
      />

      {/* IR Heating Elements */}
      {[452, 488, 524, 560, 596].map((cx) => (
        <g key={cx} transform={`translate(${cx}, 136)`}>
          <rect
            x="0"
            y="0"
            width="24"
            height="12"
            rx="4"
            fill={coilColor}
            opacity={heaterOn ? 0.95 : 0.55}
          />
          {heaterOn && (
            <path
              d="M 4 16 Q 8 24 4 32 M 12 16 Q 16 24 12 32 M 20 16 Q 24 24 20 32"
              fill="none"
              stroke="#fb923c"
              strokeWidth="1.5"
              opacity="0.7"
            />
          )}
        </g>
      ))}

      {/* Exhaust Vent */}
      <rect x="524" y="106" width="32" height="12" fill="#334155" stroke="#64748b" />

      {/* Entry & Exit Sensors */}
      <g transform="translate(432, 294)">
        <rect x="-24" y="0" width="54" height="22" rx="3" fill="#0f172a" stroke="#475569" />
        <circle cx="-14" cy="11" r="4" fill={sensors.dryerEntrySensor ? '#22c55e' : '#475569'} />
        <text x="10" y="14" textAnchor="middle" fill="#cbd5e1" fontSize="7.5" fontFamily="monospace">
          S3 IN
        </text>
      </g>

      <g transform="translate(646, 294)">
        <rect x="-28" y="0" width="56" height="22" rx="3" fill="#0f172a" stroke="#475569" />
        <circle cx="-17" cy="11" r="4" fill={sensors.dryerExitSensor ? '#22c55e' : '#475569'} />
        <text x="8" y="14" textAnchor="middle" fill="#cbd5e1" fontSize="7.5" fontFamily="monospace">
          S4 OUT
        </text>
      </g>
    </g>
  );
};
