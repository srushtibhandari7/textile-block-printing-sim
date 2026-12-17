import React, { useState } from 'react';
import { runAllSimulationTests } from '../tests/simulationSuite';
import { SimulationTestResult } from '../types/machineTypes';

export const SimulationTestPanel: React.FC = () => {
  const [results, setResults] = useState<SimulationTestResult[] | null>(null);

  const handleRunTests = () => {
    const out = runAllSimulationTests();
    setResults(out);
  };

  const passCount = results ? results.filter((r) => r.passed).length : 0;

  return (
    <section className="hmi-card test-panel-card">
      <div className="hmi-card-header">
        <h3>BUILT-IN PLC VALIDATION TEST SUITE (10 SCENARIOS)</h3>
        <div className="alarm-actions">
          {results && (
            <span
              className={`status-pill ${
                passCount === results.length ? 'pill-green' : 'pill-red'
              }`}
            >
              {passCount} / {results.length} PASSED
            </span>
          )}
          <button
            type="button"
            className="btn btn-sm btn-start"
            onClick={handleRunTests}
          >
            RUN ALL 10 VALIDATION TESTS
          </button>
        </div>
      </div>

      {!results ? (
        <div className="test-intro">
          Executes all 10 deterministic PLC & machine scenarios in an isolated simulation instance (normal cycle, missing print, misalignment, ink smear, under-temperature dryer, E-stop interlocks, camera timeout, concurrent multi-piece tracking, sensor failure, and counter integrity) without interrupting the live machine.
        </div>
      ) : (
        <div className="test-results-grid">
          {results.map((r) => (
            <div
              key={r.id}
              className={`test-result-item ${r.passed ? 'test-pass' : 'test-fail'}`}
            >
              <div className="test-item-top">
                <strong>{r.name}</strong>
                <span className={`sev-badge ${r.passed ? 'sev-pass' : 'sev-critical'}`}>
                  {r.passed ? 'PASS' : 'FAIL'} ({r.durationMs}ms)
                </span>
              </div>
              <div className="test-desc">{r.description}</div>
              <div className="test-meta">
                <div>
                  <span className="meta-lbl">Expected:</span> {r.expected}
                </div>
                <div>
                  <span className="meta-lbl">Observed:</span> {r.actual}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
