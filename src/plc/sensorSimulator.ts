import {
  FabricPiece,
  FaultInjectionFlags,
  SensorKey,
  SensorState,
  STATION_ZONES,
} from '../types/machineTypes';

export interface SensorSimulatorInput {
  activePieces: FabricPiece[];
  encoderPulses: number;
  goodBinPulseRemainingMs: number;
  rejectBinPulseRemainingMs: number;
  faultInjection: FaultInjectionFlags;
}

function isInZone(posM: number, minM: number, maxM: number): boolean {
  return posM >= minM && posM <= maxM;
}

export function simulateSensors(input: SensorSimulatorInput): SensorState {
  const { activePieces, encoderPulses, faultInjection } = input;

  const raw: SensorState = {
    fabricPresenceSensor: activePieces.some((p) =>
      isInZone(p.positionM, STATION_ZONES.presenceSensorMinM, STATION_ZONES.presenceSensorMaxM)
    ),
    conveyorEncoderPulse: encoderPulses % 2 === 1,
    printingPositionSensor: activePieces.some((p) =>
      isInZone(p.positionM, STATION_ZONES.printSensorMinM, STATION_ZONES.printSensorMaxM)
    ),
    dryerEntrySensor: activePieces.some((p) =>
      isInZone(p.positionM, STATION_ZONES.dryerEntrySensorMinM, STATION_ZONES.dryerEntrySensorMaxM)
    ),
    dryerExitSensor: activePieces.some((p) =>
      isInZone(p.positionM, STATION_ZONES.dryerExitSensorMinM, STATION_ZONES.dryerExitSensorMaxM)
    ),
    cameraTriggerSensor: activePieces.some((p) =>
      isInZone(p.positionM, STATION_ZONES.cameraTriggerMinM, STATION_ZONES.cameraTriggerMaxM)
    ),
    inspectionCompleteSensor: activePieces.some(
      (p) =>
        isInZone(p.positionM, STATION_ZONES.cameraZoneStartM, STATION_ZONES.sortZoneStartM) &&
        (p.inspectionStatus === 'GOOD' || p.inspectionStatus === 'BAD')
    ),
    sortingPositionSensor: activePieces.some((p) =>
      isInZone(p.positionM, STATION_ZONES.sortSensorMinM, STATION_ZONES.sortSensorMaxM)
    ),
    goodBinSensor: input.goodBinPulseRemainingMs > 0,
    rejectBinSensor: input.rejectBinPulseRemainingMs > 0,
  };

  if (faultInjection.failedSensor) {
    const key: SensorKey = faultInjection.failedSensor;
    raw[key] = false;
  }

  return raw;
}
