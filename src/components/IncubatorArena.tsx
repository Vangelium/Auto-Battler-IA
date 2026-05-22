import React, { useEffect, useRef } from 'react';
import { RobotConfig } from '../types';
import { UnitIdentity } from '../utils/UnitIdentityManager';
import { ViveroLogEntry, IncubatorEvent } from '../utils/NarrativeEngine';
import type { NoegenesisMemoryEvent } from '../systems/noegenesis/NoegenesisTypes';

interface IncubatorArenaProps {
  robots: RobotConfig[];
  identities: Record<string, UnitIdentity>;
  logs?: ViveroLogEntry[];
  noegenesisEvent?: NoegenesisMemoryEvent;
  genesisReconstruction?: number;
}

type BehaviorState = 'IDLE' | 'PATROL' | 'OBSERVE' | 'REPAIR' | 'SPARRING' | 'WANDER';

interface SimRobot {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  angle: number;
  color: string;
  radius: number;
  traits: string[];
  timer: number;
  isDashing: boolean;
  
  // Visual config from robot config
  chassisType?: string;
  weaponType?: string;
  locomotionType?: string;
  speed: number;
  classId: string;
  activeEvent?: string | null;
  eventTimer: number;
  // Specific part IDs for behavior logic
  systemId?: string;
  weaponId?: string;
  movementId?: string;
  // Behavioral states
  behaviorState: BehaviorState;
  stateTimer: number;
  stateMaxTimer: number;
  stagnationTimer: number;
  
  // Psychology
  mood: string;
  moodRecovery: number;
}

interface SimParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

interface SimProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  weaponType?: string;
  radius: number;
}

interface MemoryPulse {
  id: string;
  life: number;
  radius: number;
  color: string;
  label: string;
  angle: number;
}

interface SimIntruder {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  breach: number;
  color: string;
  phase: number;
}

interface NoegenesisRuntime {
  coreIntegrity: number;
  coreGrowth: number;
  invasionPressure: number;
  nextIntruderAt: number;
  breachTimer: number;
  lastIntruderId: number;
}

interface NoegenesisMetrics {
  centerX: number;
  centerY: number;
  coreRadius: number;
  innerRadius: number;
  defenseRadius: number;
  exteriorRadius: number;
}

type Vec3 = [number, number, number];
type Vec2 = { x: number; y: number; z: number };

