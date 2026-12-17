# Automatic Hand Block Printing & Quality Inspection System (`textile-block-printing-sim`)

An interactive, browser-based **Industrial Automation, PLC Ladder Logic, and SCADA/HMI Simulation** for an **Automatic Hand Block Printing and Quality Inspection System in Textile Manufacturing**.

Built entirely with client-side TypeScript, React, Vite, HTML5, CSS3, and animated SVG—requiring no backend or external APIs.

> **Safety Disclaimer:** This application is a software simulation for industrial automation engineering, education, and control-logic visualization only. It is **not** a certified safety PLC or safety control system for real industrial machinery.

---

## Features

### 1. Executable IEC 61131-3 PLC Ladder Logic Runtime
- **Single Source of Truth**: A cyclic 12-rung Ladder Logic engine (`src/plc/ladderEngine.ts`) reads all digital inputs (`I0.0`–`I1.5`), evaluates series/parallel networks, runs timers/counters, updates internal memory relays (`M0.0`–`M1.3`), and drives every machine output (`Q0.0`–`Q1.1`).
- **Live PLC Ladder Logic Monitor**: Dedicated **PLC LADDER DIAGRAM** tab displaying left (`L+`) and right (`0V`) power rails, Normally Open (`┤ ├`), Normally Closed (`┤/├`), Set/Reset coils (`(S)` / `(R)`), parallel branches, and real-time green power-flow highlighting.
- **PLC Timers & Counters**: Stateful `TON`, `TOF`, `TP`, `CTU`, `CTD`, and `CTUD` function blocks with live accumulated (`ET`) / preset (`PT`) and count (`CV` / `PV`) values.

### 2. Full 8-Station Animated Production Line
1. **Fabric Feeding Mechanism**: Rotating input fabric roll, feed motor (`Q0.0`), conveyor motor (`Q0.1`), fabric presence sensor (`I0.4`), rotary encoder pulses, and speed display (`m/min`).
2. **Patterned Roller Printing Unit**: Engraved rotating printing roller (`Q0.2`), ink level reservoir, progressive blue floral patterns on white cotton sheets, speed synchronization monitor, bypass mode, and defect injection (`MISSING_PRINT`, `MISALIGNMENT`, `INK_SMEARING`, `INCOMPLETE_PATTERN`).
3. **Automatic Drying Unit**: Heated chamber (`Q0.3`), simulated thermal model (`25°C` ambient to configurable setpoint, default `120°C`), entry/exit sensors (`I0.6`, `I0.7`), temperature OK interlock (`I1.5`), temperature alarms, and verified drying completion per sheet.
4. **Quality Inspection Camera**: Overhead vision gantry (`Q0.4`) with animated laser scan cone, trigger/completion sensors (`I1.0`, `I1.1`), deterministic rule-based quality decision (`GOOD / ACCEPT` vs `BAD / REJECT`), and camera timeout simulation.
5. **Automatic Sorting Mechanism**: Pneumatic diverter gate with sorting position sensor (`I1.2`) and mutually-exclusive diverter actuators (`Q0.5` vs `Q0.6`).
6. **Good Fabric Collection Bin (GREEN)** (`I1.3`) and **Defective Fabric Collection Bin (RED)** (`I1.4`) with per-piece retained quality decisions for simultaneous multi-sheet production.
7. **Industrial PLC Control Cabinet**: Stack light tower, mini status screen, I/O bus LEDs, and interactive software Emergency Stop button.

### 3. SCADA / HMI Dashboard & Built-In Validation
- **11-State Finite-State Machine**: `STATE 0: IDLE` through `STATE 10: EMERGENCY STOP`.
- **AUTO & MANUAL Modes**: Full automatic ladder execution or interlocked manual actuator control.
- **Safety Interlocks & Fault Injection**: Latched E-Stop requiring physical release + manual reset (`I0.3`), sensor failure watchdogs, heater fault lockout, and sorting timeout detection.
- **Live Sensor/I/O Monitor, Timestamped Alarm Log, & Production Counters**: Accurate yield and defect percentages with duplicate-sort protection.
- **Built-In 10-Scenario Test Suite**: Executable directly inside the UI (**SIMULATION TEST MODE** tab) and via Vitest (`17` total automated tests).

---

## Technologies Used

- **React 18** + **TypeScript 5**
- **Vite 5** (build & dev tooling)
- **HTML5 / CSS3** (responsive industrial dark SCADA theme)
- **SVG** (real-time animated 2D/2.5D production line)
- **Vitest** (automated unit & PLC simulation test suite)
- **Lucide React** (icons)

---

## Running Locally

```bash
# 1. Install dependencies
npm install

# 2. Start local development server
npm run dev

# 3. Run TypeScript check, automated tests, and production build
npm run typecheck
npm run test
npm run build

# 4. Preview production bundle locally
npm run preview
```

---

## Screenshots

Add screenshots of your running HMI inside a `docs/screenshots/` folder if desired:

- **Machine Overview & HMI Operations** — Animated 8-station textile printing line, PLC state machine, process controls, and production yield counters.
- **PLC Ladder Logic Monitor** — Live 12-rung executable ladder diagram with green power-flow highlighting, `I0.0`–`I1.5` inputs, `Q0.0`–`Q1.1` outputs, `M0.0`–`M1.3` relays, and `TON`/`TOF`/`TP`/`CTU`/`CTD`/`CTUD` monitors.
- **Simulation Test Mode** — Built-in 10-scenario PLC validation runner.

---

## Deploying to GitHub Pages

This project is pre-configured for GitHub Pages:
- `vite.config.ts` sets `base: '/textile-block-printing-sim/'`.
- `.github/workflows/deploy.yml` runs `npm ci`, `npm run typecheck`, `npm run test`, `npm run build`, copies `dist/index.html` to `dist/404.html` for SPA routing safety, and deploys `dist/` to GitHub Pages on every push to `main`.

### Setup Steps
1. Create a **public** GitHub repository named `textile-block-printing-sim`.
2. Push this project to the `main` branch.
3. In your GitHub repository, open **Settings → Pages**.
4. Under **Build and deployment → Source**, select **GitHub Actions**.
5. Wait for the **Deploy to GitHub Pages** workflow in the **Actions** tab to finish; GitHub will display your live public URL (`https://<your-github-username>.github.io/textile-block-printing-sim/`).
