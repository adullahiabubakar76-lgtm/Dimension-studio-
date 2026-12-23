import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowRight,
  Box,
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Layers,
  Sun,
  Type,
} from 'lucide-react';
import {
  BACKDROP_PRESETS,
  CAMERA_PRESETS,
  CameraPresetId,
  LIGHTING_PRESETS,
  LightingPresetId,
  BackdropPresetId,
} from './editor3d/types';
import { createContactShadowTexture } from './editor3d/photoPipeline';
import { buildExtrudedTextGroup } from './alphabet/glyphShapes';
import {
  canvasToBlobAsync,
  sanitizeFileSlug,
  triggerBlobDownload,
} from '../../utils/studioTools';

interface AlphabetConverterToolProps {
  onSendToResizer: (url: string, name: string) => void;
  onAddToPdf: (url: string, name: string) => void;
}

type ConverterMode = '2d' | '3d';
type Style2D = 'flat' | 'shadow' | 'pop' | 'gradient' | 'outline';
type Shape2D = 'none' | 'circle' | 'rounded' | 'hex';
type Style3D = 'solid' | 'twotone' | 'plaque' | 'ring';
type Font2DId = 'sans' | 'serif' | 'mono' | 'display' | 'italic';

interface Finish3D {
  id: string;
  label: string;
  front: string;
  side: string;
  metalness: number;
  roughness: number;
  sideMetalness: number;
  sideRoughness: number;
}

const FINISHES_3D: Finish3D[] = [
  { id: 'gold', label: 'Brushed Gold', front: '#DFBA69', side: '#A67C2E', metalness: 0.94, roughness: 0.18, sideMetalness: 0.88, sideRoughness: 0.3 },
  { id: 'chrome', label: 'Chrome', front: '#E2E6EE', side: '#8A93A2', metalness: 0.97, roughness: 0.12, sideMetalness: 0.9, sideRoughness: 0.28 },
  { id: 'blue', label: 'Studio Blue', front: '#2563EB', side: '#1E3A8A', metalness: 0.28, roughness: 0.32, sideMetalness: 0.65, sideRoughness: 0.28 },
  { id: 'obsidian', label: 'Obsidian', front: '#202226', side: '#C5A059', metalness: 0.38, roughness: 0.36, sideMetalness: 0.92, sideRoughness: 0.22 },
  { id: 'rose', label: 'Rose Gold', front: '#E4A898', side: '#A96B5E', metalness: 0.92, roughness: 0.2, sideMetalness: 0.85, sideRoughness: 0.32 },
  { id: 'emerald', label: 'Emerald', front: '#10B981', side: '#065F46', metalness: 0.35, roughness: 0.3, sideMetalness: 0.72, sideRoughness: 0.26 },
  { id: 'chalk', label: 'Pure White', front: '#F8FAFC', side: '#334155', metalness: 0.06, roughness: 0.42, sideMetalness: 0.35, sideRoughness: 0.5 },
];

const FONTS_2D: { id: Font2DId; label: string; css: string }[] = [
  { id: 'sans', label: 'Modern Sans', css: '700 %s "Plus Jakarta Sans", "DM Sans", sans-serif' },
  { id: 'serif', label: 'Editorial Serif', css: '700 %s Georgia, "Times New Roman", serif' },
  { id: 'mono', label: 'Studio Mono', css: '700 %s "JetBrains Mono", monospace' },
  { id: 'display', label: 'Heavy Block', css: '900 %s "Plus Jakarta Sans", Impact, sans-serif' },
  { id: 'italic', label: 'Italic Display', css: 'italic 700 %s Georgia, serif' },
];

