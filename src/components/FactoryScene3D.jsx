import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  BUFFER_CAPACITY,
  BUFFER_SLOT_Z,
  LAYOUT,
} from '../simulation/constants';
import { Camera, Eye, EyeOff, Maximize2, Minimize2, RotateCcw } from 'lucide-react';

function createBeltTexture(stripeColor = '#334155', baseColor = '#1e293b') {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = stripeColor;
  for (let x = 0; x < 128; x += 32) {
    ctx.fillRect(x, 0, 10, 128);
  }
  ctx.fillStyle = 'rgba(148,163,184,0.18)';
  ctx.fillRect(0, 56, 128, 16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHazardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#0f172a';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i - 112, 128);
    ctx.lineTo(i - 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTextSprite(text, bgColor = 'rgba(15, 23, 42, 0.88)', borderColor = '#38bdf8') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 96);

  // Rounded badge
  const r = 16;
  ctx.fillStyle = bgColor;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(10, 12, 492, 72, r);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px Inter, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 49);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.5, 0.47, 1);
  sprite.renderOrder = 20;
  return sprite;
}

function buildConveyorSegment(length, width, beltTex, yTop = 0.72) {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.75,
    roughness: 0.35,
  });
  const legMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.6,
    roughness: 0.5,
  });
  const beltMat = new THREE.MeshStandardMaterial({
    map: beltTex,
    roughness: 0.7,
    metalness: 0.1,
  });

  // Belt bed
  const belt = new THREE.Mesh(new THREE.BoxGeometry(length, 0.08, width - 0.12), beltMat);
  belt.position.set(0, yTop - 0.04, 0);
  belt.receiveShadow = true;
  group.add(belt);

  // Side rails
  const railGeo = new THREE.BoxGeometry(length, 0.16, 0.06);
  const railL = new THREE.Mesh(railGeo, frameMat);
  railL.position.set(0, yTop + 0.01, -(width / 2));
  railL.castShadow = true;
  railL.receiveShadow = true;
  const railR = new THREE.Mesh(railGeo, frameMat);
  railR.position.set(0, yTop + 0.01, width / 2);
  railR.castShadow = true;
  railR.receiveShadow = true;
  group.add(railL, railR);

  // Support legs
  const legCount = Math.max(2, Math.round(length / 2.2) + 1);
  const legGeo = new THREE.BoxGeometry(0.08, yTop - 0.05, 0.08);
  for (let i = 0; i < legCount; i++) {
    const lx = -length / 2 + 0.25 + (i * (length - 0.5)) / Math.max(1, legCount - 1);
    const l1 = new THREE.Mesh(legGeo, legMat);
    l1.position.set(lx, (yTop - 0.05) / 2, -(width / 2 - 0.04));
    l1.castShadow = true;
    const l2 = new THREE.Mesh(legGeo, legMat);
    l2.position.set(lx, (yTop - 0.05) / 2, width / 2 - 0.04);
    l2.castShadow = true;
    group.add(l1, l2);
  }

  return group;
}

function buildAngledConveyor(x1, z1, x2, z2, width, beltTex, yTop = 0.72) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz);
  const angle = Math.atan2(-dz, dx);
  const seg = buildConveyorSegment(length, width, beltTex, yTop);
  seg.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
  seg.rotation.y = angle;
  return seg;
}

function createProductAssets() {
  const assets = {
    A: {
      baseGeo: new THREE.CylinderGeometry(0.19, 0.21, 0.22, 20),
      baseMat: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.28, metalness: 0.45 }),
      topGeo: new THREE.CylinderGeometry(0.11, 0.11, 0.14, 16),
      topMat: new THREE.MeshStandardMaterial({ color: 0xfca5a5, roughness: 0.3, metalness: 0.6 }),
    },
    B: {
      baseGeo: new THREE.BoxGeometry(0.36, 0.2, 0.36),
      baseMat: new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.3, metalness: 0.45 }),
      topGeo: new THREE.CylinderGeometry(0.12, 0.12, 0.1, 16),
      topMat: new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.35, metalness: 0.55 }),
    },
    C: {
      baseGeo: new THREE.BoxGeometry(0.4, 0.24, 0.32),
      baseMat: new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.32, metalness: 0.4 }),
      topGeo: new THREE.CylinderGeometry(0.06, 0.06, 0.08, 12),
      topMat: new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 0.3, metalness: 0.55 }),
    },
  };
  return assets;
}

