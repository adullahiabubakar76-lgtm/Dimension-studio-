import * as THREE from 'three';

type Pt = [number, number];

interface GlyphDef {
  width: number;
  contours: Pt[][];
  holes?: Pt[][];
}

function makeShape(points: Pt[]): THREE.Shape {
  const s = new THREE.Shape();
  if (points.length === 0) return s;
  s.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    s.lineTo(points[i][0], points[i][1]);
  }
  s.closePath();
  return s;
}

function makeHole(points: Pt[]): THREE.Path {
  const p = new THREE.Path();
  if (points.length === 0) return p;
  p.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    p.lineTo(points[i][0], points[i][1]);
  }
  p.closePath();
  return p;
}

function rectContour(x0: number, y0: number, x1: number, y1: number): Pt[] {
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
}

function octRingPoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  segments = 20,
  startAng = 0,
  endAng = Math.PI * 2
): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = startAng + t * (endAng - startAng);
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}

/**
 * Clean geometric bold block alphabet (height = 1.0, y in [0..1])
 * 100% procedural with zero external font fetches or 404s.
 */
const GLYPHS: Record<string, GlyphDef> = {
  A: {
    width: 0.84,
    contours: [
      [
        [0.0, 0.0],
        [0.2, 0.0],
        [0.26, 0.22],
        [0.58, 0.22],
        [0.64, 0.0],
        [0.84, 0.0],
        [0.53, 1.0],
        [0.31, 1.0],
      ],
    ],
    holes: [
      [
        [0.31, 0.4],
        [0.53, 0.4],
        [0.42, 0.78],
      ],
    ],
  },
  B: {
    width: 0.76,
    contours: [
      [
        [0.0, 0.0],
        [0.56, 0.0],
        [0.72, 0.1],
        [0.75, 0.28],
        [0.7, 0.44],
        [0.58, 0.51],
        [0.69, 0.58],
        [0.72, 0.75],
        [0.68, 0.9],
        [0.52, 1.0],
        [0.0, 1.0],
      ],
    ],
    holes: [
      rectContour(0.2, 0.17, 0.53, 0.42),
      rectContour(0.2, 0.59, 0.51, 0.83),
    ],
  },
  C: {
    width: 0.76,
    contours: [
      [
        ...octRingPoints(0.41, 0.5, 0.4, 0.5, 22, Math.PI * 0.24, Math.PI * 1.76),
        ...octRingPoints(0.41, 0.5, 0.2, 0.31, 18, Math.PI * 1.76, Math.PI * 0.24),
      ],
    ],
  },
  D: {
    width: 0.78,
    contours: [
      [
        [0.0, 0.0],
        [0.4, 0.0],
        ...octRingPoints(0.38, 0.5, 0.39, 0.5, 16, -Math.PI / 2, Math.PI / 2),
        [0.0, 1.0],
      ],
    ],
    holes: [
      [
        [0.2, 0.18],
        [0.37, 0.18],
        ...octRingPoints(0.37, 0.5, 0.2, 0.32, 14, -Math.PI / 2, Math.PI / 2),
        [0.2, 0.82],
      ],
    ],
  },
  E: {
    width: 0.68,
    contours: [
      [
        [0.0, 0.0],
        [0.68, 0.0],
        [0.68, 0.19],
        [0.2, 0.19],
        [0.2, 0.42],
        [0.6, 0.42],
        [0.6, 0.6],
        [0.2, 0.6],
        [0.2, 0.81],
        [0.68, 0.81],
        [0.68, 1.0],
        [0.0, 1.0],
      ],
    ],
  },
  F: {
    width: 0.66,
    contours: [
      [
        [0.0, 0.0],
        [0.2, 0.0],
        [0.2, 0.42],
        [0.58, 0.42],
        [0.58, 0.6],
        [0.2, 0.6],
        [0.2, 0.81],
        [0.66, 0.81],
        [0.66, 1.0],
        [0.0, 1.0],
      ],
    ],
  },
  G: {
    width: 0.82,
    contours: [
      [
        [0.44, 0.42],
        [0.82, 0.42],
        [0.82, 0.0],
        [0.65, 0.0],
        [0.62, 0.1],
        ...octRingPoints(0.42, 0.5, 0.41, 0.5, 22, Math.PI * 1.72, Math.PI * 0.24),
        [0.64, 0.69],
        ...octRingPoints(0.42, 0.5, 0.21, 0.31, 18, Math.PI * 0.24, Math.PI * 1.78),
        [0.62, 0.42],
        [0.62, 0.56],
        [0.44, 0.56],
      ],
    ],
  },
  H: {
    width: 0.78,
    contours: [
      [
        [0.0, 0.0],
        [0.2, 0.0],
        [0.2, 0.41],
        [0.58, 0.41],
        [0.58, 0.0],
        [0.78, 0.0],
        [0.78, 1.0],
        [0.58, 1.0],
        [0.58, 0.59],
        [0.2, 0.59],
        [0.2, 1.0],
        [0.0, 1.0],
      ],
    ],
  },
  I: {
    width: 0.36,
    contours: [rectContour(0.08, 0.0, 0.28, 1.0)],
  },
  J: {
    width: 0.62,
    contours: [
      [
        [0.0, 0.2],
        [0.2, 0.2],
        [0.22, 0.16],
        [0.39, 0.18],
        [0.4, 1.0],
        [0.6, 1.0],
        [0.6, 0.22],
        [0.48, 0.03],
        [0.26, 0.0],
        [0.05, 0.06],
      ],
    ],
  },
  K: {
    width: 0.78,
    contours: [
      [
        [0.0, 0.0],
        [0.2, 0.0],
        [0.2, 0.36],
        [0.32, 0.48],
        [0.55, 0.0],
        [0.78, 0.0],
        [0.46, 0.61],
        [0.76, 1.0],
        [0.52, 1.0],
        [0.2, 0.62],
        [0.2, 1.0],
        [0.0, 1.0],
      ],
    ],
  },
  L: {
    width: 0.66,
    contours: [
      [
        [0.0, 0.0],
        [0.66, 0.0],
        [0.66, 0.19],
        [0.2, 0.19],
        [0.2, 1.0],
        [0.0, 1.0],
      ],
    ],
  },
  M: {
    width: 0.94,
    contours: [
      [
        [0.0, 0.0],
        [0.19, 0.0],
        [0.19, 0.68],
        [0.39, 0.16],
        [0.55, 0.16],
        [0.75, 0.68],
        [0.75, 0.0],
        [0.94, 0.0],
        [0.94, 1.0],
        [0.68, 1.0],
        [0.47, 0.42],
        [0.26, 1.0],
        [0.0, 1.0],
      ],
    ],
  },
  N: {
    width: 0.78,
    contours: [
      [
        [0.0, 0.0],
        [0.2, 0.0],
        [0.2, 0.68],
        [0.58, 0.0],
        [0.78, 0.0],
        [0.78, 1.0],
        [0.58, 1.0],
        [0.58, 0.32],
        [0.2, 1.0],
        [0.0, 1.0],
      ],
    ],
  },
  O: {
    width: 0.84,
    contours: [octRingPoints(0.42, 0.5, 0.41, 0.5, 28)],
    holes: [octRingPoints(0.42, 0.5, 0.21, 0.31, 24)],
  },
  P: {
    width: 0.74,
    contours: [
      [
        [0.0, 0.0],
        [0.2, 0.0],
        [0.2, 0.36],
        [0.45, 0.36],
        ...octRingPoints(0.43, 0.68, 0.3, 0.32, 16, -Math.PI / 2, Math.PI / 2),
        [0.0, 1.0],
      ],
    ],
    holes: [rectContour(0.2, 0.54, 0.53, 0.82)],
  },
  Q: {
    width: 0.86,
    contours: [
      octRingPoints(0.42, 0.5, 0.41, 0.5, 28),
      [
        [0.48, 0.2],
        [0.62, 0.2],
        [0.86, -0.02],
        [0.72, -0.08],
      ],
    ],
    holes: [octRingPoints(0.42, 0.5, 0.21, 0.31, 24)],
  },
  R: {
    width: 0.76,
    contours: [
      [
        [0.0, 0.0],
        [0.2, 0.0],
        [0.2, 0.39],
        [0.37, 0.39],
        [0.55, 0.0],
        [0.77, 0.0],
        [0.55, 0.43],
        ...octRingPoints(0.44, 0.7, 0.29, 0.3, 14, -Math.PI / 3, Math.PI / 2),
        [0.0, 1.0],
      ],
    ],
    holes: [rectContour(0.2, 0.55, 0.52, 0.82)],
  },
  S: {
    width: 0.72,
    contours: [
      [
        [0.04, 0.25],
        [0.22, 0.27],
        [0.26, 0.19],
        [0.38, 0.16],
        [0.5, 0.2],
        [0.52, 0.3],
        [0.45, 0.38],
        [0.22, 0.44],
        [0.08, 0.54],
        [0.04, 0.72],
        [0.11, 0.9],
        [0.36, 1.0],
        [0.6, 0.92],
        [0.7, 0.74],
        [0.51, 0.71],
        [0.47, 0.8],
        [0.36, 0.83],
        [0.26, 0.79],
        [0.24, 0.7],
        [0.32, 0.62],
        [0.53, 0.56],
        [0.68, 0.45],
        [0.72, 0.28],
        [0.62, 0.09],
        [0.38, 0.0],
        [0.13, 0.07],
      ],
    ],
  },
  T: {
    width: 0.74,
    contours: [
      [
        [0.27, 0.0],
        [0.47, 0.0],
        [0.47, 0.81],
        [0.74, 0.81],
        [0.74, 1.0],
        [0.0, 1.0],
        [0.0, 0.81],
        [0.27, 0.81],
      ],
    ],
  },
  U: {
    width: 0.78,
    contours: [
      [
        [0.0, 1.0],
        [0.2, 1.0],
        [0.2, 0.34],
        ...octRingPoints(0.39, 0.34, 0.19, 0.16, 14, Math.PI, Math.PI * 2),
        [0.58, 1.0],
        [0.78, 1.0],
        [0.78, 0.34],
        ...octRingPoints(0.39, 0.34, 0.39, 0.34, 18, Math.PI * 2, Math.PI),
      ],
    ],
  },
  V: {
    width: 0.8,
    contours: [
      [
        [0.0, 1.0],
        [0.22, 1.0],
        [0.4, 0.3],
        [0.58, 1.0],
        [0.8, 1.0],
        [0.51, 0.0],
        [0.29, 0.0],
      ],
    ],
  },
  W: {
    width: 1.02,
    contours: [
      [
        [0.0, 1.0],
        [0.19, 1.0],
        [0.3, 0.36],
        [0.44, 1.0],
        [0.58, 1.0],
        [0.72, 0.36],
        [0.83, 1.0],
        [1.02, 1.0],
        [0.82, 0.0],
        [0.64, 0.0],
        [0.51, 0.62],
        [0.38, 0.0],
        [0.2, 0.0],
      ],
    ],
  },
  X: {
    width: 0.78,
    contours: [
      [
        [0.0, 0.0],
        [0.23, 0.0],
        [0.39, 0.32],
        [0.55, 0.0],
        [0.78, 0.0],
        [0.51, 0.5],
        [0.78, 1.0],
        [0.55, 1.0],
        [0.39, 0.68],
        [0.23, 1.0],
        [0.0, 1.0],
        [0.27, 0.5],
      ],
    ],
  },
  Y: {
    width: 0.78,
    contours: [
      [
        [0.29, 0.0],
        [0.49, 0.0],
        [0.49, 0.41],
        [0.78, 1.0],
        [0.56, 1.0],
        [0.39, 0.62],
        [0.22, 1.0],
        [0.0, 1.0],
        [0.29, 0.41],
      ],
    ],
  },
  Z: {
    width: 0.72,
    contours: [
      [
        [0.0, 0.0],
        [0.72, 0.0],
        [0.72, 0.19],
        [0.26, 0.19],
        [0.72, 0.81],
        [0.72, 1.0],
        [0.0, 1.0],
        [0.0, 0.81],
        [0.45, 0.81],
        [0.0, 0.19],
      ],
    ],
  },
  '0': {
    width: 0.74,
    contours: [octRingPoints(0.37, 0.5, 0.35, 0.5, 24)],
    holes: [octRingPoints(0.37, 0.5, 0.16, 0.32, 20)],
  },
  '1': {
    width: 0.5,
    contours: [
      [
        [0.19, 0.0],
        [0.39, 0.0],
        [0.39, 1.0],
        [0.22, 1.0],
        [0.04, 0.83],
        [0.04, 0.66],
        [0.19, 0.78],
      ],
    ],
  },
  '2': {
    width: 0.7,
    contours: [
      [
        [0.02, 0.0],
        [0.68, 0.0],
        [0.68, 0.18],
        [0.28, 0.18],
        [0.6, 0.5],
        [0.68, 0.71],
        [0.58, 0.92],
        [0.35, 1.0],
        [0.1, 0.9],
        [0.02, 0.67],
        [0.21, 0.65],
        [0.26, 0.78],
        [0.36, 0.82],
        [0.46, 0.78],
        [0.48, 0.66],
        [0.41, 0.55],
        [0.02, 0.17],
      ],
    ],
  },
  '3': {
    width: 0.7,
    contours: [
      [
        [0.04, 0.25],
        [0.22, 0.27],
        [0.26, 0.19],
        [0.36, 0.16],
        [0.46, 0.21],
        [0.49, 0.32],
        [0.44, 0.41],
        [0.27, 0.43],
        [0.27, 0.59],
        [0.43, 0.61],
        [0.48, 0.7],
        [0.45, 0.79],
        [0.35, 0.83],
        [0.25, 0.79],
        [0.22, 0.71],
        [0.05, 0.74],
        [0.13, 0.92],
        [0.36, 1.0],
        [0.59, 0.91],
        [0.67, 0.73],
        [0.57, 0.53],
        [0.68, 0.32],
        [0.59, 0.1],
        [0.36, 0.0],
        [0.12, 0.08],
      ],
    ],
  },
  '4': {
    width: 0.74,
    contours: [
      [
        [0.42, 0.0],
        [0.61, 0.0],
        [0.61, 0.21],
        [0.74, 0.21],
        [0.74, 0.39],
        [0.61, 0.39],
        [0.61, 1.0],
        [0.42, 1.0],
        [0.0, 0.39],
        [0.0, 0.21],
        [0.42, 0.21],
      ],
    ],
    holes: [
      [
        [0.19, 0.39],
        [0.42, 0.39],
        [0.42, 0.72],
      ],
    ],
  },
  '5': {
    width: 0.7,
    contours: [
      [
        [0.04, 0.25],
        [0.22, 0.27],
        [0.26, 0.19],
        [0.36, 0.16],
        [0.47, 0.22],
        [0.5, 0.35],
        [0.46, 0.47],
        [0.36, 0.51],
        [0.24, 0.48],
        [0.07, 0.49],
        [0.12, 1.0],
        [0.64, 1.0],
        [0.64, 0.82],
        [0.27, 0.82],
        [0.24, 0.62],
        [0.4, 0.67],
        [0.61, 0.57],
        [0.69, 0.35],
        [0.59, 0.1],
        [0.36, 0.0],
        [0.12, 0.08],
      ],
    ],
  },
  '6': {
    width: 0.74,
    contours: [
      [
        [0.37, 0.0],
        [0.61, 0.09],
        [0.7, 0.33],
        [0.6, 0.57],
        [0.39, 0.66],
        [0.24, 0.61],
        [0.29, 0.78],
        [0.41, 0.83],
        [0.51, 0.77],
        [0.67, 0.8],
        [0.58, 0.94],
        [0.39, 1.0],
        [0.14, 0.88],
        [0.04, 0.5],
        [0.12, 0.12],
      ],
    ],
    holes: [octRingPoints(0.37, 0.33, 0.16, 0.17, 16)],
  },
  '7': {
    width: 0.68,
    contours: [
      [
        [0.14, 0.0],
        [0.36, 0.0],
        [0.68, 0.84],
        [0.68, 1.0],
        [0.0, 1.0],
        [0.0, 0.81],
        [0.46, 0.81],
      ],
    ],
  },
  '8': {
    width: 0.74,
    contours: [
      octRingPoints(0.37, 0.28, 0.33, 0.28, 18),
      octRingPoints(0.37, 0.74, 0.29, 0.26, 18),
    ],
    holes: [
      octRingPoints(0.37, 0.28, 0.15, 0.13, 14),
      octRingPoints(0.37, 0.74, 0.13, 0.11, 14),
    ],
  },
  '9': {
    width: 0.74,
    contours: [
      [
        [0.37, 1.0],
        [0.13, 0.91],
        [0.04, 0.67],
        [0.14, 0.43],
        [0.35, 0.34],
        [0.5, 0.39],
        [0.45, 0.22],
        [0.33, 0.17],
        [0.23, 0.23],
        [0.07, 0.2],
        [0.16, 0.06],
        [0.35, 0.0],
        [0.6, 0.12],
        [0.7, 0.5],
        [0.62, 0.88],
      ],
    ],
    holes: [octRingPoints(0.37, 0.67, 0.16, 0.17, 16)],
  },
  '!': {
    width: 0.32,
    contours: [
      rectContour(0.06, 0.32, 0.26, 1.0),
      octRingPoints(0.16, 0.12, 0.11, 0.11, 12),
    ],
  },
  '.': {
    width: 0.3,
    contours: [octRingPoints(0.15, 0.11, 0.11, 0.11, 12)],
  },
  '+': {
    width: 0.68,
    contours: [
      [
        [0.24, 0.18],
        [0.44, 0.18],
        [0.44, 0.4],
        [0.66, 0.4],
        [0.66, 0.6],
        [0.44, 0.6],
        [0.44, 0.82],
        [0.24, 0.82],
        [0.24, 0.6],
        [0.02, 0.6],
        [0.02, 0.4],
        [0.24, 0.4],
      ],
    ],
  },
  '-': {
    width: 0.54,
    contours: [rectContour(0.02, 0.4, 0.52, 0.6)],
  },
  '&': {
    width: 0.8,
    contours: [
      [
        [0.38, 0.0],
        [0.62, 0.08],
        [0.78, 0.34],
        [0.62, 0.44],
        [0.54, 0.28],
        [0.38, 0.19],
        [0.24, 0.28],
        [0.27, 0.42],
        [0.5, 0.62],
        [0.56, 0.8],
        [0.42, 0.98],
        [0.18, 0.95],
        [0.08, 0.78],
        [0.18, 0.56],
        [0.03, 0.35],
        [0.14, 0.09],
      ],
    ],
    holes: [octRingPoints(0.32, 0.76, 0.1, 0.1, 12)],
  },
};

