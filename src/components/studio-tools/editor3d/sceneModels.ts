import * as THREE from 'three';
import { FrameFinishSpec, Model3DMode } from './types';
import { sampleReliefHeights } from './photoPipeline';

export interface BuildModelOptions {
  mode: Model3DMode;
  photoTexture: THREE.CanvasTexture;
  photoCanvas: HTMLCanvasElement;
  aspect: number; // width / height
  finish: FrameFinishSpec;
  depthScale: number; // 0.2..2.0
  gloss: number; // 0..100
  showMatBoard: boolean;
  reliefInvert: boolean;
  grainTexture: THREE.CanvasTexture;
  isSoftwareGl: boolean;
}

function createPhotoMaterial(tex: THREE.CanvasTexture, gloss: number): THREE.MeshPhysicalMaterial {
  const roughness = Math.max(0.08, 0.72 - (gloss / 100) * 0.6);
  const clearcoat = Math.min(1, (gloss / 100) * 0.85);
  return new THREE.MeshPhysicalMaterial({
    map: tex,
    roughness,
    metalness: 0.0,
    clearcoat,
    clearcoatRoughness: Math.max(0.06, 0.35 - (gloss / 100) * 0.28),
  });
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw * 0.45, hh * 0.45);
  s.moveTo(-hw + rad, -hh);
  s.lineTo(hw - rad, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  s.lineTo(hw, hh - rad);
  s.quadraticCurveTo(hw, hh, hw - rad, hh);
  s.lineTo(-hw + rad, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  s.lineTo(-hw, -hh + rad);
  s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return s;
}

/**
 * Recursively disposes geometries and materials created for a model group
 * (excluding shared textures managed by the editor component).
 */
export function disposeModelGroup(group: THREE.Group, keepTextures: Set<THREE.Texture>): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if ('map' in m && m.map instanceof THREE.Texture && !keepTextures.has(m.map)) {
          m.map.dispose();
        }
        m.dispose();
      });
    }
  });
}

/**
 * Fits normalized photo dimensions neatly inside the studio stage.
 */
function getFitDims(aspect: number, maxSpan = 2.35): { w: number; h: number } {
  const safe = Math.max(0.45, Math.min(2.4, aspect || 1));
  if (safe >= 1) {
    return { w: maxSpan, h: maxSpan / safe };
  }
  return { w: maxSpan * safe, h: maxSpan };
}

/**
 * Builds a multi-part composite 3D presentation group with its bottom centered at y = 0.
 */