function buildProductMesh(type, productAssets) {
  const group = new THREE.Group();
  const baseY = 0.72;
  const a = productAssets[type] || productAssets.A;

  if (type === 'A') {
    const base = new THREE.Mesh(a.baseGeo, a.baseMat);
    base.position.y = baseY + 0.11;
    base.castShadow = true;
    const top = new THREE.Mesh(a.topGeo, a.topMat);
    top.position.y = baseY + 0.29;
    top.castShadow = true;
    group.add(base, top);
  } else if (type === 'B') {
    const base = new THREE.Mesh(a.baseGeo, a.baseMat);
    base.position.y = baseY + 0.1;
    base.castShadow = true;
    const boss = new THREE.Mesh(a.topGeo, a.topMat);
    boss.position.y = baseY + 0.25;
    boss.castShadow = true;
    group.add(base, boss);
  } else {
    const body = new THREE.Mesh(a.baseGeo, a.baseMat);
    body.position.y = baseY + 0.12;
    body.castShadow = true;
    const p1 = new THREE.Mesh(a.topGeo, a.topMat);
    p1.position.set(-0.09, baseY + 0.27, 0);
    const p2 = new THREE.Mesh(a.topGeo, a.topMat);
    p2.position.set(0.09, baseY + 0.27, 0);
    group.add(body, p1, p2);
  }
  return group;
}

const CAMERA_PRESETS = {
  isometric: { pos: [0.4, 15.8, 21.0], target: [0.4, 0.5, 0.2], label: 'Isometric' },
  top: { pos: [0.5, 21.0, 0.01], target: [0.5, 0, 0], label: 'Top View' },
  buffer: { pos: [-2.2, 7.2, 7.8], target: [-2.4, 0.9, 0], label: 'Buffer & Sensors' },
  cnc: { pos: [6.0, 8.2, 9.2], target: [6.0, 1.0, 0], label: 'CNC Bays' },
};

