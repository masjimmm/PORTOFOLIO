import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Flame,
  Layers,
  Maximize2,
  Minimize2,
  RotateCcw,
} from 'lucide-react';
import {
  ASSEMBLY_META,
  type AssemblyCategory,
  type VisualFinishKind,
} from '../data/embodiedCarbonData';

export interface AssemblyCarbonStats {
  kgCo2: number;
  sharePct: number;
  dominantFinish: VisualFinishKind;
  dominantName: string;
}

interface EmbodiedCarbonScene3DProps {
  storeys: number;
  assemblyStats: Record<AssemblyCategory, AssemblyCarbonStats>;
  totalTonsCo2: number;
  intensityKgM2: number;
  selectedAssembly: AssemblyCategory | null;
  onSelectAssembly: (assembly: AssemblyCategory | null) => void;
  co2UnitLabel: string;
}

type CameraPresetKey = 'iso' | 'facade' | 'top' | 'section';
type ViewMode = 'material' | 'heatmap';

// Pre-allocated scratch math helpers (zero GC inside render loop)
const _targetCamPos = new THREE.Vector3();
const _targetCtrlPos = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _dummyMatrix = new THREE.Matrix4();
const _dummyPos = new THREE.Vector3();
const _dummyQuat = new THREE.Quaternion();
const _dummyScale = new THREE.Vector3();
const _tmpColor = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createConcreteTextures(maxAniso: number) {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext('2d')!;
  cctx.fillStyle = '#d6d2c9';
  cctx.fillRect(0, 0, size, size);

  // Subtle architectural board-form horizontal seams + mineral grain
  for (let y = 0; y < size; y += 32) {
    cctx.fillStyle = 'rgba(70, 68, 62, 0.14)';
    cctx.fillRect(0, y, size, 1.5);
    cctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    cctx.fillRect(0, y + 2, size, 1);
  }
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 195 + Math.floor((Math.random() - 0.5) * 34);
    cctx.fillStyle = `rgba(${v},${v - 2},${v - 6},0.22)`;
    cctx.fillRect(x, y, 2, 2);
  }

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 32) {
    bctx.fillStyle = '#525252';
    bctx.fillRect(0, y, size, 2);
  }
  for (let i = 0; i < 1800; i++) {
    const g = 110 + Math.floor(Math.random() * 40);
    bctx.fillStyle = `rgb(${g},${g},${g})`;
    bctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

function createTimberTextures(maxAniso: number) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#c49563';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin(y * 0.14) * 10 + (Math.random() - 0.5) * 8;
    const r = Math.min(230, Math.max(120, Math.round(188 + wave)));
    const g = Math.min(180, Math.max(85, Math.round(138 + wave * 0.8)));
    const b = Math.min(130, Math.max(55, Math.round(88 + wave * 0.6)));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y, size, 2);
  }
  // CLT lamination joints
  for (let y = 0; y < size; y += 42) {
    ctx.fillStyle = 'rgba(72, 44, 18, 0.25)';
    ctx.fillRect(0, y, size, 1.5);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAniso;
  return map;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.12,
    size / 2,
    size / 2,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(18, 26, 22, 0.42)');
  grad.addColorStop(0.55, 'rgba(18, 26, 22, 0.18)');
  grad.addColorStop(1, 'rgba(18, 26, 22, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSiteGridTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ebe8e0';
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural drafting grid
  ctx.strokeStyle = 'rgba(84, 96, 90, 0.14)';
  ctx.lineWidth = 1;
  const step = size / 16;
  for (let i = 0; i <= 16; i++) {
    const p = Math.round(i * step) + 0.5;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Major axis hairlines
  ctx.strokeStyle = 'rgba(31, 92, 70, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(size / 2 + 0.5, 0);
  ctx.lineTo(size / 2 + 0.5, size);
  ctx.moveTo(0, size / 2 + 0.5);
  ctx.lineTo(size, size / 2 + 0.5);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAniso;
  return tex;
}

function createRoundedSlabGeometry(
  width: number,
  depth: number,
  height: number,
  radius: number,
  bevelSize = 0.04
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hd = depth / 2;
  const r = Math.min(radius, hw * 0.4, hd * 0.4);

  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.05, height - bevelSize * 2),
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
  });
  // Rotate so extrusion thickness aligns along +Y and bottom sits at y = 0
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  geo.computeVertexNormals();
  return geo;
}

function getHeatmapColor(sharePct: number): THREE.Color {
  // Smooth architectural carbon heatmap: Emerald (<=12%) -> Amber (~25%) -> Terracotta Hotspot (>=40%)
  const cLow = new THREE.Color('#1F5C46');
  const cMid = new THREE.Color('#C98A2C');
  const cHigh = new THREE.Color('#A83823');
  if (sharePct <= 22) {
    const t = THREE.MathUtils.clamp((sharePct - 5) / 17, 0, 1);
    return cLow.clone().lerp(cMid, t);
  }
  const t = THREE.MathUtils.clamp((sharePct - 22) / 24, 0, 1);
  return cMid.clone().lerp(cHigh, t);
}

