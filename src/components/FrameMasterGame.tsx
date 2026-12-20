import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { GEMINI_ASPECT_RATIOS, GeminiAspectRatio } from '../types/studio';

interface FrameMasterGameProps {
  onExitGame: () => void;
}

type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

interface TargetSubject {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  ratio: GeminiAspectRatio;
  ttl: number;
  maxTtl: number;
  kind: 'arch' | 'prism' | 'lens' | 'botanical';
  accent: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface FloatingCallout {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface HudSnapshot {
  score: number;
  bestScore: number;
  combo: number;
  bestCombo: number;
  round: number;
  captures: number;
  lives: number;
  activeRatio: GeminiAspectRatio;
}

const BEST_SCORE_KEY = 'dimension_studio_frame_master_best';

const SUBJECT_PALETTES = ['#38BDF8', '#F59E0B', '#34D399', '#FB7185'];
const SUBJECT_KINDS: TargetSubject['kind'][] = ['arch', 'prism', 'lens', 'botanical'];

function playSynthSound(
  ctx: AudioContext | null,
  muted: boolean,
  type: 'capture_perfect' | 'capture_good' | 'miss' | 'ratio' | 'round_up'
) {
  if (!ctx || muted) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  const now = ctx.currentTime;

  if (type === 'ratio') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.045);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
    return;
  }

  if (type === 'miss') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.16);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
    return;
  }

  if (type === 'round_up') {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.08, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.2);
    });
    return;
  }

  // Mechanical shutter click + chime
  const shutterOsc = ctx.createOscillator();
  const shutterGain = ctx.createGain();
  shutterOsc.type = 'square';
  shutterOsc.frequency.setValueAtTime(1400, now);
  shutterOsc.frequency.exponentialRampToValueAtTime(220, now + 0.035);
  shutterGain.gain.setValueAtTime(0.07, now);
  shutterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
  shutterOsc.connect(shutterGain);
  shutterGain.connect(ctx.destination);
  shutterOsc.start(now);
  shutterOsc.stop(now + 0.045);

  const chimeFreqs = type === 'capture_perfect' ? [659.25, 987.77] : [523.25];
  chimeFreqs.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + 0.02 + idx * 0.04);
    gain.gain.setValueAtTime(0.09, now + 0.02 + idx * 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22 + idx * 0.04);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + 0.02 + idx * 0.04);
    osc.stop(now + 0.24 + idx * 0.04);
  });
}

