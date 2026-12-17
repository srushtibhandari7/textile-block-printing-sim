import React from 'react';
import {
  DefectType,
  FaultInjectionFlags,
  MachineSnapshot,
  ManualCommands,
  OperatingMode,
  PLCState,
  PLC_STATE_LABELS,
  SensorKey,
  SimulationParameters,
} from '../types/machineTypes';

interface PLCPanelProps {
  snapshot: MachineSnapshot;
  onStart: () => void;
  onStop: () => void;
  onReset: () => void;
  onFullReset: () => void;
  onTriggerEStop: () => void;
  onReleaseEStop: () => void;
  onSetMode: (mode: OperatingMode) => void;
  onUpdateParameters: (patch: Partial<SimulationParameters>) => void;
  onSetManualCommand: <K extends keyof ManualCommands>(
    key: K,
    value: ManualCommands[K]
  ) => void;
  onSpawnManualPiece: () => void;
  onInjectDefect: (defect: DefectType, continuous: boolean) => void;
  onSetFaultInjection: (patch: Partial<FaultInjectionFlags>) => void;
}

const ALL_STATES: PLCState[] = [
  PLCState.IDLE,
  PLCState.FABRIC_FEEDING,
  PLCState.ROLLER_PRINTING,
  PLCState.AUTOMATIC_DRYING,
  PLCState.QUALITY_INSPECTION,
  PLCState.QUALITY_DECISION,
  PLCState.GOOD_FABRIC_SORTING,
  PLCState.DEFECTIVE_FABRIC_SORTING,
  PLCState.CYCLE_COMPLETED,
  PLCState.FAULT,
  PLCState.EMERGENCY_STOP,
];

const SENSOR_OPTIONS: Array<{ key: SensorKey; label: string }> = [
  { key: 'fabricPresenceSensor', label: 'Fabric Presence Sensor' },
  { key: 'printingPositionSensor', label: 'Printing Position Sensor' },
  { key: 'dryerEntrySensor', label: 'Dryer Entry Sensor' },
  { key: 'dryerExitSensor', label: 'Dryer Exit Sensor' },
  { key: 'cameraTriggerSensor', label: 'Camera Trigger Sensor' },
  { key: 'sortingPositionSensor', label: 'Sorting Position Sensor' },
];

