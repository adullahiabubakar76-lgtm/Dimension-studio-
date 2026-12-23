export type Model3DMode =
  | 'frame'
  | 'acrylic'
  | 'card'
  | 'relief'
  | 'mug'
  | 'cube';

export type FrameFinishId =
  | 'obsidian'
  | 'walnut'
  | 'oak'
  | 'gold'
  | 'silver'
  | 'chalk';

export type LightingPresetId = 'studio' | 'golden' | 'gallery' | 'dramatic';
export type BackdropPresetId = 'light' | 'slate' | 'charcoal' | 'white' | 'transparent';
export type CameraPresetId = 'hero' | 'front' | 'left' | 'right' | 'top';

export interface PhotoEditParams {
  brightness: number; // 50..150
  contrast: number; // 50..160
  saturation: number; // 0..200
  warmth: number; // -50..50
  vignette: number; // 0..100
  grayscale: boolean;
  sepia: boolean;
  rotateDeg: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  captionText: string;
  captionPosition: 'bottom' | 'top';
  captionStyle: 'light' | 'dark';
}

export interface Scene3DParams {
  model: Model3DMode;
  finish: FrameFinishId;
  depth: number; // 0.2..2.0 (frame thickness / relief height multiplier)
  reliefInvert: boolean;
  showMatBoard: boolean;
  lighting: LightingPresetId;
  lightAngle: number; // -180..180 deg
  backdrop: BackdropPresetId;
  autoOrbit: boolean;
  gloss: number; // 0..100 photo print sheen
}

export const DEFAULT_PHOTO_EDITS: PhotoEditParams = {
  brightness: 100,
  contrast: 104,
  saturation: 104,
  warmth: 0,
  vignette: 0,
  grayscale: false,
  sepia: false,
  rotateDeg: 0,
  flipH: false,
  flipV: false,
  captionText: '',
  captionPosition: 'bottom',
  captionStyle: 'light',
};

export const DEFAULT_SCENE_3D: Scene3DParams = {
  model: 'frame',
  finish: 'obsidian',
  depth: 1.0,
  reliefInvert: false,
  showMatBoard: true,
  lighting: 'studio',
  lightAngle: 38,
  backdrop: 'light',
  autoOrbit: false,
  gloss: 32,
};

export interface PhotoLookPreset {
  id: string;
  label: string;
  patch: Partial<PhotoEditParams>;
}

export const PHOTO_LOOK_PRESETS: PhotoLookPreset[] = [
  {
    id: 'original',
    label: 'Original',
    patch: { brightness: 100, contrast: 100, saturation: 100, warmth: 0, vignette: 0, grayscale: false, sepia: false },
  },
  {
    id: 'crisp',
    label: 'Studio Crisp',
    patch: { brightness: 103, contrast: 112, saturation: 108, warmth: -2, vignette: 10, grayscale: false, sepia: false },
  },
  {
    id: 'warm-film',
    label: 'Warm Film',
    patch: { brightness: 102, contrast: 106, saturation: 96, warmth: 24, vignette: 24, grayscale: false, sepia: false },
  },
  {
    id: 'cool-slate',
    label: 'Cool Slate',
    patch: { brightness: 100, contrast: 110, saturation: 88, warmth: -22, vignette: 18, grayscale: false, sepia: false },
  },
  {
    id: 'bw-gallery',
    label: 'B&W Gallery',
    patch: { brightness: 102, contrast: 122, saturation: 0, warmth: 0, vignette: 26, grayscale: true, sepia: false },
  },
  {
    id: 'vintage',
    label: 'Vintage Sepia',
    patch: { brightness: 99, contrast: 108, saturation: 75, warmth: 18, vignette: 35, grayscale: false, sepia: true },
  },
];

export interface FrameFinishSpec {
  id: FrameFinishId;
  label: string;
  color: string;
  metalness: number;
  roughness: number;
  accentColor: string;
  accentMetalness: number;
  accentRoughness: number;
}

export const FRAME_FINISHES: FrameFinishSpec[] = [
  {
    id: 'obsidian',
    label: 'Obsidian',
    color: '#1A1B1E',
    metalness: 0.35,
    roughness: 0.42,
    accentColor: '#9CA3AF',
    accentMetalness: 0.9,
    accentRoughness: 0.16,
  },
  {
    id: 'walnut',
    label: 'Walnut',
    color: '#4A3222',
    metalness: 0.05,
    roughness: 0.68,
    accentColor: '#C9A25E',
    accentMetalness: 0.85,
    accentRoughness: 0.22,
  },
  {
    id: 'oak',
    label: 'Warm Oak',
    color: '#B89268',
    metalness: 0.04,
    roughness: 0.72,
    accentColor: '#3F3A34',
    accentMetalness: 0.65,
    accentRoughness: 0.3,
  },
  {
    id: 'gold',
    label: 'Brushed Gold',
    color: '#C8A45D',
    metalness: 0.92,
    roughness: 0.22,
    accentColor: '#27272A',
    accentMetalness: 0.3,
    accentRoughness: 0.52,
  },
  {
    id: 'silver',
    label: 'Silver',
    color: '#D4D6DC',
    metalness: 0.94,
    roughness: 0.18,
    accentColor: '#27272A',
    accentMetalness: 0.4,
    accentRoughness: 0.5,
  },
  {
    id: 'chalk',
    label: 'Pure White',
    color: '#F3F4F6',
    metalness: 0.06,
    roughness: 0.54,
    accentColor: '#6B7280',
    accentMetalness: 0.82,
    accentRoughness: 0.24,
  },
];