export default function FactoryScene3D({
  engineRef,
  uiTick,
  wsSnapshot,
  simState,
  schedulingMode,
  onToggleFullscreen,
  isFullscreen,
}) {
  const containerRef = useRef(null);
  const sceneObjectsRef = useRef(null);
  const [showLabels, setShowLabels] = useState(true);
  const [webglError, setWebglError] = useState(null);
  const showLabelsRef = useRef(true);

  useEffect(() => {
    showLabelsRef.current = showLabels;
    if (sceneObjectsRef.current?.labelsGroup) {
      sceneObjectsRef.current.labelsGroup.visible = showLabels;
    }
  }, [showLabels]);

  const setCameraPreset = (key) => {
    const preset = CAMERA_PRESETS[key];
    const objs = sceneObjectsRef.current;
    if (!preset || !objs) return;
    objs.camera.position.set(...preset.pos);
    objs.controls.target.set(...preset.target);
    objs.controls.update();
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070d1a);
    scene.fog = new THREE.FogExp2(0x070d1a, 0.014);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    camera.position.set(...CAMERA_PRESETS.isometric.pos);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (err) {
      setWebglError('WebGL is unavailable or disabled in this browser. Simulation logic, PLC, and experiments remain active.');
      return undefined;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const onContextLost = (e) => {
      e.preventDefault();
      setWebglError('WebGL rendering context was lost. Please reload or check GPU acceleration.');
    };
    const onContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.minDistance = 5;
    controls.maxDistance = 36;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.target.set(...CAMERA_PRESETS.isometric.target);
    controls.update();

    const productAssets = createProductAssets();

    // Lighting
    const hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x0f172a, 0.75);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xf8fafc, 1.85);
    dirLight.position.set(8, 18, 12);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 50;
    dirLight.shadow.camera.left = -16;
    dirLight.shadow.camera.right = 16;
    dirLight.shadow.camera.top = 12;
    dirLight.shadow.camera.bottom = -12;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    fillLight.position.set(-12, 8, -10);
    scene.add(fillLight);

    // Floor & Safety Perimeter
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.85,
      metalness: 0.15,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 26), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(36, 36, 0x1e293b, 0x152033);
    grid.position.y = 0.005;
    scene.add(grid);

    // Hazard safety perimeter border around factory cell
    const hazardTex = createHazardTexture();
    const hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.6 });
    const borderN = new THREE.Mesh(new THREE.PlaneGeometry(26.5, 0.22), hazardMat);
    borderN.rotation.x = -Math.PI / 2;
    borderN.position.set(0.3, 0.01, -4.1);
    const borderS = borderN.clone();
    borderS.position.set(0.3, 0.01, 4.5);
    scene.add(borderN, borderS);

    // Shared belt textures
    const beltTexFeeder = createBeltTexture('#475569', '#1e293b');
    beltTexFeeder.repeat.set(5, 1);
    const beltTexMain = createBeltTexture('#38bdf8', '#1e293b');
    beltTexMain.repeat.set(4, 1);
    const beltTexMerge = createBeltTexture('#475569', '#1e293b');
    beltTexMerge.repeat.set(4, 1);

    // 1. Three Product Feeding Conveyors + Angled Merge Chutes
    const feederConfigs = [
      { type: 'A', z: LAYOUT.FEEDER_Z.A, badgeColor: 0xef4444 },
      { type: 'B', z: LAYOUT.FEEDER_Z.B, badgeColor: 0x3b82f6 },
      { type: 'C', z: LAYOUT.FEEDER_Z.C, badgeColor: 0x22c55e },
    ];
    feederConfigs.forEach((fc) => {
      const len = LAYOUT.FEEDER_MERGE_START_X - LAYOUT.FEEDER_START_X + 0.5;
      const seg = buildConveyorSegment(len, 0.72, beltTexFeeder);
      seg.position.set((LAYOUT.FEEDER_START_X + LAYOUT.FEEDER_MERGE_START_X) / 2, 0, fc.z);
      scene.add(seg);

      // Colored feeder gate arch
      const arch = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.55, 0.8),
        new THREE.MeshStandardMaterial({ color: fc.badgeColor, roughness: 0.4, metalness: 0.4 })
      );
      arch.position.set(LAYOUT.FEEDER_START_X - 0.15, 0.96, fc.z);
      arch.castShadow = true;
      scene.add(arch);

      // Angled merge chute
      const mergeSeg = buildAngledConveyor(
        LAYOUT.FEEDER_MERGE_START_X,
        fc.z,
        LAYOUT.FEEDER_MERGE_END_X,
        0,
        0.65,
        beltTexFeeder
      );
      scene.add(mergeSeg);
    });

    // 2. Main Conveyor & Sensor Gantry
    const mainLen = LAYOUT.INFEED_SHUTTLE_X - LAYOUT.FEEDER_MERGE_END_X + 0.2;
    const mainConv = buildConveyorSegment(mainLen, 0.78, beltTexMain);
    mainConv.position.set((LAYOUT.FEEDER_MERGE_END_X + LAYOUT.INFEED_SHUTTLE_X) / 2 - 0.15, 0, 0);
    scene.add(mainConv);

    // Overhead Sensor Bridge
    const gantryMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
    const gantryBridge = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 1.1), gantryMat);
    gantryBridge.position.set(-4.8, 1.48, 0);
    gantryBridge.castShadow = true;
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), gantryMat);
    postL.position.set(-4.8, 0.75, -0.5);
    const postR = postL.clone();
    postR.position.set(-4.8, 0.75, 0.5);
    scene.add(gantryBridge, postL, postR);

    // Sensor LEDs & laser beam
    const makeLed = (color, x, y, z, r = 0.06) => {
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.15,
        roughness: 0.2,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 12), mat);
      mesh.position.set(x, y, z);
      scene.add(mesh);
      return mat;
    };
    const sensorLeds = {
      PE_MAIN: makeLed(0xf59e0b, LAYOUT.SENSOR_PE_X, 1.38, 0),
      COL_A: makeLed(0xef4444, LAYOUT.SENSOR_ID_X, 1.38, -0.22),
      COL_B: makeLed(0x3b82f6, LAYOUT.SENSOR_ID_X, 1.38, 0),
      COL_C: makeLed(0x22c55e, LAYOUT.SENSOR_ID_X, 1.38, 0.22),
      PE_FINISH: makeLed(0x10b981, LAYOUT.SENSOR_FINISH_X, 1.38, 0),
    };

    const peBeamMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.35 });
    const peBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 8), peBeamMat);
    peBeam.rotation.x = Math.PI / 2;
    peBeam.position.set(LAYOUT.SENSOR_PE_X, 0.9, 0);
    scene.add(peBeam);

    // Finish Sensor Arch
    const finArch = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.75, 0.92), gantryMat);
    finArch.position.set(LAYOUT.SENSOR_FINISH_X, 1.1, 0);
    scene.add(finArch);

    // 3. Accumulation Buffer (6 Parallel Slots + Infeed/Outfeed Shuttles + Pneumatic Gates)
    const bufferBase = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.12, 4.3),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.4 })
    );
    bufferBase.position.set(LAYOUT.BUFFER_SLOT_X, 0.58, 0);
    bufferBase.receiveShadow = true;
    scene.add(bufferBase);

    const bufferSlotLeds = [];
    const bufferGateMeshes = [];

    BUFFER_SLOT_Z.forEach((zPos, idx) => {
      // Individual roller bed lane
      const lane = buildConveyorSegment(2.1, 0.56, beltTexFeeder, 0.72);
      lane.position.set(LAYOUT.BUFFER_SLOT_X, 0, zPos);
      scene.add(lane);

      // Slot occupancy LED indicator
      const ledMat = makeLed(0x475569, LAYOUT.BUFFER_SLOT_X, 0.84, zPos + 0.29, 0.045);
      bufferSlotLeds.push(ledMat);

      // Pneumatic Release Gate at exit of slot
      const gatePivot = new THREE.Group();
      gatePivot.position.set(LAYOUT.BUFFER_SLOT_X + 0.95, 0.85, zPos);
      const gateBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.14, 0.44),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.5 })
      );
      gateBar.castShadow = true;
      gatePivot.add(gateBar);
      scene.add(gatePivot);
      bufferGateMeshes.push(gatePivot);
    });

    // Shuttle Rails & Carriages
    const railMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.25 });
    const inRail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 4.5), railMat);
    inRail.position.set(LAYOUT.INFEED_SHUTTLE_X, 0.52, 0);
    const outRail = inRail.clone();
    outRail.position.set(LAYOUT.OUTFEED_SHUTTLE_X, 0.52, 0);
    scene.add(inRail, outRail);

    const buildShuttleCarriage = (accentColor) => {
      const g = new THREE.Group();
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.12, 0.62),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 })
      );
      deck.position.y = 0.66;
      deck.castShadow = true;
      const bumper = new THREE.Mesh(
        new THREE.BoxGeometry(0.78, 0.06, 0.65),
        new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.4 })
      );
      bumper.position.y = 0.58;
      g.add(deck, bumper);
      return g;
    };

    const infeedShuttleMesh = buildShuttleCarriage(0x38bdf8);
    infeedShuttleMesh.position.set(LAYOUT.INFEED_SHUTTLE_X, 0, 0);
    const outfeedShuttleMesh = buildShuttleCarriage(0xf59e0b);
    outfeedShuttleMesh.position.set(LAYOUT.OUTFEED_SHUTTLE_X, 0, 0);
    scene.add(infeedShuttleMesh, outfeedShuttleMesh);

    // 4. Dispatch Conveyor & Motorized Diverter
    const dispLen = LAYOUT.DIVERTER_X - LAYOUT.DISPATCH_START_X + 0.3;
    const dispConv = buildConveyorSegment(dispLen, 0.74, beltTexMain);
    dispConv.position.set((LAYOUT.DISPATCH_START_X + LAYOUT.DIVERTER_X) / 2, 0, 0);
    scene.add(dispConv);

    // Diverter Base & Pivoting Arm
    const divBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.52, 0.68, 20),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 })
    );
    divBase.position.set(LAYOUT.DIVERTER_X, 0.34, 0);
    divBase.castShadow = true;
    scene.add(divBase);

    const diverterPivot = new THREE.Group();
    diverterPivot.position.set(LAYOUT.DIVERTER_X, 0.88, 0);
    const diverterArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.16, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.5 })
    );
    diverterArm.position.x = 0.2;
    diverterArm.castShadow = true;
    const diverterHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.24, 16),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.6, roughness: 0.3 })
    );
    diverterPivot.add(diverterArm, diverterHub);
    scene.add(diverterPivot);

    // Branch Infeed & Outfeed Conveyors
    ['WS1', 'WS2'].forEach((wsId) => {
      const zTarget = LAYOUT.WS_Z[wsId];
      scene.add(buildAngledConveyor(LAYOUT.DIVERTER_X, 0, LAYOUT.BRANCH_END_X, zTarget, 0.68, beltTexMain));
      const wsIn = buildConveyorSegment(1.0, 0.68, beltTexMain);
      wsIn.position.set((LAYOUT.BRANCH_END_X + LAYOUT.WS_ENTRY_X) / 2, 0, zTarget);
      scene.add(wsIn);

      scene.add(buildAngledConveyor(LAYOUT.WS_EXIT_X, zTarget, LAYOUT.MERGE_JOIN_X, 0, 0.68, beltTexMerge));
    });

    // 5. Two Realistic CNC Workstations
    const buildCNCStation = (wsId, zPos) => {
      const g = new THREE.Group();
      g.position.set(LAYOUT.WS_CENTER_X, 0, zPos);

      const shellMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.4 });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 });
      const accentMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.4 });

      // Base pedestal & bed
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.7, 1.9), shellMat);
      bed.position.y = 0.35;
      bed.castShadow = true;
      bed.receiveShadow = true;
      g.add(bed);

      // Rear & side enclosure walls
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.55, 0.18), trimMat);
      backWall.position.set(0, 1.47, zPos < 0 ? -0.86 : 0.86);
      backWall.castShadow = true;
      g.add(backWall);

      // Roof canopy
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.18, 1.96), accentMat);
      roof.position.y = 2.3;
      roof.castShadow = true;
      g.add(roof);

      // Pillars (left/right entry/exit portals)
      [-1.08, 1.08].forEach((px) => {
        [-0.86, 0.86].forEach((pz) => {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.55, 0.16), trimMat);
          pillar.position.set(px, 1.47, pz);
          pillar.castShadow = true;
          g.add(pillar);
        });
      });

      // Sliding Front Safety Door (glass + frame)
      const doorGroup = new THREE.Group();
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 1.15, 0.04),
        new THREE.MeshPhysicalMaterial({
          color: 0x93c5fd,
          transparent: true,
          opacity: 0.28,
          roughness: 0.1,
          metalness: 0.1,
        })
      );
      const doorFrame = new THREE.Mesh(
        new THREE.BoxGeometry(1.74, 0.1, 0.07),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 })
      );
      doorFrame.position.y = -0.55;
      doorGroup.add(glass, doorFrame);
      doorGroup.position.set(0, 1.38, zPos < 0 ? 0.86 : -0.86);
      g.add(doorGroup);

      // Internal CNC Spindle & Chuck
      const spindleAssembly = new THREE.Group();
      spindleAssembly.position.set(0, 1.75, 0);
      const spindleHead = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.15, 0.45, 16),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 })
      );
      const toolBit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.015, 0.35, 12),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.15 })
      );
      toolBit.position.y = -0.35;
      // Visible spinning flutes
      const flute = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.06, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4 })
      );
      flute.position.y = -0.18;
      spindleAssembly.add(spindleHead, toolBit, flute);
      g.add(spindleAssembly);

      // Internal machining worklight
      const workLight = new THREE.PointLight(0x38bdf8, 0, 3.5);
      workLight.position.set(0, 1.9, 0);
      g.add(workLight);

      // Top status beacon
      const beaconMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x22c55e,
        emissiveIntensity: 0.7,
      });
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 16), beaconMat);
      beacon.position.set(0.8, 2.52, 0);
      g.add(beacon);

      scene.add(g);
      return { group: g, doorGroup, spindleAssembly, workLight, beaconMat };
    };

    const cncVisuals = {
      WS1: buildCNCStation('WS1', LAYOUT.WS_Z.WS1),
      WS2: buildCNCStation('WS2', LAYOUT.WS_Z.WS2),
    };

    // 6. Output Merge Conveyor & Finished Collection Bins
    const mergeLen = LAYOUT.MERGE_END_X - LAYOUT.MERGE_JOIN_X + 0.3;
    const mergeConv = buildConveyorSegment(mergeLen, 0.78, beltTexMerge);
    mergeConv.position.set((LAYOUT.MERGE_JOIN_X + LAYOUT.MERGE_END_X) / 2, 0, 0);
    scene.add(mergeConv);

    // Chutes & Bins
    [
      { type: 'A', z: LAYOUT.BIN_Z.A, color: 0xef4444 },
      { type: 'B', z: LAYOUT.BIN_Z.B, color: 0x3b82f6 },
      { type: 'C', z: LAYOUT.BIN_Z.C, color: 0x22c55e },
    ].forEach((b) => {
      const chute = buildAngledConveyor(LAYOUT.MERGE_END_X, 0, LAYOUT.BIN_X - 0.35, b.z, 0.44, beltTexMerge, 0.68);
      scene.add(chute);

      const binGroup = new THREE.Group();
      binGroup.position.set(LAYOUT.BIN_X + 0.2, 0, b.z);
      const binMat = new THREE.MeshStandardMaterial({
        color: b.color,
        roughness: 0.45,
        metalness: 0.3,
        transparent: true,
        opacity: 0.85,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.92), binMat);
      base.position.y = 0.04;
      const wallF = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.92), binMat);
      wallF.position.set(-0.45, 0.25, 0);
      const wallB = wallF.clone();
      wallB.position.set(0.45, 0.25, 0);
      const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.5, 0.06), binMat);
      wallL.position.set(0, 0.25, -0.43);
      const wallR = wallL.clone();
      wallR.position.set(0, 0.25, 0.43);
      binGroup.add(base, wallF, wallB, wallL, wallR);
      scene.add(binGroup);
    });

    // 7. PLC Control Cabinet, Tower Lamp, HMI Screen & Emergency Stop Pedestal
    const cabinet = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 2.0, 0.75),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 })
    );
    cabinet.position.set(-1.6, 1.0, 3.6);
    cabinet.castShadow = true;
    scene.add(cabinet);

    const cabPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.4, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
    );
    cabPanel.position.set(-1.6, 1.1, 3.21);
    scene.add(cabPanel);

    // Tower Indicator Lamp on PLC Cabinet
    const towerMast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.05, 0.75, 12),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.2 })
    );
    towerMast.position.set(-1.6, 2.35, 3.6);
    scene.add(towerMast);

    const makeTowerLens = (color, y) => {
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.1,
        roughness: 0.2,
      });
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.19, 16), mat);
      mesh.position.set(-1.6, y, 3.6);
      scene.add(mesh);
      return mat;
    };
    const towerMats = {
      green: makeTowerLens(0x22c55e, 2.75),
      yellow: makeTowerLens(0xfacc15, 2.95),
      red: makeTowerLens(0xef4444, 3.15),
    };
    const towerLight = new THREE.PointLight(0x22c55e, 0.5, 6);
    towerLight.position.set(-1.6, 3.0, 3.6);
    scene.add(towerLight);

    // HMI Monitoring Stand with live CanvasTexture
    const hmiPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.18, 1.35, 16),
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.3 })
    );
    hmiPedestal.position.set(0.4, 0.675, 3.6);
    hmiPedestal.castShadow = true;
    scene.add(hmiPedestal);

    const hmiCanvas = document.createElement('canvas');
    hmiCanvas.width = 512;
    hmiCanvas.height = 320;
    const hmiCtx = hmiCanvas.getContext('2d');
    const hmiTex = new THREE.CanvasTexture(hmiCanvas);
    hmiTex.colorSpace = THREE.SRGBColorSpace;

    const hmiHousing = new THREE.Group();
    hmiHousing.position.set(0.4, 1.48, 3.6);
    hmiHousing.rotation.x = -0.45;
    hmiHousing.rotation.y = 0;
    const hmiBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.78, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.35 })
    );
    const hmiScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.02, 0.64),
      new THREE.MeshBasicMaterial({ map: hmiTex })
    );
    hmiScreen.position.z = 0.065;
    hmiHousing.add(hmiBox, hmiScreen);
    scene.add(hmiHousing);

    // Emergency Stop Pedestal & Alarm Strobe
    const estopPedestal = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 1.15, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4, metalness: 0.3 })
    );
    estopPedestal.position.set(2.1, 0.575, 3.6);
    estopPedestal.castShadow = true;
    scene.add(estopPedestal);

    const estopButtonMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.12, 0.12, 20),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.4 })
    );
    estopButtonMesh.position.set(2.1, 1.22, 3.6);
    scene.add(estopButtonMesh);

    // 8. Equipment 3D Labels
    const labelsGroup = new THREE.Group();
    const addLabel = (text, x, y, z, borderColor = '#38bdf8') => {
      const sp = createTextSprite(text, 'rgba(10, 18, 34, 0.9)', borderColor);
      sp.position.set(x, y, z);
      labelsGroup.add(sp);
    };
    addLabel('Feeder A (Red)', -9.3, 1.55, -2.0, '#ef4444');
    addLabel('Feeder B (Blue)', -9.3, 1.55, 0.0, '#3b82f6');
    addLabel('Feeder C (Green)', -9.3, 1.55, 2.0, '#22c55e');
    addLabel('ID Sensors (PE / Color)', -4.8, 2.15, 0.0, '#f59e0b');
    addLabel('Accumulation Buffer (6 Slots)', -2.1, 2.1, -2.3, '#38bdf8');
    addLabel('Motorized Diverter', 2.2, 1.85, 0.0, '#f59e0b');
    addLabel('CNC Workstation 1', 6.1, 3.05, -2.2, '#38bdf8');
    addLabel('CNC Workstation 2', 6.1, 3.05, 2.2, '#38bdf8');
    addLabel('Output Merge Conveyor', 10.2, 1.75, 0.0, '#10b981');
    addLabel('Finished Bins (A / B / C)', 12.2, 1.45, 0.0, '#94a3b8');
    addLabel('PLC Cabinet & Tower Lamp', -1.6, 3.65, 3.6, '#38bdf8');
    addLabel('HMI Console', 0.4, 2.25, 3.6, '#38bdf8');
    addLabel('E-Stop', 2.1, 1.75, 3.6, '#ef4444');
    labelsGroup.visible = showLabelsRef.current;
    scene.add(labelsGroup);

    // Product mesh pool keyed by product.id
    const productMeshes = new Map();

    sceneObjectsRef.current = {
      scene,
      camera,
      renderer,
      controls,
      labelsGroup,
    };

    // Helper to draw HMI canvas
    let lastHmiDraw = 0;
    const drawHmiScreen = (engine) => {
      const m = engine.getMetricsSnapshot();
      hmiCtx.fillStyle = '#071122';
      hmiCtx.fillRect(0, 0, 512, 320);
      hmiCtx.strokeStyle = '#0ea5e9';
      hmiCtx.lineWidth = 4;
      hmiCtx.strokeRect(4, 4, 504, 312);

      hmiCtx.fillStyle = '#38bdf8';
      hmiCtx.font = 'bold 24px JetBrains Mono, monospace';
      hmiCtx.fillText('INDUSTRIAL HMI // CELL-05', 22, 38);

      const stColor = engine.eStop
        ? '#ef4444'
        : engine.state === 'RUNNING'
        ? '#22c55e'
        : '#facc15';
      hmiCtx.fillStyle = stColor;
      hmiCtx.font = 'bold 26px JetBrains Mono, monospace';
      hmiCtx.fillText(`STATE: ${engine.state}`, 22, 82);

      hmiCtx.fillStyle = '#e2e8f0';
      hmiCtx.font = '20px JetBrains Mono, monospace';
      hmiCtx.fillText(`MODE : ${engine.schedulingMode}`, 22, 118);
      hmiCtx.fillText(`BUF  : ${m.bufferOccupancy}/${m.bufferCapacity} SLOTS`, 22, 152);
      hmiCtx.fillText(`WS1  : ${engine.workstations.WS1.status}`, 22, 186);
      hmiCtx.fillText(`WS2  : ${engine.workstations.WS2.status}`, 22, 220);
      hmiCtx.fillText(`DONE : ${m.totalCompleted} / ${m.totalIntroduced}`, 22, 254);
      hmiCtx.fillStyle = '#94a3b8';
      hmiCtx.fillText(`TIME : ${m.simTime.toFixed(1)}s`, 22, 288);
      hmiTex.needsUpdate = true;
    };

    // Animation loop
    let animId = 0;
    let lastTs = performance.now();

    const animate = (now) => {
      animId = requestAnimationFrame(animate);
      const realDt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const engine = engineRef.current;
      if (engine) {
        engine.step(realDt);

        // Update conveyor texture offsets
        beltTexFeeder.offset.x = -engine.beltOffsetFeeder;
        beltTexMain.offset.x = -engine.beltOffsetMain;
        beltTexMerge.offset.x = -engine.beltOffsetMerge;

        // Shuttles
        infeedShuttleMesh.position.z = engine.infeedShuttle.z;
        outfeedShuttleMesh.position.z = engine.outfeedShuttle.z;

        // Diverter arm
        diverterPivot.rotation.y = THREE.MathUtils.degToRad(engine.diverter.angle);

        // Buffer slot LEDs & pneumatic gates
        for (let i = 0; i < BUFFER_CAPACITY; i++) {
          const occupantId = engine.bufferSlots[i];
          const prod = occupantId ? engine.getProductById(occupantId) : null;
          if (prod) {
            const c = prod.type === 'A' ? 0xef4444 : prod.type === 'B' ? 0x3b82f6 : 0x22c55e;
            bufferSlotLeds[i].color.setHex(c);
            bufferSlotLeds[i].emissive.setHex(c);
            bufferSlotLeds[i].emissiveIntensity = 1.2;
          } else {
            bufferSlotLeds[i].color.setHex(0x475569);
            bufferSlotLeds[i].emissive.setHex(0x475569);
            bufferSlotLeds[i].emissiveIntensity = 0.1;
          }
          bufferGateMeshes[i].position.y = 0.85 + engine.bufferGates[i] * 0.25;
        }

        // Sensor LEDs
        Object.entries(sensorLeds).forEach(([key, mat]) => {
          const active = (engine.sensorPulses[key] || 0) > 0;
          mat.emissiveIntensity = active ? 2.6 : 0.15;
        });
        peBeamMat.opacity = engine.sensorPulses.PE_MAIN > 0 ? 0.95 : 0.28;

        // CNC Workstations
        ['WS1', 'WS2'].forEach((wsId) => {
          const ws = engine.workstations[wsId];
          const vis = cncVisuals[wsId];
          // Slide door upward when open
          vis.doorGroup.position.y = 1.38 + ws.doorOpen * 0.85;
          // Spindle spin & plunge
          vis.spindleAssembly.rotation.y = ws.spindleAngle;
          vis.spindleAssembly.position.y =
            ws.status === 'PROCESSING' ? 1.48 + ws.spindleZ * 0.4 : 1.78;
          vis.workLight.intensity = ws.status === 'PROCESSING' ? 2.5 : 0.1;

          if (ws.failed) {
            vis.beaconMat.color.setHex(0xef4444);
            vis.beaconMat.emissive.setHex(0xef4444);
            vis.beaconMat.emissiveIntensity = Math.sin(now * 0.012) > 0 ? 2.2 : 0.3;
          } else if (ws.status === 'PROCESSING') {
            vis.beaconMat.color.setHex(0x38bdf8);
            vis.beaconMat.emissive.setHex(0x38bdf8);
            vis.beaconMat.emissiveIntensity = 1.6;
          } else if (ws.status === 'RESERVED') {
            vis.beaconMat.color.setHex(0xfacc15);
            vis.beaconMat.emissive.setHex(0xfacc15);
            vis.beaconMat.emissiveIntensity = 1.3;
          } else {
            vis.beaconMat.color.setHex(0x22c55e);
            vis.beaconMat.emissive.setHex(0x22c55e);
            vis.beaconMat.emissiveIntensity = 0.85;
          }
        });

        // Tower Indicator Lamps (PLC Q1.0, Q1.1, Q1.2)
        const q = engine.plc.outputs;
        towerMats.green.emissiveIntensity = q['Q1.0'] ? 2.2 : 0.08;
        towerMats.yellow.emissiveIntensity = q['Q1.1'] ? 2.2 : 0.08;
        const redBlink = engine.eStop ? (Math.sin(now * 0.014) > 0 ? 2.6 : 0.2) : 2.0;
        towerMats.red.emissiveIntensity = q['Q1.2'] ? redBlink : 0.08;
        towerLight.color.setHex(q['Q1.2'] ? 0xef4444 : q['Q1.1'] ? 0xfacc15 : 0x22c55e);
        towerLight.intensity = q['Q1.0'] || q['Q1.1'] || q['Q1.2'] ? 1.2 : 0.15;

        // E-Stop button depress
        estopButtonMesh.position.y = engine.eStop ? 1.17 : 1.22;
        estopButtonMesh.material.emissiveIntensity = engine.eStop
          ? Math.sin(now * 0.014) > 0
            ? 2.4
            : 0.4
          : 0.3;

        // Sync product meshes
        const activeIds = new Set();
        for (const p of engine.products) {
          activeIds.add(p.id);
          let mesh = productMeshes.get(p.id);
          if (!mesh) {
            mesh = buildProductMesh(p.type, productAssets);
            scene.add(mesh);
            productMeshes.set(p.id, mesh);
          }
          if (p.stage === 'FINISHED' && p.binSlotIndex >= 0) {
            const idx = p.binSlotIndex;
            const col = idx % 2;
            const row = Math.floor(idx / 2) % 2;
            const layer = Math.floor(idx / 4);
            mesh.position.set(
              LAYOUT.BIN_X + 0.04 + col * 0.32,
              -0.6 + layer * 0.24,
              LAYOUT.BIN_Z[p.type] - 0.18 + row * 0.36
            );
          } else {
            mesh.position.set(p.x, p.y, p.z);
          }
        }
        // Remove meshes no longer in engine.products
        for (const [id, mesh] of productMeshes.entries()) {
          if (!activeIds.has(id)) {
            scene.remove(mesh);
            productMeshes.delete(id);
          }
        }

        if (now - lastHmiDraw > 250) {
          drawHmiScreen(engine);
          lastHmiDraw = now;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };

    animId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      Object.values(productAssets).forEach((a) => {
        a.baseGeo.dispose();
        a.baseMat.dispose();
        a.topGeo.dispose();
        a.topMat.dispose();
      });
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (m.map) m.map.dispose();
            m.dispose();
          });
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [engineRef]);

  const ws1 = wsSnapshot?.WS1;
  const ws2 = wsSnapshot?.WS2;

  return (
    <div className="factory-viewport-wrapper">
      <div ref={containerRef} className="factory-canvas-container" />
      {webglError && (
        <div className="webgl-fallback-overlay">
          <strong>3D WebGL Viewport Unavailable</strong>
          <p>{webglError}</p>
        </div>
      )}

      {/* Top Overlay: Equipment & Mode Status */}
      <div className="viewport-hud-top">
        <div className="hud-chip">
          <span
            className={`status-dot ${
              simState === 'ESTOP'
                ? 'dot-red blink'
                : simState === 'RUNNING'
                ? 'dot-green'
                : 'dot-yellow'
            }`}
          />
          <span>STATE: {simState}</span>
        </div>
        <div className="hud-chip mode-chip">
          MODE: <strong>{schedulingMode}</strong>
        </div>

        <div className="hud-actions">
          {Object.entries(CAMERA_PRESETS).map(([key, p]) => (
            <button
              key={key}
              type="button"
              className="hud-btn"
              onClick={() => setCameraPreset(key)}
              title={`Switch to ${p.label}`}
            >
              <Camera size={13} />
              <span>{p.label}</span>
            </button>
          ))}
          <button
            type="button"
            className="hud-btn"
            onClick={() => setShowLabels((v) => !v)}
            title="Toggle 3D Equipment Labels"
          >
            {showLabels ? <Eye size={13} /> : <EyeOff size={13} />}
            <span>Labels</span>
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={onToggleFullscreen}
            title="Toggle Fullscreen Factory View"
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
        </div>
      </div>

      {/* Bottom Overlay: CNC Live Progress Bars & Countdown Timers */}
      <div className="viewport-hud-bottom">
        {[ws1, ws2].filter(Boolean).map((ws) => {
          const pct =
            ws.processingTotal > 0
              ? Math.min(100, (ws.processingElapsed / ws.processingTotal) * 100)
              : 0;
          const remaining = Math.max(0, ws.processingTotal - ws.processingElapsed);
          const badgeClass = ws.failed
            ? 'ws-badge-red'
            : ws.status === 'PROCESSING'
            ? 'ws-badge-cyan'
            : ws.status === 'RESERVED'
            ? 'ws-badge-yellow'
            : 'ws-badge-green';

          return (
            <div key={ws.id} className="ws-overlay-card">
              <div className="ws-overlay-head">
                <span className="ws-title">{ws.name}</span>
                <span className={`ws-badge ${badgeClass}`}>{ws.status}</span>
              </div>
              <div className="ws-progress-track">
                <div
                  className={`ws-progress-fill ${ws.failed ? 'fill-red' : ''}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="ws-overlay-meta">
                <span>
                  Job: <strong>{ws.processingProductId || ws.reservedForId || '—'}</strong>
                </span>
                <span>
                  {ws.status === 'PROCESSING' || ws.failed
                    ? `${remaining.toFixed(1)}s left (${ws.processingElapsed.toFixed(1)}/${ws.processingTotal}s)`
                    : `Completed: ${ws.completedCount}`}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="viewport-hint">
        <RotateCcw size={12} /> Left-drag: Rotate · Right-drag: Pan · Scroll: Zoom
      </div>
    </div>
  );
}
