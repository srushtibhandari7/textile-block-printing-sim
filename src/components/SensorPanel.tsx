import React from 'react';
import { MachineSnapshot, SensorKey } from '../types/machineTypes';

interface SensorPanelProps {
  snapshot: MachineSnapshot;
}

const SENSOR_LIST: Array<{ key: SensorKey; label: string; tag: string }> = [
  { key: 'fabricPresenceSensor', label: 'Fabric Presence Sensor', tag: 'I0.4' },
  { key: 'printingPositionSensor', label: 'Printing Position Sensor', tag: 'I0.5' },
  { key: 'dryerEntrySensor', label: 'Dryer Entry Sensor', tag: 'I0.6' },
  { key: 'dryerExitSensor', label: 'Dryer Exit Sensor', tag: 'I0.7' },
  { key: 'cameraTriggerSensor', label: 'Inspection Camera Trigger', tag: 'I1.0' },
  { key: 'inspectionCompleteSensor', label: 'Inspection Complete', tag: 'I1.1' },
  { key: 'sortingPositionSensor', label: 'Sorting Position Sensor', tag: 'I1.2' },
  { key: 'goodBinSensor', label: 'Good Bin Sensor (Green)', tag: 'I1.3' },
  { key: 'rejectBinSensor', label: 'Reject Bin Sensor (Red)', tag: 'I1.4' },
  { key: 'conveyorEncoderPulse', label: 'Conveyor Encoder Pulse', tag: 'HSC' },
];

export const SensorPanel: React.FC<SensorPanelProps> = ({ snapshot }) => {
  const { sensors, faultInjection } = snapshot;

  return (
    <section className="hmi-card">
      <div className="hmi-card-header">
        <h3>PLC DIGITAL I/O & SENSORS</h3>
        <span className="status-pill pill-blue">
          ENC: {snapshot.encoderPulses} PLS ({snapshot.totalMetersFed.toFixed(2)}m)
        </span>
      </div>

      <div className="io-columns">
        <div>
          <h4 className="io-subheading">INPUT SENSORS (10)</h4>
          <div className="sensor-list">
            {SENSOR_LIST.map((item) => {
              const active = sensors[item.key];
              const faulted = faultInjection.failedSensor === item.key;
              return (
                <div key={item.key} className={`sensor-row ${faulted ? 'sensor-faulted' : ''}`}>
                  <span className="io-tag">{item.tag}</span>
                  <span className="sensor-name">{item.label}</span>
                  <span
                    className={`io-led ${
                      faulted ? 'led-red' : active ? 'led-green' : 'led-off'
                    }`}
                  >
                    {faulted ? 'FAULT' : active ? 'ON' : 'OFF'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <h4 className="io-subheading">PLC OUTPUTS (Q0.0–Q1.1)</h4>
          <div className="sensor-list">
            {[
              { tag: 'Q0.0', label: 'Fabric Feeding Motor', on: snapshot.ladder.outputs['Q0.0'] },
              { tag: 'Q0.1', label: 'Conveyor Drive Motor', on: snapshot.ladder.outputs['Q0.1'] },
              { tag: 'Q0.2', label: 'Printing Roller Motor', on: snapshot.ladder.outputs['Q0.2'] },
              { tag: 'Q0.3', label: 'Dryer Chamber Heater', on: snapshot.ladder.outputs['Q0.3'] },
              { tag: 'Q0.4', label: 'Inspection Camera', on: snapshot.ladder.outputs['Q0.4'] },
              { tag: 'Q0.5', label: 'Good Sorting Diverter', on: snapshot.ladder.outputs['Q0.5'] },
              { tag: 'Q0.6', label: 'Defective Sorting Diverter', on: snapshot.ladder.outputs['Q0.6'] },
              { tag: 'Q0.7', label: 'Machine Running Indicator', on: snapshot.ladder.outputs['Q0.7'] },
              { tag: 'Q1.0', label: 'Machine Fault Indicator', on: snapshot.ladder.outputs['Q1.0'] },
              { tag: 'Q1.1', label: 'Cycle Complete Indicator', on: snapshot.ladder.outputs['Q1.1'] },
            ].map((out) => (
              <div key={out.tag} className="sensor-row">
                <span className="io-tag">{out.tag}</span>
                <span className="sensor-name">{out.label}</span>
                <span className={`io-led ${out.on ? (out.tag === 'Q1.0' ? 'led-red' : 'led-blue') : 'led-off'}`}>
                  {out.on ? 'ON' : 'OFF'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
