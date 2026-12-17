import React, { useState } from 'react';
import {
  LadderCoilNode,
  LadderContactNode,
  LadderRung,
  LadderSeriesElement,
  LadderSeriesNode,
  PLC_INPUT_META,
  PLC_MEMORY_META,
  PLC_OUTPUT_META,
} from '../types/ladderTypes';
import {
  DefectType,
  MachineSnapshot,
  OperatingMode,
} from '../types/machineTypes';

interface LadderDiagramProps {
  snapshot: MachineSnapshot;
  onStart: () => void;
  onStop: () => void;
  onReset: () => void;
  onTriggerEStop: () => void;
  onReleaseEStop: () => void;
  onSetMode: (mode: OperatingMode) => void;
  onSpawnManualPiece: () => void;
  onInjectDefect: (defect: DefectType, continuous: boolean) => void;
}

const WireSegment: React.FC<{ active: boolean; short?: boolean }> = ({
  active,
  short,
}) => (
  <span className={`ld-wire ${active ? 'ld-wire-on' : ''} ${short ? 'ld-wire-short' : ''}`} />
);

const ContactSymbol: React.FC<{ node: LadderContactNode }> = ({ node }) => {
  const isNc = node.contactType === 'NC';
  return (
    <div
      className={`ld-contact ${node.energized ? 'ld-node-on' : 'ld-node-off'}`}
      title={`${node.address} (${node.label}) = ${node.value ? 'TRUE' : 'FALSE'}`}
    >
      <div className="ld-addr">{node.address}</div>
      <div className="ld-sym-row">
        <WireSegment active={node.energized} short />
        <span className={`ld-glyph ${node.value ? 'ld-glyph-true' : ''}`}>
          {isNc ? '┤/├' : '┤ ├'}
        </span>
        <WireSegment active={node.energized} short />
      </div>
      <div className="ld-lbl">{node.label}</div>
    </div>
  );
};

const BlockSymbol: React.FC<{
  node: Extract<LadderSeriesElement, { kind: 'TIMER' | 'COUNTER' }>;
}> = ({ node }) => (
  <div
    className={`ld-fb ${node.energized ? 'ld-fb-on' : ''} ${node.q ? 'ld-fb-q' : ''}`}
    title={`${node.instruction} ${node.id}: ${node.summary}`}
  >
    <div className="ld-fb-head">
      <span>{node.instruction}</span>
      <span className={`ld-fb-qbadge ${node.q ? 'on' : ''}`}>
        {node.q ? 'Q=1' : 'Q=0'}
      </span>
    </div>
    <div className="ld-fb-id">{node.id}</div>
    <div className="ld-fb-val">{node.summary}</div>
  </div>
);

const SeriesRenderer: React.FC<{ series: LadderSeriesNode }> = ({ series }) => (
  <div className="ld-series">
    {series.elements.map((el, idx) => {
      if (el.kind === 'CONTACT') {
        return <ContactSymbol key={`${el.address}-${idx}`} node={el} />;
      }
      if (el.kind === 'PARALLEL') {
        return (
          <div
            key={`par-${idx}`}
            className={`ld-parallel ${el.energized ? 'ld-par-on' : ''}`}
          >
            {el.branches.map((branch, bIdx) => (
              <div
                key={bIdx}
                className={`ld-branch ${branch.energized ? 'ld-branch-on' : ''}`}
              >
                <SeriesRenderer series={branch} />
              </div>
            ))}
          </div>
        );
      }
      return <BlockSymbol key={`${el.id}-${idx}`} node={el} />;
    })}
  </div>
);

const CoilSymbol: React.FC<{ coil: LadderCoilNode }> = ({ coil }) => {
  const glyph =
    coil.coilMode === 'SET' ? '(S)' : coil.coilMode === 'RESET' ? '(R)' : '( )';
  return (
    <div
      className={`ld-coil ${coil.energized ? 'ld-coil-on' : ''}`}
      title={`${coil.address} (${coil.label}) = ${coil.energized ? 'ON' : 'OFF'}`}
    >
      <div className="ld-addr">{coil.address}</div>
      <div className="ld-sym-row">
        <WireSegment active={coil.energized} short />
        <span className="ld-coil-glyph">{glyph}</span>
        <WireSegment active={coil.energized} short />
      </div>
      <div className="ld-lbl">{coil.label}</div>
    </div>
  );
};