const PHI = (1 + Math.sqrt(5)) / 2;
const ICO_VERTS: Vec3[] = [
  [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
  [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
  [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1],
];

const ICO_FACES = [
  [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
  [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
  [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
];

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function getNoegenesisMetrics(width: number, height: number): NoegenesisMetrics {
  const minDim = Math.min(width, height);
  return {
    centerX: width / 2,
    centerY: height / 2,
    coreRadius: minDim * 0.13,
    innerRadius: minDim * 0.28,
    defenseRadius: minDim * 0.42,
    exteriorRadius: minDim * 0.56,
  };
}

function rotateNoegenesisVertex([x, y, z]: Vec3, t: number): Vec3 {
  const yaw = t * 0.00012;
  const pitch = 0.48 + Math.sin(t * 0.00009) * 0.18;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const x1 = x * cy - z * sy;
  const z1 = x * sy + z * cy;
  const y1 = y * cp - z1 * sp;
  const z2 = y * sp + z1 * cp;
  return [x1, y1, z2];
}

function projectNoegenesisVertex(vertex: Vec3, cx: number, cy: number, scale: number): Vec2 {
  const [x, y, z] = vertex;
  const depth = 4.8 + z;
  const perspective = scale / Math.max(1.8, depth);
  return { x: cx + x * perspective, y: cy + y * perspective, z };
}

function drawSierpinskiFace(
  ctx: CanvasRenderingContext2D,
  a: Vec2,
  b: Vec2,
  c: Vec2,
  depth: number,
  alpha: number,
  shimmer: number
) {
  if (depth <= 0) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.closePath();
    ctx.fillStyle = `rgba(8, 47, 73, ${0.10 + alpha * 0.08})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(34, 211, 238, ${0.10 + alpha * 0.26 + shimmer * 0.08})`;
    ctx.lineWidth = 0.7;
    ctx.stroke();
    return;
  }

  const ab = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
  const bc = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2, z: (b.z + c.z) / 2 };
  const ca = { x: (c.x + a.x) / 2, y: (c.y + a.y) / 2, z: (c.z + a.z) / 2 };

  ctx.beginPath();
  ctx.moveTo(ab.x, ab.y);
  ctx.lineTo(bc.x, bc.y);
  ctx.lineTo(ca.x, ca.y);
  ctx.closePath();
  ctx.fillStyle = `rgba(0, 0, 0, ${0.18 + alpha * 0.12})`;
  ctx.fill();

  drawSierpinskiFace(ctx, a, ab, ca, depth - 1, alpha, shimmer);
  drawSierpinskiFace(ctx, ab, b, bc, depth - 1, alpha, shimmer);
  drawSierpinskiFace(ctx, ca, bc, c, depth - 1, alpha, shimmer);
}

function drawNoegenesisField(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timestamp: number,
  simRobots: SimRobot[],
  robots: RobotConfig[]
) {
  const cx = width / 2;
  const cy = height / 2;
  const count = Math.max(1, robots.length);
  const avgTrauma = robots.reduce((sum, robot) => sum + (robot.trauma || 0), 0) / count;
  const avgMorale = robots.reduce((sum, robot) => sum + (robot.morale ?? 1), 0) / count;
  const organCount = robots.reduce((sum, robot) => sum + (robot.organs?.length || 0), 0);
  const socialFrequency = 0.65 + simRobots.length * 0.12 + avgMorale * 0.25;
  const amplitude = Math.min(1.35, 0.24 + avgTrauma * 0.18 + organCount * 0.04);
  const recursionDepth = Math.min(2, 1 + Math.floor((simRobots.length + organCount) / 5));
  const scale = Math.min(width, height) * (0.95 + amplitude * 0.12);
  const shimmer = 0.5 + Math.sin(timestamp * 0.003 * socialFrequency) * 0.5;
  const projected = ICO_VERTS.map(vertex => {
    const rotated = rotateNoegenesisVertex(vertex, timestamp);
    const noise = Math.sin((rotated[0] * 2.7 + rotated[1] * 1.9 + timestamp * 0.001) * socialFrequency) * amplitude * 0.045;
    return projectNoegenesisVertex([
      rotated[0] * (1 + noise),
      rotated[1] * (1 + noise),
      rotated[2] * (1 + noise),
    ], cx, cy, scale);
  });

  const gradient = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.min(width, height) * 0.62);
  gradient.addColorStop(0, `rgba(8, 145, 178, ${0.16 + shimmer * 0.05})`);
  gradient.addColorStop(0.45, 'rgba(14, 116, 144, 0.08)');
  gradient.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const sortedFaces = [...ICO_FACES].sort((left, right) => {
    const lz = (projected[left[0]].z + projected[left[1]].z + projected[left[2]].z) / 3;
    const rz = (projected[right[0]].z + projected[right[1]].z + projected[right[2]].z) / 3;
    return lz - rz;
  });

  sortedFaces.forEach((face, index) => {
    const [a, b, c] = face.map(vertexIndex => projected[vertexIndex]);
    const z = (a.z + b.z + c.z) / 3;
    const faceAlpha = Math.max(0.08, Math.min(0.75, (z + 2.2) / 4.4));
    drawSierpinskiFace(ctx, a, b, c, recursionDepth, faceAlpha, shimmer);

    if (index % 4 === 0) {
      const vx = (a.x + b.x + c.x) / 3;
      const vy = (a.y + b.y + c.y) / 3;
      const pulse = 8 + Math.sin(timestamp * 0.002 + index) * 4 + amplitude * 8;
      ctx.beginPath();
      ctx.arc(vx, vy, Math.max(2, pulse), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.025 + faceAlpha * 0.05})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  });

  simRobots.forEach((robot, index) => {
    const config = robots.find(source => source.id === robot.id);
    const stress = Math.min(1, ((config?.trauma || 0) / 4) + (1 - (config?.morale ?? 1)) * 0.35);
    const wave = 38 + Math.sin(timestamp * 0.002 + index) * 9 + stress * 42;
    const color = stress > 0.55 ? '249, 115, 22' : robot.traits.includes('supportive') ? '16, 185, 129' : '34, 211, 238';

    ctx.beginPath();
    ctx.arc(robot.x, robot.y, wave, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${color}, ${0.10 + stress * 0.12})`;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(robot.x, robot.y);
    ctx.lineTo(cx + (robot.x - cx) * 0.28, cy + (robot.y - cy) * 0.28);
    ctx.strokeStyle = `rgba(${color}, ${0.08 + stress * 0.08})`;
    ctx.lineWidth = 1;
    ctx.stroke();

    if (stress + organCount * 0.015 > 0.62) {
      ctx.beginPath();
      ctx.arc(robot.x, robot.y, 4 + shimmer * 5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.25 + stress * 0.32})`;
      ctx.fill();
    }
  });
  ctx.restore();
}

function drawNoegenesisLayers(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timestamp: number,
  runtime: NoegenesisRuntime
) {
  const { centerX, centerY, coreRadius, innerRadius, defenseRadius, exteriorRadius } = getNoegenesisMetrics(width, height);
  const breachPulse = runtime.breachTimer > 0 ? 0.22 + Math.sin(timestamp * 0.04) * 0.12 : 0;
  const growthPulse = 0.5 + Math.sin(timestamp * 0.0018 + runtime.coreGrowth * 10) * 0.5;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const coreGradient = ctx.createRadialGradient(centerX, centerY, 4, centerX, centerY, coreRadius);
  coreGradient.addColorStop(0, `rgba(255, 255, 255, ${0.12 + runtime.coreIntegrity * 0.18})`);
  coreGradient.addColorStop(0.35, `rgba(34, 211, 238, ${0.10 + runtime.coreIntegrity * 0.14})`);
  coreGradient.addColorStop(1, 'rgba(6, 182, 212, 0.02)');
  ctx.fillStyle = coreGradient;
  ctx.beginPath();
  ctx.arc(centerX, centerY, coreRadius, 0, Math.PI * 2);
  ctx.fill();

  const strokeRing = (radius: number, color: string, alpha: number, lineWidth: number, dash: number[] = []) => {
    ctx.save();
    ctx.setLineDash(dash);
    ctx.strokeStyle = color.replace('ALPHA', String(alpha));
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  };

  strokeRing(coreRadius, 'rgba(125, 249, 255, ALPHA)', 0.34 + runtime.coreIntegrity * 0.22 + breachPulse, 2.2);
  strokeRing(innerRadius, 'rgba(16, 185, 129, ALPHA)', 0.18 + growthPulse * 0.08, 1.5, [10, 14]);
  strokeRing(defenseRadius, 'rgba(251, 191, 36, ALPHA)', 0.16 + runtime.invasionPressure * 0.18 + breachPulse, 1.8, [18, 10]);
  strokeRing(exteriorRadius, 'rgba(244, 63, 94, ALPHA)', 0.12 + runtime.invasionPressure * 0.12, 1.2, [4, 16]);

  for (let i = 0; i < 12; i++) {
    const angle = (Math.PI * 2 * i) / 12 + timestamp * 0.00012;
    const innerX = centerX + Math.cos(angle) * coreRadius;
    const innerY = centerY + Math.sin(angle) * coreRadius;
    const outerX = centerX + Math.cos(angle) * innerRadius;
    const outerY = centerY + Math.sin(angle) * innerRadius;
    ctx.beginPath();
    ctx.moveTo(innerX, innerY);
    ctx.lineTo(outerX, outerY);
    ctx.strokeStyle = `rgba(34, 211, 238, ${0.035 + runtime.coreGrowth * 0.08})`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  const labels = [
    { text: 'NUCLEO', radius: coreRadius * 0.58, color: 'rgba(125, 249, 255, 0.42)' },
    { text: 'CAPA INTERIOR', radius: innerRadius * 0.88, color: 'rgba(110, 231, 183, 0.34)' },
    { text: 'CAPA MEDIA', radius: defenseRadius * 0.95, color: 'rgba(251, 191, 36, 0.30)' },
    { text: 'CORTEZA', radius: exteriorRadius * 0.98, color: 'rgba(244, 63, 94, 0.26)' },
  ];

  ctx.font = '9px monospace';
  ctx.textAlign = 'center';
  labels.forEach((label, index) => {
    const angle = -Math.PI / 2 + index * 0.18;
    ctx.fillStyle = label.color;
    ctx.fillText(label.text, centerX + Math.cos(angle) * label.radius, centerY + Math.sin(angle) * label.radius);
  });

  ctx.restore();
}

function drawMemoryPulses(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timestamp: number,
  pulses: MemoryPulse[]
) {
  if (pulses.length === 0) return;

  const { centerX, centerY, coreRadius, innerRadius } = getNoegenesisMetrics(width, height);
  const targetX = width - Math.max(72, width * 0.12);
  const targetY = Math.max(72, height * 0.22);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (let index = pulses.length - 1; index >= 0; index -= 1) {
    const pulse = pulses[index];
    pulse.life -= 0.007;
    pulse.radius += 0.72;

    if (pulse.life <= 0) {
      pulses.splice(index, 1);
      continue;
    }

    const alpha = Math.max(0, Math.min(1, pulse.life));
    const travel = 1 - alpha;
    const drift = Math.sin(timestamp * 0.002 + pulse.angle) * 16;
    const px = centerX + (targetX - centerX) * travel + Math.cos(pulse.angle) * drift;
    const py = centerY + (targetY - centerY) * travel + Math.sin(pulse.angle) * drift;

    ctx.beginPath();
    ctx.arc(centerX, centerY, coreRadius + pulse.radius, 0, Math.PI * 2);
    ctx.strokeStyle = pulse.color.replace('ALPHA', String(0.22 * alpha));
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(px, py);
    ctx.strokeStyle = pulse.color.replace('ALPHA', String(0.18 * alpha));
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(px, py, 4 + alpha * 5, 0, Math.PI * 2);
    ctx.fillStyle = pulse.color.replace('ALPHA', String(0.38 + 0.34 * alpha));
    ctx.fill();

    if (alpha > 0.42) {
      ctx.font = '9px monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = pulse.color.replace('ALPHA', String(0.78 * alpha));
      ctx.fillText(pulse.label.toUpperCase().slice(0, 32), px + 10, py - 8);
    }

    const ringAlpha = Math.max(0, alpha - 0.22);
    ctx.beginPath();
    ctx.arc(centerX, centerY, innerRadius * (0.55 + travel * 0.28), 0, Math.PI * 2);
    ctx.strokeStyle = pulse.color.replace('ALPHA', String(0.08 * ringAlpha));
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.restore();
}

function drawCoreStatus(
  ctx: CanvasRenderingContext2D,
  width: number,
  runtime: NoegenesisRuntime,
  robotCount: number,
  intruderCount: number,
  genesisReconstruction = 0
) {
  const panelWidth = 220;
  const x = 24;
  const y = 70;
  const integrity = clamp(runtime.coreIntegrity, 0, 1);

  ctx.save();
  ctx.globalAlpha = 0.86;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
  ctx.strokeStyle = runtime.breachTimer > 0 ? 'rgba(244, 63, 94, 0.72)' : 'rgba(34, 211, 238, 0.38)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, panelWidth, 92, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#67e8f9';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('NOEGENESIS / NUCLEO', x + 14, y + 22);

  ctx.fillStyle = 'rgba(148, 163, 184, 0.78)';
  ctx.font = '9px monospace';
  ctx.fillText(`${robotCount} automatas  |  ${intruderCount} intrusos`, x + 14, y + 40);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(x + 14, y + 52, panelWidth - 28, 7);
  ctx.fillStyle = integrity > 0.45 ? '#22d3ee' : '#fb7185';
  ctx.fillRect(x + 14, y + 52, (panelWidth - 28) * integrity, 7);

  ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(integrity * 100)}%`, x + panelWidth - 14, y + 68);

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(216, 180, 254, 0.78)';
  ctx.fillText(`Nucleo G ${genesisReconstruction.toFixed(2)}%`, x + 14, y + 84);
  ctx.restore();
}

export default function IncubatorArena({
  robots,
  identities,
  logs,
  noegenesisEvent,
  genesisReconstruction = 0,
}: IncubatorArenaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reqRef = useRef<number>();
  const lastLogIdRef = useRef<number>(-1);
  const lastNoegenesisEventIdRef = useRef<string>();
  const queuedEventsRef = useRef<IncubatorEvent[]>([]);
  const memoryPulsesRef = useRef<MemoryPulse[]>([]);
  // Diccionario por id — evita desalineación de identidad si se borra un robot del medio
  const simRobotsRef = useRef<Record<string, SimRobot>>({});
  const intrudersRef = useRef<SimIntruder[]>([]);
  const noegenesisRef = useRef<NoegenesisRuntime>({
    coreIntegrity: 1,
    coreGrowth: 0,
    invasionPressure: 0,
    nextIntruderAt: 0,
    breachTimer: 0,
    lastIntruderId: 0,
  });

  useEffect(() => {
    if (logs) {
      logs.forEach(log => {
        if (log.id > lastLogIdRef.current) {
          lastLogIdRef.current = log.id;
          if (log.event) queuedEventsRef.current.push(log.event);
        }
      });
    }
  }, [logs]);

  useEffect(() => {
    if (!noegenesisEvent || noegenesisEvent.id === lastNoegenesisEventIdRef.current) return;

    lastNoegenesisEventIdRef.current = noegenesisEvent.id;
    const isEcho = noegenesisEvent.type === 'genesis_echo';
    memoryPulsesRef.current.push({
      id: noegenesisEvent.id,
      life: 1,
      radius: 0,
      color: isEcho ? 'rgba(216, 180, 254, ALPHA)' : 'rgba(34, 211, 238, ALPHA)',
      label: noegenesisEvent.tacticalTrait || (isEcho ? 'Eco G detectado' : 'Memoria preservada'),
      angle: Math.random() * Math.PI * 2,
    });
    memoryPulsesRef.current = memoryPulsesRef.current.slice(-4);
    noegenesisRef.current.coreGrowth = clamp(noegenesisRef.current.coreGrowth + 0.016, 0, 1);
  }, [noegenesisEvent]);

  // Parche visual: actualiza piel/equipo y sincroniza psicología sin mover ni resetear la entidad
  useEffect(() => {
    robots.forEach(r => {
      const sim = simRobotsRef.current[r.id];
      if (sim) {
        // Skin update
        sim.color       = r.color;
        sim.radius      = r.radius || 12;
        sim.chassisType = r.chassisType;
        sim.weaponType  = r.weaponType;
        sim.locomotionType = r.locomotionType;
        sim.systemId   = r.parts?.system;
        sim.weaponId   = r.parts?.weapon;
        sim.movementId = r.parts?.movement;
        // Psychology sync
        const ident = identities[r.classId];
        if (ident?.psychologicalState) {
          sim.mood         = ident.psychologicalState.dominantMood || sim.mood;
          sim.moodRecovery = ident.psychologicalState.recoveryTimer || sim.moodRecovery;
          sim.traits       = ident.traits || sim.traits;
        }
      }
    });
  }, [robots, identities]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = canvas.clientWidth;
    let height = canvas.clientHeight;
    canvas.width = width;
    canvas.height = height;

    // ── Cargar estado persistente desde localStorage ──────────────────────
    const savedState: Record<string, { x: number; y: number; angle: number; mood: string; behaviorState: string; stateTimer: number }> = (() => {
      try { return JSON.parse(localStorage.getItem('incubator_state') || '{}'); } catch { return {}; }
    })();

    // ── Sincronizar dicionario de SimRobots ───────────────────────────────
    const incomingIds = new Set(robots.map(r => r.id));

    // 2. Garbage Collection: Eliminar robots que ya no existen en la lista
    const currentIds = new Set(robots.map(r => r.id));
    Object.keys(simRobotsRef.current).forEach(id => {
      if (!currentIds.has(id)) {
        delete simRobotsRef.current[id];
      }
    });

    // Crear entidades nuevas — nunca tocar las que ya existen
    robots.forEach(r => {
      if (!simRobotsRef.current[r.id]) {
        const ident = identities[r.classId];
        const saved = savedState[r.id];
        const birthAngle = Math.random() * Math.PI * 2;
        const birthDist = Math.random() * Math.min(width, height) * 0.08;
        const birthX = width / 2 + Math.cos(birthAngle) * birthDist;
        const birthY = height / 2 + Math.sin(birthAngle) * birthDist;
        simRobotsRef.current[r.id] = {
          id: r.id,
          classId: r.classId,
          x:      saved?.x     ?? birthX,
          y:      saved?.y     ?? birthY,
          vx: 0, vy: 0,
          targetX: birthX + (Math.random() - 0.5) * 40,
          targetY: birthY + (Math.random() - 0.5) * 40,
          angle:  saved?.angle ?? Math.random() * Math.PI * 2,
          color: r.color,
          radius: r.radius || 12,
          traits: ident?.traits || [],
          timer: 0,
          isDashing: false,
          chassisType: r.chassisType,
          weaponType:  r.weaponType,
          locomotionType: r.locomotionType,
          systemId:    r.parts?.system,
          weaponId:    r.parts?.weapon,
          movementId:  r.parts?.movement,
          speed: 0,
          activeEvent: null,
          eventTimer: 0,
          behaviorState: (saved?.behaviorState as BehaviorState) || 'IDLE',
          stateTimer:    saved?.stateTimer ?? (Math.random() * 200 + 100),
          stateMaxTimer: 300,
          stagnationTimer: 0,
          mood:         saved?.mood || ident?.psychologicalState?.dominantMood || 'CALM',
          moodRecovery: ident?.psychologicalState?.recoveryTimer || 0
        };
      }
    });

    const particles: SimParticle[] = [];
    const projectiles: SimProjectile[] = [];

    const handleResize = () => {
      width = canvas.parentElement?.clientWidth || window.innerWidth;
      height = canvas.parentElement?.clientHeight || window.innerHeight;
      canvas.width = width;
      canvas.height = height;
    };
    window.addEventListener('resize', handleResize);

    const loop = (timestamp: number) => {
      ctx.fillStyle = '#030712'; // gray-950
      ctx.fillRect(0, 0, width, height);

      // Stable observatory camera: the Vivero should breathe, not pan.
      const breath = Math.sin(timestamp * 0.00055);
      const camScale = 1.055 + breath * 0.012;
      const camOffsetX = Math.sin(timestamp * 0.00017) * Math.min(8, width * 0.006);
      const camOffsetY = Math.cos(timestamp * 0.00013) * Math.min(6, height * 0.005);

      ctx.save();
      ctx.translate(width / 2 + camOffsetX, height / 2 + camOffsetY);
      ctx.scale(camScale, camScale);
      ctx.translate(-width / 2, -height / 2);

      const simRobots = Object.values(simRobotsRef.current) as SimRobot[];
      drawNoegenesisField(ctx, width, height, timestamp, simRobots, robots);

      // Grid de fondo tenue
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 1;
      for (let i = -100; i < width + 100; i += 40) {
        ctx.beginPath(); ctx.moveTo(i, -100); ctx.lineTo(i, height + 100); ctx.stroke();
      }
      for (let i = -100; i < height + 100; i += 40) {
        ctx.beginPath(); ctx.moveTo(-100, i); ctx.lineTo(width + 100, i); ctx.stroke();
      }

      // Draw Noegenesis layers (diegetic world structure)
      const { centerX, centerY, coreRadius, innerRadius, defenseRadius, exteriorRadius } = getNoegenesisMetrics(width, height);
      const noegenesis = noegenesisRef.current;
      const intruders = intrudersRef.current;
      noegenesis.breachTimer = Math.max(0, noegenesis.breachTimer - 1);
      noegenesis.invasionPressure = clamp(
        noegenesis.invasionPressure + (robots.length > 0 ? 0.00014 : -0.0003),
        0,
        1
      );

      const padX = Math.max(48, Math.min(120, width * 0.08));
      const padY = Math.max(44, Math.min(90, height * 0.14));
      const clampToArena = (tx: number, ty: number, r: number = 0) => ({
        x: Math.max(padX + r, Math.min(width - padX - r, tx)),
        y: Math.max(padY + r, Math.min(height - padY - r, ty))
      });

      const pointInRing = (minRadius: number, maxRadius: number) => {
        const angle = Math.random() * Math.PI * 2;
        const dist = minRadius + Math.random() * Math.max(1, maxRadius - minRadius);
        return clampToArena(centerX + Math.cos(angle) * dist, centerY + Math.sin(angle) * dist);
      };

      const sparringX = centerX - defenseRadius * 0.55;
      const sparringY = centerY;
      drawNoegenesisLayers(ctx, width, height, timestamp, noegenesis);
      drawMemoryPulses(ctx, width, height, timestamp, memoryPulsesRef.current);

      // Update and draw particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy;
        p.life -= 0.02;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Update and draw projectiles (pacific mode, they fade out)
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.x += p.vx; p.y += p.vy;
        p.life -= 0.05;
        if (p.life <= 0) {
          projectiles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.save();
        ctx.fillStyle = p.color;
        
        if (p.weaponType === 'plasma') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 1.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * 0.5, 0, Math.PI * 2); ctx.fill();
        } else if (p.weaponType === 'gauss') {
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.atan2(p.vy, p.vx));
          ctx.fillRect(-12, -2, 24, 4);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        ctx.globalAlpha = 1;
      }

      // Process queued events
      while (queuedEventsRef.current.length > 0) {
        const ev = queuedEventsRef.current.shift();
        if (ev) {
          const robot = simRobots.find(r => r.classId === ev.robotId);
          if (robot) {
            robot.activeEvent = ev.type;
            robot.eventTimer = 90; // 1.5s active time

            if (ev.type === 'dash') {
              robot.isDashing = true;
              robot.vx = Math.cos(robot.angle + Math.PI/2 * (Math.random() > 0.5 ? 1 : -1)) * 8;
              robot.vy = Math.sin(robot.angle + Math.PI/2 * (Math.random() > 0.5 ? 1 : -1)) * 8;
            } else if (ev.type === 'shoot') {
              const shootAngle = robot.angle + (Math.random() - 0.5)*0.2;
              projectiles.push({
                x: robot.x + Math.cos(shootAngle)*robot.radius, 
                y: robot.y + Math.sin(shootAngle)*robot.radius,
                vx: Math.cos(shootAngle) * 10, vy: Math.sin(shootAngle) * 10,
                life: 1, color: robot.color, weaponType: robot.weaponType, radius: 4
              });
            } else if (ev.type === 'repair') {
              for(let i=0; i<15; i++) {
                particles.push({
                  x: robot.x + (Math.random()-0.5)*robot.radius*3,
                  y: robot.y + (Math.random()-0.5)*robot.radius*3,
                  vx: 0, vy: -0.5 - Math.random(),
                  life: 1.5, color: '#10b981', size: Math.random()*2+1
                });
              }
            } else if (ev.type === 'impact') {
               for(let i=0; i<10; i++) {
                 particles.push({
                    x: robot.x + Math.cos(robot.angle)*robot.radius,
                    y: robot.y + Math.sin(robot.angle)*robot.radius,
                    vx: (Math.random()-0.5)*4 - Math.cos(robot.angle)*2,
                    vy: (Math.random()-0.5)*4 - Math.sin(robot.angle)*2,
                    life: 0.8, color: '#f59e0b', size: Math.random()*3+1
                 });
               }
            } else if (ev.type === 'panic') {
                robot.targetX = robot.x + (Math.random()-0.5)*150;
                robot.targetY = robot.y + (Math.random()-0.5)*150;
            }
          }
        }
      }

      if (noegenesis.nextIntruderAt === 0) {
        noegenesis.nextIntruderAt = timestamp + 4200;
      }

      const maxIntruders = Math.min(4, 1 + Math.ceil(robots.length * 0.45));
      if (robots.length > 0 && intruders.length < maxIntruders && timestamp > noegenesis.nextIntruderAt) {
        const angle = Math.random() * Math.PI * 2;
        const spawnRadius = defenseRadius + Math.random() * Math.max(20, exteriorRadius - defenseRadius);
        const maxHp = 24 + robots.length * 5 + noegenesis.invasionPressure * 24;
        intruders.push({
          id: `intruder-${++noegenesis.lastIntruderId}`,
          x: centerX + Math.cos(angle) * spawnRadius,
          y: centerY + Math.sin(angle) * spawnRadius,
          vx: 0,
          vy: 0,
          angle: angle + Math.PI,
          radius: 8 + Math.random() * 4,
          hp: maxHp,
          maxHp,
          breach: 0,
          color: Math.random() > 0.45 ? '#fb7185' : '#a855f7',
          phase: Math.random() * Math.PI * 2,
        });
        noegenesis.nextIntruderAt = timestamp + Math.max(
          3500,
          9000 + Math.random() * 5500 - noegenesis.invasionPressure * 4200
        );
      }

      for (let i = intruders.length - 1; i >= 0; i--) {
        const intruder = intruders[i];
        const dxCore = centerX - intruder.x;
        const dyCore = centerY - intruder.y;
        const distCore = Math.hypot(dxCore, dyCore);

        if (intruder.hp <= 0) {
          for (let n = 0; n < 16; n++) {
            particles.push({
              x: intruder.x,
              y: intruder.y,
              vx: (Math.random() - 0.5) * 4,
              vy: (Math.random() - 0.5) * 4,
              life: 0.9,
              color: '#22d3ee',
              size: Math.random() * 2 + 1,
            });
          }
          noegenesis.coreGrowth = clamp(noegenesis.coreGrowth + 0.018, 0, 1);
          intruders.splice(i, 1);
          continue;
        }

        if (distCore > coreRadius + intruder.radius * 0.8) {
          const angleToCore = Math.atan2(dyCore, dxCore);
          const speed = 0.16 + noegenesis.invasionPressure * 0.12;
          intruder.vx += Math.cos(angleToCore) * speed * 0.08;
          intruder.vy += Math.sin(angleToCore) * speed * 0.08;
          intruder.angle = angleToCore;
          const currentSpeed = Math.hypot(intruder.vx, intruder.vy);
          const maxSpeed = 0.36 + noegenesis.invasionPressure * 0.18;
          if (currentSpeed > maxSpeed) {
            intruder.vx = (intruder.vx / currentSpeed) * maxSpeed;
            intruder.vy = (intruder.vy / currentSpeed) * maxSpeed;
          }
        } else {
          intruder.breach++;
          intruder.vx *= 0.86;
          intruder.vy *= 0.86;
          noegenesis.coreIntegrity = clamp(noegenesis.coreIntegrity - (0.00014 + noegenesis.invasionPressure * 0.00008), 0.18, 1);
          noegenesis.breachTimer = 24;

          if (intruder.breach % 8 === 0) {
            particles.push({
              x: centerX + (Math.random() - 0.5) * coreRadius,
              y: centerY + (Math.random() - 0.5) * coreRadius,
              vx: (Math.random() - 0.5) * 0.8,
              vy: (Math.random() - 0.5) * 0.8,
              life: 0.9,
              color: '#fb7185',
              size: Math.random() * 2 + 1,
            });
          }
        }

        intruder.x += intruder.vx;
        intruder.y += intruder.vy;
        intruder.vx *= 0.98;
        intruder.vy *= 0.98;

        ctx.save();
        ctx.translate(intruder.x, intruder.y);
        ctx.rotate(intruder.angle);
        ctx.shadowBlur = 18;
        ctx.shadowColor = intruder.color;
        ctx.fillStyle = intruder.color;
        ctx.strokeStyle = '#fecdd3';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(intruder.radius * 1.5, 0);
        ctx.lineTo(-intruder.radius, -intruder.radius * 0.85);
        ctx.lineTo(-intruder.radius * 0.5, 0);
        ctx.lineTo(-intruder.radius, intruder.radius * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.beginPath();
        ctx.moveTo(intruder.x, intruder.y);
        ctx.lineTo(centerX, centerY);
        ctx.strokeStyle = `rgba(244, 63, 94, ${0.08 + Math.min(0.18, intruder.breach * 0.006)})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        const hpPct = clamp(intruder.hp / intruder.maxHp, 0, 1);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.fillRect(intruder.x - 14, intruder.y - intruder.radius - 10, 28, 3);
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(intruder.x - 14, intruder.y - intruder.radius - 10, 28 * hpPct, 3);
      }

      // Update and draw robots
      simRobots.forEach(r => {
        const robotConfig = robots.find(source => source.id === r.id);
        r.timer++;
        
        // --- BEHAVIOR STATE MANAGEMENT ---
        r.stateTimer--;
        
        if (r.stateTimer <= 0) {
          const currentMood = r.mood;
          const isStalker = r.systemId === 'part_cloak_module';
          const isMedic   = r.systemId === 'part_nanobot_hive';
          const rand = Math.random();
          
          let nextState: BehaviorState = 'IDLE';

          // PRIORIDAD 1: TRAUMA (El miedo anula los instintos de pieza)
          if (currentMood === 'TRAUMATIZED' || currentMood === 'PARANOID') {
            nextState = rand < 0.6 ? 'REPAIR' : 'IDLE';
          } 
          // PRIORIDAD 2: INSTINTOS DE PIEZA (Si está calmado o dominante)
          else if (isStalker) {
            nextState = rand < 0.7 ? 'PATROL' : 'SPARRING'; // Los acechadores patrullan mucho buscando víctimas
          } else if (isMedic) {
            nextState = rand < 0.6 ? 'OBSERVE' : 'WANDER'; // Los médicos socializan o vagan
          }
          // PRIORIDAD 3: COMPORTAMIENTO ESTÁNDAR
          else {
            if (rand < 0.3) nextState = 'IDLE';
            else if (rand < 0.6) nextState = 'PATROL';
            else if (rand < 0.8) nextState = 'OBSERVE';
            else if (rand < 0.95) nextState = 'SPARRING';
            else nextState = 'REPAIR';
          }

          r.behaviorState = nextState;

          // --- INITIALIZE NEW STATE ---
          if (r.behaviorState === 'IDLE') r.stateTimer = 60 * (8 + Math.random() * 12);
          else if (r.behaviorState === 'PATROL') r.stateTimer = 60 * (15 + Math.random() * 25);
          else if (r.behaviorState === 'OBSERVE') r.stateTimer = 60 * (10 + Math.random() * 15);
          else if (r.behaviorState === 'REPAIR') r.stateTimer = 60 * (12 + Math.random() * 18);
          else if (r.behaviorState === 'SPARRING') r.stateTimer = 60 * (10 + Math.random() * 10);
          else r.stateTimer = 60 * (10 + Math.random() * 10);

          // Modificar duración por humor
          if (r.mood === 'TRAUMATIZED') r.stateTimer *= 1.5; 
          if (r.mood === 'AGITATED') r.stateTimer *= 0.5; 
          
          // Set target based on Noegenesis layers
          let clamped = pointInRing(0, innerRadius);
          if (r.behaviorState === 'IDLE') {
            clamped = pointInRing(0, coreRadius * 0.9);
          } else if (r.behaviorState === 'REPAIR') {
            clamped = pointInRing(coreRadius * 0.15, innerRadius * 0.72);
          } else if (r.behaviorState === 'OBSERVE') {
            const isIsolated = r.mood === 'ISOLATED' || r.mood === 'PARANOID';
            clamped = pointInRing(innerRadius * 0.5, isIsolated ? exteriorRadius * 0.92 : innerRadius * 0.95);
          } else if (r.behaviorState === 'PATROL') {
            clamped = pointInRing(innerRadius * 0.92, defenseRadius * 0.98);
          } else if (r.behaviorState === 'SPARRING') {
            clamped = pointInRing(defenseRadius * 0.62, defenseRadius * 1.02);
          } else {
            clamped = pointInRing(innerRadius * 0.75, exteriorRadius * 0.9);
          }

          r.targetX = clamped.x;
          r.targetY = clamped.y;
          
          r.stateMaxTimer = r.stateTimer;
        }

        let defendingThreat: SimIntruder | undefined;
        let defendingThreatDistance = Infinity;
        intruders.forEach(intruder => {
          const distance = Math.hypot(intruder.x - r.x, intruder.y - r.y);
          const distToCore = Math.hypot(intruder.x - centerX, intruder.y - centerY);
          if (distToCore <= exteriorRadius && distance < defendingThreatDistance) {
            defendingThreat = intruder;
            defendingThreatDistance = distance;
          }
        });

        if (defendingThreat && r.behaviorState !== 'REPAIR') {
          const threatToCore = Math.atan2(defendingThreat.y - centerY, defendingThreat.x - centerX);
          const orbit = Math.sin((r.timer + r.x) * 0.045) * 18;
          const intercept = clampToArena(
            defendingThreat.x - Math.cos(threatToCore) * 24 + Math.cos(threatToCore + Math.PI / 2) * orbit,
            defendingThreat.y - Math.sin(threatToCore) * 24 + Math.sin(threatToCore + Math.PI / 2) * orbit,
            r.radius
          );
          r.targetX = intercept.x;
          r.targetY = intercept.y;
        }

        const hasTrait = (t: string) => r.traits.includes(t);

        // Distancia al target
        const dx = r.targetX - r.x;
        const dy = r.targetY - r.y;
        const dist = Math.hypot(dx, dy);

        let speedMult = r.behaviorState === 'SPARRING' ? 0.5 : (r.behaviorState === 'PATROL' ? 0.3 : 0.1);
        let targetAngle = Math.atan2(dy, dx);

        if (defendingThreat && r.behaviorState !== 'REPAIR') {
          const threatDistance = Math.hypot(defendingThreat.x - r.x, defendingThreat.y - r.y);
          targetAngle = Math.atan2(defendingThreat.y - r.y, defendingThreat.x - r.x);
          speedMult = r.movementId === 'part_thrusters' ? 0.78 : 0.62;

          if (threatDistance < r.radius + defendingThreat.radius + 18) {
            const weaponDamage =
              r.weaponId === 'part_railgun' ? 0.28 :
              r.weaponId === 'part_plasma_cannon' ? 0.22 :
              r.weaponId === 'part_blaster' ? 0.18 :
              0.14;
            defendingThreat.hp -= weaponDamage;
            r.activeEvent = 'impact';
            r.eventTimer = Math.max(r.eventTimer, 8);

            if (Math.random() < 0.22) {
              particles.push({
                x: defendingThreat.x + (Math.random() - 0.5) * defendingThreat.radius,
                y: defendingThreat.y + (Math.random() - 0.5) * defendingThreat.radius,
                vx: (Math.random() - 0.5) * 2,
                vy: (Math.random() - 0.5) * 2,
                life: 0.45,
                color: '#facc15',
                size: Math.random() * 2 + 1,
              });
            }
          }
        }

        const distanceToCore = Math.hypot(r.x - centerX, r.y - centerY);
        const isCoreWorker = r.systemId === 'part_nanobot_hive' || r.behaviorState === 'REPAIR';
        if (isCoreWorker && distanceToCore < innerRadius * 0.92 && noegenesis.coreIntegrity < 1) {
          noegenesis.coreIntegrity = clamp(noegenesis.coreIntegrity + 0.00115, 0.18, 1);
          if (Math.random() < 0.08) {
            particles.push({
              x: centerX + (Math.random() - 0.5) * coreRadius * 1.4,
              y: centerY + (Math.random() - 0.5) * coreRadius * 1.4,
              vx: (Math.random() - 0.5) * 0.6,
              vy: -0.4 - Math.random() * 0.4,
              life: 0.8,
              color: '#34d399',
              size: Math.random() * 1.8 + 1,
            });
          }
        } else if (!defendingThreat && distanceToCore < innerRadius && r.behaviorState === 'IDLE') {
          noegenesis.coreGrowth = clamp(noegenesis.coreGrowth + 0.000035, 0, 1);
        }
        
        // Micro-expresividad: Hesitación
        const isHesitating = r.stateTimer > r.stateMaxTimer - 90; // Pausa de 1.5s al cambiar estado


        if (dist < 20) {
           if (r.behaviorState === 'IDLE' || r.behaviorState === 'REPAIR' || r.behaviorState === 'OBSERVE') {
              speedMult = 0; // stop moving
              targetAngle = r.angle; // keep facing current direction
              
              if (r.behaviorState === 'OBSERVE') {
                // Micro-orientación hacia acción
                let lookDistX = sparringX;
                let lookDistY = sparringY;
                
                // Si alguien dispara cerca, míralo a él en vez de al centro del ring
                const recentShot = projectiles[projectiles.length - 1];
                if (recentShot) {
                  lookDistX = recentShot.x;
                  lookDistY = recentShot.y;
                }
                targetAngle = Math.atan2(lookDistY - r.y, lookDistX - r.x);
              }
            } else if (r.behaviorState === 'PATROL') {
              const c = pointInRing(innerRadius * 0.92, defenseRadius * 0.98);
              r.targetX = c.x;
              r.targetY = c.y;
           } else if (r.behaviorState === 'SPARRING') {
             // Terminó un "intercambio" de sparring. Puede aburrirse y salir del estado.
             if (Math.random() < 0.3) {
               r.stateTimer = 0; // Forzar salida limpia
             } else {
               const c = pointInRing(defenseRadius * 0.62, defenseRadius * 1.02);
               r.targetX = c.x;
               r.targetY = c.y;
             }
           }
        }
        
        // Perfil de movimiento SPARRING (Entrenamiento ritualizado)
        if (r.behaviorState === 'SPARRING') {
           const angleToRing = Math.atan2(sparringY - r.y, sparringX - r.x);
           if (dist < 60) {
              // Micro wandering / Strafing: Mantiene la vista en el oponente, avanza o retrocede sutilmente
              targetAngle = angleToRing + (Math.random() * 0.2 - 0.1);
              speedMult = 0.15 + Math.sin(r.timer * 0.03) * 0.25; // oscila suavemente
           } else {
              // Corre hacia el objetivo, pero "mirando" un poco hacia el centro (orbitando)
              targetAngle = Math.atan2(dy, dx) * 0.5 + angleToRing * 0.5;
           }
        }

        // --- SISTEMA NERVIOSO: Prevención de estancamiento conductual ---
        if (r.speed < 0.05 && r.behaviorState !== 'IDLE' && r.behaviorState !== 'REPAIR' && r.behaviorState !== 'OBSERVE') {
           r.stagnationTimer++;
        } else {
           r.stagnationTimer = 0;
        }

        // Escape impulse obligatorio si hay estancamiento (parálisis lógica)
        if (r.stagnationTimer > 60) {
           // Forzar salida masiva del vector estancado
           const escapeAngle = Math.random() * Math.PI * 2;
           const c = clampToArena(r.x + Math.cos(escapeAngle) * 150, r.y + Math.sin(escapeAngle) * 150);
           r.targetX = c.x;
           r.targetY = c.y;
           r.stagnationTimer = 0;
           
           // Si estaba haciendo sparring, a veces se aburre después de estancarse
           if (r.behaviorState === 'SPARRING' && Math.random() < 0.5) {
             r.stateTimer = 0; 
           }
        }

        if (isHesitating && r.behaviorState !== 'SPARRING') {
          speedMult = 0; // Solo rota hacia el objetivo, pero no avanza aún
        }

        // Comportamientos por Trait afectan el ritmo sutilmente
        if (hasTrait('Inestable') && r.behaviorState === 'SPARRING') {
          if (Math.random() < 0.02) targetAngle += (Math.random() - 0.5) * Math.PI;
        }
        if (hasTrait('Dañado') && r.behaviorState !== 'REPAIR' && Math.random() < 0.05) {
          particles.push({
            x: r.x + (Math.random() - 0.5) * r.radius,
            y: r.y + (Math.random() - 0.5) * r.radius,
            vx: (Math.random() - 0.5) * 1, vy: (Math.random() - 0.5) * 1,
            life: 0.5, color: '#f59e0b', size: Math.random() * 2 + 1
          });
        }
        if (r.behaviorState === 'SPARRING' && Math.random() < 0.005) {
          // Sparring falso
          const shootAngle = r.angle + (Math.random() - 0.5);
          projectiles.push({
            x: r.x + Math.cos(shootAngle)*r.radius, 
            y: r.y + Math.sin(shootAngle)*r.radius,
            vx: Math.cos(shootAngle) * 8, vy: Math.sin(shootAngle) * 8,
            life: 0.8, color: r.color, weaponType: r.weaponType, radius: 3
          });
        }

        if (r.isDashing) {
          r.x += r.vx;
          r.y += r.vy;
          r.speed = Math.hypot(r.vx, r.vy);
          r.vx *= 0.9;
          r.vy *= 0.9;
          if (r.speed < 0.5) r.isDashing = false;
          // Trail
          particles.push({
            x: r.x, y: r.y,
            vx: 0, vy: 0, life: 0.5, color: r.color, size: r.radius * 0.8
          });
        }

        // Movimiento normal con inercia suave (Inercia Conductual)
        let diff = targetAngle - r.angle;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        r.angle += diff * 0.03; // slower rotation

        // Lerp the speed to avoid instant start/stop
        r.speed += (speedMult - r.speed) * 0.03;
        r.x += Math.cos(r.angle) * r.speed;
        r.y += Math.sin(r.angle) * r.speed;

        // Mantener dentro de bordes más restrictivos (para no salirse del área visible del Vivero)
        if (r.x < padX) r.x = padX;
        if (r.x > width - padX) r.x = width - padX;
        if (r.y < padY) r.y = padY;
        if (r.y > height - padY) r.y = height - padY;

        if (robotConfig?.inheritedMemory) {
          const memoryPulse = 0.5 + Math.sin(timestamp * 0.003 + r.timer * 0.03) * 0.5;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.beginPath();
          ctx.arc(r.x, r.y, r.radius * (2.1 + memoryPulse * 0.34), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(216, 180, 254, ${0.18 + memoryPulse * 0.12})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(r.x, r.y);
          ctx.lineTo(centerX + (r.x - centerX) * 0.18, centerY + (r.y - centerY) * 0.18);
          ctx.strokeStyle = `rgba(168, 85, 247, ${0.10 + memoryPulse * 0.08})`;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }

        // ============================================
        // DIBUJAR ROBOT IDÉNTICO A ARENA.TSX
        // ============================================
        ctx.save();
        const isStealth = r.systemId === 'part_cloak_module' && (r.behaviorState === 'PATROL' || r.behaviorState === 'IDLE');
        if (isStealth) ctx.globalAlpha = 0.2;
        
        ctx.translate(r.x, r.y);
        ctx.rotate(r.angle);

        // Update active event timer
        if (r.activeEvent) {
          r.eventTimer--;
          if (r.eventTimer <= 0) r.activeEvent = null;
        }

        // Micro-expresividad: Respiración lumínica (Glow)
        let glowPulse = 1;
        let glowColor = r.color;

        if (r.behaviorState === 'IDLE') {
          glowPulse = 0.5 + Math.sin(timestamp * 0.002 + r.timer * 0.05) * 0.2;
        } else if (r.behaviorState === 'OBSERVE') {
          glowPulse = 0.3; // Brillo tenue del visor
        } else if (r.behaviorState === 'REPAIR') {
          glowPulse = 0.3 + Math.sin(timestamp * 0.005) * 0.2;
          glowColor = '#10b981'; // Pulsos verdes suaves
        } else if (r.behaviorState === 'SPARRING') {
          glowPulse = 0.8 + Math.random() * 0.4; // Chispas
        } else if (r.behaviorState === 'PATROL') {
          glowPulse = 0.6 + Math.sin(timestamp * 0.01) * 0.1; // Luz frontal oscilando
        }

        ctx.shadowBlur = r.activeEvent === 'overheat' ? 25 : (15 * glowPulse);
        ctx.shadowColor = r.activeEvent === 'overheat' ? '#f97316' : glowColor;

        // 1. Locomotion (Bottom Layer) — idéntico a Arena
        ctx.fillStyle = '#4B5563';
        ctx.strokeStyle = '#1F2937';
        ctx.lineWidth = 1;
        
        if (r.locomotionType === 'tracks') {
          ctx.fillRect(-r.radius, -r.radius - 4, r.radius * 2.2, 5);
          ctx.strokeRect(-r.radius, -r.radius - 4, r.radius * 2.2, 5);
          ctx.fillRect(-r.radius, r.radius - 1, r.radius * 2.2, 5);
          ctx.strokeRect(-r.radius, r.radius - 1, r.radius * 2.2, 5);
        } else if (r.locomotionType === 'thrusters') {
          ctx.beginPath();
          ctx.moveTo(-r.radius - 2, 0);
          ctx.lineTo(-r.radius - 10, -5);
          ctx.lineTo(-r.radius - 10, 5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          if (r.speed > 0.05) {
            ctx.fillStyle = '#10b981';
            ctx.beginPath();
            ctx.moveTo(-r.radius - 10, -3);
            ctx.lineTo(-r.radius - 20 - Math.random() * 8, 0);
            ctx.lineTo(-r.radius - 10, 3);
            ctx.fill();
          }
        } else if (r.locomotionType === 'bipedal') {
          ctx.beginPath();
          ctx.moveTo(-2, -r.radius);
          ctx.lineTo(-8, -r.radius - 6);
          ctx.lineTo(-2, -r.radius - 8);
          ctx.moveTo(-2, r.radius);
          ctx.lineTo(-8, r.radius + 6);
          ctx.lineTo(-2, r.radius + 8);
          ctx.stroke();
        }

        // 2. Chassis (Middle Layer)
        ctx.fillStyle = r.color;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;

        let bobOffset = 0;
        if (r.locomotionType === 'bipedal' && r.speed > 0) {
          bobOffset = Math.sin(r.timer * 0.1) * 2;
        }

        ctx.save();
        ctx.translate(0, bobOffset);

        ctx.beginPath();
        if (r.chassisType === 'light') {
          // TRIÁNGULO DARDO — igual que Arena
          ctx.moveTo(r.radius * 1.5, 0);
          ctx.lineTo(-r.radius * 0.8, -r.radius * 1.2);
          ctx.lineTo(-r.radius * 0.4, 0);
          ctx.lineTo(-r.radius * 0.8, r.radius * 1.2);
          ctx.closePath();
        } else if (r.chassisType === 'heavy') {
          // HEXÁGONO — igual que Arena
          for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i;
            const px = Math.cos(angle) * r.radius * 1.4;
            const py = Math.sin(angle) * r.radius * 1.4;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        } else {
          // OCTÁGONO — igual que Arena (standard/balanced)
          ctx.moveTo(r.radius, 0);
          ctx.lineTo(r.radius * 0.5, r.radius * 0.8);
          ctx.lineTo(-r.radius * 0.5, r.radius * 0.8);
          ctx.lineTo(-r.radius, 0);
          ctx.lineTo(-r.radius * 0.5, -r.radius * 0.8);
          ctx.lineTo(r.radius * 0.5, -r.radius * 0.8);
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();

        ctx.restore(); // end bob offset

        // 3. Weapon (Top Layer) — idéntico a Arena
        ctx.save();
        ctx.fillStyle = '#d1d5db';
        if (r.weaponType === 'blaster') {
          ctx.fillRect(r.radius * 0.8, -3, 8, 2);
          ctx.fillRect(r.radius * 0.8, 1, 8, 2);
        } else if (r.weaponType === 'plasma') {
          ctx.fillRect(r.radius * 0.5, -4, 6, 8);
          ctx.fillStyle = '#3B82F6';
          ctx.fillRect(r.radius * 0.5 + 2, -2, 6, 4);
        } else if (r.weaponType === 'gauss') {
          ctx.fillRect(r.radius * 0.4, -1.5, 20, 3);
        } else {
          ctx.fillRect(r.radius * 0.5, -2, 10, 4);
        }
        ctx.restore();

        // Aura de simulación pacífica o escudo activo
        if (r.activeEvent === 'shield') {
          ctx.fillStyle = 'rgba(6, 182, 212, 0.2)'; // cyan
          ctx.strokeStyle = 'rgba(6, 182, 212, 0.8)';
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const hexA = (Math.PI / 3) * i;
            const px = Math.cos(hexA) * r.radius * 1.8;
            const py = Math.sin(hexA) * r.radius * 1.8;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
          ctx.beginPath(); ctx.arc(0, 0, r.radius * 1.5, 0, Math.PI * 2); ctx.fill();
        }

        ctx.restore(); // end robot translation
        
        // Draw Behavior State Text
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.font = '8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`[${r.behaviorState}]`, r.x, r.y + r.radius + 15);
      });

      ctx.restore(); // end camera transformation
      drawCoreStatus(ctx, width, noegenesis, simRobots.length, intruders.length, genesisReconstruction);

      reqRef.current = requestAnimationFrame(loop);
    };

    reqRef.current = requestAnimationFrame(loop);

    // ── Persistencia emocional cada 10s ──────────────────────────────────
    const persistInterval = setInterval(() => {
      const snapshot: Record<string, object> = {};
      (Object.values(simRobotsRef.current) as SimRobot[]).forEach(r => {
        snapshot[r.id] = { x: r.x, y: r.y, angle: r.angle, mood: r.mood, behaviorState: r.behaviorState, stateTimer: r.stateTimer };
      });
      localStorage.setItem('incubator_state', JSON.stringify(snapshot));
    }, 10_000);

    return () => {
      clearInterval(persistInterval);
      window.removeEventListener('resize', handleResize);
      if (reqRef.current) cancelAnimationFrame(reqRef.current);
      // Guardar al desmontar también
      const snapshot: Record<string, object> = {};
      (Object.values(simRobotsRef.current) as SimRobot[]).forEach(r => {
        snapshot[r.id] = { x: r.x, y: r.y, angle: r.angle, mood: r.mood, behaviorState: r.behaviorState, stateTimer: r.stateTimer };
      });
      localStorage.setItem('incubator_state', JSON.stringify(snapshot));
    };
  }, [robots, identities]);

  return (
    <canvas 
      ref={canvasRef} 
      className="absolute inset-0 w-full h-full opacity-60 pointer-events-none mix-blend-screen"
    />
  );
}