export const FrameMasterGame: React.FC<FrameMasterGameProps> = ({ onExitGame }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const phaseRef = useRef<GamePhase>('TITLE_MENU');
  const mutedRef = useRef<boolean>(false);

  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [muted, setMuted] = useState<boolean>(false);
  const [hud, setHud] = useState<HudSnapshot>(() => {
    const saved = Number(localStorage.getItem(BEST_SCORE_KEY) || '0');
    return {
      score: 0,
      bestScore: Number.isFinite(saved) ? saved : 0,
      combo: 0,
      bestCombo: 0,
      round: 1,
      captures: 0,
      lives: 5,
      activeRatio: '16:9',
    };
  });

  // Mutable simulation state (kept out of React render cycle for 60fps loop)
  const simRef = useRef({
    width: 1280,
    height: 720,
    score: 0,
    bestScore: Number(localStorage.getItem(BEST_SCORE_KEY) || '0') || 0,
    combo: 0,
    bestCombo: 0,
    round: 1,
    captures: 0,
    lives: 5,
    frameX: 640,
    frameY: 360,
    frameScale: 165, // base diagonal-ish size unit
    ratioIndex: 6, // '16:9'
    subjects: [] as TargetSubject[],
    nextId: 1,
    spawnTimer: 0.4,
    particles: [] as Particle[],
    callouts: [] as FloatingCallout[],
    hitstop: 0,
    shakeMag: 0,
    shutterFlash: 0,
    held: new Set<string>(),
    mouseActive: false,
  });

  const syncHud = useCallback(() => {
    const s = simRef.current;
    if (s.score > s.bestScore) {
      s.bestScore = s.score;
      localStorage.setItem(BEST_SCORE_KEY, String(s.bestScore));
    }
    setHud({
      score: s.score,
      bestScore: s.bestScore,
      combo: s.combo,
      bestCombo: s.bestCombo,
      round: s.round,
      captures: s.captures,
      lives: s.lives,
      activeRatio: GEMINI_ASPECT_RATIOS[s.ratioIndex].value,
    });
  }, []);

  const ensureAudio = useCallback(() => {
    if (!audioCtxRef.current && typeof window !== 'undefined') {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        audioCtxRef.current = new AudioCtor();
      }
    }
  }, []);

  const getFrameDims = useCallback((scale: number, ratioIndex: number) => {
    const r = GEMINI_ASPECT_RATIOS[ratioIndex];
    const norm = Math.sqrt(r.w * r.h);
    return {
      w: (r.w / norm) * scale,
      h: (r.h / norm) * scale,
    };
  }, []);

  const spawnSubject = useCallback(() => {
    const s = simRef.current;
    const roundFactor = 1 + (s.round - 1) * 0.14;
    // Pick from a weighted pool of aspect ratios (unlocking trickier ones as round rises)
    const maxPool = Math.min(GEMINI_ASPECT_RATIOS.length, 4 + s.round);
    const ratioEntry = GEMINI_ASPECT_RATIOS[Math.floor(Math.random() * maxPool)];
    const targetScale = 135 + Math.random() * 55;
    const norm = Math.sqrt(ratioEntry.w * ratioEntry.h);
    const w = (ratioEntry.w / norm) * targetScale;
    const h = (ratioEntry.h / norm) * targetScale;

    const marginX = Math.max(120, w * 0.65);
    const marginY = Math.max(110, h * 0.65);
    const x = marginX + Math.random() * Math.max(80, s.width - marginX * 2);
    const y = marginY + Math.random() * Math.max(80, s.height - marginY * 2);

    const speed = (28 + Math.random() * 35) * roundFactor;
    const angle = Math.random() * Math.PI * 2;
    const maxTtl = Math.max(5.5, 11.5 - s.round * 0.65);

    s.subjects.push({
      id: s.nextId++,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      w,
      h,
      ratio: ratioEntry.value,
      ttl: maxTtl,
      maxTtl,
      kind: SUBJECT_KINDS[Math.floor(Math.random() * SUBJECT_KINDS.length)],
      accent: SUBJECT_PALETTES[Math.floor(Math.random() * SUBJECT_PALETTES.length)],
    });
  }, []);

  const startGame = useCallback(() => {
    ensureAudio();
    const s = simRef.current;
    s.score = 0;
    s.combo = 0;
    s.bestCombo = 0;
    s.round = 1;
    s.captures = 0;
    s.lives = 5;
    s.frameX = s.width / 2;
    s.frameY = s.height / 2;
    s.frameScale = 165;
    s.ratioIndex = 6;
    s.subjects = [];
    s.particles = [];
    s.callouts = [];
    s.hitstop = 0;
    s.shakeMag = 0;
    s.shutterFlash = 0;
    s.spawnTimer = 0.25;
    s.held.clear();
    spawnSubject();
    spawnSubject();

    phaseRef.current = 'PLAYING';
    setPhase('PLAYING');
    syncHud();
  }, [ensureAudio, spawnSubject, syncHud]);

  const setRatioByIndex = useCallback(
    (index: number) => {
      const s = simRef.current;
      const clamped = ((index % GEMINI_ASPECT_RATIOS.length) + GEMINI_ASPECT_RATIOS.length) % GEMINI_ASPECT_RATIOS.length;
      if (s.ratioIndex !== clamped) {
        s.ratioIndex = clamped;
        playSynthSound(audioCtxRef.current, mutedRef.current, 'ratio');
        syncHud();
      }
    },
    [syncHud]
  );

  const attemptCapture = useCallback(() => {
    if (phaseRef.current !== 'PLAYING') return;
    ensureAudio();
    const s = simRef.current;
    s.shutterFlash = 1;

    const { w: fw, h: fh } = getFrameDims(s.frameScale, s.ratioIndex);
    const activeRatio = GEMINI_ASPECT_RATIOS[s.ratioIndex].value;

    let bestIndex = -1;
    let bestScoreDist = Infinity;

    for (let i = 0; i < s.subjects.length; i++) {
      const sub = s.subjects[i];
      const dx = Math.abs(sub.x - s.frameX);
      const dy = Math.abs(sub.y - s.frameY);
      const dist = Math.hypot(dx, dy);
      if (dx < fw * 0.6 && dy < fh * 0.6 && dist < bestScoreDist) {
        bestScoreDist = dist;
        bestIndex = i;
      }
    }

    if (bestIndex === -1) {
      s.combo = 0;
      s.shakeMag = 6;
      s.callouts.push({
        x: s.frameX,
        y: s.frameY - 24,
        text: 'EMPTY FRAME',
        color: '#94A3B8',
        life: 0.7,
        maxLife: 0.7,
      });
      playSynthSound(audioCtxRef.current, mutedRef.current, 'miss');
      syncHud();
      return;
    }

    const target = s.subjects[bestIndex];
    const ratioMatch = target.ratio === activeRatio;

    if (!ratioMatch) {
      s.combo = 0;
      s.shakeMag = 9;
      s.callouts.push({
        x: target.x,
        y: target.y - 26,
        text: `NEED ${target.ratio}`,
        color: '#FB7185',
        life: 0.9,
        maxLife: 0.9,
      });
      playSynthSound(audioCtxRef.current, mutedRef.current, 'miss');
      syncHud();
      return;
    }

    // Evaluate alignment + scale accuracy
    const centerError = Math.hypot(target.x - s.frameX, target.y - s.frameY);
    const scaleRatio = Math.min(fw / target.w, target.w / fw);
    const isPerfect = centerError < 26 && scaleRatio > 0.78;

    s.subjects.splice(bestIndex, 1);
    s.captures += 1;
    s.combo += 1;
    if (s.combo > s.bestCombo) s.bestCombo = s.combo;

    const basePts = isPerfect ? 250 : 120;
    const multiplier = Math.min(5, 1 + Math.floor((s.combo - 1) / 3));
    const earned = basePts * multiplier;
    s.score += earned;

    const nextRound = 1 + Math.floor(s.captures / 6);
    if (nextRound > s.round) {
      s.round = nextRound;
      playSynthSound(audioCtxRef.current, mutedRef.current, 'round_up');
      s.callouts.push({
        x: s.width / 2,
        y: 110,
        text: `ROUND ${s.round}`,
        color: '#38BDF8',
        life: 1.3,
        maxLife: 1.3,
      });
    } else {
      playSynthSound(
        audioCtxRef.current,
        mutedRef.current,
        isPerfect ? 'capture_perfect' : 'capture_good'
      );
    }

    s.hitstop = isPerfect ? 0.045 : 0.025;
    s.shakeMag = isPerfect ? 10 : 5;

    for (let p = 0; p < (isPerfect ? 22 : 12); p++) {
      const ang = (Math.PI * 2 * p) / (isPerfect ? 22 : 12) + Math.random() * 0.3;
      const spd = 90 + Math.random() * 210;
      s.particles.push({
        x: target.x,
        y: target.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        size: isPerfect ? 4 : 3,
        color: isPerfect ? '#F59E0B' : target.accent,
      });
    }

    s.callouts.push({
      x: target.x,
      y: target.y - 24,
      text: isPerfect ? `+${earned} PERFECT ×${multiplier}` : `+${earned} GOOD`,
      color: isPerfect ? '#FBBF24' : '#34D399',
      life: 0.9,
      maxLife: 0.9,
    });

    syncHud();
  }, [ensureAudio, getFrameDims, syncHud]);

  // Keyboard bindings & window blur cleanup
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(key)) {
        e.preventDefault();
      }

      if (phaseRef.current === 'TITLE_MENU') {
        if (key === 'enter' || key === ' ') {
          startGame();
        }
        return;
      }

      if (phaseRef.current === 'GAME_OVER') {
        if (key === 'enter' || key === ' ') {
          startGame();
        }
        return;
      }

      if (key === 'escape') {
        if (phaseRef.current === 'PLAYING') {
          phaseRef.current = 'PAUSED';
          setPhase('PAUSED');
        } else if (phaseRef.current === 'PAUSED') {
          phaseRef.current = 'PLAYING';
          setPhase('PLAYING');
        }
        return;
      }

      if (phaseRef.current !== 'PLAYING') return;

      if (key === ' ' && !e.repeat) {
        attemptCapture();
        return;
      }

      if (key === 'tab' && !e.repeat) {
        setRatioByIndex(simRef.current.ratioIndex + (e.shiftKey ? -1 : 1));
        return;
      }

      if (key >= '1' && key <= '8' && !e.repeat) {
        setRatioByIndex(parseInt(key, 10) - 1);
        return;
      }

      simRef.current.held.add(key);
      simRef.current.mouseActive = false;
    };

    const onKeyUp = (e: KeyboardEvent) => {
      simRef.current.held.delete(e.key.toLowerCase());
    };

    const onBlur = () => {
      simRef.current.held.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [attemptCapture, setRatioByIndex, startGame]);

  // Isolated 60fps Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(320, Math.floor(rect.width * dpr));
      canvas.height = Math.max(240, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      simRef.current.width = rect.width;
      simRef.current.height = rect.height;
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      const s = simRef.current;

      // Update simulation when PLAYING (or gentle ambient backdrop on TITLE_MENU)
      if (phaseRef.current === 'PLAYING') {
        if (s.hitstop > 0) {
          s.hitstop = Math.max(0, s.hitstop - dt);
        } else {
          // Movement via held keys
          const moveSpeed = 480;
          let mx = 0;
          let my = 0;
          if (s.held.has('w') || s.held.has('arrowup')) my -= 1;
          if (s.held.has('s') || s.held.has('arrowdown')) my += 1;
          if (s.held.has('a') || s.held.has('arrowleft')) mx -= 1;
          if (s.held.has('d') || s.held.has('arrowright')) mx += 1;
          if (mx !== 0 || my !== 0) {
            const len = Math.hypot(mx, my);
            s.frameX += (mx / len) * moveSpeed * dt;
            s.frameY += (my / len) * moveSpeed * dt;
          }

          if (s.held.has('q') || s.held.has('[')) {
            s.frameScale = Math.max(85, s.frameScale - 170 * dt);
          }
          if (s.held.has('e') || s.held.has(']')) {
            s.frameScale = Math.min(290, s.frameScale + 170 * dt);
          }

          s.frameX = Math.max(48, Math.min(s.width - 48, s.frameX));
          s.frameY = Math.max(48, Math.min(s.height - 48, s.frameY));

          // Spawn subjects
          s.spawnTimer -= dt;
          const targetCount = Math.min(4, 2 + Math.floor(s.round / 2));
          if (s.spawnTimer <= 0 && s.subjects.length < targetCount) {
            spawnSubject();
            s.spawnTimer = Math.max(1.1, 2.5 - s.round * 0.16);
          }

          // Update subjects
          for (let i = s.subjects.length - 1; i >= 0; i--) {
            const sub = s.subjects[i];
            sub.x += sub.vx * dt;
            sub.y += sub.vy * dt;

            const padX = sub.w * 0.5 + 32;
            const padY = sub.h * 0.5 + 72;
            if (sub.x < padX) {
              sub.x = padX;
              sub.vx = Math.abs(sub.vx);
            } else if (sub.x > s.width - padX) {
              sub.x = s.width - padX;
              sub.vx = -Math.abs(sub.vx);
            }
            if (sub.y < padY) {
              sub.y = padY;
              sub.vy = Math.abs(sub.vy);
            } else if (sub.y > s.height - padY) {
              sub.y = s.height - padY;
              sub.vy = -Math.abs(sub.vy);
            }

            sub.ttl -= dt;
            if (sub.ttl <= 0) {
              s.subjects.splice(i, 1);
              s.lives -= 1;
              s.combo = 0;
              s.shakeMag = 11;
              s.callouts.push({
                x: sub.x,
                y: sub.y,
                text: 'MISSED SHOT',
                color: '#EF4444',
                life: 0.9,
                maxLife: 0.9,
              });
              playSynthSound(audioCtxRef.current, mutedRef.current, 'miss');
              if (s.lives <= 0) {
                phaseRef.current = 'GAME_OVER';
                setPhase('GAME_OVER');
              }
              syncHud();
            }
          }
        }
      }

      // Particles & callouts always settle smoothly
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= dt;
        if (p.life <= 0) s.particles.splice(i, 1);
      }

      for (let i = s.callouts.length - 1; i >= 0; i--) {
        const c = s.callouts[i];
        c.y -= 32 * dt;
        c.life -= dt;
        if (c.life <= 0) s.callouts.splice(i, 1);
      }

      s.shakeMag = Math.max(0, s.shakeMag - 38 * dt);
      s.shutterFlash = Math.max(0, s.shutterFlash - 5.5 * dt);

      // Render World
      ctx.save();
      ctx.fillStyle = '#0B111E';
      ctx.fillRect(0, 0, s.width, s.height);

      if (s.shakeMag > 0.2) {
        const sx = (Math.random() - 0.5) * s.shakeMag;
        const sy = (Math.random() - 0.5) * s.shakeMag;
        ctx.translate(sx, sy);
      }

      // Subtle studio light-table calibration grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      const step = 64;
      for (let gx = step; gx < s.width; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, s.height);
        ctx.stroke();
      }
      for (let gy = step; gy < s.height; gy += step) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(s.width, gy);
        ctx.stroke();
      }

      if (phaseRef.current === 'TITLE_MENU') {
        // Atmospheric animated framing motif behind title screen
        const t = now * 0.0005;
        for (let i = 0; i < 4; i++) {
          const cx = s.width * (0.2 + i * 0.2) + Math.sin(t + i * 1.4) * 28;
          const cy = s.height * 0.52 + Math.cos(t * 1.1 + i * 1.9) * 34;
          const bw = 110 + (i % 2) * 40;
          const bh = 80 + ((i + 1) % 2) * 45;
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx - bw / 2, cy - bh / 2, bw, bh);
        }
      } else {
        // Draw active subjects
        for (const sub of s.subjects) {
          const urgency = 1 - sub.ttl / sub.maxTtl;
          const isExpiring = sub.ttl < 2.6;

          ctx.save();
          ctx.translate(sub.x, sub.y);

          // Target outer frame
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.fillRect(-sub.w / 2, -sub.h / 2, sub.w, sub.h);

          ctx.strokeStyle = isExpiring ? '#EF4444' : sub.accent;
          ctx.lineWidth = isExpiring ? 2.5 : 2;
          ctx.strokeRect(-sub.w / 2, -sub.h / 2, sub.w, sub.h);

          // Inner geometric photographic subject motif
          ctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
          ctx.lineWidth = 1.5;
          if (sub.kind === 'arch') {
            ctx.beginPath();
            ctx.arc(0, 6, Math.min(sub.w, sub.h) * 0.24, Math.PI, 0);
            ctx.lineTo(Math.min(sub.w, sub.h) * 0.24, Math.min(sub.w, sub.h) * 0.26);
            ctx.lineTo(-Math.min(sub.w, sub.h) * 0.24, Math.min(sub.w, sub.h) * 0.26);
            ctx.closePath();
            ctx.stroke();
          } else if (sub.kind === 'prism') {
            const rad = Math.min(sub.w, sub.h) * 0.25;
            ctx.beginPath();
            ctx.moveTo(0, -rad);
            ctx.lineTo(rad, rad * 0.85);
            ctx.lineTo(-rad, rad * 0.85);
            ctx.closePath();
            ctx.stroke();
          } else if (sub.kind === 'lens') {
            ctx.beginPath();
            ctx.arc(0, 0, Math.min(sub.w, sub.h) * 0.24, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, Math.min(sub.w, sub.h) * 0.11, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.ellipse(0, 0, Math.min(sub.w, sub.h) * 0.22, Math.min(sub.w, sub.h) * 0.1, -0.5, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Expiry progress bar along top edge of target
          ctx.fillStyle = isExpiring ? '#EF4444' : sub.accent;
          ctx.fillRect(-sub.w / 2, -sub.h / 2 - 6, sub.w * (1 - urgency), 3);

          // Target required ratio label
          ctx.fillStyle = '#F8FAFC';
          ctx.font = '600 13px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(sub.ratio, 0, -sub.h / 2 - 10);

          ctx.restore();
        }

        // Draw Player Viewfinder Frame
        const { w: fw, h: fh } = getFrameDims(s.frameScale, s.ratioIndex);
        const activeRatio = GEMINI_ASPECT_RATIOS[s.ratioIndex].value;

        // Check if aligned with any matching subject for crisp lock feedback
        const isAligned = s.subjects.some(
          (sub) =>
            sub.ratio === activeRatio &&
            Math.abs(sub.x - s.frameX) < fw * 0.55 &&
            Math.abs(sub.y - s.frameY) < fh * 0.55
        );

        ctx.save();
        ctx.translate(s.frameX, s.frameY);
        ctx.strokeStyle = isAligned ? '#34D399' : '#38BDF8';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(-fw / 2, -fh / 2, fw, fh);

        // Rule-of-thirds inner hairline guides
        ctx.strokeStyle = isAligned ? 'rgba(52, 211, 153, 0.25)' : 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-fw / 6, -fh / 2);
        ctx.lineTo(-fw / 6, fh / 2);
        ctx.moveTo(fw / 6, -fh / 2);
        ctx.lineTo(fw / 6, fh / 2);
        ctx.moveTo(-fw / 2, -fh / 6);
        ctx.lineTo(fw / 2, -fh / 6);
        ctx.moveTo(-fw / 2, fh / 6);
        ctx.lineTo(fw / 2, fh / 6);
        ctx.stroke();

        // Corner brackets
        const bLen = 14;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        const corners = [
          [-fw / 2, -fh / 2, 1, 1],
          [fw / 2, -fh / 2, -1, 1],
          [-fw / 2, fh / 2, 1, -1],
          [fw / 2, fh / 2, -1, -1],
        ];
        corners.forEach(([cx, cy, dx, dy]) => {
          ctx.beginPath();
          ctx.moveTo(cx, cy + dy * bLen);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx + dx * bLen, cy);
          ctx.stroke();
        });

        // Viewfinder center reticle & ratio readout
        ctx.fillStyle = isAligned ? '#34D399' : '#38BDF8';
        ctx.font = '600 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(activeRatio, -fw / 2 + 8, -fh / 2 + 8);
        ctx.restore();
      }

      // Draw Particles
      for (const p of s.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      ctx.globalAlpha = 1;

      // Draw Floating Callouts
      for (const c of s.callouts) {
        ctx.globalAlpha = Math.max(0, c.life / c.maxLife);
        ctx.fillStyle = c.color;
        ctx.font = '700 14px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(c.text, c.x, c.y);
      }
      ctx.globalAlpha = 1;

      // Shutter flash overlay
      if (s.shutterFlash > 0.01) {
        ctx.fillStyle = `rgba(255, 255, 255, ${s.shutterFlash * 0.25})`;
        ctx.fillRect(0, 0, s.width, s.height);
      }

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [getFrameDims, spawnSubject, syncHud]);

  const toggleMute = () => {
    const next = !muted;
    mutedRef.current = next;
    setMuted(next);
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#0B111E] text-[#F8FAFC] overflow-hidden select-none">
      {/* Isolated 60fps Game Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={(e) => {
          if (phaseRef.current !== 'PLAYING') return;
          const rect = e.currentTarget.getBoundingClientRect();
          simRef.current.frameX = e.clientX - rect.left;
          simRef.current.frameY = e.clientY - rect.top;
          simRef.current.mouseActive = true;
          if (e.pointerType === 'mouse') {
            attemptCapture();
          }
        }}
        onPointerMove={(e) => {
          if (phaseRef.current !== 'PLAYING') return;
          if (e.pointerType !== 'mouse' && e.buttons === 0) return;
          const rect = e.currentTarget.getBoundingClientRect();
          simRef.current.frameX = e.clientX - rect.left;
          simRef.current.frameY = e.clientY - rect.top;
          simRef.current.mouseActive = true;
        }}
        onWheel={(e) => {
          if (phaseRef.current !== 'PLAYING') return;
          simRef.current.frameScale = Math.max(
            85,
            Math.min(290, simRef.current.frameScale - Math.sign(e.deltaY) * 14)
          );
        }}
        className="w-full h-full block cursor-crosshair touch-none"
      />

      {/* Perimeter HUD (Low Occlusion, pointer-events-none wrapper) */}
      {phase !== 'TITLE_MENU' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-5">
          {/* Top Perimeter Status */}
          <div className="flex flex-wrap items-start justify-between gap-2.5 sm:gap-4">
            <div className="pointer-events-auto flex items-center gap-3 sm:gap-4 bg-[#0F172A]/90 border border-slate-700/80 rounded-lg px-3 sm:px-4 py-1.5 sm:py-2">
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400">Score</div>
                <div className="text-sm sm:text-lg font-mono font-semibold tabular-nums text-white">
                  {hud.score}
                </div>
              </div>
              <div className="h-6 sm:h-7 w-px bg-slate-700" />
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400">Combo</div>
                <div className="text-sm sm:text-lg font-mono font-semibold tabular-nums text-amber-400">
                  ×{Math.min(5, 1 + Math.floor(Math.max(0, hud.combo - 1) / 3))} ({hud.combo})
                </div>
              </div>
              <div className="h-6 sm:h-7 w-px bg-slate-700" />
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400">Round</div>
                <div className="text-sm sm:text-lg font-mono font-semibold tabular-nums text-sky-400">
                  {hud.round}
                </div>
              </div>
              <div className="h-6 sm:h-7 w-px bg-slate-700" />
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400">Shutter</div>
                <div className="text-sm sm:text-lg font-mono font-semibold tabular-nums text-emerald-400">
                  {hud.lives}/5
                </div>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={toggleMute}
                title={muted ? 'Unmute audio' : 'Mute audio'}
                className="w-10 h-10 rounded-lg bg-[#0F172A]/90 border border-slate-700/80 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = phaseRef.current === 'PLAYING' ? 'PAUSED' : 'PLAYING';
                  phaseRef.current = next;
                  setPhase(next);
                }}
                title="Pause game"
                className="w-10 h-10 rounded-lg bg-[#0F172A]/90 border border-slate-700/80 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer"
              >
                {phase === 'PAUSED' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onExitGame}
                className="px-3 sm:px-3.5 h-10 rounded-lg bg-[#0F172A]/90 border border-slate-700/80 text-xs font-medium text-slate-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Exit
              </button>
            </div>
          </div>

          {/* Bottom Touch & Ratio Controls */}
          <div className="flex flex-col items-center gap-2">
            {/* Touch-friendly Resize + Snap cluster on mobile/tablet */}
            <div className="pointer-events-auto flex md:hidden items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  simRef.current.frameScale = Math.max(85, simRef.current.frameScale - 24);
                }}
                className="w-11 h-11 rounded-lg bg-[#0F172A]/95 border border-slate-700 text-base font-mono font-bold text-slate-200 flex items-center justify-center cursor-pointer"
                aria-label="Shrink viewfinder"
              >
                -
              </button>
              <button
                type="button"
                onClick={attemptCapture}
                className="px-6 h-11 rounded-lg bg-sky-500 text-slate-950 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Snap Shot
              </button>
              <button
                type="button"
                onClick={() => {
                  simRef.current.frameScale = Math.min(290, simRef.current.frameScale + 24);
                }}
                className="w-11 h-11 rounded-lg bg-[#0F172A]/95 border border-slate-700 text-base font-mono font-bold text-slate-200 flex items-center justify-center cursor-pointer"
                aria-label="Expand viewfinder"
              >
                +
              </button>
            </div>

            <div className="pointer-events-auto flex flex-wrap justify-center items-center gap-1 bg-[#0F172A]/90 border border-slate-700/80 rounded-lg p-1.5 max-w-full">
              {GEMINI_ASPECT_RATIOS.map((r, idx) => {
                const active = hud.activeRatio === r.value;
                return (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => setRatioByIndex(idx)}
                    className={`px-2 sm:px-2.5 min-h-[36px] py-1.5 rounded text-[11px] sm:text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className="hidden sm:inline opacity-60 mr-1">{idx + 1}</span>
                    {r.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TITLE SCREEN */}
      {phase === 'TITLE_MENU' && (
        <div className="absolute inset-0 flex flex-col justify-between p-8">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onExitGame}
              className="px-3.5 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-500 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Resizer
            </button>
            <button
              type="button"
              onClick={toggleMute}
              className="w-10 h-10 rounded-lg border border-slate-700 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>

          <div className="max-w-xl mx-auto text-center space-y-6">
            {/* Bespoke SVG Title Lockup */}
            <svg
              viewBox="0 0 460 110"
              className="w-full max-w-[440px] mx-auto"
              role="img"
              aria-label="Frame Master"
            >
              <rect x="8" y="8" width="24" height="24" fill="none" stroke="#38BDF8" strokeWidth="3" />
              <rect x="428" y="8" width="24" height="24" fill="none" stroke="#38BDF8" strokeWidth="3" />
              <rect x="8" y="78" width="24" height="24" fill="none" stroke="#38BDF8" strokeWidth="3" />
              <rect x="428" y="78" width="24" height="24" fill="none" stroke="#38BDF8" strokeWidth="3" />
              <text
                x="230"
                y="56"
                textAnchor="middle"
                fill="#F8FAFC"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fontWeight="700"
                fontSize="40"
                letterSpacing="3"
              >
                FRAME MASTER
              </text>
              <text
                x="230"
                y="84"
                textAnchor="middle"
                fill="#94A3B8"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="500"
                fontSize="13"
                letterSpacing="2"
              >
                PRECISION ASPECT RATIO CHALLENGE
              </text>
            </svg>

            <p className="text-sm text-slate-300 max-w-md mx-auto">
              Align your studio viewfinder over moving subjects, dial in the matching aspect ratio before the shot expires, and snap clean compositions.
            </p>

            {hud.bestScore > 0 && (
              <div className="text-xs font-mono tabular-nums text-amber-400">
                BEST SCORE · {hud.bestScore}
              </div>
            )}

            <div>
              <button
                type="button"
                onClick={startGame}
                className="px-8 py-3.5 text-sm font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 rounded-lg transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Game
              </button>
            </div>
          </div>

          <div className="text-center text-xs font-mono text-slate-400">
            WASD / Mouse Move · Q/E or Wheel Resize · 1-8 Aspect Ratio · Space / Click Capture · Esc Pause
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {phase === 'PAUSED' && (
        <div className="absolute inset-0 bg-slate-950/75 flex items-center justify-center p-6">
          <div className="bg-[#0F172A] border border-slate-700 rounded-xl p-7 max-w-sm w-full text-center space-y-5">
            <h2 className="text-xl font-bold text-white">Game Paused</h2>
            <p className="text-xs font-mono tabular-nums text-slate-400">
              Score {hud.score} · Round {hud.round} · Captures {hud.captures}
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  phaseRef.current = 'PLAYING';
                  setPhase('PLAYING');
                }}
                className="w-full py-2.5 px-4 text-sm font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 rounded-lg transition-colors cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={startGame}
                className="w-full py-2.5 px-4 text-sm font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors cursor-pointer"
              >
                Restart Round
              </button>
              <button
                type="button"
                onClick={onExitGame}
                className="w-full py-2.5 px-4 text-sm font-medium text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer"
              >
                Return to Resizer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {phase === 'GAME_OVER' && (
        <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center p-6">
          <div className="bg-[#0F172A] border border-slate-700 rounded-xl p-7 max-w-sm w-full text-center space-y-5">
            <div>
              <p className="text-xs font-mono text-rose-400 uppercase tracking-wider">
                Session Complete
              </p>
              <h2 className="text-2xl font-bold text-white mt-1">Shutter Locked</h2>
            </div>

            <div className="grid grid-cols-2 gap-3 py-3 border-y border-slate-800 text-left">
              <div>
                <div className="text-[11px] text-slate-400">Final Score</div>
                <div className="text-xl font-mono font-bold tabular-nums text-white">
                  {hud.score}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Best Score</div>
                <div className="text-xl font-mono font-bold tabular-nums text-amber-400">
                  {hud.bestScore}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Frames Captured</div>
                <div className="text-base font-mono font-semibold tabular-nums text-sky-400">
                  {hud.captures}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Best Streak</div>
                <div className="text-base font-mono font-semibold tabular-nums text-emerald-400">
                  {hud.bestCombo}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={startGame}
                className="w-full py-2.5 px-4 text-sm font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
              <button
                type="button"
                onClick={onExitGame}
                className="w-full py-2.5 px-4 text-sm font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors cursor-pointer"
              >
                Return to Resizer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