export interface BuiltGlyphGroup {
  group: THREE.Group;
  totalWidth: number;
}

/**
 * Builds a centered, grounded THREE.Group of beveled 3D extruded alphabet letters
 * from the procedural bold glyph table (zero external font fetches).
 */
export function buildExtrudedTextGroup(params: {
  text: string;
  depth: number;
  bevelSize: number;
  spacing: number;
  frontMaterial: THREE.Material;
  sideMaterial: THREE.Material;
}): BuiltGlyphGroup {
  const clean = (params.text || 'A').toUpperCase().slice(0, 10);
  const group = new THREE.Group();
  const spaceGap = Math.max(0.04, params.spacing);

  const items: { def: GlyphDef | null; xOffset: number }[] = [];
  let cursor = 0;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === ' ') {
      cursor += 0.38;
      continue;
    }
    const def = GLYPHS[ch] ?? GLYPHS['?'] ?? { width: 0.62, contours: [rectContour(0.08, 0.05, 0.54, 0.95)], holes: [rectContour(0.24, 0.25, 0.38, 0.75)] };
    items.push({ def, xOffset: cursor });
    cursor += def.width + spaceGap;
  }

  const totalWidth = Math.max(0.6, cursor - spaceGap);
  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: Math.max(0.08, params.depth),
    bevelEnabled: true,
    bevelThickness: Math.max(0.01, params.bevelSize * 1.15),
    bevelSize: Math.max(0.008, params.bevelSize),
    bevelSegments: 4,
    curveSegments: 10,
  };

  for (const item of items) {
    if (!item.def) continue;
    const shapes = item.def.contours.map((c, idx) => {
      const s = makeShape(c);
      if (item.def?.holes && item.def.holes.length > 0) {
        if (item.def.contours.length === item.def.holes.length) {
          s.holes.push(makeHole(item.def.holes[idx]));
        } else if (idx === 0) {
          item.def.holes.forEach((h) => s.holes.push(makeHole(h)));
        }
      }
      return s;
    });

    const geo = new THREE.ExtrudeGeometry(shapes, extrudeSettings);
    geo.translate(-totalWidth / 2 + item.xOffset, 0, -extrudeSettings.depth! / 2);
    const mesh = new THREE.Mesh(geo, [params.frontMaterial, params.sideMaterial]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return { group, totalWidth };
}
