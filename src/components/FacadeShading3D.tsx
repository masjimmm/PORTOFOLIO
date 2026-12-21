import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ArrowRight, Compass, Sun, Sliders } from 'lucide-react';
import { DIRECTIONS, SNI_CITIES, type SniCity } from '../data/sniData';

export type DirectionKey = keyof Omit<SniCity, 'city' | 'roof'>;
export type ShadingMode3D = 'horizontal' | 'vertical' | 'eggcrate';

export interface Facade3DShadingSyncPayload {
  direction: DirectionKey;
  shadingMode: ShadingMode3D;
  scEff: number;
  shadingIdx: number;
  shadedPct: number;
  sfWm2: number;
  city: string;
  overhangDepthM: number;
  horizontalTiltDeg: number;
  verticalFinWidthM: number;
  verticalSpacingM: number;
  verticalAngleDeg: number;
  summaryLabel: string;
}

interface FacadeShading3DProps {
  city?: string;
  latitudeDeg?: number;
  onApplyToOttv?: (payload: Facade3DShadingSyncPayload) => void;
}

const DIR_AZIMUTH_DEG: Record<DirectionKey, number> = {
  N: 0,
  NE: 45,
  E: 90,
  SE: 135,
  S: 180,
  SW: 225,
  W: 270,
  NW: 315,
};

function detectSoftwareWebGL(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    return /swiftshader|llvmpipe|software|angle.*swiftshader/i.test(rendererStr);
  } catch {
    return false;
  }
}

function createCompassPlinthTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;

    // Warm architectural limestone plinth surface
    ctx.fillStyle = '#EFECE4';
    ctx.fillRect(0, 0, size, size);

    // Subtle concentric rings
    ctx.strokeStyle = '#CFC9BC';
    ctx.lineWidth = 3;
    [455, 395, 300].forEach((r) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Degree tick marks every 15 deg
    for (let deg = 0; deg < 360; deg += 15) {
      const rad = ((deg - 90) * Math.PI) / 180;
      const isMajor = deg % 90 === 0;
      const isMid = deg % 45 === 0;
      const rOuter = 455;
      const rInner = isMajor ? 410 : isMid ? 426 : 438;
      ctx.strokeStyle = isMajor ? '#1E5643' : isMid ? '#7C786E' : '#BDB7AA';
      ctx.lineWidth = isMajor ? 5 : 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * rInner, cy + Math.sin(rad) * rInner);
      ctx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
      ctx.stroke();
    }

    // Cardinal labels (U = -Z, T = +X, S = +Z, B = -X)
    const labels: { text: string; angleDeg: number; accent?: boolean }[] = [
      { text: 'U', angleDeg: 0, accent: true },
      { text: 'TL', angleDeg: 45 },
      { text: 'T', angleDeg: 90, accent: true },
      { text: 'TGR', angleDeg: 135 },
      { text: 'S', angleDeg: 180, accent: true },
      { text: 'BD', angleDeg: 225 },
      { text: 'B', angleDeg: 270, accent: true },
      { text: 'BL', angleDeg: 315 },
    ];

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    labels.forEach(({ text, angleDeg, accent }) => {
      const rad = ((angleDeg - 90) * Math.PI) / 180;
      const rLabel = 352;
      const x = cx + Math.cos(rad) * rLabel;
      const y = cy + Math.sin(rad) * rLabel;
      ctx.font = accent
        ? '700 44px "JetBrains Mono", monospace'
        : '600 26px "JetBrains Mono", monospace';
      ctx.fillStyle = text === 'U' ? '#B85D38' : accent ? '#1E5643' : '#647068';
      ctx.fillText(text, x, y);
    });

    // North pointer triangle
    ctx.fillStyle = '#B85D38';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 412);
    ctx.lineTo(cx - 14, cy - 384);
    ctx.lineTo(cx + 14, cy - 384);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material?.dispose();
      }
    }
  });
}

