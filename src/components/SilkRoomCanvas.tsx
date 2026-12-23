import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ARTWORK_SHEET_URL,
  getPrintCrop,
  isSmallScreen,
  prefersReducedMotion,
  PRINTS,
  SHEET_HEIGHT,
  SHEET_WIDTH,
  SMALL_SCREEN_QUERY,
} from '../data/prints';

export interface ScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface SilkRoomHandle {
  step: (dir: 1 | -1) => void;
  stepBack: () => void;
  focusNearestPrint: (printIndex: number) => void;
  getFocusedScreenRect: () => ScreenRect | null;
  getPrintScreenRect: (printIndex: number) => ScreenRect | null;
  isFocused: () => boolean;
}

interface SilkRoomCanvasProps {
  suspended: boolean;
  onFocusChange: (focused: boolean, printIndex: number | null) => void;
  onOpenPrint: (printIndex: number, rect: ScreenRect) => void;
  onReady: () => void;
}

interface Pose {
  th: number;
  r: number;
  yaw: number;
  y: number;
  pitch: number;
}

interface PrintRecord {
  group: THREE.Group;
  plane: THREE.Mesh;
  angle: number;
  wall: 'outer' | 'inner';
  printIndex: number;
}

const R = 18;
const RIN = 12.2;
const H = 6.2;
const PW = 1.36;
const PH = (1.36 * 763) / 567;
const PY = 1.95;
const OUTER_COUNT = 36;
const INNER_COUNT = 24;
const STEP = (Math.PI * 2) / OUTER_COUNT;
const WALK_SMOOTH_TAU = 0.36;
const GLIDE_DURATION = 0.95;
const INTRO_DURATION = 1.4;

const _vCorner = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vTarget = new THREE.Vector3();
const _ndc = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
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

function getWalkOffset(portraitSmall: boolean): number {
  return portraitSmall ? 0.14 + 0.9 * STEP : 0.14;
}

function isPortraitSmall(): boolean {
  return isSmallScreen() && window.innerHeight > window.innerWidth;
}

function getWalkPose(th: number, portraitSmall: boolean): Pose {
  return portraitSmall
    ? { th, r: 15.4, yaw: -0.42, y: 1.9, pitch: -0.1 }
    : { th, r: 15.6, yaw: -0.3, y: 1.92, pitch: -0.12 };
}

function getFocusPose(
  th: number,
  wall: 'outer' | 'inner',
  portraitSmall: boolean
): Pose {
  if (wall === 'outer') {
    return portraitSmall
      ? { th, r: R - 5.2, yaw: Math.PI / 2, y: PY - 1.05, pitch: 0 }
      : { th, r: R - 4.26, yaw: Math.PI / 2, y: PY - 0.52, pitch: 0 };
  }
  return portraitSmall
    ? { th, r: RIN + 5.2, yaw: -Math.PI / 2, y: PY - 1.05, pitch: 0 }
    : { th, r: RIN + 4.26, yaw: -Math.PI / 2, y: PY - 0.52, pitch: 0 };
}

function nearestAngleCopy(baseAngle: number, referenceTh: number): number {
  let diff = baseAngle - referenceTh;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return referenceTh + diff;
}