export const MODEL_MODES: { id: Model3DMode; label: string; hint: string }[] = [
  { id: 'frame', label: 'Gallery Frame', hint: 'Beveled frame & mat board' },
  { id: 'acrylic', label: 'Acrylic Slab', hint: 'Museum block + standoffs' },
  { id: 'card', label: 'Display Card', hint: 'Rounded plaque with stand' },
  { id: 'relief', label: '3D Relief', hint: 'Depth sculpted from photo' },
  { id: 'mug', label: 'Studio Mug', hint: 'Ceramic wrap mockup' },
  { id: 'cube', label: 'Photo Cube', hint: '6-face framed sculpture' },
];

export interface LightingSpec {
  id: LightingPresetId;
  label: string;
  keyColor: string;
  keyIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  exposure: number;
}

export const LIGHTING_PRESETS: LightingSpec[] = [
  {
    id: 'studio',
    label: 'Studio Soft',
    keyColor: '#FFF8F0',
    keyIntensity: 2.2,
    hemiSky: '#DCEBFF',
    hemiGround: '#C5C2BC',
    hemiIntensity: 1.05,
    rimColor: '#9CC4FF',
    rimIntensity: 0.85,
    exposure: 1.08,
  },
  {
    id: 'golden',
    label: 'Golden Warm',
    keyColor: '#FFD6A0',
    keyIntensity: 2.5,
    hemiSky: '#FFE8CC',
    hemiGround: '#7C624C',
    hemiIntensity: 0.85,
    rimColor: '#F59E0B',
    rimIntensity: 0.75,
    exposure: 1.05,
  },
  {
    id: 'gallery',
    label: 'Cool Gallery',
    keyColor: '#F5FAFF',
    keyIntensity: 2.0,
    hemiSky: '#C7DDFB',
    hemiGround: '#B4B9C2',
    hemiIntensity: 1.15,
    rimColor: '#60A5FA',
    rimIntensity: 0.9,
    exposure: 1.1,
  },
  {
    id: 'dramatic',
    label: 'Dramatic Rim',
    keyColor: '#FFF2E0',
    keyIntensity: 2.9,
    hemiSky: '#4B5563',
    hemiGround: '#1F2937',
    hemiIntensity: 0.45,
    rimColor: '#3B82F6',
    rimIntensity: 1.55,
    exposure: 1.0,
  },
];

export const BACKDROP_PRESETS: {
  id: BackdropPresetId;
  label: string;
  hex: string | null;
  swatch: string;
  fogHex: string;
  shadowOpacity: number;
}[] = [
  { id: 'light', label: 'Studio Light', hex: '#F2F3F5', swatch: '#F2F3F5', fogHex: '#F2F3F5', shadowOpacity: 0.34 },
  { id: 'white', label: 'Pure White', hex: '#FFFFFF', swatch: '#FFFFFF', fogHex: '#FFFFFF', shadowOpacity: 0.25 },
  { id: 'slate', label: 'Soft Slate', hex: '#DDE3EC', swatch: '#DDE3EC', fogHex: '#DDE3EC', shadowOpacity: 0.38 },
  { id: 'charcoal', label: 'Dark Studio', hex: '#14161A', swatch: '#14161A', fogHex: '#14161A', shadowOpacity: 0.6 },
  { id: 'transparent', label: 'Alpha PNG', hex: null, swatch: 'transparent', fogHex: '#14161A', shadowOpacity: 0.3 },
];

export const CAMERA_PRESETS: Record<CameraPresetId, { label: string; pos: [number, number, number]; target: [number, number, number] }> = {
  hero: { label: 'Hero 3/4', pos: [2.8, 2.05, 4.35], target: [0, 1.35, 0] },
  front: { label: 'Front', pos: [0, 1.5, 4.9], target: [0, 1.4, 0] },
  left: { label: 'Left', pos: [-4.1, 1.85, 2.6], target: [0, 1.35, 0] },
  right: { label: 'Right', pos: [4.1, 1.85, 2.6], target: [0, 1.35, 0] },
  top: { label: 'Top', pos: [0.2, 5.4, 2.3], target: [0, 1.15, 0] },
};
