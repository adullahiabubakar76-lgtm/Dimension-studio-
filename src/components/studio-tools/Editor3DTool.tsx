import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  FlipHorizontal,
  FlipVertical,
  RotateCcw,
  RotateCw,
  Sliders,
  Sun,
  Upload,
} from 'lucide-react';
import { SourceImageItem } from '../../types/studio';
import { loadImageElement } from '../../utils/imageResizer';
import {
  convertHeicFileIfNeeded,
  sanitizeFileSlug,
  triggerBlobDownload,
} from '../../utils/studioTools';
import {
  BACKDROP_PRESETS,
  CAMERA_PRESETS,
  CameraPresetId,
  DEFAULT_PHOTO_EDITS,
  DEFAULT_SCENE_3D,
  FRAME_FINISHES,
  LIGHTING_PRESETS,
  MODEL_MODES,
  PHOTO_LOOK_PRESETS,
  PhotoEditParams,
  Scene3DParams,
} from './editor3d/types';
import {
  createContactShadowTexture,
  createMicroGrainTexture,
  renderEditedPhotoCanvas,
} from './editor3d/photoPipeline';
import { buildPhoto3DModel, disposeModelGroup } from './editor3d/sceneModels';

interface Editor3DToolProps {
  sources: SourceImageItem[];
  activeSource: SourceImageItem | undefined;
  onSelectSource: (id: string) => void;
  onSendToResizer: (url: string, name: string) => void;
  onAddToPdf: (url: string, name: string) => void;
}

type DockTab = 'model' | 'photo' | 'light' | 'view';

// Module-scope reusable vectors (zero GC allocations during render transitions)
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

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