function makeVerticalGradientTexture(
  stops: Array<[number, string]>
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [offset, color] of stops) grad.addColorStop(offset, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeFloorTexture(): THREE.CanvasTexture {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#DCCBAF';
  ctx.fillRect(0, 0, size, size);
  const half = size / 2;
  const grad = ctx.createRadialGradient(
    half,
    half,
    (half * RIN) / R,
    half,
    half,
    half
  );
  grad.addColorStop(0, '#D8C6A8');
  grad.addColorStop(0.55, '#E3D4BA');
  grad.addColorStop(1, '#DCCBAF');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeHaloTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.95)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(60,45,30,0.25)');
  grad.addColorStop(0.25, 'rgba(60,45,30,0.25)');
  grad.addColorStop(1, 'rgba(60,45,30,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function drawLabelCanvas(
  canvas: HTMLCanvasElement,
  artist: string,
  title: string,
  year: number
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#1E1B1A';
  ctx.textBaseline = 'alphabetic';

  ctx.font = '500 58px "Newsreader", Georgia, serif';
  ctx.fillText(artist, 30, 82);

  ctx.font = 'italic 400 54px "Newsreader", Georgia, serif';
  ctx.fillText(title, 30, 150);

  ctx.fillStyle = 'rgba(30,27,26,0.7)';
  ctx.font = '400 30px "DM Mono", ui-monospace, monospace';
  ctx.fillText(`${year} · PRINT`, 30, 215);
}

function makeFallbackPrintTexture(printIndex: number): THREE.CanvasTexture {
  const p = PRINTS[printIndex];
  const c = document.createElement('canvas');
  c.width = 560;
  c.height = 755;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, '#F6EFE3');
  grad.addColorStop(1, '#E8DCC8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = p.accentHex;
  ctx.globalAlpha = 0.22;
  ctx.beginPath();
  ctx.ellipse(c.width / 2, c.height * 0.56, 130, 260, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#1E1B1A';
  ctx.font = 'italic 400 34px "Newsreader", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(p.title, c.width / 2, c.height * 0.5);
  ctx.font = '400 18px "DM Mono", ui-monospace, monospace';
  ctx.fillStyle = 'rgba(30,27,26,0.6)';
  ctx.fillText(p.artist.toUpperCase(), c.width / 2, c.height * 0.56);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const easeOutQuad = (t: number) => 1 - Math.pow(1 - t, 2);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

export const SilkRoomCanvas = forwardRef<SilkRoomHandle, SilkRoomCanvasProps>(
  function SilkRoomCanvas(
    { suspended, onFocusChange, onOpenPrint, onReady },
    ref
  ) {
    const galleryRef = useRef<HTMLElement>(null);
    const mountRef = useRef<HTMLDivElement>(null);
    const suspendedRef = useRef(suspended);
    const callbacksRef = useRef({ onFocusChange, onOpenPrint, onReady });
    const engineRef = useRef<{
      step: (dir: 1 | -1) => void;
      stepBack: () => void;
      focusNearestPrint: (printIndex: number) => void;
      getFocusedScreenRect: () => ScreenRect | null;
      getPrintScreenRect: (printIndex: number) => ScreenRect | null;
      isFocused: () => boolean;
      wake: () => void;
    } | null>(null);

    const [veilHidden, setVeilHidden] = useState(false);
    const [grabbing, setGrabbing] = useState(false);
    const [hovering, setHovering] = useState(false);
    const [pillState, setPillState] = useState<{
      visible: boolean;
      x: number;
      y: number;
    }>({ visible: false, x: 0, y: 0 });
    const [contextLost, setContextLost] = useState(false);

    useEffect(() => {
      suspendedRef.current = suspended;
      if (suspended) {
        setPillState((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        setHovering(false);
      } else {
        engineRef.current?.wake();
      }
    }, [suspended]);

    useEffect(() => {
      callbacksRef.current = { onFocusChange, onOpenPrint, onReady };
    }, [onFocusChange, onOpenPrint, onReady]);

    useImperativeHandle(ref, () => ({
      step: (dir) => engineRef.current?.step(dir),
      stepBack: () => engineRef.current?.stepBack(),
      focusNearestPrint: (idx) => engineRef.current?.focusNearestPrint(idx),
      getFocusedScreenRect: () => engineRef.current?.getFocusedScreenRect() ?? null,
      getPrintScreenRect: (idx) => engineRef.current?.getPrintScreenRect(idx) ?? null,
      isFocused: () => engineRef.current?.isFocused() ?? false,
    }));

    useEffect(() => {
      const mount = mountRef.current;
      const galleryEl = galleryRef.current;
      if (!mount || !galleryEl) return;

      let disposed = false;
      const isSoftwareGl = detectSoftwareGl();

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
      );
      renderer.setSize(window.innerWidth, window.innerHeight);
      mount.innerHTML = '';
      mount.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener(
        'webglcontextrestored',
        handleContextRestored
      );

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#F7F1E6');
      scene.fog = new THREE.Fog('#F7F1E6', 10, 46);

      const getFov = () =>
        window.innerWidth >= window.innerHeight ? 56 : 70;
      const camera = new THREE.PerspectiveCamera(
        getFov(),
        window.innerWidth / window.innerHeight,
        0.05,
        100
      );

      // Lights per specification
      const hemi = new THREE.HemisphereLight(0xfffdf6, 0xe9cfa6, 1.55);
      const ambient = new THREE.AmbientLight(0xfff6e6, 0.55);
      scene.add(hemi, ambient);

      // Room textures
      const outerWallTex = makeVerticalGradientTexture([
        [0, '#EFE6D4'],
        [0.2, '#F8F2E7'],
        [0.6, '#F8F2E7'],
        [0.86, '#F2EADB'],
        [1, '#E3D5BC'],
      ]);
      const innerPillarTex = makeVerticalGradientTexture([
        [0, '#F1E8D8'],
        [0.3, '#FBF7EF'],
        [0.8, '#F7F1E6'],
        [1, '#E6D9C2'],
      ]);
      const floorTex = makeFloorTexture();
      const haloTex = makeHaloTexture();
      const shadowTex = makeShadowTexture();

      // Room geometry
      const outerWallGeo = new THREE.CylinderGeometry(R, R, H, 160, 1, true);
      const outerWallMat = new THREE.MeshBasicMaterial({
        map: outerWallTex,
        side: THREE.BackSide,
      });
      const outerWall = new THREE.Mesh(outerWallGeo, outerWallMat);
      outerWall.position.y = H / 2;
      scene.add(outerWall);

      const innerPillarGeo = new THREE.CylinderGeometry(
        RIN,
        RIN,
        H,
        120,
        1,
        true
      );
      const innerPillarMat = new THREE.MeshBasicMaterial({
        map: innerPillarTex,
        side: THREE.FrontSide,
      });
      const innerPillar = new THREE.Mesh(innerPillarGeo, innerPillarMat);
      innerPillar.position.y = H / 2;
      scene.add(innerPillar);

      const floorGeo = new THREE.CircleGeometry(R, 160);
      const floorMat = new THREE.MeshBasicMaterial({ map: floorTex });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      scene.add(floor);

      const ceilingGeo = new THREE.CircleGeometry(R, 160);
      const ceilingMat = new THREE.MeshBasicMaterial({
        color: '#F5EEE2',
        side: THREE.BackSide,
      });
      const ceiling = new THREE.Mesh(ceilingGeo, ceilingMat);
      ceiling.rotation.x = -Math.PI / 2;
      ceiling.position.y = H;
      scene.add(ceiling);

      // Shared geometries and materials for print groups
      const haloGeo = new THREE.PlaneGeometry(2.1 * PW, 1.75 * PH);
      const haloMat = new THREE.MeshBasicMaterial({
        map: haloTex,
        transparent: true,
        depthWrite: false,
        fog: true,
      });
      const shadowGeo = new THREE.PlaneGeometry(1.25 * PW, 1.18 * PH);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        fog: true,
      });
      const frameGeo = new THREE.BoxGeometry(PW + 0.07, PH + 0.07, 0.06);
      const frameMat = new THREE.MeshBasicMaterial({ color: '#1E1B1A' });
      const printGeo = new THREE.PlaneGeometry(PW, PH);
      const labelGeo = new THREE.PlaneGeometry(0.92, (0.92 * 260) / 640);

      // 9 label textures (shared by printIndex)
      const labelCanvases: HTMLCanvasElement[] = [];
      const labelTextures: THREE.CanvasTexture[] = [];
      const labelMaterials: THREE.MeshBasicMaterial[] = [];
      for (let i = 0; i < 9; i++) {
        const p = PRINTS[i];
        const lc = document.createElement('canvas');
        lc.width = 640;
        lc.height = 260;
        drawLabelCanvas(lc, p.artist, p.title, p.year);
        const lt = new THREE.CanvasTexture(lc);
        lt.colorSpace = THREE.SRGBColorSpace;
        lt.anisotropy = renderer.capabilities.getMaxAnisotropy();
        const lm = new THREE.MeshBasicMaterial({
          map: lt,
          transparent: true,
          depthWrite: false,
        });
        labelCanvases.push(lc);
        labelTextures.push(lt);
        labelMaterials.push(lm);
      }

      // 9 print materials (initially subtle silk fallback, replaced when sheet loads)
      const printTextures: THREE.Texture[] = [];
      const printMaterials: THREE.MeshBasicMaterial[] = [];
      for (let i = 0; i < 9; i++) {
        const fallback = makeFallbackPrintTexture(i);
        printTextures.push(fallback);
        printMaterials.push(new THREE.MeshBasicMaterial({ map: fallback }));
      }

      const records: PrintRecord[] = [];
      const clickablePlanes: THREE.Mesh[] = [];

      function addPrint(
        wall: 'outer' | 'inner',
        angle: number,
        printIndex: number
      ) {
        const group = new THREE.Group();
        const radius = wall === 'outer' ? 17.98 : 12.22;
        const gx = radius * Math.cos(angle);
        const gz = radius * Math.sin(angle);
        group.position.set(gx, 0, gz);
        if (wall === 'outer') {
          group.lookAt(0, 0, 0);
        } else {
          group.lookAt(gx * 2, 0, gz * 2);
        }

        const halo = new THREE.Mesh(haloGeo, haloMat);
        halo.position.set(0, PY + 0.05, 0.005);
        group.add(halo);

        const shadow = new THREE.Mesh(shadowGeo, shadowMat);
        shadow.position.set(0.05, PY - 0.06, 0.01);
        group.add(shadow);

        const frame = new THREE.Mesh(frameGeo, frameMat);
        frame.position.set(0, PY, 0.045);
        group.add(frame);

        const plane = new THREE.Mesh(printGeo, printMaterials[printIndex]);
        plane.position.set(0, PY, 0.077);
        plane.userData.recordIndex = records.length;
        group.add(plane);

        const label = new THREE.Mesh(labelGeo, labelMaterials[printIndex]);
        label.position.set(-PW / 2 + 0.46, PY - PH / 2 - 0.42, 0.02);
        group.add(label);

        scene.add(group);
        records.push({ group, plane, angle, wall, printIndex });
        clickablePlanes.push(plane);
      }

      for (let s = 0; s < OUTER_COUNT; s++) {
        addPrint('outer', s * ((Math.PI * 2) / OUTER_COUNT), s % 9);
      }
      for (let k = 0; k < INNER_COUNT; k++) {
        addPrint('inner', (k + 0.5) * ((Math.PI * 2) / INNER_COUNT), (k + 4) % 9);
      }

      // Update world matrices once so raycasting & projections are accurate
      scene.updateMatrixWorld(true);

      // Camera state
      let portraitSmall = isPortraitSmall();
      let D = getWalkOffset(portraitSmall);
      let walkTh = D;
      let targetTh = D;
      let pose: Pose = getWalkPose(walkTh, portraitSmall);
      let focusedRecord: PrintRecord | null = null;
      let glide: {
        from: Pose;
        to: Pose;
        start: number;
        duration: number;
        mode: 'intro' | 'focus' | 'unfocus';
      } | null = null;

      let introStarted = false;
      let textureLoaded = false;
      let fontsLoaded = false;
      let lastTime = performance.now();
      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let wheelSettling = false;
      let disposedSheetTex: THREE.Texture | null = null;

      function applyPose(p: Pose) {
        const cx = p.r * Math.cos(p.th);
        const cz = p.r * Math.sin(p.th);
        camera.position.set(cx, p.y, cz);

        const sinT = Math.sin(p.th);
        const cosT = Math.cos(p.th);
        const cosY = Math.cos(p.yaw);
        const sinY = Math.sin(p.yaw);

        _vDir.set(cosY * sinT + sinY * cosT, 0, cosY * -cosT + sinY * sinT);
        _vTarget.set(cx + _vDir.x, p.y + p.pitch, cz + _vDir.z);
        camera.lookAt(_vTarget);
      }

      function computeRecordScreenRect(rec: PrintRecord): ScreenRect {
        rec.group.updateMatrixWorld(true);
        camera.updateMatrixWorld(true);
        const corners = [
          [-PW / 2, PY - PH / 2, 0.077],
          [PW / 2, PY - PH / 2, 0.077],
          [-PW / 2, PY + PH / 2, 0.077],
          [PW / 2, PY + PH / 2, 0.077],
        ];
        const w = window.innerWidth;
        const h = window.innerHeight;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const [lx, ly, lz] of corners) {
          _vCorner.set(lx, ly, lz).applyMatrix4(rec.group.matrixWorld);
          _vCorner.project(camera);
          const sx = (_vCorner.x * 0.5 + 0.5) * w;
          const sy = (-_vCorner.y * 0.5 + 0.5) * h;
          if (sx < minX) minX = sx;
          if (sy < minY) minY = sy;
          if (sx > maxX) maxX = sx;
          if (sy > maxY) maxY = sy;
        }
        return {
          left: minX,
          top: minY,
          width: Math.max(1, maxX - minX),
          height: Math.max(1, maxY - minY),
        };
      }

      let lastPillX = -999;
      let lastPillY = -999;
      function updateSmallScreenPill() {
        if (focusedRecord && isSmallScreen() && !suspendedRef.current) {
          const rect = computeRecordScreenRect(focusedRecord);
          const nx = rect.left + rect.width / 2;
          const ny = rect.top + rect.height * 0.55;
          if (Math.abs(nx - lastPillX) > 0.5 || Math.abs(ny - lastPillY) > 0.5) {
            lastPillX = nx;
            lastPillY = ny;
            setPillState({ visible: true, x: nx, y: ny });
          }
        }
      }

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (gl && typeof gl.fenceSync === 'function') {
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
        } else {
          frameId = window.setTimeout(cb, 80);
        }
      }

      function stepSimulation(now: number): boolean {
        const dt = Math.min(0.1, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        let active = false;

        if (glide) {
          const elapsed = (now - glide.start) / 1000;
          const t = glide.duration <= 0 ? 1 : Math.min(1, elapsed / glide.duration);

          if (glide.mode === 'intro') {
            const k = easeOutExpo(t);
            pose = {
              th: glide.from.th + (glide.to.th - glide.from.th) * k,
              r: glide.from.r + (glide.to.r - glide.from.r) * k,
              yaw: glide.from.yaw + (glide.to.yaw - glide.from.yaw) * k,
              y: glide.from.y + (glide.to.y - glide.from.y) * k,
              pitch: glide.from.pitch + (glide.to.pitch - glide.from.pitch) * k,
            };
          } else {
            const kTh = easeOutQuart(t);
            const kYaw = easeOutQuad(t);
            const kOther = easeOutCubic(t);
            pose = {
              th: glide.from.th + (glide.to.th - glide.from.th) * kTh,
              r: glide.from.r + (glide.to.r - glide.from.r) * kOther,
              yaw: glide.from.yaw + (glide.to.yaw - glide.from.yaw) * kYaw,
              y: glide.from.y + (glide.to.y - glide.from.y) * kOther,
              pitch: glide.from.pitch + (glide.to.pitch - glide.from.pitch) * kOther,
            };
          }

          if (t >= 1) {
            pose = { ...glide.to };
            if (glide.mode === 'intro' || glide.mode === 'unfocus') {
              walkTh = pose.th;
              targetTh = pose.th;
            }
            glide = null;
            updateSmallScreenPill();
          } else {
            active = true;
            if (focusedRecord && isSmallScreen()) updateSmallScreenPill();
          }
        } else if (!focusedRecord) {
          if (prefersReducedMotion()) {
            walkTh = targetTh;
            wheelSettling = false;
          } else {
            const alpha = 1 - Math.exp(-dt / WALK_SMOOTH_TAU);
            walkTh += (targetTh - walkTh) * alpha;
            if (Math.abs(targetTh - walkTh) > 0.00018) {
              active = true;
              wheelSettling = true;
            } else {
              walkTh = targetTh;
              wheelSettling = false;
            }
          }
          pose = getWalkPose(walkTh, portraitSmall);
        }

        applyPose(pose);
        return active;
      }

      function renderOnce() {
        if (disposed) return;
        const now = performance.now();
        const needsMore = stepSimulation(now);
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (disposed) return;
          if (renderDirty || (needsMore && !suspendedRef.current)) {
            renderDirty = false;
            requestRender();
          }
        };

        if (isSoftwareGl && needsMore) {
          afterDraw(done);
        } else {
          done();
        }
      }

      function requestRender() {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(renderOnce);
      }

      function startIntro() {
        if (introStarted || disposed) return;
        introStarted = true;
        const reduced = prefersReducedMotion();
        const endPose = getWalkPose(D, portraitSmall);
        if (reduced) {
          pose = { ...endPose };
          walkTh = D;
          targetTh = D;
          glide = null;
        } else {
          const startPose: Pose = {
            ...endPose,
            th: endPose.th + 0.16,
            r: endPose.r - 0.35,
          };
          pose = { ...startPose };
          glide = {
            from: startPose,
            to: endPose,
            start: performance.now(),
            duration: INTRO_DURATION,
            mode: 'intro',
          };
        }
        lastTime = performance.now();
        setVeilHidden(true);
        callbacksRef.current.onReady();
        requestRender();
      }

      // Redraw labels when fonts finish loading
      document.fonts.ready.then(() => {
        if (disposed) return;
        for (let i = 0; i < 9; i++) {
          const p = PRINTS[i];
          drawLabelCanvas(labelCanvases[i], p.artist, p.title, p.year);
          labelTextures[i].needsUpdate = true;
        }
        fontsLoaded = true;
        requestRender();
        if (textureLoaded) startIntro();
      });

      // Load master artwork sheet with crossOrigin anonymous
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (disposed) return;
        const baseTex = new THREE.Texture(img);
        baseTex.colorSpace = THREE.SRGBColorSpace;
        baseTex.wrapS = THREE.ClampToEdgeWrapping;
        baseTex.wrapT = THREE.ClampToEdgeWrapping;
        baseTex.needsUpdate = true;
        disposedSheetTex = baseTex;

        const maxAniso = renderer.capabilities.getMaxAnisotropy();
        for (let i = 0; i < 9; i++) {
          const crop = getPrintCrop(i);
          const cloned = baseTex.clone();
          cloned.colorSpace = THREE.SRGBColorSpace;
          cloned.wrapS = THREE.ClampToEdgeWrapping;
          cloned.wrapT = THREE.ClampToEdgeWrapping;
          cloned.anisotropy = maxAniso;
          cloned.repeat.set(crop.w / SHEET_WIDTH, crop.h / SHEET_HEIGHT);
          cloned.offset.set(
            crop.x / SHEET_WIDTH,
            1 - (crop.y + crop.h) / SHEET_HEIGHT
          );
          cloned.needsUpdate = true;

          const oldTex = printTextures[i];
          printTextures[i] = cloned;
          printMaterials[i].map = cloned;
          printMaterials[i].needsUpdate = true;
          oldTex.dispose();
        }
        textureLoaded = true;
        requestRender();
        if (fontsLoaded) startIntro();
      };
      img.onerror = () => {
        textureLoaded = true;
        if (fontsLoaded) startIntro();
      };
      img.src = ARTWORK_SHEET_URL;

      // Failsafe: start intro after 4s regardless
      const failsafeTimer = window.setTimeout(() => {
        if (!introStarted) startIntro();
      }, 4000);

      // Start initial frame before intro completes
      applyPose({
        ...getWalkPose(D, portraitSmall),
        th: D + 0.16,
        r: getWalkPose(D, portraitSmall).r - 0.35,
      });
      requestRender();

      // Actions
      function startFocus(rec: PrintRecord) {
        lastPillX = -999;
        lastPillY = -999;
        focusedRecord = rec;
        const targetAngle = nearestAngleCopy(rec.angle, pose.th);
        const toPose = getFocusPose(targetAngle, rec.wall, portraitSmall);
        const reduced = prefersReducedMotion();
        glide = {
          from: { ...pose },
          to: toPose,
          start: performance.now(),
          duration: reduced ? 0 : GLIDE_DURATION,
          mode: 'focus',
        };
        if (reduced) {
          pose = { ...toPose };
          glide = null;
          updateSmallScreenPill();
        }
        callbacksRef.current.onFocusChange(true, rec.printIndex);
        lastTime = performance.now();
        requestRender();
      }

      function stepBack(nextTargetOverride?: number) {
        if (!focusedRecord) return;
        const returnTh =
          nextTargetOverride !== undefined ? nextTargetOverride : pose.th + D;
        focusedRecord = null;
        lastPillX = -999;
        lastPillY = -999;
        setPillState((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        const toPose = getWalkPose(returnTh, portraitSmall);
        walkTh = pose.th;
        targetTh = returnTh;
        const reduced = prefersReducedMotion();
        glide = {
          from: { ...pose },
          to: toPose,
          start: performance.now(),
          duration: reduced ? 0 : GLIDE_DURATION,
          mode: 'unfocus',
        };
        if (reduced) {
          pose = { ...toPose };
          walkTh = returnTh;
          glide = null;
        }
        callbacksRef.current.onFocusChange(false, null);
        lastTime = performance.now();
        requestRender();
      }

      function stepSlot(dir: 1 | -1) {
        if (focusedRecord) {
          const base = Math.round((pose.th - D) / STEP) * STEP + D;
          stepBack(base - dir * STEP);
          return;
        }
        glide = null;
        targetTh = (Math.round((targetTh - D) / STEP) - dir) * STEP + D;
        lastTime = performance.now();
        requestRender();
      }

      function focusNearestPrint(printIndex: number) {
        const candidates = records.filter(
          (rec) => rec.wall === 'outer' && rec.printIndex === printIndex
        );
        if (candidates.length === 0) return;
        let best = candidates[0];
        let bestDist = Infinity;
        for (const c of candidates) {
          const a = nearestAngleCopy(c.angle, pose.th);
          const dist = Math.abs(a - pose.th);
          if (dist < bestDist) {
            bestDist = dist;
            best = c;
          }
        }
        startFocus(best);
      }

      engineRef.current = {
        step: stepSlot,
        stepBack: () => stepBack(),
        focusNearestPrint,
        getFocusedScreenRect: () =>
          focusedRecord ? computeRecordScreenRect(focusedRecord) : null,
        getPrintScreenRect: (idx) => {
          const found = records.find(
            (r) => r.wall === 'outer' && r.printIndex === idx
          );
          return found ? computeRecordScreenRect(found) : null;
        },
        isFocused: () => focusedRecord !== null,
        wake: () => {
          lastTime = performance.now();
          requestRender();
        },
      };

      // Raycasting
      const raycaster = new THREE.Raycaster();
      let lastHoverCheck = 0;

      function pickPrint(clientX: number, clientY: number): PrintRecord | null {
        _ndc.set(
          (clientX / window.innerWidth) * 2 - 1,
          -(clientY / window.innerHeight) * 2 + 1
        );
        raycaster.setFromCamera(_ndc, camera);
        const hits = raycaster.intersectObjects(clickablePlanes, false);
        if (hits.length === 0) return null;
        const idx = hits[0].object.userData.recordIndex as number;
        return records[idx] ?? null;
      }

      // Pointer & Wheel handlers
      let pointerDown = false;
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let startTh = 0;

      const onPointerDown = (e: PointerEvent) => {
        if (suspendedRef.current) return;
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        pointerDown = true;
        dragging = false;
        startX = e.clientX;
        startY = e.clientY;
        startTh = focusedRecord ? pose.th : targetTh;
        galleryEl.setPointerCapture?.(e.pointerId);
      };

      const onPointerMove = (e: PointerEvent) => {
        if (suspendedRef.current) return;

        if (pointerDown) {
          const dx = e.clientX - startX;
          const dy = e.clientY - startY;
          if (!dragging && Math.hypot(dx, dy) > 6) {
            dragging = true;
            setGrabbing(true);
            setPillState((p) => (p.visible ? { ...p, visible: false } : p));
            if (focusedRecord) {
              focusedRecord = null;
              walkTh = pose.th;
              targetTh = pose.th;
              glide = null;
              callbacksRef.current.onFocusChange(false, null);
            }
          }
          if (dragging) {
            glide = null;
            const sens = isSmallScreen() ? 0.0042 : 0.0022;
            const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
            targetTh = startTh + delta * sens;
            lastTime = performance.now();
            requestRender();
            return;
          }
        }

        // Hover raycast throttled
        const now = performance.now();
        if (now - lastHoverCheck < 30 || isSmallScreen()) return;
        lastHoverCheck = now;

        const hit = pickPrint(e.clientX, e.clientY);
        setHovering(hit !== null);
        if (focusedRecord && hit === focusedRecord) {
          setPillState({ visible: true, x: e.clientX, y: e.clientY });
        } else if (!isSmallScreen()) {
          setPillState((prev) =>
            prev.visible ? { ...prev, visible: false } : prev
          );
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        if (suspendedRef.current) {
          pointerDown = false;
          dragging = false;
          return;
        }
        const wasDragging = dragging;
        pointerDown = false;
        dragging = false;
        setGrabbing(false);
        try {
          galleryEl.releasePointerCapture?.(e.pointerId);
        } catch {
          // ignore
        }

        if (wasDragging) return;

        const hit = pickPrint(e.clientX, e.clientY);
        if (!hit) {
          if (focusedRecord) stepBack();
          return;
        }

        if (focusedRecord === hit) {
          const rect = computeRecordScreenRect(hit);
          setPillState((p) => (p.visible ? { ...p, visible: false } : p));
          callbacksRef.current.onOpenPrint(hit.printIndex, rect);
        } else {
          startFocus(hit);
        }
      };

      const onPointerLeave = () => {
        setHovering(false);
        if (!isSmallScreen()) {
          setPillState((p) => (p.visible ? { ...p, visible: false } : p));
        }
      };

      const onWheel = (e: WheelEvent) => {
        if (suspendedRef.current) return;
        e.preventDefault();
        if (focusedRecord) {
          stepBack();
          return;
        }
        glide = null;
        let dy = e.deltaY;
        if (e.deltaMode === 1) dy *= 33;
        else if (e.deltaMode === 2) dy *= window.innerHeight;
        targetTh += -dy * 0.0016;
        if (!wheelSettling) {
          lastTime = performance.now();
        }
        requestRender();
      };

      const onResize = () => {
        portraitSmall = isPortraitSmall();
        D = getWalkOffset(portraitSmall);
        camera.fov = getFov();
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(
          isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
        );
        renderer.setSize(window.innerWidth, window.innerHeight);
        if (focusedRecord) {
          const targetAngle = nearestAngleCopy(focusedRecord.angle, pose.th);
          pose = getFocusPose(targetAngle, focusedRecord.wall, portraitSmall);
          updateSmallScreenPill();
        } else if (!glide) {
          pose = getWalkPose(walkTh, portraitSmall);
        }
        requestRender();
      };

      const mqSmall = window.matchMedia(SMALL_SCREEN_QUERY);
      mqSmall.addEventListener('change', onResize);

      galleryEl.addEventListener('pointerdown', onPointerDown);
      galleryEl.addEventListener('pointermove', onPointerMove);
      galleryEl.addEventListener('pointerup', onPointerUp);
      galleryEl.addEventListener('pointerleave', onPointerLeave);
      galleryEl.addEventListener('wheel', onWheel, { passive: false });
      window.addEventListener('resize', onResize);

      return () => {
        disposed = true;
        window.clearTimeout(failsafeTimer);
        cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        mqSmall.removeEventListener('change', onResize);
        galleryEl.removeEventListener('pointerdown', onPointerDown);
        galleryEl.removeEventListener('pointermove', onPointerMove);
        galleryEl.removeEventListener('pointerup', onPointerUp);
        galleryEl.removeEventListener('pointerleave', onPointerLeave);
        galleryEl.removeEventListener('wheel', onWheel);
        window.removeEventListener('resize', onResize);
        renderer.domElement.removeEventListener(
          'webglcontextlost',
          handleContextLost
        );
        renderer.domElement.removeEventListener(
          'webglcontextrestored',
          handleContextRestored
        );

        outerWallGeo.dispose();
        outerWallMat.dispose();
        outerWallTex.dispose();
        innerPillarGeo.dispose();
        innerPillarMat.dispose();
        innerPillarTex.dispose();
        floorGeo.dispose();
        floorMat.dispose();
        floorTex.dispose();
        ceilingGeo.dispose();
        ceilingMat.dispose();
        haloGeo.dispose();
        haloMat.dispose();
        haloTex.dispose();
        shadowGeo.dispose();
        shadowMat.dispose();
        shadowTex.dispose();
        frameGeo.dispose();
        frameMat.dispose();
        printGeo.dispose();
        labelGeo.dispose();
        printTextures.forEach((t) => t.dispose());
        printMaterials.forEach((m) => m.dispose());
        labelTextures.forEach((t) => t.dispose());
        labelMaterials.forEach((m) => m.dispose());
        disposedSheetTex?.dispose();
        renderer.dispose();
        engineRef.current = null;
      };
    }, []);

    return (
      <>
        <main
          id="gallery"
          ref={galleryRef}
          className={`${grabbing ? 'grabbing' : ''} ${hovering ? 'hovering' : ''}`}
          aria-label="Satinade 3D curved gallery corridor"
        >
          <div ref={mountRef} className="canvas-mount" />
          {contextLost && (
            <div
              className="absolute inset-0 flex items-center justify-center z-10"
              style={{ background: 'var(--wall)' }}
            >
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '12px',
                  letterSpacing: '0.1em',
                }}
              >
                RESTORING GALLERY VIEW…
              </span>
            </div>
          )}
          <div id="veil" className={veilHidden ? 'hidden-veil' : ''} />
        </main>

        <div
          className={`open-pill ${pillState.visible ? 'visible' : ''}`}
          style={{ left: pillState.x, top: pillState.y }}
          aria-hidden="true"
        >
          OPEN THE PRINT
        </div>
      </>
    );
  }
);
