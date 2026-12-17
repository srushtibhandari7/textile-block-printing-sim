import React, { useState } from 'react';
import { SimulationEngine } from '../simulation/simulationEngine';
import {
  DefectType,
  FaultInjectionFlags,
  MachineSnapshot,
  ManualCommands,
  OperatingMode,
  PLCState,
  SimulationParameters,
} from '../types/machineTypes';
import { AlarmLog } from './AlarmLog';
import { LadderDiagram } from './LadderDiagram';
import { MachineLayout } from './MachineLayout';
import { PLCPanel } from './PLCPanel';
import { ProductionCounters } from './ProductionCounters';
import { SensorPanel } from './SensorPanel';
import { SimulationTestPanel } from './SimulationTestPanel';

interface HMIDashboardProps {
  engine: SimulationEngine;
  snapshot: MachineSnapshot;
}

export const HMIDashboard: React.FC<HMIDashboardProps> = ({
  engine,
  snapshot,
}) => {
  const [activeTab, setActiveTab] = useState<
    'OPERATIONS' | 'LADDER' | 'DIAGNOSTICS' | 'TESTS'
  >('OPERATIONS');

  const syncAfterAction = (fn: () => void) => {
    fn();
    engine.notify();
  };

  const handleToggleEStopFromCabinet = () => {
    syncAfterAction(() => {
      if (!snapshot.emergencyStopLatched) {
        engine.plc.triggerEmergencyStop();
      } else if (!snapshot.emergencyStopReleased) {
        engine.plc.releaseEmergencyStop();
      } else {
        engine.plc.resetFaults();
      }
    });
  };

  const statusTone =
    snapshot.emergencyStopLatched || snapshot.faultActive
      ? 'red'
      : snapshot.temperatureAlarm || snapshot.inspectionBusy
      ? 'yellow'
      : snapshot.running
      ? 'green'
      : 'grey';

  return (
    <div className="hmi-shell">
      {/* Top Industrial Header Bar */}
      <header className="hmi-header">
        <div className="hmi-brand">
          <div className={`brand-beacon beacon-${statusTone}`} />
          <div>
            <h1>AUTOMATIC HAND BLOCK PRINTING & QUALITY INSPECTION SYSTEM</h1>
            <p className="subtitle">
              Textile Manufacturing PLC Automation & SCADA HMI Simulation (Deterministic Software Simulation — Not Certified Safety Hardware)
            </p>
          </div>
        </div>

        <div className="header-badges">
          <div className="kpi-chip">
            <span className="kpi-label">PLC STATE</span>
            <span className={`kpi-value tone-${statusTone}`}>
              S{snapshot.plcState}: {snapshot.plcStateLabel}
            </span>
          </div>
          <div className="kpi-chip">
            <span className="kpi-label">MODE</span>
            <span className="kpi-value tone-blue">{snapshot.mode}</span>
          </div>
          <div className="kpi-chip">
            <span className="kpi-label">LINE SPEED</span>
            <span className="kpi-value">
              {snapshot.actuators.conveyorMotor
                ? `${snapshot.parameters.conveyorSpeedMPerMin.toFixed(1)} m/min`
                : '0.0 m/min'}
            </span>
          </div>
          <div className="kpi-chip">
            <span className="kpi-label">DRYER TEMP</span>
            <span className={`kpi-value ${snapshot.temperatureAlarm ? 'tone-yellow' : ''}`}>
              {snapshot.actualDryerTempC.toFixed(1)} / {snapshot.parameters.dryerSetpointC}°C
            </span>
          </div>
          <div className="kpi-chip">
            <span className="kpi-label">YIELD</span>
            <span className="kpi-value tone-green">
              {snapshot.counters.goodPercentage.toFixed(1)}%
            </span>
          </div>
        </div>
      </header>

      {/* Station Status Strip */}
      <div className="station-status-strip">
        <div className="strip-item">
          <span>CONVEYOR:</span>
          <strong className={snapshot.actuators.conveyorMotor ? 'txt-green' : 'txt-muted'}>
            {snapshot.actuators.conveyorMotor ? 'RUNNING' : 'STOPPED'}
          </strong>
        </div>
        <div className="strip-item">
          <span>PRINTING:</span>
          <strong
            className={
              !snapshot.parameters.printingEnabled
                ? 'txt-muted'
                : snapshot.actuators.printingRollerMotor
                ? snapshot.printingSynchronized
                  ? 'txt-blue'
                  : 'txt-yellow'
                : 'txt-muted'
            }
          >
            {!snapshot.parameters.printingEnabled
              ? 'DISABLED'
              : snapshot.actuators.printingRollerMotor
              ? `${snapshot.parameters.printingRollerRpm} RPM`
              : 'IDLE'}
          </strong>
        </div>
        <div className="strip-item">
          <span>DRYING:</span>
          <strong
            className={
              snapshot.temperatureAlarm
                ? 'txt-yellow'
                : snapshot.actuators.dryerHeater
                ? 'txt-blue'
                : 'txt-muted'
            }
          >
            {snapshot.temperatureAlarm
              ? snapshot.temperatureAlarmText ?? 'TEMP ALARM'
              : snapshot.actuators.dryerHeater
              ? 'HEATING'
              : snapshot.actualDryerTempC >= snapshot.parameters.dryerSetpointC - 5
              ? 'AT SETPOINT'
              : 'OFF'}
          </strong>
        </div>
        <div className="strip-item">
          <span>INSPECTION:</span>
          <strong
            className={
              snapshot.inspectionBusy
                ? 'txt-yellow'
                : snapshot.lastInspectionDecision === 'GOOD'
                ? 'txt-green'
                : snapshot.lastInspectionDecision === 'DEFECTIVE'
                ? 'txt-red'
                : 'txt-muted'
            }
          >
            {snapshot.inspectionBusy
              ? 'SCANNING'
              : snapshot.lastInspectionDecision}
          </strong>
        </div>
        <div className="strip-item">
          <span>SORTING:</span>
          <strong
            className={
              snapshot.actuators.goodSortingActuator
                ? 'txt-green'
                : snapshot.actuators.defectiveSortingActuator
                ? 'txt-red'
                : 'txt-muted'
            }
          >
            {snapshot.actuators.goodSortingActuator
              ? 'DIVERTING -> GOOD'
              : snapshot.actuators.defectiveSortingActuator
              ? 'DIVERTING -> REJECT'
              : 'READY'}
          </strong>
        </div>
      </div>

      {/* Interactive 2D/2.5D Animated Machine Line */}
      <MachineLayout
        snapshot={snapshot}
        onToggleEmergencyStop={handleToggleEStopFromCabinet}
      />

      {/* Fault / E-Stop Global Alert Bar */}
      {(snapshot.plcState === PLCState.EMERGENCY_STOP ||
        snapshot.plcState === PLCState.FAULT) && (
        <div className="critical-alert-bar">
          <strong>
            {snapshot.plcState === PLCState.EMERGENCY_STOP
              ? 'EMERGENCY STOP ACTIVE'
              : 'MACHINE FAULT ACTIVE'}
            :
          </strong>{' '}
          {snapshot.faultMessages[0] ??
            'All motors, heaters, and sorting actuators safely de-energized. Release E-Stop and press RESET FAULT.'}
        </div>
      )}

      {/* Navigation Tabs */}
      <nav className="hmi-tabs">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'OPERATIONS' ? 'active' : ''}`}
          onClick={() => setActiveTab('OPERATIONS')}
        >
          HMI OPERATIONS & PLC CONTROL
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'LADDER' ? 'active' : ''}`}
          onClick={() => setActiveTab('LADDER')}
        >
          PLC LADDER DIAGRAM (SCAN: {snapshot.ladder.scanStatus})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'DIAGNOSTICS' ? 'active' : ''}`}
          onClick={() => setActiveTab('DIAGNOSTICS')}
        >
          SENSORS, I/O & ALARM LOG ({snapshot.alarms.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'TESTS' ? 'active' : ''}`}
          onClick={() => setActiveTab('TESTS')}
        >
          SIMULATION TEST MODE (10 TESTS)
        </button>
      </nav>

      {/* Main Workspace */}
      {activeTab === 'OPERATIONS' && (
        <div className="operations-layout">
          <PLCPanel
            snapshot={snapshot}
            onStart={() => syncAfterAction(() => engine.plc.start())}
            onStop={() => syncAfterAction(() => engine.plc.stop())}
            onReset={() => syncAfterAction(() => engine.plc.resetFaults())}
            onFullReset={() => syncAfterAction(() => engine.plc.fullSystemReset())}
            onTriggerEStop={() =>
              syncAfterAction(() => engine.plc.triggerEmergencyStop())
            }
            onReleaseEStop={() =>
              syncAfterAction(() => engine.plc.releaseEmergencyStop())
            }
            onSetMode={(m: OperatingMode) =>
              syncAfterAction(() => engine.plc.setMode(m))
            }
            onUpdateParameters={(patch: Partial<SimulationParameters>) =>
              syncAfterAction(() => engine.plc.updateParameters(patch))
            }
            onSetManualCommand={(key: keyof ManualCommands, val: boolean) =>
              syncAfterAction(() => engine.plc.setManualCommand(key, val))
            }
            onSpawnManualPiece={() =>
              syncAfterAction(() => engine.plc.spawnManualFabricPiece())
            }
            onInjectDefect={(d: DefectType, cont: boolean) =>
              syncAfterAction(() => engine.plc.injectDefect(d, cont))
            }
            onSetFaultInjection={(patch: Partial<FaultInjectionFlags>) =>
              syncAfterAction(() => engine.plc.setFaultInjection(patch))
            }
          />
          <div className="sub-panels-row">
            <ProductionCounters snapshot={snapshot} />
            <SensorPanel snapshot={snapshot} />
          </div>
          <AlarmLog
            alarms={snapshot.alarms}
            onAcknowledgeAll={() =>
              syncAfterAction(() => engine.plc.alarms.acknowledgeAll())
            }
            onClearInfo={() =>
              syncAfterAction(() => engine.plc.alarms.clearInfoEvents())
            }
          />
        </div>
      )}

      {activeTab === 'LADDER' && (
        <LadderDiagram
          snapshot={snapshot}
          onStart={() => syncAfterAction(() => engine.plc.start())}
          onStop={() => syncAfterAction(() => engine.plc.stop())}
          onReset={() => syncAfterAction(() => engine.plc.resetFaults())}
          onTriggerEStop={() =>
            syncAfterAction(() => engine.plc.triggerEmergencyStop())
          }
          onReleaseEStop={() =>
            syncAfterAction(() => engine.plc.releaseEmergencyStop())
          }
          onSetMode={(m: OperatingMode) =>
            syncAfterAction(() => engine.plc.setMode(m))
          }
          onSpawnManualPiece={() =>
            syncAfterAction(() => engine.plc.spawnManualFabricPiece())
          }
          onInjectDefect={(d: DefectType, cont: boolean) =>
            syncAfterAction(() => engine.plc.injectDefect(d, cont))
          }
        />
      )}

      {activeTab === 'DIAGNOSTICS' && (
        <div className="sub-panels-row">
          <SensorPanel snapshot={snapshot} />
          <AlarmLog
            alarms={snapshot.alarms}
            onAcknowledgeAll={() =>
              syncAfterAction(() => engine.plc.alarms.acknowledgeAll())
            }
            onClearInfo={() =>
              syncAfterAction(() => engine.plc.alarms.clearInfoEvents())
            }
          />
        </div>
      )}

      {activeTab === 'TESTS' && <SimulationTestPanel />}
    </div>
  );
};