const RungRow: React.FC<{ rung: LadderRung }> = ({ rung }) => (
  <div className={`ld-rung ${rung.powerFlow ? 'ld-rung-on' : 'ld-rung-off'}`}>
    <div className="ld-rung-meta">
      <div className="ld-rung-title-row">
        <span className="ld-rung-num">RUNG {String(rung.rungNumber).padStart(2, '0')}</span>
        <strong className="ld-rung-title">{rung.title}</strong>
        <span className={`ld-rung-status ${rung.powerFlow ? 'on' : 'off'}`}>
          {rung.powerFlow ? 'TRUE / POWER ON' : 'FALSE / OFF'}
        </span>
      </div>
      <div className="ld-rung-desc">{rung.description}</div>
    </div>

    <div className="ld-rung-rails">
      <div className={`ld-rail-left ${rung.powerFlow ? 'energized' : ''}`} title="L+ 24VDC Power Rail" />
      <div className="ld-rung-network">
        <WireSegment active={true} short />
        <SeriesRenderer series={rung.series} />
        <div className="ld-flex-wire">
          <span className={`ld-wire-stretch ${rung.powerFlow ? 'ld-wire-on' : ''}`} />
        </div>
        <div className="ld-coils-group">
          {rung.coils.map((coil, idx) => (
            <CoilSymbol key={`${coil.address}-${idx}`} coil={coil} />
          ))}
        </div>
      </div>
      <div className={`ld-rail-right ${rung.powerFlow ? 'energized' : ''}`} title="0V Return Rail" />
    </div>
  </div>
);