export const FacadeShading3D: React.FC<FacadeShading3DProps> = ({
  city = 'Jakarta',
  latitudeDeg = -6.2,
  onApplyToOttv,
}) => {
  const [direction, setDirection] = useState<DirectionKey>('W');
  const [hour, setHour] = useState<number>(14.5);
  const [shadingMode, setShadingMode] = useState<ShadingMode3D>('eggcrate');

  // Horizontal overhang / louver parameters
  const [overhangDepthM, setOverhangDepthM] = useState<number>(0.95);
  const [horizontalTiltDeg, setHorizontalTiltDeg] = useState<number>(15);

  // Vertical fin parameters
  const [verticalFinWidthM, setVerticalFinWidthM] = useState<number>(0.55);
  const [verticalSpacingM, setVerticalSpacingM] = useState<number>(0.75);
  const [verticalAngleDeg, setVerticalAngleDeg] = useState<number>(15);

  const [webglError, setWebglError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    facadePivot: THREE.Group;
    shadingGroup: THREE.Group;
    sunLight: THREE.DirectionalLight;
    sunOrb: THREE.Mesh;
    raysGroup: THREE.Group;
    requestRender: () => void;
    resetCamera: () => void;
  } | null>(null);

  // Physics & SNI 6389:2020 Solar Geometry Calculation
  const solarMetrics = useMemo(() => {
    const cityObj = SNI_CITIES.find((c) => c.city === city) || SNI_CITIES[0];
    const sfWm2 = cityObj[direction];

    // Tropical solar position for given hour (06:00 - 18:00)
    const hourAngleDeg = (hour - 12) * 15; // -90 at 06:00, 0 at 12:00, +90 at 18:00
    const declDeg = -4.5; // Representative Indonesia equinox/dry-season tilt
    const latRad = THREE.MathUtils.degToRad(latitudeDeg);
    const declRad = THREE.MathUtils.degToRad(declDeg);
    const haRad = THREE.MathUtils.degToRad(hourAngleDeg);

    const sinAlt =
      Math.sin(latRad) * Math.sin(declRad) +
      Math.cos(latRad) * Math.cos(declRad) * Math.cos(haRad);
    const altitudeDeg = Math.max(4, THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(sinAlt, -1, 1))));
    const altRad = THREE.MathUtils.degToRad(altitudeDeg);

    const cosAz =
      (Math.sin(declRad) - Math.sin(latRad) * Math.sin(altRad)) /
      Math.max(0.001, Math.cos(latRad) * Math.cos(altRad));
    let azimuthDeg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(cosAz, -1, 1)));
    if (hour > 12) azimuthDeg = 360 - azimuthDeg;

    // Relative angle between sun azimuth and facade normal
    const facadeAzimuthDeg = DIR_AZIMUTH_DEG[direction];
    let hsaDeg = azimuthDeg - facadeAzimuthDeg;
    while (hsaDeg > 180) hsaDeg -= 360;
    while (hsaDeg < -180) hsaDeg += 360;

    const sunHitsFacade = Math.abs(hsaDeg) < 88;
    const cosHsa = Math.max(0.08, Math.cos(THREE.MathUtils.degToRad(Math.min(85, Math.abs(hsaDeg)))));
    const vsaDeg = sunHitsFacade
      ? THREE.MathUtils.radToDeg(Math.atan(Math.tan(altRad) / cosHsa))
      : 89;

    // Window height H = 2.0 m, width W = 4.6 m
    const windowHeightM = 2.0;
    const tiltRad = THREE.MathUtils.degToRad(horizontalTiltDeg);
    const effectiveOverhangDrop =
      overhangDepthM * Math.sin(tiltRad) +
      overhangDepthM * Math.cos(tiltRad) * Math.tan(THREE.MathUtils.degToRad(Math.min(82, vsaDeg)));

    const horizShadedFrac =
      shadingMode === 'horizontal' || shadingMode === 'eggcrate'
        ? THREE.MathUtils.clamp(effectiveOverhangDrop / windowHeightM, 0, 1)
        : 0;

    // Vertical fin shading fraction based on fin width, spacing, rotation, and HSA
    const effAngleDeg = Math.abs(hsaDeg - verticalAngleDeg);
    const finProjectedShadow =
      verticalFinWidthM * Math.sin(THREE.MathUtils.degToRad(Math.min(85, effAngleDeg + 14)));
    const vertShadedFrac =
      shadingMode === 'vertical' || shadingMode === 'eggcrate'
        ? THREE.MathUtils.clamp(finProjectedShadow / Math.max(0.25, verticalSpacingM), 0, 0.96)
        : 0;

    // Combined shading fraction on glazing
    const combinedDirectShaded = sunHitsFacade
      ? 1 - (1 - horizShadedFrac) * (1 - vertShadedFrac)
      : 0.92; // Facade is in self-shadow

    const shadedPct = Math.round(THREE.MathUtils.clamp(combinedDirectShaded * 100, 0, 100));

    // Effective Shading Coefficient SC_eff (SNI 6389:2020 range 0.35 - 1.00)
    // Accounts for annual direct-beam reduction + diffuse sky view reduction
    const rHoriz =
      shadingMode === 'horizontal' || shadingMode === 'eggcrate'
        ? overhangDepthM / windowHeightM
        : 0;
    const rVert =
      shadingMode === 'vertical' || shadingMode === 'eggcrate'
        ? verticalFinWidthM / Math.max(0.3, verticalSpacingM)
        : 0;
    const tiltBonus = shadingMode === 'vertical' ? 0 : (horizontalTiltDeg / 60) * 0.08;
    const vertAngleBonus =
      shadingMode === 'horizontal' ? 0 : (Math.abs(verticalAngleDeg) / 45) * 0.06;

    const rawSceff = 1.0 - rHoriz * 0.36 - rVert * 0.28 - tiltBonus - vertAngleBonus;
    const scEff = Number(THREE.MathUtils.clamp(rawSceff, 0.36, 0.98).toFixed(2));

    // Map closest SNI SHADING_OPTIONS index (0..5 in sniData.ts)
    let shadingIdx = 0;
    if (shadingMode === 'eggcrate') {
      shadingIdx = scEff <= 0.5 ? 5 : 4;
    } else if (shadingMode === 'horizontal') {
      shadingIdx = overhangDepthM >= 1.15 ? 2 : overhangDepthM >= 0.65 ? 1 : 0;
    } else {
      shadingIdx = 3;
    }

    const hh = Math.floor(hour);
    const mm = Math.round((hour - hh) * 60);
    const timeLabel = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} WIB`;

    return {
      cityName: cityObj.city,
      sfWm2,
      altitudeDeg,
      azimuthDeg,
      hsaDeg,
      vsaDeg,
      sunHitsFacade,
      shadedPct,
      scEff,
      shadingIdx,
      timeLabel,
    };
  }, [
    city,
    direction,
    hour,
    latitudeDeg,
    shadingMode,
    overhangDepthM,
    horizontalTiltDeg,
    verticalFinWidthM,
    verticalSpacingM,
    verticalAngleDeg,
  ]);

  // Initialize Three.js WebGL Scene Once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const isMobileGpu =
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent));
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && !isMobileGpu,
        alpha: false,
        powerPreference: isMobileGpu ? 'default' : 'high-performance',
      });
    } catch {
      setWebglError('Browser tidak mendukung akselerasi WebGL untuk pratinjau 3D.');
      return;
    }

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(320, container.clientHeight);
    renderer.setSize(width, height);
    const dprCap = isSoftwareGl ? 1.15 : isMobileGpu ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = isMobileGpu ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#E7E3D8');
    scene.fog = new THREE.Fog('#E7E3D8', 18, 34);

    // Studio Environment for PBR reflections on glazing & aluminum mullions
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 120);
    const aspect0 = width / Math.max(1, height);
    // Default framing: whole model + circular plinth in view, like the
    // reference screenshot. Wide desktop canvases need ~13 units; narrow
    // phone canvases need more distance so the 9.3-wide plinth is not
    // clipped left/right.
    const camDist = aspect0 >= 1.6 ? 13.8 : 15.2;
    // Camera sits south-west of the model so the default west-facing
    // glazed facade (with its shading fins) faces the viewer, with the
    // south side wall visible on the right and the afternoon sun orb
    // up-left, matching the reference view.
    const camDir = new THREE.Vector3(-0.68, 0.32, 0.66).normalize();
    const defaultTarget = new THREE.Vector3(0, 1.25, 0);
    const defaultCamPos = defaultTarget.clone().add(camDir.multiplyScalar(camDist));
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(defaultTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 4.2;
    controls.maxDistance = 22;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.update();

    // Lighting
    const hemiLight = new THREE.HemisphereLight('#F4F8FF', '#C4B7A3', 0.52);
    scene.add(hemiLight);

    const fillLight = new THREE.DirectionalLight('#DCEBF5', 0.35);
    fillLight.position.set(-7, 6, -6);
    scene.add(fillLight);

    const sunLight = new THREE.DirectionalLight('#FFF1D6', 2.9);
    sunLight.castShadow = true;
    const shadowSize = isSoftwareGl || isMobileGpu ? 1024 : 2048;
    sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 30;
    const d = 6.5;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    scene.add(sunLight);
    scene.add(sunLight.target);
    sunLight.target.position.set(0, 1.7, 0);

    // Ground Compass Plinth
    const compassTex = createCompassPlinthTexture(renderer.capabilities.getMaxAnisotropy());
    const plinthGeo = new THREE.CylinderGeometry(4.65, 4.8, 0.18, 64);
    const plinthSideMat = new THREE.MeshStandardMaterial({
      color: '#D4CEC1',
      roughness: 0.86,
      metalness: 0.04,
    });
    const plinthTopMat = new THREE.MeshStandardMaterial({
      map: compassTex,
      roughness: 0.82,
      metalness: 0.02,
    });
    const plinth = new THREE.Mesh(plinthGeo, [plinthSideMat, plinthTopMat, plinthSideMat]);
    plinth.position.y = -0.09;
    plinth.receiveShadow = true;
    scene.add(plinth);

    // Architectural Facade Bay Group (pivots to face selected cardinal orientation)
    // Local +Z is the front exterior face of the facade
    const facadePivot = new THREE.Group();
    scene.add(facadePivot);

    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#F3EFE7',
      roughness: 0.78,
      metalness: 0.04,
    });
    const darkConcreteMat = new THREE.MeshStandardMaterial({
      color: '#5B625D',
      roughness: 0.84,
      metalness: 0.08,
    });
    const interiorFloorMat = new THREE.MeshStandardMaterial({
      color: '#DFD6C7',
      roughness: 0.72,
      metalness: 0.02,
    });
    const mullionMat = new THREE.MeshStandardMaterial({
      color: '#25312C',
      roughness: 0.34,
      metalness: 0.76,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#4E7E8C',
      roughness: 0.08,
      metalness: 0.12,
      transmission: isSoftwareGl || isMobileGpu ? 0 : 0.42,
      transparent: true,
      opacity: isSoftwareGl || isMobileGpu ? 0.68 : 0.8,
      envMapIntensity: 1.25,
      ior: 1.52,
      reflectivity: 0.85,
      clearcoat: isMobileGpu ? 0.35 : 0.65,
      clearcoatRoughness: 0.08,
    });

    const bayW = 5.4;
    const bayH = 3.5;
    const bayD = 2.8;

    // Floor Slab
    const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.24, 0.24, bayD + 0.2), darkConcreteMat);
    floorSlab.position.set(0, 0.12, -bayD / 2 + 0.05);
    floorSlab.castShadow = true;
    floorSlab.receiveShadow = true;
    facadePivot.add(floorSlab);

    // Interior Warm Floor Finish (receives crisp sunlight penetration shadow)
    const interiorFloor = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.36, 0.04, bayD - 0.2), interiorFloorMat);
    interiorFloor.position.set(0, 0.26, -bayD / 2 + 0.04);
    interiorFloor.receiveShadow = true;
    facadePivot.add(interiorFloor);

    // Roof / Ceiling Slab
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.24, 0.26, bayD + 0.2), darkConcreteMat);
    roofSlab.position.set(0, bayH + 0.13, -bayD / 2 + 0.05);
    roofSlab.castShadow = true;
    roofSlab.receiveShadow = true;
    facadePivot.add(roofSlab);

    // Side & Back Structural Walls (open slightly at rear for visibility)
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, bayH, bayD), concreteMat);
    leftWall.position.set(-bayW / 2 + 0.12, bayH / 2, -bayD / 2);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    facadePivot.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, bayH, bayD), concreteMat);
    rightWall.position.set(bayW / 2 - 0.12, bayH / 2, -bayD / 2);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    facadePivot.add(rightWall);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.48, bayH, 0.16), concreteMat);
    backWall.position.set(0, bayH / 2, -bayD + 0.08);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    facadePivot.add(backWall);

    // Front Spandrel (Bottom wall under window, 0.95m tall) & Top Header (0.55m)
    const bottomSpandrel = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.48, 0.95, 0.22), concreteMat);
    bottomSpandrel.position.set(0, 0.475, -0.11);
    bottomSpandrel.castShadow = true;
    bottomSpandrel.receiveShadow = true;
    facadePivot.add(bottomSpandrel);

    const topHeader = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.48, 0.55, 0.22), concreteMat);
    topHeader.position.set(0, bayH - 0.275, -0.11);
    topHeader.castShadow = true;
    topHeader.receiveShadow = true;
    facadePivot.add(topHeader);

    // Glazing Opening (width 4.86m, height 2.0m, centered at y = 1.95m)
    const winW = bayW - 0.54;
    const winH = 2.0;
    const winCenterY = 0.95 + winH / 2;

    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.12, winH - 0.12), glassMat);
    glassPane.position.set(0, winCenterY, -0.06);
    glassPane.receiveShadow = true;
    facadePivot.add(glassPane);

    // Aluminum Frame & Mullions
    const frameHTop = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.08, 0.14), mullionMat);
    frameHTop.position.set(0, 0.95 + winH - 0.04, -0.05);
    frameHTop.castShadow = true;
    facadePivot.add(frameHTop);

    const frameHBot = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.08, 0.14), mullionMat);
    frameHBot.position.set(0, 0.95 + 0.04, -0.05);
    frameHBot.castShadow = true;
    facadePivot.add(frameHBot);

    const mullionXs = [-winW / 2 + 0.04, -winW / 6, winW / 6, winW / 2 - 0.04];
    mullionXs.forEach((mx) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.075, winH, 0.14), mullionMat);
      m.position.set(mx, winCenterY, -0.05);
      m.castShadow = true;
      facadePivot.add(m);
    });

    // Dynamic Shading Group attached to Facade Pivot
    const shadingGroup = new THREE.Group();
    facadePivot.add(shadingGroup);

    // Sun Orb & Radiation Beam Vector Group (in world space)
    const sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 24, 24),
      new THREE.MeshBasicMaterial({ color: '#F6A609' })
    );
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 128;
    glowCanvas.height = 128;
    const glowCtx = glowCanvas.getContext('2d');
    if (glowCtx) {
      const grad = glowCtx.createRadialGradient(64, 64, 4, 64, 64, 64);
      grad.addColorStop(0, 'rgba(246,166,9,0.55)');
      grad.addColorStop(0.45, 'rgba(246,166,9,0.18)');
      grad.addColorStop(1, 'rgba(246,166,9,0)');
      glowCtx.fillStyle = grad;
      glowCtx.fillRect(0, 0, 128, 128);
    }
    const glowTex = new THREE.CanvasTexture(glowCanvas);
    const sunGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false })
    );
    sunGlow.scale.set(2.4, 2.4, 1);
    sunOrb.add(sunGlow);
    scene.add(sunOrb);

    const raysGroup = new THREE.Group();
    scene.add(raysGroup);

    // On-demand render scheduler (Zero idle loop overhead & visibility-aware!)
    let rafId = 0;
    let contextLost = false;
    const renderOnce = () => {
      rafId = 0;
      if (contextLost || document.hidden) return;
      if (controls.enableDamping) {
        controls.update();
      }
      renderer.render(scene, camera);
    };

    const requestRender = () => {
      if (contextLost || document.hidden) return;
      if (!rafId) {
        rafId = window.requestAnimationFrame(renderOnce);
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
    const onContextRestored = () => {
      contextLost = false;
      requestRender();
    };
    const onVisibilityChange = () => {
      if (!document.hidden && !contextLost) {
        requestRender();
      }
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const onControlChange = () => requestRender();
    controls.addEventListener('change', onControlChange);

    const resetCamera = () => {
      camera.position.copy(defaultCamPos);
      controls.target.copy(defaultTarget);
      controls.update();
      requestRender();
    };

    sceneRef.current = {
      renderer,
      scene,
      camera,
      controls,
      facadePivot,
      shadingGroup,
      sunLight,
      sunOrb,
      raysGroup,
      requestRender,
      resetCamera,
    };

    const resizeObserver = new ResizeObserver(() => {
      if (!container || contextLost) return;
      const w = Math.max(280, container.clientWidth);
      const h = Math.max(300, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    requestRender();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      envTarget.dispose();
      compassTex.dispose();
      disposeObject3D(scene);
      renderer.dispose();
      renderer.domElement.remove();
      sceneRef.current = null;
    };
  }, []);

  // Update 3D Facade Orientation, Shading Geometry & Sun Vectors whenever sliders change
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    const { facadePivot, shadingGroup, sunLight, sunOrb, raysGroup, requestRender } = ctx;

    // 1. Rotate facade bay to face cardinal orientation (Local +Z = South in Three.js if -Z = North)
    // Compass: U = -Z (0°), T = +X (90°), S = +Z (180°), B = -X (270°)
    const azRad = THREE.MathUtils.degToRad(DIR_AZIMUTH_DEG[direction]);
    // Local +Z rotated by rotY points to (sin(rotY), 0, cos(rotY)).
    // We want it to point to (sin(az), 0, -cos(az)), so rotY = Math.PI - azRad.
    facadePivot.rotation.y = Math.PI - azRad;

    // 2. Rebuild shading fins cleanly
    disposeObject3D(shadingGroup);
    shadingGroup.clear();

    const aluLouverMat = new THREE.MeshStandardMaterial({
      color: '#6E4A2F',
      roughness: 0.42,
      metalness: 0.45,
    });
    const timberAccentMat = new THREE.MeshStandardMaterial({
      color: '#C07A4B',
      roughness: 0.5,
      metalness: 0.12,
    });

    const winW = 4.92;
    const winTopY = 2.95;
    const winBotY = 0.95;
    const winCenterY = 1.95;
    const winH = 2.0;

    // Horizontal Louver Canopy: rangka + sirip-sirip nyata (bukan lempeng solid).
    // Kedalaman overstek = proyeksi kanopi; kemiringan memutar seluruh bidang sirip.
    if (shadingMode === 'horizontal' || shadingMode === 'eggcrate') {
      const tiltRad = THREE.MathUtils.degToRad(horizontalTiltDeg);
      const canopyDepth = overhangDepthM;
      const canopyW = winW + 0.34;

      const canopyGroup = new THREE.Group();
      canopyGroup.position.set(0, winTopY + 0.16, 0);
      canopyGroup.rotation.x = tiltRad;
      shadingGroup.add(canopyGroup);

      const addBeam = (w: number, h: number, d: number, x: number, y: number, z: number) => {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), aluLouverMat);
        beam.position.set(x, y, z);
        beam.castShadow = true;
        beam.receiveShadow = true;
        canopyGroup.add(beam);
        return beam;
      };

      // Rangka tepi: balok dinding, balok depan, dan dua balok samping
      addBeam(canopyW, 0.13, 0.07, 0, 0, 0.035);
      addBeam(canopyW, 0.13, 0.07, 0, 0, canopyDepth);
      [-canopyW / 2 + 0.035, canopyW / 2 - 0.035].forEach((bx) => {
        addBeam(0.07, 0.13, canopyDepth, bx, 0, canopyDepth / 2);
      });

      // Sirip horizontal berjarak: celah antar sirip terlihat, bayangan bergaris di kaca
      const slatSpacing = 0.23;
      const slatCount = Math.max(2, Math.min(9, Math.round(canopyDepth / slatSpacing)));
      const slatChord = Math.min(0.17, (canopyDepth / slatCount) * 0.72);
      for (let i = 0; i < slatCount; i++) {
        const zPos = ((i + 0.5) / slatCount) * canopyDepth;
        const slat = new THREE.Mesh(
          new THREE.BoxGeometry(canopyW - 0.1, 0.028, slatChord),
          timberAccentMat
        );
        slat.position.set(0, 0.01, zPos);
        slat.rotation.x = 0.32;
        slat.castShadow = true;
        slat.receiveShadow = true;
        canopyGroup.add(slat);
      }

      // Penyangga miring dari fasad ke ujung kanopi
      [-canopyW / 2 + 0.18, canopyW / 2 - 0.18].forEach((bx) => {
        const drop = Math.tan(tiltRad) * canopyDepth;
        const from = new THREE.Vector3(bx, winTopY - 0.62, 0.02);
        const to = new THREE.Vector3(bx, winTopY + 0.1 - drop, canopyDepth * 0.94);
        const len = from.distanceTo(to);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 10), aluLouverMat);
        rod.position.copy(from.clone().add(to).multiplyScalar(0.5));
        rod.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          to.clone().sub(from).normalize()
        );
        rod.castShadow = true;
        shadingGroup.add(rod);
      });
    }

    // Vertical Louver Fins
    if (shadingMode === 'vertical' || shadingMode === 'eggcrate') {
      const count = Math.max(2, Math.min(14, Math.floor(winW / Math.max(0.32, verticalSpacingM)) + 1));
      const actualStep = winW / Math.max(1, count - 1);
      const rotY = THREE.MathUtils.degToRad(verticalAngleDeg);

      for (let i = 0; i < count; i++) {
        const xPos = -winW / 2 + i * actualStep;
        const fin = new THREE.Mesh(
          new THREE.BoxGeometry(0.055, winH + 0.1, verticalFinWidthM),
          timberAccentMat
        );
        fin.position.set(xPos, winCenterY, verticalFinWidthM / 2 + 0.02);
        fin.rotation.y = rotY;
        fin.castShadow = true;
        fin.receiveShadow = true;
        shadingGroup.add(fin);
      }

      // Top & bottom aluminum guide rails for vertical louvers
      [winTopY + 0.04, winBotY - 0.04].forEach((ry) => {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(winW + 0.12, 0.045, 0.06),
          aluLouverMat
        );
        rail.position.set(0, ry, verticalFinWidthM * 0.5);
        rail.castShadow = true;
        shadingGroup.add(rail);
      });
    }

    // 3. Position Sun Light, Glowing Sun Orb & Radiation Beam Vector Arrows
    const altRad = THREE.MathUtils.degToRad(solarMetrics.altitudeDeg);
    const sunAzRad = THREE.MathUtils.degToRad(solarMetrics.azimuthDeg);
    const sunRadius = 8.4;

    // Compass world coordinates: North = -Z, East = +X, South = +Z, West = -X
    const sx = sunRadius * Math.cos(altRad) * Math.sin(sunAzRad);
    const sy = Math.max(1.2, sunRadius * Math.sin(altRad));
    const sz = -sunRadius * Math.cos(altRad) * Math.cos(sunAzRad);

    sunLight.position.set(sx, sy, sz);
    sunOrb.position.set(sx * 0.78, sy * 0.78 + 0.6, sz * 0.78);

    // Rebuild directional solar radiation rays pointing from sun toward facade center
    disposeObject3D(raysGroup);
    raysGroup.clear();

    const sunDirToOrigin = new THREE.Vector3(-sx, -(sy - 1.8), -sz).normalize();
    const rayColor =
      solarMetrics.sfWm2 >= 190
        ? '#D96B27'
        : solarMetrics.sfWm2 >= 145
        ? '#E59A28'
        : '#3A8E6E';

    const rayOffsets = [
      new THREE.Vector3(0, 1.9, 0),
      new THREE.Vector3(-1.3, 2.2, 0.4),
      new THREE.Vector3(1.3, 1.6, -0.4),
    ];

    const rayMat = new THREE.MeshBasicMaterial({
      color: rayColor,
      transparent: true,
      opacity: 0.82,
    });
    rayOffsets.forEach((targetPt) => {
      const rayLen = 2.9;
      const headLen = 0.42;
      const tip = targetPt.clone().sub(sunDirToOrigin.clone().multiplyScalar(0.55));
      const tail = tip.clone().sub(sunDirToOrigin.clone().multiplyScalar(rayLen));
      const shaftLen = rayLen - headLen;
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.03, shaftLen, 10),
        rayMat
      );
      shaft.position.copy(tail.clone().add(sunDirToOrigin.clone().multiplyScalar(shaftLen / 2)));
      shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sunDirToOrigin);
      raysGroup.add(shaft);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.085, headLen, 14), rayMat);
      head.position.copy(tip.clone().sub(sunDirToOrigin.clone().multiplyScalar(headLen / 2)));
      head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sunDirToOrigin);
      raysGroup.add(head);
    });

    requestRender();
  }, [
    direction,
    shadingMode,
    overhangDepthM,
    horizontalTiltDeg,
    verticalFinWidthM,
    verticalSpacingM,
    verticalAngleDeg,
    solarMetrics,
  ]);


  const handleApply = () => {
    if (!onApplyToOttv) return;
    const modeLabel =
      shadingMode === 'horizontal'
        ? `Horizontal (${overhangDepthM.toFixed(2)}m · tilt ${horizontalTiltDeg}°)`
        : shadingMode === 'vertical'
        ? `Vertikal (sirip ${verticalFinWidthM.toFixed(2)}m · spasi ${verticalSpacingM.toFixed(2)}m · ${verticalAngleDeg}°)`
        : `Egg-Crate (${overhangDepthM.toFixed(2)}m + sirip ${verticalFinWidthM.toFixed(2)}m)`;

    onApplyToOttv({
      direction,
      shadingMode,
      scEff: solarMetrics.scEff,
      shadingIdx: solarMetrics.shadingIdx,
      shadedPct: solarMetrics.shadedPct,
      sfWm2: solarMetrics.sfWm2,
      city: solarMetrics.cityName,
      overhangDepthM,
      horizontalTiltDeg,
      verticalFinWidthM,
      verticalSpacingM,
      verticalAngleDeg,
      summaryLabel: modeLabel,
    });
  };

  const activeDirObj = DIRECTIONS.find((d) => d.key === direction) || DIRECTIONS[6];

  return (
    <section className="rounded-3xl ios-glass-card overflow-hidden">
      {/* Section Header */}
      <div className="px-6 py-5 border-b border-[#E4DFD5] dark:border-[#24302A] flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[11px] font-mono-data uppercase tracking-[0.16em] text-[#1E5643] dark:text-[#34D399]">
            <Compass className="w-3.5 h-3.5" />
            <span>Interactive 3D Solar Shading Lab · WebGL</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-serif-editorial font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            Visualisasi 3D Fasad &amp; Peneduh Surya
          </h2>
          <p className="text-xs text-[#647068] dark:text-[#96A39B] max-w-2xl leading-relaxed">
            Putar dan perbesar model 3D untuk mengamati jatuhnya bayangan real-time pada kaca fasad, uji sudut sirip horizontal/vertikal, lalu terapkan nilai <span className="font-mono-data">SC<sub>eff</sub></span> langsung ke Kalkulator OTTV.
          </p>
        </div>

        <div className="w-full lg:w-[460px] shrink-0 space-y-3 rounded-2xl border border-[#E4DFD5] dark:border-[#24302A] bg-white/70 dark:bg-[#141A17]/70 p-4">
          {/* Shading System Type */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
              <span>Konfigurasi Peneduh Fasad</span>
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#ECEAE3] dark:bg-[#0D110F]">
              {(
                [
                  { id: 'horizontal', label: 'Horizontal' },
                  { id: 'vertical', label: 'Vertikal' },
                  { id: 'eggcrate', label: 'Egg-Crate' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setShadingMode(m.id)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    shadingMode === m.id
                      ? 'bg-white dark:bg-[#1B2420] text-[#1E5643] dark:text-[#34D399] shadow-xs'
                      : 'text-[#515C55] dark:text-[#96A39B]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Real-Time Geometry Sliders */}
          <div className="space-y-3 pt-1">
            {(shadingMode === 'horizontal' || shadingMode === 'eggcrate') && (
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex justify-between items-baseline gap-2 text-[11px]">
                    <span className="text-[#515C55] dark:text-[#A4B0A9]">Kedalaman Overstek</span>
                    <span className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      {overhangDepthM.toFixed(2)} m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={1.8}
                    step={0.05}
                    value={overhangDepthM}
                    onChange={(e) => setOverhangDepthM(Number(e.target.value))}
                    className="w-full cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between items-baseline gap-2 text-[11px]">
                    <span className="text-[#515C55] dark:text-[#A4B0A9]">Kemiringan Sirip</span>
                    <span className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      {horizontalTiltDeg}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    step={5}
                    value={horizontalTiltDeg}
                    onChange={(e) => setHorizontalTiltDeg(Number(e.target.value))}
                    className="w-full cursor-pointer"
                  />
                </div>
              </div>
            )}

            {(shadingMode === 'vertical' || shadingMode === 'eggcrate') && (
              <div className="grid grid-cols-1 min-[560px]:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <div className="flex justify-between items-baseline gap-2 text-[11px]">
                    <span className="text-[#515C55] dark:text-[#A4B0A9]">Lebar Sirip</span>
                    <span className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      {verticalFinWidthM.toFixed(2)}m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.15}
                    max={1.2}
                    step={0.05}
                    value={verticalFinWidthM}
                    onChange={(e) => setVerticalFinWidthM(Number(e.target.value))}
                    className="w-full cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between items-baseline gap-2 text-[11px]">
                    <span className="text-[#515C55] dark:text-[#A4B0A9]">Jarak Spasi</span>
                    <span className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      {verticalSpacingM.toFixed(2)}m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.35}
                    max={1.4}
                    step={0.05}
                    value={verticalSpacingM}
                    onChange={(e) => setVerticalSpacingM(Number(e.target.value))}
                    className="w-full cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between items-baseline gap-2 text-[11px]">
                    <span className="text-[#515C55] dark:text-[#A4B0A9]">Rotasi Sirip</span>
                    <span className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      {verticalAngleDeg > 0 ? `+${verticalAngleDeg}°` : `${verticalAngleDeg}°`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-45}
                    max={45}
                    step={5}
                    value={verticalAngleDeg}
                    onChange={(e) => setVerticalAngleDeg(Number(e.target.value))}
                    className="w-full cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Split Grid: 3D Viewport (Left) + Controls & Telemetry (Right, zero blur over canvas) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 items-start">
        {/* Left: Interactive WebGL Canvas */}
        <div className="lg:col-span-7 flex flex-col self-start w-full border-b lg:border-b-0 lg:border-r border-[#E4DFD5] dark:border-[#24302A] bg-[#E8E4DA] dark:bg-[#101614]">
          <div className="relative h-[320px] sm:h-[400px] w-full">
            {webglError ? (
              <div className="h-full w-full flex items-center justify-center p-6 text-center text-xs text-[#515C55] dark:text-[#96A39B]">
                {webglError}
              </div>
            ) : (
              <div
                ref={containerRef}
                className="h-full w-full cursor-grab active:cursor-grabbing"
                aria-label="Viewport 3D Interaktif Fasad dan Peneduh Matahari"
              />
            )}
          </div>

          {/* Clean Solid Footer Strip Below Canvas (Never overlays WebGL with blur) */}
          <div className="px-5 py-3 bg-[#F7F5F0] dark:bg-[#141A17] border-t border-[#E4DFD5] dark:border-[#24302A] flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono-data text-[#515C55] dark:text-[#96A39B]">
            <span>Seret untuk orbit 360° · Scroll untuk zoom</span>
            <span className="text-[#1E5643] dark:text-[#6EE7B7] font-semibold">
              Tampak {activeDirObj.name} · {activeDirObj.short} · {solarMetrics.timeLabel} · SF {solarMetrics.sfWm2} W/m²
            </span>
          </div>
        </div>

        {/* Right: Technical Controls & Live Solar Telemetry */}
        <div className="lg:col-span-5 p-5 sm:p-6 space-y-5 bg-white/75 dark:bg-[#141A17]/80">
          {/* Live Telemetry KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5 font-mono-data tabular-nums">
            <div className="p-3 rounded-xl bg-[#EDF6F2] dark:bg-[#152821] border border-[#C6E1D5] dark:border-[#244739]">
              <span className="block text-[10px] uppercase tracking-wider text-[#515C55] dark:text-[#96A39B]">
                Area Kaca Terbayang
              </span>
              <span className="text-xl font-semibold text-[#1E5643] dark:text-[#34D399]">
                {solarMetrics.shadedPct}%
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#24302A]">
              <span className="block text-[10px] uppercase tracking-wider text-[#515C55] dark:text-[#96A39B]">
                SCeff Terhitung
              </span>
              <span className="text-xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                {solarMetrics.scEff.toFixed(2)}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#24302A]">
              <span className="block text-[10px] uppercase tracking-wider text-[#515C55] dark:text-[#96A39B]">
                Radiasi SF · {solarMetrics.cityName}
              </span>
              <span className="text-sm font-semibold text-[#B85D38] dark:text-[#F09A79]">
                {solarMetrics.sfWm2} W/m²
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#24302A]">
              <span className="block text-[10px] uppercase tracking-wider text-[#515C55] dark:text-[#96A39B]">
                Elevasi · Sudut Jatuh
              </span>
              <span className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                {Math.round(solarMetrics.altitudeDeg)}° · VSA {Math.round(solarMetrics.vsaDeg)}°
              </span>
            </div>
          </div>

          {/* Orientation Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                Orientasi Fasad
              </span>
              <span className="font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
                Azimuth Surya {Math.round(solarMetrics.azimuthDeg)}°
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {DIRECTIONS.map((d) => {
                const active = direction === d.key;
                return (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => setDirection(d.key)}
                    className={`py-1.5 px-2 rounded-lg border text-xs font-mono-data transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1E5643] dark:border-[#34D399] bg-[#1E5643] text-white font-semibold'
                        : 'border-[#DFDBD2] dark:border-[#26312C] bg-[#F7F5F0] dark:bg-[#0D110F] text-[#39433D] dark:text-[#C5D0C9] hover:border-[#1E5643]'
                    }`}
                  >
                    <span className="block font-semibold leading-tight">{d.short}</span>
                    <span className="block text-[10px] leading-tight opacity-80">{d.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Time of Day Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="facade-3d-hour" className="font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-[#B85D38]" />
                <span>Posisi Matahari</span>
              </label>
              <span className="font-mono-data text-[11px] font-semibold text-[#B85D38] dark:text-[#F09A79]">
                {solarMetrics.timeLabel}
              </span>
            </div>
            <input
              id="facade-3d-hour"
              type="range"
              min={6.5}
              max={17.5}
              step={0.5}
              value={hour}
              onChange={(e) => setHour(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>

          {/* Direct CTA to Sync into OTTV Calculator */}
          {onApplyToOttv && (
            <button
              type="button"
              onClick={handleApply}
              className="w-full py-3 px-4 rounded-xl bg-[#1E5643] hover:bg-[#174636] dark:bg-[#2A785C] dark:hover:bg-[#34906F] text-white text-xs font-medium inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <span>
                Terapkan SCeff {solarMetrics.scEff.toFixed(2)} · Tampak {activeDirObj.name} ke Kalkulator OTTV
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