export function buildPhoto3DModel(opts: BuildModelOptions): THREE.Group {
  const group = new THREE.Group();
  const { w: photoW, h: photoH } = getFitDims(opts.aspect, 2.15);
  const thick = Math.max(0.06, 0.14 * opts.depthScale);

  const frameMat = new THREE.MeshStandardMaterial({
    color: opts.finish.color,
    metalness: opts.finish.metalness,
    roughness: opts.finish.roughness,
    roughnessMap: opts.finish.metalness < 0.4 ? opts.grainTexture : null,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: opts.finish.accentColor,
    metalness: opts.finish.accentMetalness,
    roughness: opts.finish.accentRoughness,
  });

  const photoMat = createPhotoMaterial(opts.photoTexture, opts.gloss);
  const backMat = new THREE.MeshStandardMaterial({
    color: '#202226',
    roughness: 0.86,
    metalness: 0.08,
  });

  if (opts.mode === 'frame') {
    const matPad = opts.showMatBoard ? 0.2 : 0.0;
    const innerW = photoW + matPad * 2;
    const innerH = photoH + matPad * 2;
    const rail = 0.14;
    const outerW = innerW + rail * 2;
    const outerH = innerH + rail * 2;

    const frameParts = new THREE.Group();

    // 4 Beveled frame rails
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(outerW, rail, thick), frameMat);
    topBar.position.set(0, innerH / 2 + rail / 2, 0);
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(outerW, rail, thick), frameMat);
    botBar.position.set(0, -innerH / 2 - rail / 2, 0);
    const leftBar = new THREE.Mesh(new THREE.BoxGeometry(rail, innerH, thick), frameMat);
    leftBar.position.set(-innerW / 2 - rail / 2, 0, 0);
    const rightBar = new THREE.Mesh(new THREE.BoxGeometry(rail, innerH, thick), frameMat);
    rightBar.position.set(innerW / 2 + rail / 2, 0, 0);

    // Metallic inner accent fillet lip
    const filletT = 0.024;
    const filletD = thick * 0.65;
    const fTop = new THREE.Mesh(new THREE.BoxGeometry(innerW + filletT * 2, filletT, filletD), accentMat);
    fTop.position.set(0, innerH / 2 - filletT / 2, thick * 0.16);
    const fBot = new THREE.Mesh(new THREE.BoxGeometry(innerW + filletT * 2, filletT, filletD), accentMat);
    fBot.position.set(0, -innerH / 2 + filletT / 2, thick * 0.16);
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(filletT, innerH, filletD), accentMat);
    fLeft.position.set(-innerW / 2 + filletT / 2, 0, thick * 0.16);
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(filletT, innerH, filletD), accentMat);
    fRight.position.set(innerW / 2 - filletT / 2, 0, thick * 0.16);

    // Backing board
    const backing = new THREE.Mesh(new THREE.BoxGeometry(innerW + 0.02, innerH + 0.02, 0.04), backMat);
    backing.position.set(0, 0, -thick / 2 + 0.025);

    // Museum mat board
    if (opts.showMatBoard) {
      const matBoardMat = new THREE.MeshStandardMaterial({
        color: '#F6F5F1',
        roughness: 0.92,
        metalness: 0.0,
      });
      const matBoard = new THREE.Mesh(new THREE.BoxGeometry(innerW, innerH, 0.03), matBoardMat);
      matBoard.position.set(0, 0, -thick / 2 + 0.06);
      frameParts.add(matBoard);
    }

    // Photo print plane (offset forward to prevent z-fighting)
    const photoMesh = new THREE.Mesh(new THREE.PlaneGeometry(photoW, photoH), photoMat);
    photoMesh.position.set(0, 0, -thick / 2 + (opts.showMatBoard ? 0.082 : 0.055));

    // Brushed rear kickstand foot
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.16, outerH * 0.45, 0.045), accentMat);
    stand.rotation.x = 0.38;
    stand.position.set(0, -outerH * 0.25, -thick / 2 - 0.19);

    frameParts.add(topBar, botBar, leftBar, rightBar, fTop, fBot, fLeft, fRight, backing, photoMesh, stand);
    frameParts.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });

    // Lift so bottom rail rests neatly on floor plane y = 0.22 (elevated gently via slight lean)
    frameParts.rotation.x = -0.09;
    frameParts.position.y = outerH / 2 + 0.16;
    group.add(frameParts);
  } else if (opts.mode === 'acrylic') {
    const slabW = photoW + 0.3;
    const slabH = photoH + 0.3;
    const slabD = Math.max(0.08, 0.18 * opts.depthScale);

    const acrylicMat = new THREE.MeshPhysicalMaterial({
      color: '#EEF4FA',
      roughness: 0.06,
      metalness: 0.0,
      transmission: opts.isSoftwareGl ? 0 : 0.88,
      transparent: true,
      opacity: opts.isSoftwareGl ? 0.42 : 0.96,
      ior: 1.49,
      thickness: slabD * 2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });

    const acrylicParts = new THREE.Group();

    // Base plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(slabW * 0.88, 0.12, 0.56), frameMat);
    plinth.position.set(0, 0.06, -0.04);

    // Metallic groove rail on plinth
    const groove = new THREE.Mesh(new THREE.BoxGeometry(slabW * 0.84, 0.04, slabD + 0.06), accentMat);
    groove.position.set(0, 0.13, 0);

    // Main photo print slab backing
    const photoBack = new THREE.Mesh(new THREE.BoxGeometry(photoW, photoH, 0.03), backMat);
    photoBack.position.set(0, slabH / 2 + 0.13, -slabD / 2 + 0.016);

    // Photo face
    const photoFace = new THREE.Mesh(new THREE.PlaneGeometry(photoW, photoH), photoMat);
    photoFace.position.set(0, slabH / 2 + 0.13, -slabD / 2 + 0.036);

    // Thick clear acrylic block in front
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(slabW, slabH, slabD), acrylicMat);
    frontGlass.position.set(0, slabH / 2 + 0.13, 0.02);
    frontGlass.renderOrder = 2;

    // 4 Brushed metal corner standoff bolts
    const boltGeo = new THREE.CylinderGeometry(0.055, 0.055, slabD + 0.12, 20);
    boltGeo.rotateX(Math.PI / 2);
    const ox = slabW / 2 - 0.11;
    const oy = slabH / 2 - 0.11;
    [
      [-ox, oy],
      [ox, oy],
      [-ox, -oy],
      [ox, -oy],
    ].forEach(([bx, by]) => {
      const bolt = new THREE.Mesh(boltGeo, accentMat);
      bolt.position.set(bx, slabH / 2 + 0.13 + by, 0.01);
      acrylicParts.add(bolt);
    });

    acrylicParts.add(plinth, groove, photoBack, photoFace, frontGlass);
    acrylicParts.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = c !== frontGlass;
        c.receiveShadow = true;
      }
    });
    group.add(acrylicParts);
  } else if (opts.mode === 'card') {
    const pad = 0.14;
    const cw = photoW + pad;
    const ch = photoH + pad;
    const cardDepth = Math.max(0.05, 0.09 * opts.depthScale);

    const cardShape = createRoundedRectShape(cw, ch, 0.14);
    const bodyGeo = new THREE.ExtrudeGeometry(cardShape, {
      depth: cardDepth,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.028,
      bevelSegments: 4,
    });
    bodyGeo.center();

    const cardParts = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, frameMat);

    // Metallic rim band slightly larger
    const rimShape = createRoundedRectShape(cw + 0.022, ch + 0.022, 0.15);
    const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
      depth: cardDepth * 0.55,
      bevelEnabled: false,
    });
    rimGeo.center();
    const rim = new THREE.Mesh(rimGeo, accentMat);

    const photoMesh = new THREE.Mesh(new THREE.PlaneGeometry(photoW, photoH), photoMat);
    photoMesh.position.set(0, 0, cardDepth / 2 + 0.031);

    // Sleek angled rear dock stand
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.56, 0.08, 32), accentMat);
    base.position.set(0, -ch / 2 - 0.18, -0.08);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.08), accentMat);
    stem.rotation.x = 0.25;
    stem.position.set(0, -ch / 2 - 0.01, -0.18);

    cardParts.add(body, rim, photoMesh, base, stem);
    cardParts.rotation.x = -0.08;
    cardParts.position.y = ch / 2 + 0.23;
    cardParts.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    group.add(cardParts);
  } else if (opts.mode === 'relief') {
    // True 3D sculpted relief mesh displaced by photo luminance
    const segX = opts.isSoftwareGl ? 48 : 84;
    const segY = Math.max(24, Math.round(segX / Math.max(0.5, Math.min(2.2, opts.aspect))));
    const heights = sampleReliefHeights(opts.photoCanvas, segX + 1, segY + 1, opts.reliefInvert);

    const reliefGeo = new THREE.PlaneGeometry(photoW, photoH, segX, segY);
    const pos = reliefGeo.attributes.position as THREE.BufferAttribute;
    const maxHeight = 0.34 * opts.depthScale;

    for (let i = 0; i < pos.count; i++) {
      const h = heights[i] ?? 0;
      pos.setZ(i, h * maxHeight);
    }
    pos.needsUpdate = true;
    reliefGeo.computeVertexNormals();

    const reliefParts = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(photoW + 0.2, photoH + 0.2, 0.14), frameMat);
    slab.position.set(0, 0, -0.075);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(photoW + 0.24, photoH + 0.24, 0.045), accentMat);
    trim.position.set(0, 0, -0.12);

    const reliefMesh = new THREE.Mesh(reliefGeo, photoMat);
    reliefMesh.position.set(0, 0, 0.002);

    reliefParts.add(slab, trim, reliefMesh);
    reliefParts.rotation.x = -0.12;
    reliefParts.position.y = (photoH + 0.24) / 2 + 0.22;
    reliefParts.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    group.add(reliefParts);
  } else if (opts.mode === 'mug') {
    const mugGroup = new THREE.Group();
    const outerR = 0.88;
    const mugH = 1.95;

    const ceramicMat = new THREE.MeshPhysicalMaterial({
      color: opts.finish.id === 'obsidian' ? '#1E2025' : '#F4F3EF',
      roughness: 0.18,
      metalness: 0.04,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });

    // Outer ceramic shell (bottom-centered at y=0)
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(outerR, outerR * 0.96, mugH, 48, 1, false),
      ceramicMat
    );
    body.position.y = mugH / 2;

    // Wrapped photo print sleeve around front arc
    const wrapMat = createPhotoMaterial(opts.photoTexture, opts.gloss);
    wrapMat.side = THREE.FrontSide;
    const wrap = new THREE.Mesh(
      new THREE.CylinderGeometry(outerR + 0.008, outerR * 0.96 + 0.008, mugH * 0.8, 48, 1, true, -Math.PI * 0.72, Math.PI * 1.44),
      wrapMat
    );
    wrap.position.y = mugH / 2;

    // Metallic rim accent ring at top & bottom
    const topRim = new THREE.Mesh(new THREE.TorusGeometry(outerR, 0.036, 16, 48), accentMat);
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = mugH - 0.01;

    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(outerR * 0.96, 0.03, 14, 48), accentMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.03;

    // Inner recessed dark ceramic cavity
    const inside = new THREE.Mesh(
      new THREE.CylinderGeometry(outerR * 0.88, outerR * 0.84, 0.08, 40),
      backMat
    );
    inside.position.y = mugH - 0.05;

    // Curved handle via TubeGeometry
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(outerR - 0.06, mugH * 0.74, 0),
      new THREE.Vector3(outerR + 0.48, mugH * 0.72, 0),
      new THREE.Vector3(outerR + 0.56, mugH * 0.45, 0),
      new THREE.Vector3(outerR + 0.36, mugH * 0.24, 0),
      new THREE.Vector3(outerR - 0.08, mugH * 0.22, 0),
    ]);
    const handle = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.1, 14, false), ceramicMat);

    // Slight rotation so photo faces front-right hero angle
    mugGroup.add(body, wrap, topRim, baseRing, inside, handle);
    mugGroup.rotation.y = Math.PI * 0.08;
    mugGroup.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    group.add(mugGroup);
  } else if (opts.mode === 'cube') {
    const size = 1.72;
    const cubeParts = new THREE.Group();

    const core = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), frameMat);

    // 6 photo faces slightly inset outward so zero z-fighting occurs
    const inset = size * 0.88;
    const offset = size / 2 + 0.008;
    const faceGeo = new THREE.PlaneGeometry(inset, inset);
    const faces: { pos: [number, number, number]; rot: [number, number, number] }[] = [
      { pos: [0, 0, offset], rot: [0, 0, 0] },
      { pos: [0, 0, -offset], rot: [0, Math.PI, 0] },
      { pos: [offset, 0, 0], rot: [0, Math.PI / 2, 0] },
      { pos: [-offset, 0, 0], rot: [0, -Math.PI / 2, 0] },
      { pos: [0, offset, 0], rot: [-Math.PI / 2, 0, 0] },
      { pos: [0, -offset, 0], rot: [Math.PI / 2, 0, 0] },
    ];
    faces.forEach((f) => {
      const m = new THREE.Mesh(faceGeo, photoMat);
      m.position.set(...f.pos);
      m.rotation.set(...f.rot);
      cubeParts.add(m);
    });

    // 8 brushed metal corner brackets for studio hardware detail
    const cornerGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    const cOff = size / 2 - 0.06;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const bracket = new THREE.Mesh(cornerGeo, accentMat);
          bracket.position.set(sx * cOff, sy * cOff, sz * cOff);
          cubeParts.add(bracket);
        }
      }
    }

    cubeParts.add(core);
    // Floating subtly tilted pedestal balance
    cubeParts.rotation.set(0.26, -0.58, 0.08);
    cubeParts.position.y = 1.48;

    // Minimalist cylinder pedestal base underneath
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.84, 0.14, 36), accentMat);
    pedestal.position.y = 0.07;

    cubeParts.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    pedestal.receiveShadow = true;
    pedestal.castShadow = true;
    group.add(cubeParts, pedestal);
  }

  return group;
}