export const PLCPanel: React.FC<PLCPanelProps> = ({
  snapshot,
  onStart,
  onStop,
  onReset,
  onFullReset,
  onTriggerEStop,
  onReleaseEStop,
  onSetMode,
  onUpdateParameters,
  onSetManualCommand,
  onSpawnManualPiece,
  onInjectDefect,
  onSetFaultInjection,
}) => {
  const { parameters, manualCommands, interlocks, faultInjection } = snapshot;

  return (
    <div className="panel-grid">
      {/* OPERATOR CONTROLS & PLC STATE MACHINE */}
      <section className="hmi-card">
        <div className="hmi-card-header">
          <h3>OPERATOR CONTROL & PLC FSM</h3>
          <span
            className={`status-pill ${
              snapshot.emergencyStopLatched || snapshot.faultActive
                ? 'pill-red'
                : snapshot.running
                ? 'pill-green'
                : 'pill-grey'
            }`}
          >
            STATE {snapshot.plcState}: {snapshot.plcStateLabel}
          </span>
        </div>

        {/* Mode Selector */}
        <div className="control-row">
          <span className="control-label">MODE SELECTOR</span>
          <div className="mode-toggle">
            <button
              type="button"
              className={`btn btn-sm ${snapshot.mode === 'AUTO' ? 'btn-blue-active' : 'btn-muted'}`}
              onClick={() => onSetMode('AUTO')}
            >
              AUTOMATIC
            </button>
            <button
              type="button"
              className={`btn btn-sm ${snapshot.mode === 'MANUAL' ? 'btn-blue-active' : 'btn-muted'}`}
              onClick={() => onSetMode('MANUAL')}
            >
              MANUAL
            </button>
          </div>
        </div>

        {/* Main Industrial Pushbuttons */}
        <div className="pushbutton-row">
          <button
            type="button"
            className="btn btn-start"
            onClick={onStart}
            disabled={!interlocks.canStartAuto || snapshot.running}
          >
            START
          </button>
          <button type="button" className="btn btn-stop" onClick={onStop}>
            STOP
          </button>
          <button type="button" className="btn btn-reset" onClick={onReset}>
            RESET FAULT
          </button>
          <button type="button" className="btn btn-muted" onClick={onFullReset}>
            RESET LINE
          </button>
        </div>

        {/* Emergency Stop Assembly */}
        <div className="estop-box">
          {!snapshot.emergencyStopLatched ? (
            <button
              type="button"
              className="btn btn-estop"
              onClick={onTriggerEStop}
            >
              EMERGENCY STOP (SW SIM)
            </button>
          ) : (
            <div className="estop-latched-actions">
              <button
                type="button"
                className="btn btn-estop active"
                disabled
              >
                E-STOP LATCHED
              </button>
              <button
                type="button"
                className="btn btn-warning"
                onClick={onReleaseEStop}
                disabled={snapshot.emergencyStopReleased}
              >
                {snapshot.emergencyStopReleased ? 'BUTTON RELEASED (PRESS RESET)' : 'TWIST TO RELEASE E-STOP'}
              </button>
            </div>
          )}
          <div className="safety-note">
            Software simulation E-Stop only — not a certified safety PLC for real machinery.
          </div>
        </div>

        {/* Active Interlock & Fault Banner */}
        {(interlocks.activeBlockReasons.length > 0 || snapshot.faultMessages.length > 0) && (
          <div className="interlock-banner">
            {interlocks.activeBlockReasons.map((r, i) => (
              <div key={i}>• {r}</div>
            ))}
          </div>
        )}

        {/* 11-State FSM Ladder Grid */}
        <div className="fsm-grid">
          {ALL_STATES.map((st) => {
            const active = snapshot.plcState === st;
            const isFault = st === PLCState.FAULT || st === PLCState.EMERGENCY_STOP;
            return (
              <div
                key={st}
                className={`fsm-chip ${active ? (isFault ? 'fsm-active-red' : 'fsm-active') : ''}`}
              >
                <span className="fsm-num">{st}</span>
                <span className="fsm-name">{PLC_STATE_LABELS[st]}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* MANUAL ACTUATOR OVERRIDES + PROCESS PARAMETERS */}
      <section className="hmi-card">
        <div className="hmi-card-header">
          <h3>{snapshot.mode === 'MANUAL' ? 'MANUAL ACTUATOR CONTROLS' : 'PROCESS & LINE PARAMETERS'}</h3>
          <button
            type="button"
            className="btn btn-sm btn-blue-active"
            onClick={onSpawnManualPiece}
            disabled={snapshot.emergencyStopLatched || snapshot.faultActive}
          >
            + FEED FABRIC SHEET
          </button>
        </div>

        {snapshot.mode === 'MANUAL' && (
          <div className="manual-grid">
            <button
              type="button"
              className={`btn btn-manual ${manualCommands.fabricFeedMotor ? 'on' : ''}`}
              disabled={!interlocks.canRunFeedMotor}
              onClick={() =>
                onSetManualCommand('fabricFeedMotor', !manualCommands.fabricFeedMotor)
              }
            >
              Feed Motor: {snapshot.actuators.fabricFeedMotor ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              className={`btn btn-manual ${manualCommands.conveyorMotor ? 'on' : ''}`}
              disabled={!interlocks.canRunConveyorMotor}
              onClick={() =>
                onSetManualCommand('conveyorMotor', !manualCommands.conveyorMotor)
              }
            >
              Conveyor Motor: {snapshot.actuators.conveyorMotor ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              className={`btn btn-manual ${manualCommands.printingRollerMotor ? 'on' : ''}`}
              disabled={!interlocks.canRunPrintingMotor}
              onClick={() =>
                onSetManualCommand('printingRollerMotor', !manualCommands.printingRollerMotor)
              }
            >
              Print Roller: {snapshot.actuators.printingRollerMotor ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              className={`btn btn-manual ${manualCommands.dryerHeater ? 'on' : ''}`}
              disabled={!interlocks.canRunDryerHeater}
              onClick={() =>
                onSetManualCommand('dryerHeater', !manualCommands.dryerHeater)
              }
            >
              Dryer Heater: {snapshot.actuators.dryerHeater ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              className="btn btn-manual"
              disabled={!interlocks.canTriggerCamera}
              onClick={() => onSetManualCommand('cameraTriggerPulse', true)}
            >
              Trigger Camera Scan
            </button>
            <button
              type="button"
              className={`btn btn-manual ${manualCommands.goodSortingActuator ? 'on' : ''}`}
              disabled={!interlocks.canActuateGoodSorter}
              onClick={() =>
                onSetManualCommand('goodSortingActuator', !manualCommands.goodSortingActuator)
              }
            >
              Good Sorter: {snapshot.actuators.goodSortingActuator ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              className={`btn btn-manual ${manualCommands.defectiveSortingActuator ? 'on' : ''}`}
              disabled={!interlocks.canActuateDefectiveSorter}
              onClick={() =>
                onSetManualCommand(
                  'defectiveSortingActuator',
                  !manualCommands.defectiveSortingActuator
                )
              }
            >
              Reject Sorter: {snapshot.actuators.defectiveSortingActuator ? 'ON' : 'OFF'}
            </button>
          </div>
        )}

        {/* Adjustable Process Parameters */}
        <div className="param-grid">
          <label className="param-item">
            <span>Conveyor Speed ({parameters.conveyorSpeedMPerMin} m/min)</span>
            <input
              type="range"
              min={4}
              max={24}
              step={1}
              value={parameters.conveyorSpeedMPerMin}
              onChange={(e) =>
                onUpdateParameters({ conveyorSpeedMPerMin: Number(e.target.value) })
              }
            />
          </label>

          <label className="param-item">
            <span>Printing Roller ({parameters.printingRollerRpm} RPM)</span>
            <input
              type="range"
              min={10}
              max={110}
              step={2}
              value={parameters.printingRollerRpm}
              onChange={(e) =>
                onUpdateParameters({ printingRollerRpm: Number(e.target.value) })
              }
            />
          </label>

          <label className="param-item">
            <span>Dryer Setpoint ({parameters.dryerSetpointC} °C)</span>
            <input
              type="range"
              min={60}
              max={170}
              step={5}
              value={parameters.dryerSetpointC}
              onChange={(e) =>
                onUpdateParameters({ dryerSetpointC: Number(e.target.value) })
              }
            />
          </label>

          <label className="param-item">
            <span>Drying Duration ({(parameters.dryingDurationMs / 1000).toFixed(1)} s)</span>
            <input
              type="range"
              min={1000}
              max={5000}
              step={200}
              value={parameters.dryingDurationMs}
              onChange={(e) =>
                onUpdateParameters({ dryingDurationMs: Number(e.target.value) })
              }
            />
          </label>

          <label className="param-item">
            <span>Inspection Delay ({parameters.inspectionDelayMs} ms)</span>
            <input
              type="range"
              min={250}
              max={1500}
              step={50}
              value={parameters.inspectionDelayMs}
              onChange={(e) =>
                onUpdateParameters({ inspectionDelayMs: Number(e.target.value) })
              }
            />
          </label>

          <label className="param-item">
            <span>Sorting Delay ({parameters.sortingActuatorDelayMs} ms)</span>
            <input
              type="range"
              min={200}
              max={1000}
              step={50}
              value={parameters.sortingActuatorDelayMs}
              onChange={(e) =>
                onUpdateParameters({ sortingActuatorDelayMs: Number(e.target.value) })
              }
            />
          </label>

          <label className="param-item">
            <span>Feed Interval ({(parameters.fabricProductionIntervalMs / 1000).toFixed(1)} s)</span>
            <input
              type="range"
              min={1600}
              max={6000}
              step={200}
              value={parameters.fabricProductionIntervalMs}
              onChange={(e) =>
                onUpdateParameters({
                  fabricProductionIntervalMs: Number(e.target.value),
                })
              }
            />
          </label>

          <label className="param-item">
            <span>Random Defect Prob. ({parameters.defectProbabilityPct}%)</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={parameters.defectProbabilityPct}
              onChange={(e) =>
                onUpdateParameters({ defectProbabilityPct: Number(e.target.value) })
              }
            />
          </label>
        </div>

        {/* Toggles Row */}
        <div className="toggle-row">
          <button
            type="button"
            className={`btn btn-sm ${parameters.printingEnabled ? 'btn-blue-active' : 'btn-muted'}`}
            onClick={() =>
              onUpdateParameters({ printingEnabled: !parameters.printingEnabled })
            }
          >
            Printing: {parameters.printingEnabled ? 'ENABLED' : 'DISABLED'}
          </button>

          <button
            type="button"
            className={`btn btn-sm ${parameters.heaterEnabled ? 'btn-warning' : 'btn-muted'}`}
            onClick={() =>
              onUpdateParameters({ heaterEnabled: !parameters.heaterEnabled })
            }
          >
            Dryer Heater: {parameters.heaterEnabled ? 'ENABLED' : 'OFF'}
          </button>

          <div className="speed-mult-group">
            <span>SIM SPEED:</span>
            {[0.5, 1, 2, 4].map((m) => (
              <button
                key={m}
                type="button"
                className={`btn btn-xs ${parameters.speedMultiplier === m ? 'btn-blue-active' : 'btn-muted'}`}
                onClick={() => onUpdateParameters({ speedMultiplier: m })}
              >
                {m}x
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* DEFECT & FAULT INJECTION */}
      <section className="hmi-card">
        <div className="hmi-card-header">
          <h3>DEFECT & FAULT SIMULATION</h3>
          <span className="status-pill pill-yellow">
            {parameters.injectedDefect === 'NONE'
              ? 'NORMAL PRINT'
              : `ARMED: ${parameters.injectedDefect}`}
          </span>
        </div>

        <div className="defect-buttons">
          {(
            [
              ['NONE', 'Normal Print'],
              ['MISSING_PRINT', 'Missing Print'],
              ['MISALIGNMENT', 'Misalignment'],
              ['INK_SMEARING', 'Ink Smearing'],
              ['INCOMPLETE_PATTERN', 'Incomplete'],
            ] as Array<[DefectType, string]>
          ).map(([def, label]) => (
            <button
              key={def}
              type="button"
              className={`btn btn-sm ${
                parameters.injectedDefect === def
                  ? def === 'NONE'
                    ? 'btn-green'
                    : 'btn-danger-outline'
                  : 'btn-muted'
              }`}
              onClick={() =>
                onInjectDefect(def, parameters.continuousDefectInjection)
              }
            >
              {label}
            </button>
          ))}
        </div>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={parameters.continuousDefectInjection}
            onChange={(e) =>
              onInjectDefect(parameters.injectedDefect, e.target.checked)
            }
          />
          <span>Apply injected defect continuously (uncheck for next piece only)</span>
        </label>

        <div className="fault-inject-grid">
          <label className="param-item">
            <span>Simulate Sensor Failure</span>
            <select
              value={faultInjection.failedSensor ?? ''}
              onChange={(e) =>
                onSetFaultInjection({
                  failedSensor: (e.target.value || null) as SensorKey | null,
                })
              }
            >
              <option value="">None (All Sensors Healthy)</option>
              {SENSOR_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  Fail: {opt.label}
                </option>
              ))}
            </select>
          </label>

          <div className="fault-checkboxes">
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={faultInjection.cameraTimeoutFault}
                onChange={(e) =>
                  onSetFaultInjection({ cameraTimeoutFault: e.target.checked })
                }
              />
              <span>Camera Timeout Fault</span>
            </label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={faultInjection.sortingActuatorTimeoutFault}
                onChange={(e) =>
                  onSetFaultInjection({
                    sortingActuatorTimeoutFault: e.target.checked,
                  })
                }
              />
              <span>Sorting Actuator Timeout</span>
            </label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={faultInjection.heaterFault}
                onChange={(e) =>
                  onSetFaultInjection({ heaterFault: e.target.checked })
                }
              />
              <span>Dryer Heater Fault</span>
            </label>
          </div>
        </div>
      </section>
    </div>
  );
};