export const Editor3DTool: React.FC<Editor3DToolProps> = ({
  sources,
  activeSource,
  onSelectSource,
  onSendToResizer,
  onAddToPdf,
}) => {
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [localName, setLocalName] = useState<string>('photo.jpg');
  const [edits, setEdits] = useState<PhotoEditParams>(DEFAULT_PHOTO_EDITS);
  const [sceneCfg, setSceneCfg] = useState<Scene3DParams>(DEFAULT_SCENE_3D);
  const [dockTab, setDockTab] = useState<DockTab>('model');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const localUrlRef = useRef<string | null>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);
  const editedCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Refs bridging React state into the single persistent Three.js lifecycle
  const engineRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    keyLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    rimLight: THREE.DirectionalLight;
    floorMesh: THREE.Mesh;
    shadowMesh: THREE.Mesh;
    shadowMat: THREE.MeshBasicMaterial;
    grainTex: THREE.CanvasTexture;
    photoTex: THREE.CanvasTexture | null;
    modelGroup: THREE.Group | null;
    isSoftwareGl: boolean;
    camTransitionActive: boolean;
    autoOrbitActive: boolean;
    requestRender: () => void;
    rebuildModel: () => void;
    applySceneAtmosphere: () => void;
  } | null>(null);

  const sceneCfgRef = useRef<Scene3DParams>(sceneCfg);
  sceneCfgRef.current = sceneCfg;

  const effectiveUrl = localUrl || activeSource?.url || '';
  const effectiveName = localUrl ? localName : activeSource?.name || 'studio-3d';

  useEffect(() => {
    return () => {
      if (localUrlRef.current) URL.revokeObjectURL(localUrlRef.current);
    };
  }, []);

  // Keyboard shortcut 'H' to collapse/expand bottom dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Initialize Three.js WebGL stage once
  useEffect(() => {
    const container = mountRef.current;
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
    camera.position.set(...CAMERA_PRESETS.hero.pos);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const hemiLight = new THREE.HemisphereLight('#DCEBFF', '#C5C2BC', 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF8F0', 2.2);
    keyLight.position.set(3.8, 5.2, 4.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -4.2;
    keyLight.shadow.camera.right = 4.2;
    keyLight.shadow.camera.top = 4.2;
    keyLight.shadow.camera.bottom = -4.2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#9CC4FF', 0.85);
    rimLight.position.set(-4.0, 3.2, -4.2);
    scene.add(rimLight);

    // Subtle matte shadow-catching floor plane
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

    // Grounded soft radial contact shadow plane
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(4.4, 3.2);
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

    const grainTex = createMicroGrainTexture();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.hero.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.0;
    controls.maxDistance = 12.0;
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
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, 7, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, 7, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, 7, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, 7, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, 7, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, 7, dt);
          const dist =
            camera.position.distanceTo(_camGoalPos) + controls.target.distanceTo(_camGoalTarget);
          if (dist < 0.015) {
            camera.position.copy(_camGoalPos);
            controls.target.copy(_camGoalTarget);
            eng.camTransitionActive = false;
          } else {
            keepGoing = true;
          }
        }

        if (eng?.autoOrbitActive && !isSoftwareGl && eng.modelGroup) {
          eng.modelGroup.rotation.y += dt * 0.48;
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

    const applySceneAtmosphere = () => {
      const cfg = sceneCfgRef.current;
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

    const rebuildModel = () => {
      const eng = engineRef.current;
      if (!eng) return;
      const editedCanvas = editedCanvasRef.current;
      if (!editedCanvas) return;

      const prevYRot = eng.modelGroup ? eng.modelGroup.rotation.y : 0;
      if (eng.modelGroup) {
        disposeModelGroup(eng.modelGroup, new Set([grainTex]));
        scene.remove(eng.modelGroup);
        eng.modelGroup = null;
      }

      if (eng.photoTex) {
        eng.photoTex.dispose();
        eng.photoTex = null;
      }

      const photoTex = new THREE.CanvasTexture(editedCanvas);
      photoTex.colorSpace = THREE.SRGBColorSpace;
      photoTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      photoTex.needsUpdate = true;
      eng.photoTex = photoTex;

      const cfg = sceneCfgRef.current;
      const finish = FRAME_FINISHES.find((f) => f.id === cfg.finish) ?? FRAME_FINISHES[0];
      const nextGroup = buildPhoto3DModel({
        mode: cfg.model,
        photoTexture: photoTex,
        photoCanvas: editedCanvas,
        aspect: editedCanvas.width / Math.max(1, editedCanvas.height),
        finish,
        depthScale: cfg.depth,
        gloss: cfg.gloss,
        showMatBoard: cfg.showMatBoard,
        reliefInvert: cfg.reliefInvert,
        grainTexture: grainTex,
        isSoftwareGl,
      });

      if (eng.autoOrbitActive) nextGroup.rotation.y = prevYRot;
      eng.modelGroup = nextGroup;
      scene.add(nextGroup);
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
      shadowMesh,
      shadowMat,
      grainTex,
      photoTex: null,
      modelGroup: null,
      isSoftwareGl,
      camTransitionActive: false,
      autoOrbitActive: false,
      requestRender,
      rebuildModel,
      applySceneAtmosphere,
    };

    applySceneAtmosphere();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const nextW = Math.max(300, container.clientWidth);
      const nextH = Math.max(320, container.clientHeight);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH, false);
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
      if (eng?.modelGroup) {
        disposeModelGroup(eng.modelGroup, new Set([grainTex]));
      }
      if (eng?.photoTex) eng.photoTex.dispose();
      grainTex.dispose();
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      engineRef.current = null;
    };
  }, []);

  // Load source image & rebuild edited texture + 3D model
  useEffect(() => {
    if (!effectiveUrl) return;
    let cancelled = false;

    loadImageElement(effectiveUrl)
      .then((img) => {
        if (cancelled) return;
        loadedImgRef.current = img;
        editedCanvasRef.current = renderEditedPhotoCanvas(img, edits, 1536);
        engineRef.current?.rebuildModel();
      })
      .catch(() => {
        // Ignore transient image load error
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveUrl]);

  // Re-grade 2D photo texture whenever photo edits change
  useEffect(() => {
    const img = loadedImgRef.current;
    if (!img) return;
    editedCanvasRef.current = renderEditedPhotoCanvas(img, edits, 1536);
    engineRef.current?.rebuildModel();
  }, [edits]);

  // Rebuild 3D geometry/material when model params change
  useEffect(() => {
    engineRef.current?.rebuildModel();
  }, [
    sceneCfg.model,
    sceneCfg.finish,
    sceneCfg.depth,
    sceneCfg.gloss,
    sceneCfg.showMatBoard,
    sceneCfg.reliefInvert,
  ]);

  // Update lighting, exposure & backdrop atmosphere
  useEffect(() => {
    engineRef.current?.applySceneAtmosphere();
  }, [sceneCfg.lighting, sceneCfg.lightAngle, sceneCfg.backdrop]);

  // Sync auto-orbit
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.autoOrbitActive = sceneCfg.autoOrbit;
    if (sceneCfg.autoOrbit) eng.requestRender();
  }, [sceneCfg.autoOrbit]);

  const moveCameraTo = useCallback((presetId: CameraPresetId) => {
    const eng = engineRef.current;
    if (!eng) return;
    const preset = CAMERA_PRESETS[presetId];
    _camGoalPos.set(...preset.pos);
    _camGoalTarget.set(...preset.target);
    eng.camTransitionActive = true;
    eng.requestRender();
  }, []);

  const handleUploadPhoto = async (file: File) => {
    const ready = await convertHeicFileIfNeeded(file);
    if (localUrlRef.current) URL.revokeObjectURL(localUrlRef.current);
    const url = URL.createObjectURL(ready);
    localUrlRef.current = url;
    setLocalUrl(url);
    setLocalName(ready.name);
  };

  // Synchronous canvas render right before toBlob() so buffer is always crisp
  const captureSnapshotBlob = async (transparent: boolean): Promise<Blob | null> => {
    const eng = engineRef.current;
    if (!eng) return null;

    const prevBg = eng.scene.background;
    const prevFog = eng.scene.fog;
    const prevFloor = eng.floorMesh.visible;
    const prevClearAlpha = eng.renderer.getClearAlpha();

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
      eng.renderer.setClearAlpha(prevClearAlpha);
      eng.renderer.render(eng.scene, eng.camera);
    }

    return blob;
  };

  const handleExport = async (target: 'download' | 'alpha' | 'resizer' | 'pdf') => {
    setExporting(true);
    try {
      const blob = await captureSnapshotBlob(target === 'alpha');
      if (!blob) return;
      const slug = sanitizeFileSlug(effectiveName, 'dimension-3d');
      const filename = `${slug}-3d-${sceneCfg.model}${target === 'alpha' ? '-alpha' : ''}.png`;

      if (target === 'download' || target === 'alpha') {
        triggerBlobDownload(blob, filename);
      } else {
        const tempUrl = URL.createObjectURL(blob);
        if (target === 'resizer') {
          onSendToResizer(tempUrl, filename);
        } else {
          onAddToPdf(tempUrl, filename);
        }
        setTimeout(() => URL.revokeObjectURL(tempUrl), 1500);
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadPhoto(f);
          e.target.value = '';
        }}
      />

      {/* Minimal Top Studio Bar (outside canvas area so viewport stays clear) */}
      <div className="px-4 sm:px-5 py-3 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div>
            <h2 className="text-sm font-semibold text-[#18181B] inline-flex items-center gap-1.5">
              <Box className="w-4 h-4 text-[#2563EB]" />
              3D Photo Editor
            </h2>
            <p className="text-[11px] text-[#71717A] hidden sm:block">
              Drag to orbit · Scroll to zoom · Press H to hide controls
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {sources.slice(0, 5).map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => {
                  setLocalUrl(null);
                  onSelectSource(src.id);
                }}
                title={src.name}
                className={`w-8 h-8 rounded-md overflow-hidden border shrink-0 cursor-pointer ${
                  !localUrl && src.id === activeSource?.id
                    ? 'border-[#2563EB] ring-2 ring-[#2563EB]/25'
                    : 'border-[#E4E4E7]'
                }`}
              >
                <img
                  src={src.url}
                  alt={src.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 h-8 text-[11px] font-medium border border-[#E4E4E7] hover:bg-[#F4F4F5] rounded-md inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              Photo
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport('download')}
            className="px-3.5 py-2 min-h-[38px] text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export PNG
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport('alpha')}
            className="px-3 py-2 min-h-[38px] text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] rounded-lg cursor-pointer"
          >
            Alpha PNG
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport('pdf')}
            className="px-3 py-2 min-h-[38px] text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] rounded-lg inline-flex items-center gap-1 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            PDF
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport('resizer')}
            className="px-3 py-2 min-h-[38px] text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] rounded-lg inline-flex items-center gap-1 cursor-pointer"
          >
            Resizer
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Unobstructed 3D Viewport with Collapsible Bottom Control Dock */}
      <div
        className={`relative w-full h-[540px] sm:h-[620px] overflow-hidden ${
          sceneCfg.backdrop === 'transparent' ? 'checker-grid' : 'bg-[#F2F3F5]'
        }`}
      >
        {/* Isolated WebGL Mount Container */}
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Collapsible Bottom Control Dock (solid surface, zero backdrop-blur over WebGL) */}
        <div
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center"
          style={{ width: 'min(920px, 95%)' }}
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
              {/* Dock Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F4F4F5] pb-2">
                <div className="flex items-center gap-1 p-0.5 bg-[#F4F4F5] rounded-lg">
                  {(
                    [
                      { id: 'model', label: '3D Model', Icon: Box },
                      { id: 'photo', label: 'Photo Edit', Icon: Sliders },
                      { id: 'light', label: 'Light & Stage', Icon: Sun },
                      { id: 'view', label: 'Camera', Icon: Camera },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDockTab(id)}
                      className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                        dockTab === id
                          ? 'bg-white text-[#18181B] shadow-2xs'
                          : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span className="hidden sm:inline">{label}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEdits(DEFAULT_PHOTO_EDITS);
                    setSceneCfg(DEFAULT_SCENE_3D);
                    moveCameraTo('hero');
                  }}
                  className="text-[11px] font-medium text-[#71717A] hover:text-[#18181B] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset All
                </button>
              </div>

              {/* TAB 1: 3D MODEL & FINISH */}
              {dockTab === 'model' && (
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {MODEL_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSceneCfg((p) => ({ ...p, model: m.id }))}
                        className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                          sceneCfg.model === m.id
                            ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#18181B]'
                            : 'border-[#E4E4E7] text-[#52525B] hover:border-[#A1A1AA]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                    <div className="sm:col-span-5 flex items-center gap-2">
                      <span className="text-[11px] font-medium text-[#52525B] shrink-0">Finish</span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {FRAME_FINISHES.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            title={f.label}
                            onClick={() => setSceneCfg((p) => ({ ...p, finish: f.id }))}
                            style={{ backgroundColor: f.color }}
                            className={`w-6 h-6 rounded-full border cursor-pointer ${
                              sceneCfg.finish === f.id
                                ? 'border-[#2563EB] ring-2 ring-[#2563EB]/30'
                                : 'border-[#D4D4D8]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="sm:col-span-4 flex items-center gap-2">
                      <span className="text-[11px] font-medium text-[#52525B] shrink-0">
                        {sceneCfg.model === 'relief' ? 'Relief Depth' : 'Thickness'}
                      </span>
                      <input
                        type="range"
                        min={0.3}
                        max={2.0}
                        step={0.05}
                        value={sceneCfg.depth}
                        onChange={(e) =>
                          setSceneCfg((p) => ({ ...p, depth: parseFloat(e.target.value) }))
                        }
                        className="w-full accent-[#2563EB] cursor-pointer"
                      />
                    </div>

                    <div className="sm:col-span-3 flex items-center justify-end gap-2">
                      {sceneCfg.model === 'frame' && (
                        <button
                          type="button"
                          onClick={() =>
                            setSceneCfg((p) => ({ ...p, showMatBoard: !p.showMatBoard }))
                          }
                          className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md border cursor-pointer ${
                            sceneCfg.showMatBoard
                              ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#18181B]'
                              : 'border-[#E4E4E7] text-[#52525B]'
                          }`}
                        >
                          Mat Board
                        </button>
                      )}
                      {sceneCfg.model === 'relief' && (
                        <button
                          type="button"
                          onClick={() =>
                            setSceneCfg((p) => ({ ...p, reliefInvert: !p.reliefInvert }))
                          }
                          className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md border cursor-pointer ${
                            sceneCfg.reliefInvert
                              ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#18181B]'
                              : 'border-[#E4E4E7] text-[#52525B]'
                          }`}
                        >
                          Invert Height
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: LIVE 2D PHOTO EDITOR */}
              {dockTab === 'photo' && (
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {PHOTO_LOOK_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setEdits((p) => ({ ...p, ...preset.patch }))}
                        className="px-2.5 py-1.5 min-h-[32px] text-[11px] font-medium border border-[#E4E4E7] hover:border-[#2563EB] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                    <div className="w-px h-5 bg-[#E4E4E7] mx-1 shrink-0" />
                    <button
                      type="button"
                      onClick={() =>
                        setEdits((p) => ({
                          ...p,
                          rotateDeg: (((p.rotateDeg + 90) % 360) as 0 | 90 | 180 | 270),
                        }))
                      }
                      title="Rotate 90°"
                      className="p-1.5 border border-[#E4E4E7] hover:bg-[#F4F4F5] rounded-md cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEdits((p) => ({ ...p, flipH: !p.flipH }))}
                      title="Flip Horizontal"
                      className="p-1.5 border border-[#E4E4E7] hover:bg-[#F4F4F5] rounded-md cursor-pointer"
                    >
                      <FlipHorizontal className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEdits((p) => ({ ...p, flipV: !p.flipV }))}
                      title="Flip Vertical"
                      className="p-1.5 border border-[#E4E4E7] hover:bg-[#F4F4F5] rounded-md cursor-pointer"
                    >
                      <FlipVertical className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <label className="block text-[11px] text-[#52525B]">
                      <div className="flex justify-between mb-0.5">
                        <span>Exposure</span>
                        <span className="font-mono">{edits.brightness}%</span>
                      </div>
                      <input
                        type="range"
                        min={55}
                        max={145}
                        value={edits.brightness}
                        onChange={(e) => setEdits((p) => ({ ...p, brightness: parseInt(e.target.value, 10) }))}
                        className="w-full accent-[#2563EB] cursor-pointer"
                      />
                    </label>
                    <label className="block text-[11px] text-[#52525B]">
                      <div className="flex justify-between mb-0.5">
                        <span>Contrast</span>
                        <span className="font-mono">{edits.contrast}%</span>
                      </div>
                      <input
                        type="range"
                        min={55}
                        max={155}
                        value={edits.contrast}
                        onChange={(e) => setEdits((p) => ({ ...p, contrast: parseInt(e.target.value, 10) }))}
                        className="w-full accent-[#2563EB] cursor-pointer"
                      />
                    </label>
                    <label className="block text-[11px] text-[#52525B]">
                      <div className="flex justify-between mb-0.5">
                        <span>Saturation</span>
                        <span className="font-mono">{edits.saturation}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={180}
                        value={edits.saturation}
                        onChange={(e) => setEdits((p) => ({ ...p, saturation: parseInt(e.target.value, 10) }))}
                        className="w-full accent-[#2563EB] cursor-pointer"
                      />
                    </label>
                    <label className="block text-[11px] text-[#52525B]">
                      <div className="flex justify-between mb-0.5">
                        <span>Warmth</span>
                        <span className="font-mono">{edits.warmth}</span>
                      </div>
                      <input
                        type="range"
                        min={-45}
                        max={45}
                        value={edits.warmth}
                        onChange={(e) => setEdits((p) => ({ ...p, warmth: parseInt(e.target.value, 10) }))}
                        className="w-full accent-[#2563EB] cursor-pointer"
                      />
                    </label>
                    <label className="block text-[11px] text-[#52525B] col-span-2 sm:col-span-1">
                      <div className="flex justify-between mb-0.5">
                        <span>Vignette</span>
                        <span className="font-mono">{edits.vignette}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={90}
                        value={edits.vignette}
                        onChange={(e) => setEdits((p) => ({ ...p, vignette: parseInt(e.target.value, 10) }))}
                        className="w-full accent-[#2563EB] cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={edits.captionText}
                      onChange={(e) => setEdits((p) => ({ ...p, captionText: e.target.value }))}
                      placeholder="Optional caption stamped on the 3D photo..."
                      className="flex-1 min-w-[180px] px-3 py-1.5 text-xs border border-[#E4E4E7] rounded-md bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEdits((p) => ({
                          ...p,
                          captionPosition: p.captionPosition === 'bottom' ? 'top' : 'bottom',
                        }))
                      }
                      className="px-2.5 py-1.5 text-[11px] font-medium border border-[#E4E4E7] rounded-md capitalize cursor-pointer"
                    >
                      Pos: {edits.captionPosition}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEdits((p) => ({
                          ...p,
                          captionStyle: p.captionStyle === 'light' ? 'dark' : 'light',
                        }))
                      }
                      className="px-2.5 py-1.5 text-[11px] font-medium border border-[#E4E4E7] rounded-md capitalize cursor-pointer"
                    >
                      Bar: {edits.captionStyle}
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 3: LIGHTING & STAGE */}
              {dockTab === 'light' && (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  <div className="sm:col-span-5 flex items-center gap-1.5 flex-wrap">
                    {LIGHTING_PRESETS.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => setSceneCfg((p) => ({ ...p, lighting: l.id }))}
                        className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md border cursor-pointer ${
                          sceneCfg.lighting === l.id
                            ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#18181B]'
                            : 'border-[#E4E4E7] text-[#52525B]'
                        }`}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>

                  <div className="sm:col-span-3 flex items-center gap-2">
                    <span className="text-[11px] text-[#52525B] shrink-0">Stage</span>
                    <div className="flex items-center gap-1.5">
                      {BACKDROP_PRESETS.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          title={b.label}
                          onClick={() => setSceneCfg((p) => ({ ...p, backdrop: b.id }))}
                          style={b.hex ? { backgroundColor: b.swatch } : undefined}
                          className={`w-6 h-6 rounded-md border cursor-pointer ${
                            b.hex ? '' : 'checker-grid'
                          } ${
                            sceneCfg.backdrop === b.id
                              ? 'border-[#2563EB] ring-2 ring-[#2563EB]/30'
                              : 'border-[#D4D4D8]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="sm:col-span-2 flex items-center gap-2">
                    <span className="text-[11px] text-[#52525B] shrink-0">Angle</span>
                    <input
                      type="range"
                      min={-120}
                      max={120}
                      value={sceneCfg.lightAngle}
                      onChange={(e) =>
                        setSceneCfg((p) => ({ ...p, lightAngle: parseInt(e.target.value, 10) }))
                      }
                      className="w-full accent-[#2563EB] cursor-pointer"
                    />
                  </div>

                  <div className="sm:col-span-2 flex items-center gap-2">
                    <span className="text-[11px] text-[#52525B] shrink-0">Sheen</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={sceneCfg.gloss}
                      onChange={(e) =>
                        setSceneCfg((p) => ({ ...p, gloss: parseInt(e.target.value, 10) }))
                      }
                      className="w-full accent-[#2563EB] cursor-pointer"
                    />
                  </div>
                </div>
              )}

              {/* TAB 4: CAMERA & ORBIT */}
              {dockTab === 'view' && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((cid) => (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => moveCameraTo(cid)}
                        className="px-3 py-1.5 min-h-[34px] text-xs font-medium border border-[#E4E4E7] hover:border-[#2563EB] rounded-lg cursor-pointer"
                      >
                        {CAMERA_PRESETS[cid].label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSceneCfg((p) => ({ ...p, autoOrbit: !p.autoOrbit }))}
                    className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-lg border cursor-pointer ${
                      sceneCfg.autoOrbit
                        ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#18181B]'
                        : 'border-[#E4E4E7] text-[#52525B]'
                    }`}
                  >
                    {sceneCfg.autoOrbit ? 'Stop Spin' : 'Auto-Spin 3D'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
