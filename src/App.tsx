import React, { useEffect, useMemo, useState } from 'react';
import { HMIDashboard } from './components/HMIDashboard';
import { SimulationEngine } from './simulation/simulationEngine';
import { MachineSnapshot } from './types/machineTypes';

export const App: React.FC = () => {
  const engine = useMemo(() => new SimulationEngine(), []);
  const [snapshot, setSnapshot] = useState<MachineSnapshot>(() =>
    engine.getSnapshot()
  );

  useEffect(() => {
    const unsubscribe = engine.subscribe(setSnapshot);
    engine.startLoop();
    return () => {
      unsubscribe();
      engine.stopLoop();
    };
  }, [engine]);

  return <HMIDashboard engine={engine} snapshot={snapshot} />;
};

export default App;