export const LadderDiagram: React.FC<LadderDiagramProps> = ({
  snapshot,
  onStart,
  onStop,
  onReset,
  onTriggerEStop,
  onReleaseEStop,
  onSetMode,
  onSpawnManualPiece,
  onInjectDefect,
}) => {
  const [filterMode, setFilterMode] = useState<'ALL' | 'ACTIVE'>('ALL');
  const { ladder, counters, alarms } = snapshot;

  const visibleRungs =
    filterMode === 'ACTIVE'
      ? ladder.rungs.filter((r) => r.powerFlow)
      : ladder.rungs;

  const timerList = Object.values(ladder.timers);
  const counterList = Object.values(ladder.counters);

  const scanBadgeClass =
    ladder.scanStatus === 'RUN'
      ? 'pill-green'
      : ladder.scanStatus === 'E-STOP' || ladder.scanStatus === 'FAULT'
      ? 'pill-red'
      : 'pill-grey';

  return (
    <div className="ld-workspace">
      {/* Main 3-Column SCADA Ladder Workbench */}
      <div className="ld-3col">
        {/* LEFT SIDE: Controls + PLC Inputs */}
        <aside className="ld-side-col">
          <section className="hmi-card">
            <div className="hmi-card-header">
              <h3>OPERATOR CONSOLE</h3>
              <span className={`status-pill ${scanBadgeClass}`}>
                PLC: {ladder.scanStatus}
              </span>
            </div>

            <div className="mode-toggle">
              <button
                type="button"
                className={`btn btn-sm ${snapshot.mode === 'AUTO' ? 'btn-blue-active' : 'btn-muted'}`}
                onClick={() => onSetMode('AUTO')}
              >
                AUTO (M0.1=1)
              </button>
              <button
                type="button"
                className={`btn btn-sm ${snapshot.mode === 'MANUAL' ? 'btn-blue-active' : 'btn-muted'}`}
                onClick={() => onSetMode('MANUAL')}
              >
                MANUAL (M0.1=0)
              </button>
            </div>

            <div className="ld-btn-stack">
              <button
                type="button"
                className="btn btn-start"
                onClick={onStart}
                disabled={!snapshot.interlocks.canStartAuto || snapshot.running}
              >
                START (I0.0)
              </button>
              <button type="button" className="btn btn-stop" onClick={onStop}>
                STOP (I0.1)
              </button>
              <button type="button" className="btn btn-reset" onClick={onReset}>
                RESET (I0.3)
              </button>
              {!snapshot.emergencyStopLatched ? (
                <button
                  type="button"
                  className="btn btn-estop"
                  onClick={onTriggerEStop}
                >
                  E-STOP (I0.2=0)
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-warning"
                  onClick={onReleaseEStop}
                  disabled={snapshot.emergencyStopReleased}
                >
                  {snapshot.emergencyStopReleased
                    ? 'E-STOP RELEASED (PRESS RESET)'
                    : 'RELEASE E-STOP'}
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm btn-blue-active"
                onClick={onSpawnManualPiece}
                disabled={snapshot.emergencyStopLatched || snapshot.faultActive}
              >
                + FEED FABRIC SHEET
              </button>
            </div>

            <div className="ld-quick-defect">
              <span className="control-label">DEFECT INJECT (NEXT SHEET)</span>
              <div className="ld-defect-mini">
                {(
                  [
                    ['NONE', 'Normal'],
                    ['MISSING_PRINT', 'Missing'],
                    ['MISALIGNMENT', 'Misalign'],
                    ['INK_SMEARING', 'Smear'],
                  ] as Array<[DefectType, string]>
                ).map(([def, lbl]) => (
                  <button
                    key={def}
                    type="button"
                    className={`btn btn-xs ${
                      snapshot.parameters.injectedDefect === def
                        ? def === 'NONE'
                          ? 'btn-green'
                          : 'btn-danger-outline'
                        : 'btn-muted'
                    }`}
                    onClick={() => onInjectDefect(def, false)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="hmi-card">
            <div className="hmi-card-header">
              <h3>PLC INPUTS (I0.0–I1.5)</h3>
              <span className="status-pill pill-blue">14 DI</span>
            </div>
            <div className="sensor-list">
              {PLC_INPUT_META.map((item) => {
                const on = ladder.inputs[item.address];
                const isEstop = item.address === 'I0.2';
                const badgeClass = isEstop
                  ? on
                    ? 'led-green'
                    : 'led-red'
                  : on
                  ? 'led-green'
                  : 'led-off';
                return (
                  <div key={item.address} className="sensor-row">
                    <span className="io-tag">{item.address}</span>
                    <span className="sensor-name">{item.label}</span>
                    <span className={`io-led ${badgeClass}`}>
                      {isEstop ? (on ? 'OK' : 'TRIP') : on ? 'ON' : 'OFF'}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>

        {/* CENTER: LIVE EXECUTABLE LADDER DIAGRAM MONITOR */}
        <section className="hmi-card ld-center-col">
          <div className="hmi-card-header">
            <div>
              <h3>PLC LADDER LOGIC MONITOR (IEC 61131-3 EXECUTABLE RUNTIME)</h3>
              <span className="ld-sub">
                Live cyclic execution: Read Inputs → Evaluate Rungs 1–12 → Update Timers/Counters → Drive Outputs Q0.0–Q1.1
              </span>
            </div>
            <div className="alarm-actions">
              <button
                type="button"
                className={`btn btn-xs ${filterMode === 'ALL' ? 'btn-blue-active' : 'btn-muted'}`}
                onClick={() => setFilterMode('ALL')}
              >
                ALL RUNGS (12)
              </button>
              <button
                type="button"
                className={`btn btn-xs ${filterMode === 'ACTIVE' ? 'btn-green' : 'btn-muted'}`}
                onClick={() => setFilterMode('ACTIVE')}
              >
                ENERGIZED ({ladder.rungs.filter((r) => r.powerFlow).length})
              </button>
            </div>
          </div>

          {/* Internal Memory Relays Bar */}
          <div className="ld-memory-strip">
            {PLC_MEMORY_META.map((m) => {
              const on = ladder.memory[m.address];
              const isFaultBit = m.address === 'M1.2' || m.address === 'M0.7' || m.address === 'M1.1';
              return (
                <div
                  key={m.address}
                  className={`ld-mem-chip ${
                    on ? (isFaultBit ? 'mem-red' : 'mem-green') : ''
                  }`}
                  title={`${m.address}: ${m.label}`}
                >
                  <span className="mono">{m.address}</span>
                  <span>{m.label}</span>
                </div>
              );
            })}
          </div>

          {/* Ladder Power Rails + Rungs */}
          <div className="ld-rungs-scroll">
            {visibleRungs.length === 0 ? (
              <div className="alarm-empty">
                No rungs currently energized. Press START (I0.0) in AUTO mode to execute Ladder Logic.
              </div>
            ) : (
              visibleRungs.map((rung) => <RungRow key={rung.rungNumber} rung={rung} />)
            )}
          </div>
        </section>

        {/* RIGHT SIDE: PLC Outputs + Timers & Counters */}
        <aside className="ld-side-col">
          <section className="hmi-card">
            <div className="hmi-card-header">
              <h3>PLC OUTPUTS (Q0.0–Q1.1)</h3>
              <span className="status-pill pill-blue">10 DO</span>
            </div>
            <div className="sensor-list">
              {PLC_OUTPUT_META.map((item) => {
                const on = ladder.outputs[item.address];
                const isFault = item.address === 'Q1.0' || item.address === 'Q0.6';
                const ledClass = on
                  ? isFault
                    ? 'led-red'
                    : 'led-green'
                  : 'led-off';
                return (
                  <div key={item.address} className="sensor-row">
                    <span className="io-tag">{item.address}</span>
                    <span className="sensor-name">{item.label}</span>
                    <span className={`io-led ${ledClass}`}>{on ? 'ON' : 'OFF'}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="hmi-card">
            <div className="hmi-card-header">
              <h3>TIMERS (TON / TOF / TP)</h3>
            </div>
            <div className="ld-tc-list">
              {timerList.map((t) => (
                <div key={t.id} className={`ld-tc-row ${t.q ? 'tc-on' : ''}`}>
                  <div className="ld-tc-top">
                    <span className="mono">
                      [{t.type}] {t.id}
                    </span>
                    <span className={`io-led ${t.q ? 'led-green' : t.in ? 'led-blue' : 'led-off'}`}>
                      {t.q ? 'Q=1' : t.in ? 'TIMING' : 'IDLE'}
                    </span>
                  </div>
                  <div className="ld-tc-vals mono">
                    ET: {Math.round(t.etMs)} ms / PT: {t.ptMs} ms
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="hmi-card">
            <div className="hmi-card-header">
              <h3>COUNTERS (CTU / CTD / CTUD)</h3>
            </div>
            <div className="ld-tc-list">
              {counterList.map((c) => (
                <div key={c.id} className={`ld-tc-row ${c.q ? 'tc-on' : ''}`}>
                  <div className="ld-tc-top">
                    <span className="mono">
                      [{c.type}] {c.id}
                    </span>
                    <span className="mono">
                      CV={c.cv} / PV={c.pv}
                    </span>
                  </div>
                  <div className="ld-tc-vals">{c.label}</div>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>

      {/* BOTTOM: Scan Cycle Info, State, Counters, Alarms */}
      <section className="hmi-card ld-bottom-bar">
        <div className="ld-bottom-grid">
          <div className="kpi-chip">
            <span className="kpi-label">PLC SCAN COUNT</span>
            <span className="kpi-value tone-blue">{ladder.scanCount}</span>
          </div>
          <div className="kpi-chip">
            <span className="kpi-label">SCAN CYCLE TIME</span>
            <span className="kpi-value">{ladder.lastScanDurationMs.toFixed(2)} ms</span>
          </div>
          <div className="kpi-chip">
            <span className="kpi-label">OPERATING STATE</span>
            <span className="kpi-value">
              S{snapshot.plcState}: {snapshot.plcStateLabel}
            </span>
          </div>
          <div className="kpi-chip">
            <span className="kpi-label">GOOD / REJECT / TOTAL</span>
            <span className="kpi-value">
              <span className="tone-green">{counters.goodCount}</span> /{' '}
              <span className="tone-red">{counters.defectiveCount}</span> /{' '}
              {counters.totalProcessed}
            </span>
          </div>
          <div className="kpi-chip ld-latest-alarm">
            <span className="kpi-label">LATEST ALARM / EVENT ({alarms.length})</span>
            <span className="kpi-value">
              {alarms[0] ? `[${alarms[0].code}] ${alarms[0].message}` : 'No events'}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
};
