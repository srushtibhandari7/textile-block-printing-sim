import React from 'react';
import {
  FabricPiece,
  MachineSnapshot,
  PLCState,
} from '../types/machineTypes';
import { DryingUnit } from './DryingUnit';
import { FabricFeeding } from './FabricFeeding';
import { InspectionCamera } from './InspectionCamera';
import { PrintingRoller } from './PrintingRoller';
import { SortingMechanism } from './SortingMechanism';

interface MachineLayoutProps {
  snapshot: MachineSnapshot;
  onToggleEmergencyStop: () => void;
}

const METER_TO_PX = 300;
const LINE_ORIGIN_X = 60;

function positionMToPx(posM: number): number {
  return LINE_ORIGIN_X + posM * METER_TO_PX;
}

const FloralMotif: React.FC<{ cx: number; cy: number; faded?: boolean; smeared?: boolean }> = ({
  cx,
  cy,
  faded,
  smeared,
}) => (
  <g transform={`translate(${cx}, ${cy})`} opacity={faded ? 0.35 : 0.95}>
    {smeared && (
      <ellipse cx="4" cy="1" rx="9" ry="5" fill="#1d4ed8" opacity="0.42" />
    )}
    <circle cx="0" cy="-4.5" r="2.1" fill="#1d4ed8" />
    <circle cx="4.3" cy="-1.4" r="2.1" fill="#1d4ed8" />
    <circle cx="2.7" cy="3.7" r="2.1" fill="#1d4ed8" />
    <circle cx="-2.7" cy="3.7" r="2.1" fill="#1d4ed8" />
    <circle cx="-4.3" cy="-1.4" r="2.1" fill="#1d4ed8" />
    <circle cx="0" cy="0" r="1.8" fill="#60a5fa" />
  </g>
);

const FabricSheetGraphic: React.FC<{ piece: FabricPiece }> = ({ piece }) => {
  const sheetW = 96;
  const sheetH = 22;

  let centerX = positionMToPx(piece.positionM);
  let centerY = 239;

  if (piece.sortingInitiated) {
    const targetX = piece.targetBin === 'GOOD_BIN' ? 1045 : 1141;
    const targetY = 334;
    const t = piece.binDropProgress;
    centerX = centerX + (targetX - centerX) * t;
    centerY = centerY + (targetY - centerY) * (t * t);
  }

  const leftX = centerX - sheetW / 2;
  const topY = centerY - sheetH / 2;

  const hasPattern =
    piece.printedCoverage > 0 && piece.printDefect !== 'MISSING_PRINT';
  const revealW = (piece.printedCoverage / 100) * sheetW;

  const borderStroke =
    piece.sortDecision === 'GOOD'
      ? '#22c55e'
      : piece.sortDecision === 'DEFECTIVE'
      ? '#ef4444'
      : piece.inspectionStatus === 'INSPECTING'
      ? '#eab308'
      : '#94a3b8';

  const clipId = `clip-fabric-${piece.id}`;

  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <rect x={leftX} y={topY} width={revealW} height={sheetH} rx="2" />
        </clipPath>
      </defs>

      {/* White Cotton Fabric Sheet */}
      <rect
        x={leftX}
        y={topY}
        width={sheetW}
        height={sheetH}
        rx="2"
        fill="#f8fafc"
        stroke={borderStroke}
        strokeWidth="1.8"
      />

      {/* Progressive Blue Floral Block-Print Pattern */}
      {hasPattern && (
        <g clipPath={`url(#${clipId})`}>
          {piece.printDefect === 'MISALIGNMENT' ? (
            <>
              <FloralMotif cx={leftX + 18} cy={centerY + piece.misalignmentOffset} />
              <FloralMotif cx={leftX + 48} cy={centerY - piece.misalignmentOffset * 0.7} />
              <FloralMotif cx={leftX + 78} cy={centerY + piece.misalignmentOffset} faded />
              {/* Double-stamp ghost */}
              <line
                x1={leftX + 6}
                y1={centerY + 4}
                x2={leftX + sheetW - 6}
                y2={centerY - 4}
                stroke="#3b82f6"
                strokeWidth="1"
                strokeDasharray="3 2"
                opacity="0.7"
              />
            </>
          ) : piece.printDefect === 'INCOMPLETE_PATTERN' ? (
            <>
              <FloralMotif cx={leftX + 18} cy={centerY} />
              <FloralMotif cx={leftX + 48} cy={centerY} faded />
            </>
          ) : (
            <>
              <FloralMotif
                cx={leftX + 18}
                cy={centerY}
                smeared={piece.printDefect === 'INK_SMEARING'}
              />
              <FloralMotif
                cx={leftX + 48}
                cy={centerY}
                smeared={piece.printDefect === 'INK_SMEARING'}
              />
              <FloralMotif
                cx={leftX + 78}
                cy={centerY}
                smeared={piece.printDefect === 'INK_SMEARING'}
              />
              {piece.printDefect === 'INK_SMEARING' && (
                <path
                  d={`M ${leftX + 12} ${centerY + 2} Q ${leftX + 48} ${centerY - 7} ${leftX + 86} ${centerY + 4}`}
                  fill="none"
                  stroke="#1e40af"
                  strokeWidth="3"
                  opacity="0.45"
                />
              )}
            </>
          )}
        </g>
      )}

      {/* Fabric Piece ID & Drying Dot */}
      <text
        x={centerX}
        y={topY - 4}
        textAnchor="middle"
        fill="#cbd5e1"
        fontSize="7.5"
        fontWeight="700"
        fontFamily="monospace"
      >
        {piece.label}
      </text>
      {piece.dried && (
        <circle cx={leftX + sheetW - 5} cy={topY + 5} r="2.5" fill="#fb923c" />
      )}
    </g>
  );
};

