# Adaptive Production Scheduling Strategies for Multi-Product Manufacturing Systems

> **Mechanical Engineering Open-Ended Experiment 5** — Interactive 3D Digital Twin, Virtual PLC Control System, and Discrete-Event Production Scheduling Simulator.

[![Deploy to GitHub Pages](https://github.com/crizal1704/Adaptive-Production-Scheduling/actions/workflows/deploy.yml/badge.svg)](https://github.com/crizal1704/Adaptive-Production-Scheduling/actions/workflows/deploy.yml)

---

## Live Simulation

- **Live Web App (GitHub Pages):** [https://crizal1704.github.io/Adaptive-Production-Scheduling/](https://crizal1704.github.io/Adaptive-Production-Scheduling/)
- **Source Repository:** [https://github.com/crizal1704/Adaptive-Production-Scheduling](https://github.com/crizal1704/Adaptive-Production-Scheduling)

<p align="center">
  <img src="./docs/qr-code.png" alt="QR Code for Live Adaptive Production Scheduling Simulation" width="180" />
  <br />
  <sub>Scan to launch the live 3D simulation in any modern browser (no IDE or additional software required)</sub>
</p>

---

## Simulation Screenshots

![3D Factory Simulation & HMI Digital Twin Dashboard](./docs/screenshots/factory-3d-main.png)

---

## 1. Project Objective

Develop a working, browser-based virtual manufacturing prototype that dynamically schedules multiple product types based on **product priority**, **processing time**, **due date urgency**, and **workstation availability**, and experimentally compare **Conventional Fixed Production Scheduling** against **Adaptive Production Scheduling** under normal, high-demand surge, and unexpected machine breakdown conditions.

---

## 2. Working Principle

The digital twin combines a **50 Hz deterministic discrete-event & kinematic simulation engine** (`dt = 0.02 s`) with **PLC-inspired interlock logic** and real-time **Three.js 3D rendering**:

1. **Multi-Line Feeding & Merge Interlock:** Three colour-coded product types enter via dedicated feeder conveyors (`Product A` – Red, `Product B` – Blue, `Product C` – Green) and merge safely onto the main conveyor with minimum-spacing collision prevention.
2. **Optical & Photoelectric Identification:** Overhead sensors (`PE-01` and colour sensors `I0.3–I0.5`) detect each workpiece, assigning a unique Product ID, arrival timestamp, priority level, and due date.
3. **Selective Accumulation Buffer:** An automated infeed shuttle places incoming parts into 6 individually visible parallel buffer slots (`B1–B6`). If all 6 slots fill (`I0.6 Buffer Full`), the PLC interlock automatically stops upstream feeder conveyors (`Q0.0 = OFF`) until space clears.
4. **Scheduling & Station Reservation:** According to the active strategy (`Fixed` or `Adaptive`), the scheduler evaluates queued items and reserves a compatible idle CNC workstation *before* triggering the pneumatic slot gate and outfeed release shuttle—preventing collisions, teleportation, or overlapping.
5. **Motorized Diverter & CNC Machining:** The diverter arm (`Q0.3 / Q0.4`) pivots to route parts into **CNC Workstation 1** or **CNC Workstation 2**, where safety doors close, spindles rotate, and virtual PLC `TON` timers (`T1`, `T2`) track machining progress.
6. **Output Merge & Collection:** Completed parts exit onto the merge conveyor, trigger the finished product sensor (`I1.4`), update live performance KPIs, and sort into colour-coded collection bins.

---

## 3. Manufacturing System Architecture

```text
  [Feeder A (Red)  ] ──┐
  [Feeder B (Blue) ] ──┼─▶ [Main Conveyor & PE/Color Sensors] ─▶ [Infeed Shuttle]
  [Feeder C (Green)] ──┘                                                 │
                                                                         ▼
  [Finished Bins A/B/C] ◀─ [Merge Conveyor & PE_FINISH]        [6-Slot Parallel Buffer]
            ▲                                                            │
            │                                                            ▼
     ┌─ [CNC WS1] ◀──┐                                         [Outfeed Release Shuttle]
     │               ├─ [Motorized Diverter] ◀── [Dispatch] ─────────────┘
     └─ [CNC WS2] ◀──┘
```

### Default Product Parameters

| Product | Colour | Priority | Processing Time | Due Date Allowance | Station Compatibility |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Product A** | Red | High (`3`) | `4.0 s` | `20 s` | WS1, WS2 (editable) |
| **Product B** | Blue | Medium (`2`) | `6.0 s` | `35 s` | WS1, WS2 (editable) |
| **Product C** | Green | Low (`1`) | `8.0 s` | `50 s` | WS1, WS2 (editable) |

---

## 4. Technologies Used

- **3D Visualization:** [Three.js](https://threejs.org/) (`OrbitControls`, PCFSoftShadowMap, procedural PBR materials & dynamic `CanvasTexture` HMI display)
- **Frontend & HMI Interface:** React 18, JavaScript (ES Modules), CSS3 (Dark Navy Industrial Digital Twin UI), [Lucide Icons](https://lucide.dev/)
- **Simulation & Control Engine:** Custom Discrete-Event Simulation (DES) + Virtual PLC Scan Engine (`I0.0–I1.4`, `Q0.0–Q1.3`, `TON` timers, `CTU/CTUD` counters, 6-rung live Ladder Logic)
- **Build & Deployment:** Vite 5, GitHub Actions, GitHub Pages

---

## 5. Adaptive Scheduling Algorithm

### Conventional Fixed Scheduling (Baseline)
- Dispatches queued parts strictly in predetermined FIFO sequence.
- Uses static workstation allocation (`Product A → WS1`, `Product B → WS2`, `Product C → WS1`).
- If the statically assigned workstation is busy or experiencing a breakdown, the product waits without dynamic reallocation.

### Adaptive Priority Scheduling (Proposed Strategy)
1. Detect incoming workpieces via virtual photoelectric & colour sensors (`I0.3–I0.5`).
2. Assign unique Product ID, arrival time, priority, and due date.
3. Store workpieces in individual buffer slots (`B1–B6`) via the infeed shuttle.
4. Continuously monitor workstation readiness (`I1.0`, `I1.1`) and fault states.
5. Filter buffer items eligible for at least one compatible and idle workstation.
6. Select the **highest-priority** eligible product (breaking equal-priority ties by **First-Come, First-Served**).
7. Compute and display live **due-date urgency / slack** (`ON TRACK`, `AT RISK`, `CRITICAL`, `OVERDUE`).
8. Reserve the target compatible workstation (load-balancing when both are idle) prior to buffer release.
9. Command the outfeed shuttle and motorized diverter (`Q0.3 / Q0.4`), execute machining (`T1 / T2`), and dynamically reschedule on every arrival, completion, or breakdown/restoration event.

---

## 6. Instructions to Operate the Simulation

### Using the Live Web Simulation
1. Open **[https://crizal1704.github.io/Adaptive-Production-Scheduling/](https://crizal1704.github.io/Adaptive-Production-Scheduling/)** in any desktop or mobile browser.
2. **Controls (Left HMI Panel):**
   - Click **Start**, **Pause/Resume**, **Stop**, **Reset**, or **EMERGENCY STOP**.
   - Inject individual items (**Add Product A/B/C**) or toggle **Automatic Product Feeding**.
   - Switch between **Fixed Mode** and **Adaptive Mode**, and adjust speed (`0.5x`, `1x`, `2x`, `5x`).
   - Trigger **WS1 Breakdown** / **WS2 Breakdown** and **Restore Workstation** to observe fault-tolerant rerouting and task resumption.
   - Expand **Product & Station Config** to customize priorities, processing times, due dates, arrival intervals, and compatibility.
3. **Navigation Tabs:**
   - **3D Factory Simulation:** Interactive 3D cell (Left-drag: Rotate, Right-drag: Pan, Scroll: Zoom) + live KPIs & mini charts.
   - **PLC Monitoring:** Real-time Digital Inputs/Outputs, Timers, Counters, and energized 6-rung Ladder Logic diagram.
   - **Scheduling Algorithm:** Live decision trace, 6-slot selective buffer matrix, and compatibility editor.
   - **Performance Analysis:** Full-size throughput, utilization, queue charts, and completed job trace log.
   - **Experimental Results:** Run paired Fixed vs. Adaptive benchmarks across 3 predefined scenarios, inspect % improvement/deterioration charts, launch any scenario directly in 3D, and download a **CSV Experiment Report**.

### Running Locally (Optional)

```bash
git clone https://github.com/crizal1704/Adaptive-Production-Scheduling.git
cd Adaptive-Production-Scheduling
npm install
npm run dev
```