function resolvePbrFinish(
  finish: VisualFinishKind
): { color: number; roughness: number; metalness: number; useTimber?: boolean; useConcrete?: boolean } {
  switch (finish) {
    case 'concrete-opc':
      return { color: 0xbeb9af, roughness: 0.88, metalness: 0.04, useConcrete: true };
    case 'concrete-ggbs':
      return { color: 0xd5d2c8, roughness: 0.82, metalness: 0.05, useConcrete: true };
    case 'steel-bof':
      return { color: 0x4b555f, roughness: 0.34, metalness: 0.86 };
    case 'steel-eaf':
      return { color: 0x5c727d, roughness: 0.28, metalness: 0.88 };
    case 'timber-clt':
      return { color: 0xc99a68, roughness: 0.68, metalness: 0.02, useTimber: true };
    case 'brick-red':
      return { color: 0xa65842, roughness: 0.9, metalness: 0.02, useConcrete: true };
    case 'aac-block':
      return { color: 0xe3dfd6, roughness: 0.86, metalness: 0.02, useConcrete: true };
    case 'curtain-alu':
      return { color: 0x5b6770, roughness: 0.26, metalness: 0.84 };
    case 'curtain-lowe':
      return { color: 0x3b6c63, roughness: 0.22, metalness: 0.78 };
    case 'facade-timber':
      return { color: 0xb6824e, roughness: 0.62, metalness: 0.05, useTimber: true };
    case 'roof-concrete':
      return { color: 0xc6c1b7, roughness: 0.88, metalness: 0.04, useConcrete: true };
    case 'roof-metal':
      return { color: 0x6f7c85, roughness: 0.3, metalness: 0.82 };
    case 'roof-green':
      return { color: 0x3e6b48, roughness: 0.92, metalness: 0.0 };
    case 'roof-tile':
      return { color: 0x9b5139, roughness: 0.78, metalness: 0.04 };
    case 'interior-wood':
      return { color: 0xc89a67, roughness: 0.52, metalness: 0.03, useTimber: true };
    case 'interior-ceramic':
      return { color: 0xd9d6ce, roughness: 0.38, metalness: 0.06 };
    case 'interior-bio':
      return { color: 0xa99e77, roughness: 0.88, metalness: 0.0 };
    case 'interior-foam':
      return { color: 0xc97f5b, roughness: 0.75, metalness: 0.02 };
    case 'interior-mineral':
      return { color: 0xcbb97a, roughness: 0.92, metalness: 0.0 };
    default:
      return { color: 0xdfdCD4, roughness: 0.84, metalness: 0.02 };
  }
}

