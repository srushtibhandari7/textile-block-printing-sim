import { describe, expect, it } from 'vitest';
import { runAllSimulationTests } from './simulationSuite';

describe('Automatic Hand Block Printing & Quality Inspection PLC Simulation', () => {
  const results = runAllSimulationTests();

  for (const res of results) {
    it(`${res.name}: ${res.description}`, () => {
      expect(res.passed, `Expected (${res.expected}) but got (${res.actual})`).toBe(true);
    });
  }
});