const _goalPos = new THREE.Vector3();
const _goalTarget = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function build2DArtworkSvg(params: {
  text: string;
  style: Style2D;
  shape: Shape2D;
  fontCss: string;
  fgColor: string;
  accentColor: string;
  bgColor: string;
  transparent: boolean;
}): string {
  const size = 1024;
  const cx = size / 2;
  const cy = size / 2;
  const safeText = escapeXml((params.text || 'A').slice(0, 12));
  const len = Math.max(1, (params.text || 'A').trim().length);
  const fontSize = Math.round(len === 1 ? 520 : len === 2 ? 360 : len <= 4 ? 230 : len <= 6 ? 165 : 120);
  const fontFamily = escapeXml(params.fontCss.replace(/^.*?%s\s*/, ''));
  const fontWeight = params.fontCss.includes('900') ? '900' : '700';
  const fontStyle = params.fontCss.startsWith('italic') ? 'italic' : 'normal';

  const bgRect = params.transparent
    ? ''
    : `<rect width="${size}" height="${size}" fill="${escapeXml(params.bgColor)}" />`;

  let badgeSvg = '';
  if (params.shape === 'circle') {
    badgeSvg = `<circle cx="${cx}" cy="${cy}" r="420" fill="${escapeXml(params.accentColor)}" />`;
  } else if (params.shape === 'rounded') {
    badgeSvg = `<rect x="102" y="102" width="820" height="820" rx="160" fill="${escapeXml(params.accentColor)}" />`;
  } else if (params.shape === 'hex') {
    const pts = Array.from({ length: 6 }, (_, i) => {
      const ang = (Math.PI / 3) * i - Math.PI / 2;
      return `${Math.round(cx + Math.cos(ang) * 430)},${Math.round(cy + Math.sin(ang) * 430)}`;
    }).join(' ');
    badgeSvg = `<polygon points="${pts}" fill="${escapeXml(params.accentColor)}" />`;
  }

  let defs = '';
  let textLayers = '';
  const textAttrs = `x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-family="${fontFamily}" font-weight="${fontWeight}" font-style="${fontStyle}" font-size="${fontSize}px"`;

  if (params.style === 'gradient') {
    defs = `<defs><linearGradient id="g2d" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${escapeXml(params.fgColor)}" /><stop offset="100%" stop-color="${escapeXml(params.accentColor === params.fgColor ? '#2563EB' : params.accentColor)}" /></linearGradient></defs>`;
    textLayers = `<text ${textAttrs} fill="url(#g2d)">${safeText}</text>`;
  } else if (params.style === 'shadow') {
    const layers = Array.from({ length: 18 }, (_, i) => {
      const off = (18 - i) * 3;
      return `<text ${textAttrs} dx="${off}" dy="${off}" fill="${escapeXml(params.accentColor)}" opacity="${0.22}">${safeText}</text>`;
    }).join('');
    textLayers = `${layers}<text ${textAttrs} fill="${escapeXml(params.fgColor)}">${safeText}</text>`;
  } else if (params.style === 'pop') {
    textLayers = `<text ${textAttrs} dx="18" dy="18" fill="${escapeXml(params.accentColor)}">${safeText}</text><text ${textAttrs} dx="9" dy="9" fill="#18181B">${safeText}</text><text ${textAttrs} fill="${escapeXml(params.fgColor)}">${safeText}</text>`;
  } else if (params.style === 'outline') {
    textLayers = `<text ${textAttrs} fill="none" stroke="${escapeXml(params.fgColor)}" stroke-width="14" stroke-linejoin="round">${safeText}</text>`;
  } else {
    textLayers = `<text ${textAttrs} fill="${escapeXml(params.fgColor)}">${safeText}</text>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${defs}${bgRect}${badgeSvg}${textLayers}</svg>`;
}

export const AlphabetConverterTool: React.FC<AlphabetConverterToolProps> = ({
  onSendToResizer,
  onAddToPdf,
}) => {
  const [mode, setMode] = useState<ConverterMode>('3d');
  const [text, setText] = useState<string>('DS');

  // 2D settings
  const [style2d, setStyle2d] = useState<Style2D>('pop');
  const [shape2d, setShape2d] = useState<Shape2D>('rounded');
  const [font2d, setFont2d] = useState<Font2DId>('display');
  const [fgColor, setFgColor] = useState<string>('#FFFFFF');
  const [accentColor, setAccentColor] = useState<string>('#2563EB');
  const [bgColor, setBgColor] = useState<string>('#FAFAFA');
  const [transparent2d, setTransparent2d] = useState<boolean>(false);

  // 3D settings
  const [style3d, setStyle3d] = useState<Style3D>('twotone');
  const [finish3dId, setFinish3dId] = useState<string>('gold');
  const [extrudeDepth, setExtrudeDepth] = useState<number>(0.38);
  const [bevelSize, setBevelSize] = useState<number>(0.032);
  const [spacing, setSpacing] = useState<number>(0.14);
  const [lighting, setLighting] = useState<LightingPresetId>('studio');
  const [lightAngle, setLightAngle] = useState<number>(38);
  const [backdrop, setBackdrop] = useState<BackdropPresetId>('light');
  const [autoSpin, setAutoSpin] = useState<boolean>(false);
  const [dockTab, setDockTab] = useState<'style' | 'light' | 'camera'>('style');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);

  const canvas2dRef = useRef<HTMLCanvasElement>(null);
  const mount3dRef = useRef<HTMLDivElement>(null);

  const cfg3dRef = useRef({
    text,
    style3d,
    finish3dId,
    extrudeDepth,
    bevelSize,
    spacing,
    lighting,
    lightAngle,
    backdrop,
    autoSpin,
  });
  cfg3dRef.current = {
    text,
    style3d,
    finish3dId,
    extrudeDepth,
    bevelSize,
    spacing,
    lighting,
    lightAngle,
    backdrop,
    autoSpin,
  };

  const engineRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    keyLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    rimLight: THREE.DirectionalLight;
    floorMesh: THREE.Mesh;
    shadowMat: THREE.MeshBasicMaterial;
    contentGroup: THREE.Group | null;
    camTransitionActive: boolean;
    autoSpinActive: boolean;
    requestRender: () => void;
    rebuildText: () => void;
    applyAtmosphere: () => void;
  } | null>(null);

  const selectedFont = useMemo(
    () => FONTS_2D.find((f) => f.id === font2d) ?? FONTS_2D[0],
    [font2d]
  );

  // Render crisp 2D Canvas preview
  useEffect(() => {
    if (mode !== '2d') return;
    const canvas = canvas2dRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 1024;
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    if (!transparent2d) {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, size, size);
    }

    // Badge shape
    if (shape2d === 'circle') {
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.arc(cx, cy, 420, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape2d === 'rounded') {
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.roundRect(102, 102, 820, 820, 160);
      ctx.fill();
    } else if (shape2d === 'hex') {
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i - Math.PI / 2;
        const px = cx + Math.cos(ang) * 430;
        const py = cy + Math.sin(ang) * 430;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }

    const display = (text || 'A').slice(0, 12);
    const len = Math.max(1, display.trim().length);
    const fontSize = Math.round(len === 1 ? 520 : len === 2 ? 360 : len <= 4 ? 230 : len <= 6 ? 165 : 120);
    ctx.font = selectedFont.css.replace('%s', `${fontSize}px`);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (style2d === 'gradient') {
      const g = ctx.createLinearGradient(cx - 280, cy - 260, cx + 280, cy + 260);
      g.addColorStop(0, fgColor);
      g.addColorStop(1, accentColor === fgColor ? '#2563EB' : accentColor);
      ctx.fillStyle = g;
      ctx.fillText(display, cx, cy, 780);
    } else if (style2d === 'shadow') {
      ctx.fillStyle = '#09090B';
      for (let i = 20; i >= 1; i--) {
        ctx.globalAlpha = 0.08;
        ctx.fillText(display, cx + i * 3, cy + i * 3, 780);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = fgColor;
      ctx.fillText(display, cx, cy, 780);
    } else if (style2d === 'pop') {
      ctx.fillStyle = shape2d === 'none' ? accentColor : '#0F172A';
      ctx.fillText(display, cx + 18, cy + 18, 780);
      ctx.fillStyle = shape2d === 'none' ? '#18181B' : 'rgba(255,255,255,0.45)';
      ctx.fillText(display, cx + 9, cy + 9, 780);
      ctx.fillStyle = fgColor;
      ctx.fillText(display, cx, cy, 780);
    } else if (style2d === 'outline') {
      ctx.lineWidth = 14;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = fgColor;
      ctx.strokeText(display, cx, cy, 780);
    } else {
      ctx.fillStyle = fgColor;
      ctx.fillText(display, cx, cy, 780);
    }
  }, [mode, text, style2d, shape2d, selectedFont, fgColor, accentColor, bgColor, transparent2d]);

  // Keyboard shortcut 'H' in 3D mode to toggle bottom dock
  useEffect(() => {
    if (mode !== '3d') return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'h' || e.key === 'H') setDockCollapsed((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode]);

  // Initialize Three.js WebGL Stage whenever 3D mode is active
  useEffect(() => {
    if (mode !== '3d') return;
    const container = mount3dRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(360, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(2.3, 1.85, 4.4);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const hemiLight = new THREE.HemisphereLight('#DCEBFF', '#C5C2BC', 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF8F0', 2.2);
    keyLight.position.set(4.0, 5.2, 4.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#9CC4FF', 0.9);
    rimLight.position.set(-4.0, 3.0, -4.0);
    scene.add(rimLight);

    const floorGeo = new THREE.CircleGeometry(14, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#ECEEF1',
      roughness: 0.94,
      metalness: 0.0,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.receiveShadow = true;
    floorMesh.position.y = -0.004;
    scene.add(floorMesh);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(5.2, 2.8);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.34,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.position.y = 0.004;
    scene.add(shadowMesh);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.95, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.8;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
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
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        renderDirty = false;

        const eng = engineRef.current;
        let keepGoing = false;

        if (eng?.camTransitionActive) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _goalPos.x, 7, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _goalPos.y, 7, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _goalPos.z, 7, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _goalTarget.x, 7, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _goalTarget.y, 7, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _goalTarget.z, 7, dt);
          const dist =
            camera.position.distanceTo(_goalPos) + controls.target.distanceTo(_goalTarget);
          if (dist < 0.015) {
            camera.position.copy(_goalPos);
            controls.target.copy(_goalTarget);
            eng.camTransitionActive = false;
          } else {
            keepGoing = true;
          }
        }

        if (eng?.autoSpinActive && !isSoftwareGl && eng.contentGroup) {
          eng.contentGroup.rotation.y += dt * 0.55;
          keepGoing = true;
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || keepGoing)) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const disposeGroup = (grp: THREE.Group) => {
      grp.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((m) => m.dispose());
        }
      });
    };

    const rebuildText = () => {
      const eng = engineRef.current;
      if (!eng) return;
      const cfg = cfg3dRef.current;
      const prevYRot = eng.contentGroup ? eng.contentGroup.rotation.y : 0;

      if (eng.contentGroup) {
        disposeGroup(eng.contentGroup);
        scene.remove(eng.contentGroup);
        eng.contentGroup = null;
      }

      const fin = FINISHES_3D.find((f) => f.id === cfg.finish3dId) ?? FINISHES_3D[0];
      const frontMat = new THREE.MeshStandardMaterial({
        color: fin.front,
        metalness: fin.metalness,
        roughness: fin.roughness,
      });
      const sideMat = new THREE.MeshStandardMaterial({
        color: cfg.style3d === 'solid' ? fin.front : fin.side,
        metalness: cfg.style3d === 'solid' ? fin.metalness : fin.sideMetalness,
        roughness: cfg.style3d === 'solid' ? fin.roughness + 0.08 : fin.sideRoughness,
      });

      const wrapper = new THREE.Group();
      const built = buildExtrudedTextGroup({
        text: cfg.text || 'A',
        depth: cfg.extrudeDepth,
        bevelSize: cfg.bevelSize,
        spacing: cfg.spacing,
        frontMaterial: frontMat,
        sideMaterial: sideMat,
      });

      // Normalize width so 1 letter or 8 letters always frame heroically
      const fitScale = Math.min(1.65, 3.1 / Math.max(1.2, built.totalWidth));
      built.group.scale.setScalar(fitScale);
      built.group.position.y = cfg.style3d === 'plaque' || cfg.style3d === 'ring' ? 0.56 : 0.34;
      wrapper.add(built.group);

      if (cfg.style3d === 'plaque') {
        const plaqueW = Math.min(4.0, Math.max(2.1, built.totalWidth * fitScale + 0.85));
        const plaqueH = 2.05;
        const plaqueMat = new THREE.MeshStandardMaterial({
          color: fin.id === 'obsidian' ? '#F4F4F5' : '#181A1F',
          roughness: 0.42,
          metalness: 0.35,
        });
        const rimMat = new THREE.MeshStandardMaterial({
          color: fin.front,
          metalness: fin.metalness,
          roughness: fin.roughness,
        });
        const plate = new THREE.Mesh(new THREE.BoxGeometry(plaqueW, plaqueH, 0.18), plaqueMat);
        plate.position.set(0, plaqueH / 2 + 0.14, -cfg.extrudeDepth * fitScale * 0.5 - 0.07);
        plate.castShadow = true;
        plate.receiveShadow = true;
        const base = new THREE.Mesh(new THREE.BoxGeometry(plaqueW + 0.12, 0.14, 0.55), rimMat);
        base.position.set(0, 0.07, -0.04);
        base.castShadow = true;
        base.receiveShadow = true;
        wrapper.add(plate, base);
      } else if (cfg.style3d === 'ring') {
        const ringMat = new THREE.MeshStandardMaterial({
          color: fin.side,
          metalness: fin.sideMetalness,
          roughness: fin.sideRoughness,
        });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.09, 24, 64), ringMat);
        ring.position.set(0, 1.38, -0.06);
        ring.castShadow = true;
        ring.receiveShadow = true;
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.06, 0.12, 40), ringMat);
        base.position.set(0, 0.06, -0.06);
        base.castShadow = true;
        base.receiveShadow = true;
        built.group.position.y = 0.88;
        wrapper.add(ring, base);
      } else {
        // Sleek grounded low plinth bar under floating 3D letters
        const barW = Math.min(4.0, Math.max(1.5, built.totalWidth * fitScale + 0.45));
        const barMat = new THREE.MeshStandardMaterial({
          color: fin.side,
          metalness: Math.min(0.85, fin.sideMetalness),
          roughness: Math.max(0.28, fin.sideRoughness),
        });
        const bar = new THREE.Mesh(new THREE.BoxGeometry(barW, 0.1, 0.72), barMat);
        bar.position.y = 0.05;
        bar.castShadow = true;
        bar.receiveShadow = true;
        wrapper.add(bar);
      }

      if (eng.autoSpinActive) wrapper.rotation.y = prevYRot;
      eng.contentGroup = wrapper;
      scene.add(wrapper);
      requestRender();
    };

    const applyAtmosphere = () => {
      const cfg = cfg3dRef.current;
      const lightSpec = LIGHTING_PRESETS.find((l) => l.id === cfg.lighting) ?? LIGHTING_PRESETS[0];
      const bgSpec = BACKDROP_PRESETS.find((b) => b.id === cfg.backdrop) ?? BACKDROP_PRESETS[0];

      const rad = THREE.MathUtils.degToRad(cfg.lightAngle);
      keyLight.color.set(lightSpec.keyColor);
      keyLight.intensity = lightSpec.keyIntensity;
      keyLight.position.set(Math.sin(rad) * 5.4, 5.2, Math.cos(rad) * 5.4);

      hemiLight.color.set(lightSpec.hemiSky);
      hemiLight.groundColor.set(lightSpec.hemiGround);
      hemiLight.intensity = lightSpec.hemiIntensity;
      rimLight.color.set(lightSpec.rimColor);
      rimLight.intensity = lightSpec.rimIntensity;
      renderer.toneMappingExposure = lightSpec.exposure;

      if (bgSpec.hex) {
        scene.background = new THREE.Color(bgSpec.hex);
        scene.fog = new THREE.Fog(bgSpec.fogHex, 9.5, 24);
        floorMesh.visible = true;
        floorMat.color.set(bgSpec.id === 'charcoal' ? '#1B1E24' : bgSpec.hex);
        shadowMat.opacity = bgSpec.shadowOpacity;
      } else {
        scene.background = null;
        scene.fog = null;
        renderer.setClearColor(0x000000, 0);
        floorMesh.visible = false;
        shadowMat.opacity = bgSpec.shadowOpacity;
      }
      requestRender();
    };

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      if (engineRef.current) engineRef.current.camTransitionActive = false;
    });

    engineRef.current = {
      renderer,
      scene,
      camera,
      controls,
      keyLight,
      hemiLight,
      rimLight,
      floorMesh,
      shadowMat,
      contentGroup: null,
      camTransitionActive: false,
      autoSpinActive: false,
      requestRender,
      rebuildText,
      applyAtmosphere,
    };

    applyAtmosphere();
    rebuildText();
    if (!isSoftwareGl) renderer.compile(scene, camera);

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const nw = Math.max(300, container.clientWidth);
      const nh = Math.max(320, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
      requestRender();
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      const eng = engineRef.current;
      if (eng?.contentGroup) disposeGroup(eng.contentGroup);
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
      engineRef.current = null;
    };
  }, [mode]);

  useEffect(() => {
    if (mode === '3d') engineRef.current?.rebuildText();
  }, [mode, text, style3d, finish3dId, extrudeDepth, bevelSize, spacing]);

  useEffect(() => {
    if (mode === '3d') engineRef.current?.applyAtmosphere();
  }, [mode, lighting, lightAngle, backdrop]);

  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || mode !== '3d') return;
    eng.autoSpinActive = autoSpin;
    if (autoSpin) eng.requestRender();
  }, [mode, autoSpin]);

  const moveCameraTo = useCallback((id: CameraPresetId) => {
    const eng = engineRef.current;
    if (!eng) return;
    const p = CAMERA_PRESETS[id];
    _goalPos.set(...p.pos);
    _goalTarget.set(p.target[0], 0.95, p.target[2]);
    eng.camTransitionActive = true;
    eng.requestRender();
  }, []);

  const export2DPng = async (dest: 'download' | 'resizer' | 'pdf') => {
    const canvas = canvas2dRef.current;
    if (!canvas) return;
    const blob = await canvasToBlobAsync(canvas, 'image/png');
    const filename = `${sanitizeFileSlug(text || 'letter', 'letter')}-2d.png`;
    if (dest === 'download') {
      triggerBlobDownload(blob, filename);
    } else {
      const url = URL.createObjectURL(blob);
      if (dest === 'resizer') onSendToResizer(url, filename);
      else onAddToPdf(url, filename);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }
  };

  const export2DSvg = () => {
    const svg = build2DArtworkSvg({
      text,
      style: style2d,
      shape: shape2d,
      fontCss: selectedFont.css,
      fgColor,
      accentColor,
      bgColor,
      transparent: transparent2d,
    });
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    triggerBlobDownload(blob, `${sanitizeFileSlug(text || 'letter', 'letter')}-2d.svg`);
  };

  const export3DPng = async (dest: 'download' | 'alpha' | 'resizer' | 'pdf') => {
    const eng = engineRef.current;
    if (!eng) return;
    setExporting(true);
    try {
      const transparent = dest === 'alpha';
      const prevBg = eng.scene.background;
      const prevFog = eng.scene.fog;
      const prevFloor = eng.floorMesh.visible;
      const prevAlpha = eng.renderer.getClearAlpha();

      if (transparent) {
        eng.scene.background = null;
        eng.scene.fog = null;
        eng.floorMesh.visible = false;
        eng.renderer.setClearColor(0x000000, 0);
      }

      eng.renderer.render(eng.scene, eng.camera);
      const blob = await new Promise<Blob | null>((resolve) =>
        eng.renderer.domElement.toBlob((b) => resolve(b), 'image/png')
      );

      if (transparent) {
        eng.scene.background = prevBg;
        eng.scene.fog = prevFog;
        eng.floorMesh.visible = prevFloor;
        eng.renderer.setClearColor(0x000000, prevAlpha);
        eng.renderer.render(eng.scene, eng.camera);
      }

      if (!blob) return;
      const filename = `${sanitizeFileSlug(text || 'letter', 'letter')}-3d${transparent ? '-alpha' : ''}.png`;
      if (dest === 'download' || dest === 'alpha') {
        triggerBlobDownload(blob, filename);
      } else {
        const url = URL.createObjectURL(blob);
        if (dest === 'resizer') onSendToResizer(url, filename);
        else onAddToPdf(url, filename);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
      {/* Shared Top Control Header */}
      <div className="px-4 sm:px-5 py-3 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#18181B] inline-flex items-center gap-1.5">
              <Type className="w-4 h-4 text-[#2563EB]" />
              Alphabet to 2D &amp; 3D Converter
            </h2>
            <p className="text-[11px] text-[#71717A] hidden sm:block">
              {mode === '3d'
                ? 'Type A–Z or digits (0–9) · Drag to orbit · Press H to hide controls'
                : 'Turn letters, monograms, or words into PNG & scalable SVG graphics'}
            </p>
          </div>

          <input
            type="text"
            value={text}
            maxLength={mode === '3d' ? 10 : 12}
            onChange={(e) => setText(e.target.value)}
            placeholder="A, DS, 2026..."
            aria-label="Letters or short text"
            className="w-36 sm:w-44 px-3 py-1.5 text-sm font-semibold tracking-wide border border-[#E4E4E7] rounded-lg bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#2563EB]"
          />

          <div className="flex items-center gap-1 p-0.5 bg-[#F4F4F5] rounded-lg">
            {(
              [
                { id: '2d', label: '2D Graphic', Icon: Layers },
                { id: '3d', label: '3D Extrude', Icon: Box },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                  mode === id ? 'bg-white text-[#18181B] shadow-2xs' : 'text-[#52525B]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-[#2563EB]" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === '2d' ? (
            <>
              <button
                type="button"
                onClick={() => void export2DPng('download')}
                className="px-3.5 py-2 min-h-[38px] text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                PNG
              </button>
              <button
                type="button"
                onClick={export2DSvg}
                className="px-3 py-2 min-h-[38px] text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] rounded-lg cursor-pointer"
              >
                SVG
              </button>
              <button
                type="button"
                onClick={() => void export2DPng('pdf')}
                className="px-3 py-2 min-h-[38px] text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                PDF
              </button>
              <button
                type="button"
                onClick={() => void export2DPng('resizer')}
                className="px-3 py-2 min-h-[38px] text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                Resizer
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void export3DPng('download')}
                className="px-3.5 py-2 min-h-[38px] text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export PNG
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void export3DPng('alpha')}
                className="px-3 py-2 min-h-[38px] text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] rounded-lg cursor-pointer"
              >
                Alpha PNG
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void export3DPng('pdf')}
                className="px-3 py-2 min-h-[38px] text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                PDF
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void export3DPng('resizer')}
                className="px-3 py-2 min-h-[38px] text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                Resizer
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* 2D ALPHABET GRAPHIC MODE */}
      {mode === '2d' && (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-4 p-5 border-b lg:border-b-0 lg:border-r border-[#E4E4E7] space-y-5">
            <div>
              <label className="block text-xs font-medium text-[#3F3F46] mb-2">2D Style</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'flat', label: 'Flat' },
                    { id: 'pop', label: 'Offset Pop' },
                    { id: 'shadow', label: 'Long Shadow' },
                    { id: 'gradient', label: 'Gradient' },
                    { id: 'outline', label: 'Outline' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStyle2d(s.id)}
                    className={`px-2 py-2 min-h-[36px] text-xs font-medium rounded-lg border cursor-pointer ${
                      style2d === s.id
                        ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#18181B]'
                        : 'border-[#E4E4E7] text-[#52525B]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3F3F46] mb-2">Badge Shape</label>
              <div className="grid grid-cols-4 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
                {(
                  [
                    { id: 'none', label: 'None' },
                    { id: 'circle', label: 'Circle' },
                    { id: 'rounded', label: 'Square' },
                    { id: 'hex', label: 'Hex' },
                  ] as const
                ).map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => setShape2d(sh.id)}
                    className={`py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      shape2d === sh.id ? 'bg-white text-[#18181B] shadow-2xs' : 'text-[#52525B]'
                    }`}
                  >
                    {sh.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3F3F46] mb-2">Font Family</label>
              <select
                value={font2d}
                onChange={(e) => setFont2d(e.target.value as Font2DId)}
                className="w-full px-3 py-2 text-xs border border-[#E4E4E7] rounded-lg bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#2563EB]"
              >
                {FONTS_2D.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <label className="block text-[11px] font-medium text-[#52525B]">
                Letters
                <input
                  type="color"
                  value={fgColor}
                  onChange={(e) => setFgColor(e.target.value)}
                  className="mt-1 w-full h-9 rounded border border-[#E4E4E7] cursor-pointer"
                />
              </label>
              <label className="block text-[11px] font-medium text-[#52525B]">
                Badge / Accent
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="mt-1 w-full h-9 rounded border border-[#E4E4E7] cursor-pointer"
                />
              </label>
              <label className="block text-[11px] font-medium text-[#52525B]">
                Canvas BG
                <input
                  type="color"
                  value={bgColor}
                  disabled={transparent2d}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="mt-1 w-full h-9 rounded border border-[#E4E4E7] cursor-pointer disabled:opacity-40"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={() => setTransparent2d((v) => !v)}
              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              {transparent2d ? 'Use Solid Background' : 'Make Background Transparent'}
            </button>
          </div>

          <div className="lg:col-span-8 checker-grid p-6 flex items-center justify-center min-h-[460px]">
            <canvas
              ref={canvas2dRef}
              width={1024}
              height={1024}
              className="w-full max-w-[440px] aspect-square rounded-xl border border-[#E4E4E7] shadow-md"
            />
          </div>
        </div>
      )}

      {/* 3D ALPHABET EXTRUDE STUDIO */}
      {mode === '3d' && (
        <div
          className={`relative w-full h-[540px] sm:h-[620px] overflow-hidden ${
            backdrop === 'transparent' ? 'checker-grid' : 'bg-[#F2F3F5]'
          }`}
        >
          <div ref={mount3dRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

          {/* Collapsible Bottom Control Dock (solid surface, zero backdrop-blur over WebGL) */}
          <div
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center"
            style={{ width: 'min(900px, 95%)' }}
          >
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="px-3 py-1 bg-white/95 border border-b-0 border-[#E4E4E7] rounded-t-lg text-[11px] font-medium text-[#3F3F46] hover:text-[#18181B] inline-flex items-center gap-1 shadow-xs cursor-pointer"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  Show Controls
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  Hide Controls
                </>
              )}
            </button>

            {!dockCollapsed && (
              <div className="w-full bg-white/95 border border-[#E4E4E7] rounded-xl shadow-lg p-3 sm:p-4 space-y-3">
                <div className="flex items-center gap-1 p-0.5 bg-[#F4F4F5] rounded-lg w-fit">
                  {(
                    [
                      { id: 'style', label: '3D Style & Finish', Icon: Box },
                      { id: 'light', label: 'Light & Stage', Icon: Sun },
                      { id: 'camera', label: 'Camera', Icon: Camera },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDockTab(id)}
                      className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                        dockTab === id ? 'bg-white text-[#18181B] shadow-2xs' : 'text-[#52525B]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span className="hidden sm:inline">{label}</span>
                    </button>
                  ))}
                </div>

                {dockTab === 'style' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'twotone', label: 'Two-Tone Bevel' },
                          { id: 'solid', label: 'Solid Metal' },
                          { id: 'plaque', label: 'Standing Plaque' },
                          { id: 'ring', label: 'Crest Ring' },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setStyle3d(st.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                            style3d === st.id
                              ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#18181B]'
                              : 'border-[#E4E4E7] text-[#52525B]'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                      <div className="flex items-center gap-1.5 ml-auto">
                        {FINISHES_3D.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            title={f.label}
                            onClick={() => setFinish3dId(f.id)}
                            style={{ backgroundColor: f.front }}
                            className={`w-6 h-6 rounded-full border cursor-pointer ${
                              finish3dId === f.id
                                ? 'border-[#2563EB] ring-2 ring-[#2563EB]/30'
                                : 'border-[#D4D4D8]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <label className="block text-[11px] text-[#52525B]">
                        <div className="flex justify-between mb-0.5">
                          <span>3D Depth</span>
                          <span className="font-mono">{extrudeDepth.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0.12}
                          max={0.85}
                          step={0.02}
                          value={extrudeDepth}
                          onChange={(e) => setExtrudeDepth(parseFloat(e.target.value))}
                          className="w-full accent-[#2563EB] cursor-pointer"
                        />
                      </label>
                      <label className="block text-[11px] text-[#52525B]">
                        <div className="flex justify-between mb-0.5">
                          <span>Bevel Edge</span>
                          <span className="font-mono">{bevelSize.toFixed(3)}</span>
                        </div>
                        <input
                          type="range"
                          min={0.008}
                          max={0.075}
                          step={0.002}
                          value={bevelSize}
                          onChange={(e) => setBevelSize(parseFloat(e.target.value))}
                          className="w-full accent-[#2563EB] cursor-pointer"
                        />
                      </label>
                      <label className="block text-[11px] text-[#52525B]">
                        <div className="flex justify-between mb-0.5">
                          <span>Spacing</span>
                          <span className="font-mono">{spacing.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0.04}
                          max={0.4}
                          step={0.02}
                          value={spacing}
                          onChange={(e) => setSpacing(parseFloat(e.target.value))}
                          className="w-full accent-[#2563EB] cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {dockTab === 'light' && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                    <div className="sm:col-span-5 flex flex-wrap gap-1.5">
                      {LIGHTING_PRESETS.map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => setLighting(l.id)}
                          className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md border cursor-pointer ${
                            lighting === l.id
                              ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#18181B]'
                              : 'border-[#E4E4E7] text-[#52525B]'
                          }`}
                        >
                          {l.label}
                        </button>
                      ))}
                    </div>
                    <div className="sm:col-span-4 flex items-center gap-1.5">
                      <span className="text-[11px] text-[#52525B] mr-1">Stage</span>
                      {BACKDROP_PRESETS.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          title={b.label}
                          onClick={() => setBackdrop(b.id)}
                          style={b.hex ? { backgroundColor: b.swatch } : undefined}
                          className={`w-6 h-6 rounded-md border cursor-pointer ${
                            b.hex ? '' : 'checker-grid'
                          } ${
                            backdrop === b.id
                              ? 'border-[#2563EB] ring-2 ring-[#2563EB]/30'
                              : 'border-[#D4D4D8]'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="sm:col-span-3 flex items-center gap-2">
                      <span className="text-[11px] text-[#52525B] shrink-0">Angle</span>
                      <input
                        type="range"
                        min={-120}
                        max={120}
                        value={lightAngle}
                        onChange={(e) => setLightAngle(parseInt(e.target.value, 10))}
                        className="w-full accent-[#2563EB] cursor-pointer"
                      />
                    </div>
                  </div>
                )}

                {dockTab === 'camera' && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((cid) => (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => moveCameraTo(cid)}
                          className="px-3 py-1.5 text-xs font-medium border border-[#E4E4E7] hover:border-[#2563EB] rounded-lg cursor-pointer"
                        >
                          {CAMERA_PRESETS[cid].label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setAutoSpin((v) => !v)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                        autoSpin
                          ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#18181B]'
                          : 'border-[#E4E4E7] text-[#52525B]'
                      }`}
                    >
                      {autoSpin ? 'Stop Spin' : 'Auto-Spin 3D'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