export const EmbodiedCarbonScene3D: React.FC<EmbodiedCarbonScene3DProps> = ({
  storeys,
  assemblyStats,
  totalTonsCo2,
  intensityKgM2,
  selectedAssembly,
  onSelectAssembly,
  co2UnitLabel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const [explodePct, setExplodePct] = useState(20);
  const [viewMode, setViewMode] = useState<ViewMode>('material');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetKey>('iso');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [expandedFullscreen, setExpandedFullscreen] = useState(false);
  const [hoveredAssembly, setHoveredAssembly] = useState<AssemblyCategory | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  // Mutable refs so Three.js scene reads latest React state without tearing down WebGL
  const stateRef = useRef({
    explodeTarget: 0.2,
    viewMode: 'material' as ViewMode,
    storeys: Math.max(2, Math.min(10, Math.round(storeys))),
    assemblyStats,
    selectedAssembly,
  });

  const sceneApiRef = useRef<{
    requestRender: () => void;
    rebuildBuilding: () => void;
    updateMaterials: () => void;
    applyCameraPreset: (preset: CameraPresetKey) => void;
    handleResize: () => void;
  } | null>(null);

  const onSelectRef = useRef(onSelectAssembly);
  onSelectRef.current = onSelectAssembly;

  // Keep refs synced and trigger smooth updates
  useEffect(() => {
    stateRef.current.explodeTarget = explodePct / 100;
    sceneApiRef.current?.requestRender();
  }, [explodePct]);

  useEffect(() => {
    stateRef.current.viewMode = viewMode;
    sceneApiRef.current?.updateMaterials();
    sceneApiRef.current?.requestRender();
  }, [viewMode]);

  useEffect(() => {
    stateRef.current.assemblyStats = assemblyStats;
    stateRef.current.selectedAssembly = selectedAssembly;
    sceneApiRef.current?.updateMaterials();
    sceneApiRef.current?.requestRender();
  }, [assemblyStats, selectedAssembly]);

  const clampedStoreys = Math.max(2, Math.min(10, Math.round(storeys)));
  useEffect(() => {
    if (stateRef.current.storeys !== clampedStoreys) {
      stateRef.current.storeys = clampedStoreys;
      sceneApiRef.current?.rebuildBuilding();
      sceneApiRef.current?.updateMaterials();
      sceneApiRef.current?.requestRender();
    }
  }, [clampedStoreys]);

  // Trigger resize when toggling fullscreen overlay
  useEffect(() => {
    const t = window.setTimeout(() => {
      sceneApiRef.current?.handleResize();
    }, 60);
    return () => window.clearTimeout(t);
  }, [expandedFullscreen]);

  // Keyboard shortcut H to collapse/expand bottom control dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        setDockCollapsed((v) => !v);
      }
      if (e.key === 'Escape' && expandedFullscreen) {
        setExpandedFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expandedFullscreen]);

  // Initialize Three.js WebGL scene ONCE on mount
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const isMobileGpu =
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent));
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && !isMobileGpu,
        powerPreference: isMobileGpu ? 'default' : 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = Math.max(300, mount.clientWidth);
    const height = Math.max(260, mount.clientHeight);

    renderer.setSize(width, height);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isMobileGpu ? 1.5 : 2)
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    // Scene + Studio Atmosphere & Horizon-Matched Fog
    const bgHex = 0xe9e6de;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.022);

    // Mandatory Studio PBR Reflection Environment (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Camera + OrbitControls
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.2, 140);
    camera.position.set(13.5, 9.8, 14.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 3.0, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.minDistance = 7;
    controls.maxDistance = 32;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minPolarAngle = 0.14;
    controls.enablePan = false;

    // Three-Point Studio Lighting Rig (Warm Key + Cool Hemisphere Fill + Rim Light)
    const hemiLight = new THREE.HemisphereLight(0xdce9f5, 0x9b9282, 0.85);
    hemiLight.position.set(0, 30, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.05);
    keyLight.position.set(14, 22, 13);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 48;
    const sd = 12;
    keyLight.shadow.camera.left = -sd;
    keyLight.shadow.camera.right = sd;
    keyLight.shadow.camera.top = sd;
    keyLight.shadow.camera.bottom = -sd;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xcbe2f0, 0.72);
    rimLight.position.set(-14, 10, -12);
    scene.add(rimLight);

    // Procedural Textures (Zero external files / zero 404s)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const concreteTex = createConcreteTextures(maxAniso);
    const timberTex = createTimberTextures(maxAniso);
    const contactShadowTex = createContactShadowTexture();
    const siteGridTex = createSiteGridTexture(maxAniso);

    // Grounded Architectural Site Context Plane + Beveled Travertine Plinth
    const groundGeo = new THREE.PlaneGeometry(90, 90);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xe6e3da,
      roughness: 0.94,
      metalness: 0.0,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = -0.36;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    const siteGridGeo = new THREE.PlaneGeometry(24, 24);
    const siteGridMat = new THREE.MeshStandardMaterial({
      map: siteGridTex,
      roughness: 0.9,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const siteGridMesh = new THREE.Mesh(siteGridGeo, siteGridMat);
    siteGridMesh.rotation.x = -Math.PI / 2;
    siteGridMesh.position.y = -0.34;
    siteGridMesh.receiveShadow = true;
    scene.add(siteGridMesh);

    // Beveled Travertine Base Plinth (bottom-center grounded)
    const plinthGeo = createRoundedSlabGeometry(9.6, 7.6, 0.36, 0.28, 0.05);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0xddd9cf,
      roughness: 0.85,
      metalness: 0.03,
      bumpMap: concreteTex.bumpMap,
      bumpScale: 0.012,
    });
    const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
    plinthMesh.position.y = -0.36;
    plinthMesh.receiveShadow = true;
    plinthMesh.castShadow = true;
    scene.add(plinthMesh);

    // Soft radial contact shadow directly beneath building footprint
    const contactShadowGeo = new THREE.PlaneGeometry(10.8, 8.8);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    const contactShadowMesh = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    contactShadowMesh.rotation.x = -Math.PI / 2;
    contactShadowMesh.position.y = 0.015;
    scene.add(contactShadowMesh);

    // Shared PBR Materials per Assembly (mutated cleanly on state updates)
    const mats = {
      foundation: new THREE.MeshStandardMaterial({
        color: 0x9b968c,
        roughness: 0.9,
        metalness: 0.05,
        map: concreteTex.map,
        bumpMap: concreteTex.bumpMap,
        bumpScale: 0.025,
      }),
      foundationPiles: new THREE.MeshStandardMaterial({
        color: 0x6f6c66,
        roughness: 0.62,
        metalness: 0.25,
      }),
      structure: new THREE.MeshStandardMaterial({
        color: 0xc8c3b8,
        roughness: 0.82,
        metalness: 0.06,
        map: concreteTex.map,
        bumpMap: concreteTex.bumpMap,
        bumpScale: 0.018,
      }),
      structureCore: new THREE.MeshStandardMaterial({
        color: 0x9e9b93,
        roughness: 0.88,
        metalness: 0.04,
      }),
      facadeMullion: new THREE.MeshStandardMaterial({
        color: 0x4b565e,
        roughness: 0.26,
        metalness: 0.82,
      }),
      facadeGlass: new THREE.MeshPhysicalMaterial({
        color: 0x9ec5c2,
        roughness: 0.08,
        metalness: 0.05,
        transmission: isSoftwareGl ? 0 : 0.72,
        transparent: true,
        opacity: isSoftwareGl ? 0.42 : 0.85,
        ior: 1.52,
        thickness: 0.4,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        depthWrite: false,
      }),
      facadeLouver: new THREE.MeshStandardMaterial({
        color: 0x3f6b5c,
        roughness: 0.35,
        metalness: 0.55,
      }),
      roofDeck: new THREE.MeshStandardMaterial({
        color: 0xbcb7ac,
        roughness: 0.85,
        metalness: 0.05,
        map: concreteTex.map,
      }),
      roofCrown: new THREE.MeshStandardMaterial({
        color: 0x3b4844,
        roughness: 0.34,
        metalness: 0.72,
      }),
      roofFoliage: new THREE.MeshStandardMaterial({
        color: 0xffffff, // tinted per-instance via InstancedMesh.setColorAt
        roughness: 0.9,
        metalness: 0.0,
      }),
      interiorFloor: new THREE.MeshStandardMaterial({
        color: 0xd8cdb8,
        roughness: 0.56,
        metalness: 0.04,
      }),
      interiorWall: new THREE.MeshStandardMaterial({
        color: 0xece8df,
        roughness: 0.88,
        metalness: 0.0,
      }),
    };

    // Hierarchical Composite Architectural Building Groups
    const buildingRoot = new THREE.Group();
    scene.add(buildingRoot);

    const foundationGroup = new THREE.Group();
    const structureGroup = new THREE.Group();
    const interiorGroup = new THREE.Group();
    const facadeGroup = new THREE.Group();
    const roofGroup = new THREE.Group();
    buildingRoot.add(foundationGroup, structureGroup, interiorGroup, facadeGroup, roofGroup);

    let roofGreeneryInstanced: THREE.InstancedMesh | null = null;
    let buildingGeometries: THREE.BufferGeometry[] = [];
    let interactiveMeshes: THREE.Object3D[] = [];
    let currentTopY = 6;

    const tagAssembly = (obj: THREE.Object3D, assembly: AssemblyCategory) => {
      obj.userData.assembly = assembly;
      obj.traverse((child) => {
        child.userData.assembly = assembly;
      });
      interactiveMeshes.push(obj);
    };

    const clearGroup = (grp: THREE.Group) => {
      while (grp.children.length > 0) {
        grp.remove(grp.children[0]);
      }
    };

    const rebuildBuilding = () => {
      buildingGeometries.forEach((g) => g.dispose());
      buildingGeometries = [];
      interactiveMeshes = [];
      roofGreeneryInstanced = null;

      clearGroup(foundationGroup);
      clearGroup(structureGroup);
      clearGroup(interiorGroup);
      clearGroup(facadeGroup);
      clearGroup(roofGroup);

      const nFloors = stateRef.current.storeys;
      const bw = 6.8; // building width
      const bd = 4.8; // building depth
      const floorH = 0.92;
      const slabH = 0.14;
      const totalH = nFloors * floorH;
      currentTopY = totalH;

      // -----------------------------------------------------------------------
      // 1. FOUNDATION & SUBSTRUCTURE (Stepped Mat Slab + Grade Beams + 9 Piles)
      // -----------------------------------------------------------------------
      const matGeo = createRoundedSlabGeometry(bw + 0.5, bd + 0.5, 0.34, 0.14, 0.03);
      buildingGeometries.push(matGeo);
      const matMesh = new THREE.Mesh(matGeo, mats.foundation);
      matMesh.position.y = 0.0;
      matMesh.castShadow = true;
      matMesh.receiveShadow = true;
      foundationGroup.add(matMesh);

      const capGeo = createRoundedSlabGeometry(bw + 0.15, bd + 0.15, 0.16, 0.1, 0.02);
      buildingGeometries.push(capGeo);
      const capMesh = new THREE.Mesh(capGeo, mats.foundation);
      capMesh.position.y = 0.34;
      capMesh.castShadow = true;
      capMesh.receiveShadow = true;
      foundationGroup.add(capMesh);

      const pileGeo = new THREE.CylinderGeometry(0.18, 0.15, 0.95, 14);
      buildingGeometries.push(pileGeo);
      const pileCols = [-2.4, 0, 2.4];
      const pileRows = [-1.6, 0, 1.6];
      const pileInst = new THREE.InstancedMesh(pileGeo, mats.foundationPiles, 9);
      let pi = 0;
      pileCols.forEach((px) => {
        pileRows.forEach((pz) => {
          _dummyPos.set(px, -0.45, pz);
          _dummyQuat.identity();
          _dummyScale.set(1, 1, 1);
          _dummyMatrix.compose(_dummyPos, _dummyQuat, _dummyScale);
          pileInst.setMatrixAt(pi++, _dummyMatrix);
        });
      });
      pileInst.instanceMatrix.needsUpdate = true;
      pileInst.computeBoundingSphere();
      foundationGroup.add(pileInst);
      tagAssembly(foundationGroup, 'foundation');

      // -----------------------------------------------------------------------
      // 2. PRIMARY STRUCTURE (Floor Slabs + Central Shear Core + Perimeter Columns)
      // -----------------------------------------------------------------------
      const baseElevation = 0.5;
      const slabGeo = createRoundedSlabGeometry(bw, bd, slabH, 0.1, 0.02);
      buildingGeometries.push(slabGeo);

      for (let f = 0; f < nFloors; f++) {
        const slab = new THREE.Mesh(slabGeo, mats.structure);
        slab.position.y = baseElevation + f * floorH;
        slab.castShadow = true;
        slab.receiveShadow = true;
        structureGroup.add(slab);
      }

      // Recessed architectural central service core
      const coreGeo = createRoundedSlabGeometry(1.75, 1.55, totalH + 0.25, 0.08, 0.02);
      buildingGeometries.push(coreGeo);
      const coreMesh = new THREE.Mesh(coreGeo, mats.structureCore);
      coreMesh.position.y = baseElevation;
      coreMesh.castShadow = true;
      coreMesh.receiveShadow = true;
      structureGroup.add(coreMesh);

      // Perimeter structural columns (InstancedMesh for crisp GPU batching)
      const colPositions: [number, number][] = [];
      const xSteps = [-bw / 2 + 0.26, -bw / 6, bw / 6, bw / 2 - 0.26];
      const zSteps = [-bd / 2 + 0.26, 0, bd / 2 - 0.26];
      xSteps.forEach((x, xi) => {
        zSteps.forEach((z, zi) => {
          const isPerimeter = xi === 0 || xi === xSteps.length - 1 || zi === 0 || zi === zSteps.length - 1;
          if (isPerimeter) colPositions.push([x, z]);
        });
      });
      const colGeo = new THREE.BoxGeometry(0.24, totalH, 0.24);
      buildingGeometries.push(colGeo);
      const colInst = new THREE.InstancedMesh(colGeo, mats.structure, colPositions.length);
      colInst.castShadow = true;
      colInst.receiveShadow = true;
      colPositions.forEach(([cx, cz], idx) => {
        _dummyPos.set(cx, baseElevation + totalH / 2, cz);
        _dummyQuat.identity();
        _dummyScale.set(1, 1, 1);
        _dummyMatrix.compose(_dummyPos, _dummyQuat, _dummyScale);
        colInst.setMatrixAt(idx, _dummyMatrix);
      });
      colInst.instanceMatrix.needsUpdate = true;
      colInst.computeBoundingSphere();
      structureGroup.add(colInst);
      tagAssembly(structureGroup, 'structure');

      // -----------------------------------------------------------------------
      // 3. INTERIOR FIT-OUT & INSULATION (Floor Finish Plates + Partition Walls)
      // -----------------------------------------------------------------------
      const floorPlateGeo = new THREE.BoxGeometry(bw - 0.65, 0.05, bd - 0.65);
      const partWallGeoA = new THREE.BoxGeometry(1.85, floorH - slabH - 0.08, 0.09);
      const partWallGeoB = new THREE.BoxGeometry(0.09, floorH - slabH - 0.08, 1.55);
      buildingGeometries.push(floorPlateGeo, partWallGeoA, partWallGeoB);

      for (let f = 0; f < nFloors; f++) {
        const fy = baseElevation + f * floorH + slabH + 0.03;
        const finishPlate = new THREE.Mesh(floorPlateGeo, mats.interiorFloor);
        finishPlate.position.y = fy;
        finishPlate.receiveShadow = true;
        interiorGroup.add(finishPlate);

        const wallA = new THREE.Mesh(partWallGeoA, mats.interiorWall);
        wallA.position.set(-1.6, fy + (floorH - slabH) / 2, 0.65);
        interiorGroup.add(wallA);

        const wallB = new THREE.Mesh(partWallGeoB, mats.interiorWall);
        wallB.position.set(1.55, fy + (floorH - slabH) / 2, -0.45);
        interiorGroup.add(wallB);
      }
      tagAssembly(interiorGroup, 'interior');

      // -----------------------------------------------------------------------
      // 4. FACADE ENVELOPE (Curtain Glass + Instanced Mullions + Brise-Soleil Fins)
      // -----------------------------------------------------------------------
      const glassFrontGeo = new THREE.BoxGeometry(bw + 0.04, totalH - 0.12, 0.05);
      const glassSideGeo = new THREE.BoxGeometry(0.05, totalH - 0.12, bd + 0.04);
      buildingGeometries.push(glassFrontGeo, glassSideGeo);

      const glassCenterY = baseElevation + totalH / 2;
      const gFront = new THREE.Mesh(glassFrontGeo, mats.facadeGlass);
      gFront.position.set(0, glassCenterY, bd / 2 + 0.02);
      gFront.renderOrder = 3;
      const gBack = new THREE.Mesh(glassFrontGeo, mats.facadeGlass);
      gBack.position.set(0, glassCenterY, -bd / 2 - 0.02);
      gBack.renderOrder = 3;
      const gRight = new THREE.Mesh(glassSideGeo, mats.facadeGlass);
      gRight.position.set(bw / 2 + 0.02, glassCenterY, 0);
      gRight.renderOrder = 3;
      const gLeft = new THREE.Mesh(glassSideGeo, mats.facadeGlass);
      gLeft.position.set(-bw / 2 - 0.02, glassCenterY, 0);
      gLeft.renderOrder = 3;
      facadeGroup.add(gFront, gBack, gRight, gLeft);

      // Vertical mullions along all 4 elevations (> 20 repeated -> InstancedMesh)
      const mullionCoords: [number, number][] = [];
      const frontCount = 9;
      for (let i = 0; i <= frontCount; i++) {
        const x = -bw / 2 + (i / frontCount) * bw;
        mullionCoords.push([x, bd / 2 + 0.055]);
        mullionCoords.push([x, -bd / 2 - 0.055]);
      }
      const sideCount = 6;
      for (let j = 1; j < sideCount; j++) {
        const z = -bd / 2 + (j / sideCount) * bd;
        mullionCoords.push([bw / 2 + 0.055, z]);
        mullionCoords.push([-bw / 2 - 0.055, z]);
      }
      const mullionGeo = new THREE.BoxGeometry(0.075, totalH, 0.09);
      buildingGeometries.push(mullionGeo);
      const mullionInst = new THREE.InstancedMesh(
        mullionGeo,
        mats.facadeMullion,
        mullionCoords.length
      );
      mullionInst.castShadow = true;
      mullionCoords.forEach(([mx, mz], idx) => {
        _dummyPos.set(mx, glassCenterY, mz);
        _dummyQuat.identity();
        _dummyScale.set(1, 1, 1);
        _dummyMatrix.compose(_dummyPos, _dummyQuat, _dummyScale);
        mullionInst.setMatrixAt(idx, _dummyMatrix);
      });
      mullionInst.instanceMatrix.needsUpdate = true;
      mullionInst.computeBoundingSphere();
      facadeGroup.add(mullionInst);

      // Horizontal Tropical Sun-Shading Brise-Soleil Fins (per floor)
      const finFrontGeo = new THREE.BoxGeometry(bw + 0.36, 0.06, 0.34);
      const finSideGeo = new THREE.BoxGeometry(0.34, 0.06, bd + 0.36);
      buildingGeometries.push(finFrontGeo, finSideGeo);

      for (let f = 1; f <= nFloors; f++) {
        const fy = baseElevation + f * floorH - 0.08;
        const f1 = new THREE.Mesh(finFrontGeo, mats.facadeLouver);
        f1.position.set(0, fy, bd / 2 + 0.14);
        f1.castShadow = true;
        const f2 = new THREE.Mesh(finFrontGeo, mats.facadeLouver);
        f2.position.set(0, fy, -bd / 2 - 0.14);
        f2.castShadow = true;
        const f3 = new THREE.Mesh(finSideGeo, mats.facadeLouver);
        f3.position.set(bw / 2 + 0.14, fy, 0);
        f3.castShadow = true;
        const f4 = new THREE.Mesh(finSideGeo, mats.facadeLouver);
        f4.position.set(-bw / 2 - 0.14, fy, 0);
        f4.castShadow = true;
        facadeGroup.add(f1, f2, f3, f4);
      }
      tagAssembly(facadeGroup, 'facade');

      // -----------------------------------------------------------------------
      // 5. ROOF ASSEMBLY (Beveled Parapet + Deck + Skylight Crown + Green Roof Shrubs)
      // -----------------------------------------------------------------------
      const roofBaseY = baseElevation + totalH;
      const roofDeckGeo = createRoundedSlabGeometry(bw + 0.24, bd + 0.24, 0.22, 0.12, 0.03);
      buildingGeometries.push(roofDeckGeo);
      const roofDeck = new THREE.Mesh(roofDeckGeo, mats.roofDeck);
      roofDeck.position.y = roofBaseY;
      roofDeck.castShadow = true;
      roofDeck.receiveShadow = true;
      roofGroup.add(roofDeck);

      // Perimeter architectural parapet walls
      const pLongGeo = new THREE.BoxGeometry(bw + 0.2, 0.32, 0.18);
      const pShortGeo = new THREE.BoxGeometry(0.18, 0.32, bd + 0.02);
      buildingGeometries.push(pLongGeo, pShortGeo);
      const py = roofBaseY + 0.34;
      const pN = new THREE.Mesh(pLongGeo, mats.roofCrown);
      pN.position.set(0, py, -bd / 2 - 0.02);
      const pS = new THREE.Mesh(pLongGeo, mats.roofCrown);
      pS.position.set(0, py, bd / 2 + 0.02);
      const pE = new THREE.Mesh(pShortGeo, mats.roofCrown);
      pE.position.set(bw / 2 + 0.02, py, 0);
      const pW = new THREE.Mesh(pShortGeo, mats.roofCrown);
      pW.position.set(-bw / 2 - 0.02, py, 0);
      [pN, pS, pE, pW].forEach((m) => {
        m.castShadow = true;
        roofGroup.add(m);
      });

      // Architectural rooftop skylight & mechanical louver pavilion
      const crownBaseGeo = createRoundedSlabGeometry(2.3, 1.8, 0.42, 0.08, 0.02);
      const skylightGlassGeo = new THREE.BoxGeometry(1.9, 0.08, 1.4);
      buildingGeometries.push(crownBaseGeo, skylightGlassGeo);
      const crownMesh = new THREE.Mesh(crownBaseGeo, mats.roofCrown);
      crownMesh.position.set(0, roofBaseY + 0.22, 0);
      crownMesh.castShadow = true;
      const skyGlass = new THREE.Mesh(skylightGlassGeo, mats.facadeGlass);
      skyGlass.position.set(0, roofBaseY + 0.65, 0);
      roofGroup.add(crownMesh, skyGlass);

      // Instanced vegetation tufts for Green Roof finish (24 varied instances)
      const shrubGeo = new THREE.DodecahedronGeometry(0.22, 1);
      buildingGeometries.push(shrubGeo);
      const shrubPositions: [number, number][] = [];
      for (let ix = -2.4; ix <= 2.41; ix += 0.8) {
        for (let iz = -1.65; iz <= 1.66; iz += 0.82) {
          if (Math.abs(ix) < 1.35 && Math.abs(iz) < 1.1) continue; // keep skylight clear
          shrubPositions.push([ix, iz]);
        }
      }
      const greenery = new THREE.InstancedMesh(
        shrubGeo,
        mats.roofFoliage,
        shrubPositions.length
      );
      greenery.castShadow = true;
      shrubPositions.forEach(([sx, sz], idx) => {
        const sScale = 0.85 + ((idx * 17) % 30) / 100; // ±15% natural scale variation
        _dummyPos.set(sx + ((idx % 3) - 1) * 0.08, roofBaseY + 0.33, sz + (((idx + 1) % 3) - 1) * 0.07);
        _dummyQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, idx * 0.7);
        _dummyScale.set(sScale * 1.15, sScale * 0.68, sScale);
        _dummyMatrix.compose(_dummyPos, _dummyQuat, _dummyScale);
        greenery.setMatrixAt(idx, _dummyMatrix);
        _tmpColor.setHSL(0.35 + ((idx % 5) - 2) * 0.015, 0.36, 0.32 + ((idx % 4) * 0.04));
        greenery.setColorAt(idx, _tmpColor);
      });
      greenery.instanceMatrix.needsUpdate = true;
      if (greenery.instanceColor) greenery.instanceColor.needsUpdate = true;
      greenery.computeBoundingSphere();
      roofGreeneryInstanced = greenery;
      roofGroup.add(greenery);

      tagAssembly(roofGroup, 'roof');
    };

    const applyFinishToMat = (
      mat: THREE.MeshStandardMaterial,
      assembly: AssemblyCategory,
      overrideColor?: THREE.Color
    ) => {
      const stats = stateRef.current.assemblyStats[assembly];
      const isSelected = stateRef.current.selectedAssembly === assembly;
      const mode = stateRef.current.viewMode;

      if (mode === 'heatmap') {
        const heatColor = overrideColor || getHeatmapColor(stats.sharePct);
        mat.color.copy(heatColor);
        mat.map = null;
        mat.roughness = 0.58;
        mat.metalness = 0.08;
      } else {
        const pbr = resolvePbrFinish(stats.dominantFinish);
        mat.color.setHex(pbr.color);
        mat.roughness = pbr.roughness;
        mat.metalness = pbr.metalness;
        mat.map = pbr.useTimber ? timberTex : pbr.useConcrete ? concreteTex.map : null;
      }

      mat.emissive.setHex(isSelected ? 0x1f5c46 : 0x000000);
      mat.emissiveIntensity = isSelected ? 0.28 : 0.0;
      mat.needsUpdate = true;
    };

    const updateMaterials = () => {
      const mode = stateRef.current.viewMode;
      const stats = stateRef.current.assemblyStats;

      applyFinishToMat(mats.foundation, 'foundation');
      applyFinishToMat(mats.structure, 'structure');
      applyFinishToMat(mats.facadeMullion, 'facade');
      applyFinishToMat(mats.roofDeck, 'roof');
      applyFinishToMat(mats.interiorFloor, 'interior');

      // Secondary accents with >= 0.25 roughness/metalness contrast
      if (mode === 'heatmap') {
        mats.structureCore.color.copy(getHeatmapColor(stats.structure.sharePct)).multiplyScalar(0.82);
        mats.facadeLouver.color.copy(getHeatmapColor(stats.facade.sharePct));
        mats.facadeGlass.color.copy(getHeatmapColor(stats.facade.sharePct));
        mats.roofCrown.color.copy(getHeatmapColor(stats.roof.sharePct)).multiplyScalar(0.8);
        mats.interiorWall.color.copy(getHeatmapColor(stats.interior.sharePct));
      } else {
        mats.structureCore.color.setHex(
          stats.structure.dominantFinish === 'timber-clt' ? 0xb58656 : 0x9b9890
        );
        mats.facadeLouver.color.setHex(
          stats.facade.dominantFinish === 'facade-timber'
            ? 0xa47142
            : stats.facade.dominantFinish === 'curtain-lowe'
            ? 0x265b4c
            : 0x4c5860
        );
        mats.facadeGlass.color.setHex(
          stats.facade.dominantFinish === 'curtain-lowe' ? 0x7cb8ad : 0x9ec5c8
        );
        mats.roofCrown.color.setHex(0x3a4743);
        mats.interiorWall.color.setHex(0xede9e1);
      }

      if (roofGreeneryInstanced) {
        roofGreeneryInstanced.visible =
          mode === 'material' && stats.roof.dominantFinish === 'roof-green';
      }
    };

    rebuildBuilding();
    updateMaterials();

    // Smooth Damped Transition State (Exploded View + Camera Presets)
    let explodeCurrent = stateRef.current.explodeTarget;
    let camTransitionActive = false;

    const applyCameraPreset = (preset: CameraPresetKey) => {
      const midY = Math.max(2.4, currentTopY * 0.5 + 0.5);
      const distScale = Math.max(1, currentTopY / 5.5);
      if (preset === 'iso') {
        _targetCamPos.set(12.8 * distScale, 8.6 * distScale, 13.6 * distScale);
        _targetCtrlPos.set(0, midY, 0);
      } else if (preset === 'facade') {
        _targetCamPos.set(0.2, midY + 0.6, 15.8 * distScale);
        _targetCtrlPos.set(0, midY, 0);
      } else if (preset === 'top') {
        _targetCamPos.set(0.1, 18.5 * distScale, 5.2 * distScale);
        _targetCtrlPos.set(0, midY * 0.6, 0);
      } else {
        _targetCamPos.set(14.5 * distScale, midY + 1.2, 1.5);
        _targetCtrlPos.set(0, midY, 0);
      }
      camTransitionActive = true;
      requestRender();
    };

    // Cancel scripted camera transition immediately when user starts dragging
    const handleControlsStart = () => {
      camTransitionActive = false;
    };
    controls.addEventListener('start', handleControlsStart);

    // Coalesced On-Demand Renderer with Software WebGL FenceSync Pacing
    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed || document.hidden) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed || document.hidden) {
          renderBusy = false;
          return;
        }
        renderDirty = false;
        const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        let needsMoreFrames = false;

        // Smooth exponential damping for Exploded Assembly View
        const targetExplode = stateRef.current.explodeTarget;
        if (Math.abs(explodeCurrent - targetExplode) > 0.002) {
          explodeCurrent = isSoftwareGl
            ? targetExplode
            : THREE.MathUtils.damp(explodeCurrent, targetExplode, 7.5, dt);
          if (Math.abs(explodeCurrent - targetExplode) > 0.002) {
            needsMoreFrames = true;
          } else {
            explodeCurrent = targetExplode;
          }
        }

        // Apply exploded vertical & horizontal peel offsets cleanly
        foundationGroup.position.y = -explodeCurrent * 1.15;
        structureGroup.position.y = explodeCurrent * 0.25;
        interiorGroup.position.y = explodeCurrent * 0.65;
        interiorGroup.position.x = -explodeCurrent * 1.85;
        facadeGroup.position.y = explodeCurrent * 1.15;
        facadeGroup.position.x = explodeCurrent * 2.1;
        roofGroup.position.y = explodeCurrent * 2.45;

        // Smooth exponential damping for Camera Presets
        if (camTransitionActive) {
          if (isSoftwareGl) {
            camera.position.copy(_targetCamPos);
            controls.target.copy(_targetCtrlPos);
            camTransitionActive = false;
          } else {
            const alpha = 1 - Math.exp(-6.5 * dt);
            camera.position.lerp(_targetCamPos, alpha);
            controls.target.lerp(_targetCtrlPos, alpha);
            if (
              camera.position.distanceTo(_targetCamPos) < 0.04 &&
              controls.target.distanceTo(_targetCtrlPos) < 0.04
            ) {
              camera.position.copy(_targetCamPos);
              controls.target.copy(_targetCtrlPos);
              camTransitionActive = false;
            } else {
              needsMoreFrames = true;
            }
          }
        }

        const controlsChanged = controls.update();
        if (controlsChanged && !isSoftwareGl) {
          needsMoreFrames = true;
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMoreFrames) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    const handleControlsChange = () => {
      requestRender();
    };
    controls.addEventListener('change', handleControlsChange);

    // Pre-warm shaders once on real GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting for Assembly Inspection (Click & Throttled Pointer Hover)
    const raycaster = new THREE.Raycaster();
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastHoverTs = 0;

    const hitTestAssembly = (clientX: number, clientY: number): AssemblyCategory | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_ndc, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, true);
      if (hits.length === 0) return null;
      const asm = hits[0].object.userData.assembly as AssemblyCategory | undefined;
      return asm || null;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (dist > 6) return; // Was an orbit drag, not a click
      const hit = hitTestAssembly(e.clientX, e.clientY);
      onSelectRef.current(hit === stateRef.current.selectedAssembly ? null : hit);
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTs < 65) return;
      lastHoverTs = now;
      const hit = hitTestAssembly(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      setHoveredAssembly((prev) => (prev === hit ? prev : hit));
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
      requestRender();
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const handleResize = () => {
      if (!mount || disposed) return;
      const w = Math.max(280, mount.clientWidth);
      const h = Math.max(240, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };

    const ro = new ResizeObserver(handleResize);
    ro.observe(mount);

    sceneApiRef.current = {
      requestRender,
      rebuildBuilding,
      updateMaterials,
      applyCameraPreset,
      handleResize,
    };

    requestRender();

    return () => {
      disposed = true;
      sceneApiRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('start', handleControlsStart);
      controls.removeEventListener('change', handleControlsChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      buildingGeometries.forEach((g) => g.dispose());
      groundGeo.dispose();
      groundMat.dispose();
      siteGridGeo.dispose();
      siteGridMat.dispose();
      plinthGeo.dispose();
      plinthMat.dispose();
      contactShadowGeo.dispose();
      contactShadowMat.dispose();
      Object.values(mats).forEach((m) => m.dispose());
      concreteTex.map.dispose();
      concreteTex.bumpMap.dispose();
      timberTex.dispose();
      contactShadowTex.dispose();
      siteGridTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  const activeInspect = selectedAssembly || hoveredAssembly;
  const activeStats = activeInspect ? assemblyStats[activeInspect] : null;

  return (
    <div
      ref={containerRef}
      className={
        expandedFullscreen
          ? 'fixed inset-0 z-50 bg-[#E9E6DE] overflow-hidden'
          : 'relative w-full h-[460px] lg:h-[520px] rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-[#E9E6DE] overflow-hidden'
      }
    >
      {/* Isolated WebGL Canvas Mount Container (never re-rendered by sibling React HUD) */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {/* Graceful WebGL Fallback */}
      {webglUnavailable && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#EBE8E0] text-[#171B18] space-y-2">
          <Layers className="w-7 h-7 text-[#1F5C46]" />
          <p className="text-sm font-semibold">Viewport 3D WebGL Tidak Tersedia</p>
          <p className="text-xs text-[#515C55] max-w-md">
            Peramban Anda menonaktifkan akselerasi WebGL. Seluruh perhitungan Embodied Carbon dan grafik distribusi di bawah tetap aktif sepenuhnya.
          </p>
        </div>
      )}

      {/* Minimal Top-Left Static Readout (No backdrop-filter over WebGL, no pulsating dots) */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 max-w-xs">
        <div className="rounded-lg bg-[#171B18]/88 text-[#EEF1EF] border border-white/15 px-3.5 py-2.5 space-y-1">
          <div className="flex items-center gap-2 text-[11px] text-[#C5D0C9]">
            <span>Model 3D Embodied Carbon</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-data">{clampedStoreys} Lantai</span>
          </div>
          {activeInspect && activeStats ? (
            <div>
              <p className="text-xs font-semibold text-white">
                {ASSEMBLY_META[activeInspect].label}
              </p>
              <p className="text-[11px] font-mono-data text-[#6EE7B7]">
                {(activeStats.kgCo2 / 1000).toFixed(1)} {co2UnitLabel} ({activeStats.sharePct.toFixed(1)}%)
              </p>
              <p className="text-[10.5px] text-[#B8C4BC] truncate mt-0.5">
                {activeStats.dominantName}
              </p>
            </div>
          ) : (
            <div>
              <p className="text-xs font-semibold text-white font-mono-data">
                {totalTonsCo2.toFixed(1)} {co2UnitLabel} · {Math.round(intensityKgM2)} kgCO₂e/m²
              </p>
              <p className="text-[10.5px] text-[#B8C4BC]">
                Seret untuk memutar · Klik rakitan gedung untuk inspeksi
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Top-Right Compact Fullscreen Expand Button */}
      <div className="absolute top-4 right-4 z-10">
        <button
          type="button"
          onClick={() => setExpandedFullscreen((v) => !v)}
          aria-label={expandedFullscreen ? 'Keluar layar penuh 3D' : 'Perluas tampilan 3D layar penuh'}
          className="px-3 py-2 rounded-lg bg-[#171B18]/88 hover:bg-[#171B18] text-[#EEF1EF] border border-white/15 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          {expandedFullscreen ? (
            <>
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Tutup Penuh</span>
            </>
          ) : (
            <>
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Layar Penuh</span>
            </>
          )}
        </button>
      </div>

      {/* Unified Collapsible Bottom Control Dock (Zero Viewport Occlusion, No backdrop-filter) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 w-[min(920px,94%)] flex flex-col items-center pointer-events-none">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto mb-1.5 px-3 py-1 rounded-md bg-[#171B18]/88 hover:bg-[#171B18] text-[#EEF1EF] border border-white/15 text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3 h-3" />
              <span>Tampilkan Kontrol 3D (H)</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3 h-3" />
              <span>Sembunyikan Kontrol (H)</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full rounded-xl bg-[#171B18]/92 text-[#EEF1EF] border border-white/15 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            {/* Exploded View Slider */}
            <div className="flex items-center gap-2.5 min-w-[185px] flex-1 max-w-[260px]">
              <Layers className="w-3.5 h-3.5 text-[#6EE7B7] shrink-0" />
              <label
                htmlFor="carbon-3d-explode"
                className="text-[11px] text-[#C5D0C9] whitespace-nowrap"
              >
                Ledakan Rakitan
              </label>
              <input
                id="carbon-3d-explode"
                type="range"
                min={0}
                max={100}
                step={2}
                value={explodePct}
                onChange={(e) => setExplodePct(Number(e.target.value))}
                className="w-full cursor-pointer"
              />
              <span className="text-[11px] font-mono-data text-white w-8 text-right shrink-0">
                {explodePct}%
              </span>
            </div>

            {/* Visualization Mode Switcher: Material PBR vs Carbon Heatmap */}
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white/10">
              <button
                type="button"
                onClick={() => setViewMode('material')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'material'
                    ? 'bg-[#34D399] text-[#0B1411]'
                    : 'text-[#C5D0C9] hover:text-white'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>Material PBR</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('heatmap')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'heatmap'
                    ? 'bg-[#F09A79] text-[#171B18]'
                    : 'text-[#C5D0C9] hover:text-white'
                }`}
              >
                <Flame className="w-3 h-3" />
                <span>Peta Karbon</span>
              </button>
            </div>

            {/* Camera View Presets */}
            <div className="flex items-center gap-1">
              {(
                [
                  { key: 'iso', label: 'Iso' },
                  { key: 'facade', label: 'Fasad' },
                  { key: 'top', label: 'Atas' },
                  { key: 'section', label: 'Samping' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => {
                    setCameraPreset(preset.key);
                    sceneApiRef.current?.applyCameraPreset(preset.key);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    cameraPreset === preset.key
                      ? 'bg-white text-[#171B18]'
                      : 'text-[#C5D0C9] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              {selectedAssembly && (
                <button
                  type="button"
                  onClick={() => onSelectAssembly(null)}
                  title="Reset fokus rakitan"
                  className="p-1.5 rounded-md text-[#C5D0C9] hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