export const MachineLayout: React.FC<MachineLayoutProps> = ({
  snapshot,
  onToggleEmergencyStop,
}) => {
  const beltCleats: number[] = [];
  for (let x = 80; x < 1020; x += 36) {
    beltCleats.push(x + (snapshot.conveyorOffsetPx % 36));
  }

  const stateColor = snapshot.emergencyStopLatched || snapshot.faultActive
    ? '#ef4444'
    : snapshot.plcState === PLCState.IDLE
    ? '#64748b'
    : snapshot.plcState === PLCState.QUALITY_INSPECTION
    ? '#eab308'
    : snapshot.plcState === PLCState.GOOD_FABRIC_SORTING
    ? '#22c55e'
    : snapshot.plcState === PLCState.DEFECTIVE_FABRIC_SORTING
    ? '#ef4444'
    : '#3b82f6';

  return (
    <div className="machine-canvas-wrapper">
      <svg
        viewBox="0 0 1280 412"
        className="machine-svg"
        role="img"
        aria-label="Automatic Hand Block Printing and Quality Inspection Production Line"
      >
        <defs>
          <linearGradient id="metalFrame" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="50%" stopColor="#334155" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
          <linearGradient id="beltSurface" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>

        {/* Industrial Shop Floor Backdrop */}
        <rect x="0" y="0" width="1280" height="412" rx="10" fill="#0b1120" />
        <line x1="16" y1="396" x2="1264" y2="396" stroke="#334155" strokeWidth="2" />

        {/* Metallic Support Pedestals */}
        {[130, 390, 680, 920].map((lx) => (
          <g key={lx}>
            <rect x={lx} y="272" width="14" height="124" fill="url(#metalFrame)" stroke="#64748b" />
            <rect x={lx - 8} y="388" width="30" height="8" rx="2" fill="#475569" />
          </g>
        ))}

        {/* Continuous Horizontal Conveyor Bed */}
        <rect
          x="76"
          y="224"
          width="954"
          height="32"
          rx="4"
          fill="url(#beltSurface)"
          stroke="#475569"
          strokeWidth="1.5"
        />
        <rect
          x="72"
          y="256"
          width="962"
          height="16"
          rx="3"
          fill="url(#metalFrame)"
          stroke="#64748b"
        />

        {/* Animated Conveyor Cleats */}
        <g opacity="0.5">
          {beltCleats.map((cx, i) => (
            <line
              key={i}
              x1={cx}
              y1="226"
              x2={cx}
              y2="254"
              stroke="#475569"
              strokeWidth="2"
            />
          ))}
        </g>

        {/* Conveyor End Rollers */}
        <circle cx="80" cy="248" r="14" fill="#334155" stroke="#94a3b8" strokeWidth="2" />
        <circle cx="1024" cy="248" r="14" fill="#334155" stroke="#94a3b8" strokeWidth="2" />

        {/* Station Components */}
        <FabricFeeding
          feedRollAngleDeg={snapshot.feedRollAngleDeg}
          conveyorOffsetPx={snapshot.conveyorOffsetPx}
          conveyorSpeedMPerMin={snapshot.parameters.conveyorSpeedMPerMin}
          actuators={snapshot.actuators}
          sensors={snapshot.sensors}
          emergencyStop={snapshot.emergencyStopLatched}
          faultActive={snapshot.faultActive}
        />

        <PrintingRoller
          rollerAngleDeg={snapshot.printingRollerAngleDeg}
          rollerRpm={snapshot.parameters.printingRollerRpm}
          printingEnabled={snapshot.parameters.printingEnabled}
          synchronized={snapshot.printingSynchronized}
          inkLevelPct={snapshot.inkLevelPct}
          actuators={snapshot.actuators}
          sensors={snapshot.sensors}
          emergencyStop={snapshot.emergencyStopLatched}
          faultActive={snapshot.faultActive}
        />

        <DryingUnit
          actualTempC={snapshot.actualDryerTempC}
          setpointC={snapshot.parameters.dryerSetpointC}
          heaterOn={snapshot.actuators.dryerHeater}
          temperatureAlarm={snapshot.temperatureAlarm}
          actuators={snapshot.actuators}
          sensors={snapshot.sensors}
          emergencyStop={snapshot.emergencyStopLatched}
          faultActive={snapshot.faultActive}
        />

        <InspectionCamera
          inspectionBusy={snapshot.inspectionBusy}
          inspectionComplete={snapshot.inspectionCompleteSignal}
          lastDecision={snapshot.lastInspectionDecision}
          lastReason={snapshot.lastDefectReason}
          actuators={snapshot.actuators}
          sensors={snapshot.sensors}
          emergencyStop={snapshot.emergencyStopLatched}
          faultActive={snapshot.faultActive}
          simTimeMs={snapshot.simTimeMs}
        />

        <SortingMechanism
          actuators={snapshot.actuators}
          sensors={snapshot.sensors}
          counters={snapshot.counters}
          recentBinnedPieces={snapshot.recentBinnedPieces}
          emergencyStop={snapshot.emergencyStopLatched}
          faultActive={snapshot.faultActive}
        />

        {/* Active Moving Fabric Pieces (rendered above conveyor belt) */}
        <g id="active-fabric-pieces">
          {snapshot.activePieces.map((piece) => (
            <FabricSheetGraphic key={piece.id} piece={piece} />
          ))}
        </g>

        {/* 8. INDUSTRIAL PLC CONTROL PANEL CABINET */}
        <g id="plc-control-cabinet" transform="translate(1196, 86)">
          {/* Stack Light Tower */}
          <rect x="28" y="-44" width="16" height="44" rx="2" fill="#1e293b" stroke="#64748b" />
          <circle
            cx="36"
            cy="-36"
            r="5"
            fill={snapshot.emergencyStopLatched || snapshot.faultActive ? '#ef4444' : '#450a0a'}
          />
          <circle
            cx="36"
            cy="-25"
            r="5"
            fill={
              snapshot.temperatureAlarm || snapshot.inspectionBusy ? '#eab308' : '#422006'
            }
          />
          <circle
            cx="36"
            cy="-14"
            r="5"
            fill={snapshot.running ? '#22c55e' : '#052e16'}
          />
          <circle
            cx="36"
            cy="-3"
            r="5"
            fill={snapshot.mode === 'AUTO' ? '#3b82f6' : '#172554'}
          />

          {/* Cabinet Enclosure */}
          <rect x="0" y="0" width="74" height="304" rx="5" fill="#334155" stroke="#94a3b8" strokeWidth="2" />
          <rect x="6" y="8" width="62" height="22" rx="3" fill="#0f172a" stroke="#475569" />
          <text x="37" y="22" textAnchor="middle" fill="#e2e8f0" fontSize="8" fontWeight="800" fontFamily="monospace">
            8. PLC PANEL
          </text>

          {/* Mini HMI Status Screen */}
          <rect x="8" y="38" width="58" height="54" rx="3" fill="#020617" stroke={stateColor} strokeWidth="1.5" />
          <text x="37" y="53" textAnchor="middle" fill="#94a3b8" fontSize="7.5" fontFamily="monospace">
            STATE {snapshot.plcState}
          </text>
          <text x="37" y="68" textAnchor="middle" fill={stateColor} fontSize="8" fontWeight="800" fontFamily="monospace">
            {snapshot.plcStateLabel.slice(0, 9)}
          </text>
          <text x="37" y="83" textAnchor="middle" fill="#38bdf8" fontSize="8" fontFamily="monospace">
            {snapshot.mode} MODE
          </text>

          {/* I/O Rack Indicator LEDs */}
          <rect x="8" y="102" width="58" height="72" rx="3" fill="#0f172a" stroke="#475569" />
          <text x="37" y="114" textAnchor="middle" fill="#94a3b8" fontSize="7" fontFamily="monospace">
            PLC I/O BUS
          </text>
          {[
            snapshot.actuators.fabricFeedMotor,
            snapshot.actuators.conveyorMotor,
            snapshot.actuators.printingRollerMotor,
            snapshot.actuators.dryerHeater,
            snapshot.actuators.cameraTrigger,
            snapshot.actuators.goodSortingActuator,
            snapshot.actuators.defectiveSortingActuator,
          ].map((on, idx) => (
            <circle
              key={idx}
              cx={16 + (idx % 4) * 14}
              cy={128 + Math.floor(idx / 4) * 18}
              r="4"
              fill={on ? '#22c55e' : '#334155'}
            />
          ))}

          {/* Interactive E-Stop Mushroom on Cabinet */}
          <g
            transform="translate(37, 224)"
            onClick={onToggleEmergencyStop}
            style={{ cursor: 'pointer' }}
          >
            <rect x="-22" y="-22" width="44" height="44" rx="4" fill="#facc15" stroke="#eab308" />
            <circle
              cx="0"
              cy="0"
              r="14"
              fill={snapshot.emergencyStopLatched ? '#991b1b' : '#ef4444'}
              stroke="#fecaca"
              strokeWidth="2"
            />
            <text x="0" y="3" textAnchor="middle" fill="#ffffff" fontSize="6.5" fontWeight="800" fontFamily="monospace">
              E-STOP
            </text>
          </g>
          <text x="37" y="264" textAnchor="middle" fill="#cbd5e1" fontSize="7" fontFamily="monospace">
            {snapshot.emergencyStopLatched ? 'LATCHED' : 'ARMED'}
          </text>

          {/* Cabinet Louvers */}
          <line x1="14" y1="278" x2="60" y2="278" stroke="#64748b" strokeWidth="2" />
          <line x1="14" y1="285" x2="60" y2="285" stroke="#64748b" strokeWidth="2" />
          <line x1="14" y1="292" x2="60" y2="292" stroke="#64748b" strokeWidth="2" />
        </g>

        {/* Bottom Status Legend */}
        <g transform="translate(20, 354)">
          <rect x="0" y="0" width="960" height="32" rx="5" fill="#0f172a" stroke="#334155" />
          <circle cx="18" cy="16" r="5" fill="#22c55e" />
          <text x="28" y="19" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
            GOOD / RUNNING
          </text>
          <circle cx="155" cy="16" r="5" fill="#ef4444" />
          <text x="165" y="19" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
            DEFECT / FAULT / E-STOP
          </text>
          <circle cx="340" cy="16" r="5" fill="#eab308" />
          <text x="350" y="19" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
            WARNING / INSPECTING
          </text>
          <circle cx="515" cy="16" r="5" fill="#3b82f6" />
          <text x="525" y="19" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
            NORMAL OPERATION
          </text>
          <circle cx="668" cy="16" r="5" fill="#64748b" />
          <text x="678" y="19" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
            IDLE / DISABLED
          </text>
          <text x="944" y="19" textAnchor="end" fill="#38bdf8" fontSize="9.5" fontWeight="700" fontFamily="monospace">
            ACTIVE SHEETS: {snapshot.activePieces.length} | LINE: {snapshot.totalMetersFed.toFixed(2)}m
          </text>
        </g>
      </svg>
    </div>
  );
};
