import React, { useState, useEffect, useRef } from 'react';
import { RobotConfig, RobotState, Projectile, Obstacle, Debris, TrapZone, AIContext, LogicChain, Particle, ComboDefinition, InteractiveElement } from '../types';
import { AIBrain } from '../utils/AIBrain';
import { ComboExecutor } from '../ai/ComboExecutor';
import { ComboSynthesizer } from '../ai/ComboSynthesizer';
import { AdaptiveDecider } from '../ai/AdaptiveDecider';
import { BattleLogger } from '../utils/BattleLogger';
import { renderDashTrail, renderOverheat, renderShieldDome, renderTankRecoil, renderPlasmaNova } from '../utils/VisualEffects';
import { PARTS_DB } from '../data/partsData';
import { VISUAL_BIOMES } from '../constants';
import { generarMapaTactico } from '../utils/LevelGenerator';
import { saveAs } from 'file-saver'; // Fuerza nombre correcto en todos los navegadores


interface VisualDecoration {
  x: number;
  y: number;
  type: string;
  rotation: number;
  size: number;
  opacity: number;
  points?: { x: number, y: number }[]; // For organic rocks
}

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  opacity: number;
}

function lineIntersectsLine(
  x1: number, y1: number, x2: number, y2: number,
  x3: number, y3: number, x4: number, y4: number
): boolean {
  const den = ((y4-y3)*(x2-x1) - (x4-x3)*(y2-y1));
  if (den === 0) return false;
  const uA = ((x4-x3)*(y1-y3) - (y4-y3)*(x1-x3)) / den;
  const uB = ((x2-x1)*(y1-y3) - (y2-y1)*(x1-x3)) / den;
  return (uA >= 0 && uA <= 1 && uB >= 0 && uB <= 1);
}

function lineIntersectsRect(
  x1: number, y1: number, x2: number, y2: number,
  rx: number, ry: number, rw: number, rh: number
): boolean {
  if (x1 >= rx && x1 <= rx + rw && y1 >= ry && y1 <= ry + rh) return true;
  if (x2 >= rx && x2 <= rx + rw && y2 >= ry && y2 <= ry + rh) return true;

  const left = lineIntersectsLine(x1, y1, x2, y2, rx, ry, rx, ry + rh);
  const right = lineIntersectsLine(x1, y1, x2, y2, rx + rw, ry, rx + rw, ry + rh);
  const top = lineIntersectsLine(x1, y1, x2, y2, rx, ry, rx + rw, ry);
  const bottom = lineIntersectsLine(x1, y1, x2, y2, rx, ry + rh, rx + rw, ry + rh);

  return left || right || top || bottom;
}

function checkLineOfSight(
  x1: number, y1: number, x2: number, y2: number,
  obstacles: Obstacle[]
): { isBlocked: boolean, obstacleHit: Obstacle | null } {
  for (const obs of obstacles) {
    if (lineIntersectsRect(x1, y1, x2, y2, obs.x, obs.y, obs.width, obs.height)) {
      return { isBlocked: true, obstacleHit: obs };
    }
  }
  return { isBlocked: false, obstacleHit: null };
}

interface ArenaProps {
  activeUnitsConfig: RobotConfig[];
  onLog: (msg: string, type: 'info' | 'combat' | 'learning') => void;
  onStatsUpdate: (units: RobotState[]) => void;
  onGameOver: (summary: import('../types').BattleSummary) => void;
}

export default function Arena({ activeUnitsConfig, onLog, onStatsUpdate, onGameOver }: ArenaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>();
  const lastUpdateRef = useRef<number>(0);
  const aiEvalTimerRef = useRef<number>(0);

  // Game state refs to avoid re-renders
  const activeUnitsRef = useRef<RobotState[]>([]);
  const brainsRef = useRef<Map<string, AIBrain>>(new Map());
  const decidersRef = useRef<Map<string, AdaptiveDecider>>(new Map());
  const matchIdRef = useRef(`match_${Date.now()}`);
  const loggerRef = useRef<BattleLogger>(new BattleLogger(matchIdRef.current));
  const diagnosticCacheRef = useRef<Map<string, string[]>>(new Map());
  const diagnoseThrottleRef = useRef<number>(0);

  const projectilesRef = useRef<Projectile[]>([]);
  const obstaclesRef = useRef<Obstacle[]>([]);
  const debrisRef = useRef<Debris[]>([]);
  const trapsRef = useRef<TrapZone[]>([]);
  const isGameOverRef = useRef(false);

  const [mapRadius, setMapRadius] = useState<number>(0);
  const [isAutonomousMode, setIsAutonomousMode] = useState(false);
  const [selectedUnitForMemory, setSelectedUnitForMemory] = useState<string | null>(null);
  
  // Biome and Visual Assets (Persistent for session)
  const biomeRef = useRef(Object.values(VISUAL_BIOMES)[Math.floor(Math.random() * Object.values(VISUAL_BIOMES).length)]);
  /** Semilla del mapa de la sesión actual */
  const mapSeedRef = useRef(Math.floor(Math.random() * 999999));
  const decorationsRef = useRef<VisualDecoration[]>([]);
  const ambientParticlesRef = useRef<AmbientParticle[]>([]);
  const rainAngleRef = useRef(-20 - Math.random() * 15); // Ángulo de lluvia persistente
  const gridOffsetRef = useRef({ x: 0, y: 0 });
  const startTimeRef = useRef<number>(Date.now());
  /** Waypoints de navegación generados para el mapa actual */
  const waypointsRef = useRef<{ x: number; y: number }[]>([]);
  /** Elementos interactivos del bioma (Vapor, Dunas) */
  const interactiveElementsRef = useRef<InteractiveElement[]>([]);
  /** Offscreen canvas para el fondo estático (suelo, grid, decoraciones) */
  const offscreenBgRef = useRef<HTMLCanvasElement | null>(null);
  /** Flag: ¿el fondo estático ya fue dibujado en el offscreen canvas? */
  const bgReadyRef = useRef(false);

  // ─── Efectos de Game Juice ─────────────────────────────────────────────
  /** Chispas de rebote de proyectil: { x, y, life, maxLife } */
  const bounceSparkRef = useRef<{ x: number; y: number; life: number; maxLife: number } | null>(null);
  /** Línea de trayectoria post-rebote: { x1,y1,x2,y2,life,maxLife } */
  const bounceTrailRef = useRef<{ x1: number; y1: number; x2: number; y2: number; life: number; maxLife: number } | null>(null);
  /** Timestamp del último flash de borde de la zona (throttle a 0.5s) */
  const zoneBorderFlashRef = useRef(0);
  /** ¿Algún robot está fuera de zona este frame? */
  const anyOutsideZoneRef = useRef(false);

  // ─── Grabación de Partida (MediaRecorder API) ─────────────────────────
  /** Grabador de canvas → video WebM */
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  /** Chunks de datos de video acumulados durante la partida */
  const videoChunksRef = useRef<Blob[]>([]);
  /** Flag para evitar doble descarga (game over + cleanup del useEffect) */
  const yaGuardadoRef = useRef(false);










  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Initial map radius
    setMapRadius(Math.min(canvas.width, canvas.height) / 2);

    // Generate procedural decorations (Ground Clutter) once
    if (decorationsRef.current.length === 0) {
      const biome = biomeRef.current;
      const decos: VisualDecoration[] = [];
      const count = 40 + Math.floor(Math.random() * 20); // Clamped total clutter
      
      for (let i = 0; i < count; i++) {
        const type = biome.decorations[Math.floor(Math.random() * biome.decorations.length)];
        const deco: VisualDecoration = {
          x: Math.random() * canvas.width,
          y: Math.random() * canvas.height,
          type,
          rotation: Math.random() * Math.PI * 2,
          size: 5 + Math.random() * 20,
          opacity: 0.15 + Math.random() * 0.25,
        };

        // Special handling for organic shapes (rocks/cracks)
        if (type === 'rock' || type === 'crack') {
          const pointsCount = 4 + Math.floor(Math.random() * 4);
          deco.points = [];
          for (let p = 0; p < pointsCount; p++) {
            const angle = (p / pointsCount) * Math.PI * 2;
            const dist = deco.size * (0.6 + Math.random() * 0.4);
            deco.points.push({ x: Math.cos(angle) * dist, y: Math.sin(angle) * dist });
          }
        }
        decos.push(deco);
      }
      decorationsRef.current = decos;
    }

    // Handle Resize
    const resizeCanvas = () => {
      const parent = canvas.parentElement;
      if (parent) {
        canvas.width = parent.clientWidth;
        canvas.height = parent.clientHeight;
      } else {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
      }
      setMapRadius(Math.min(canvas.width, canvas.height) / 2);
      generateEnvironment(canvas.width, canvas.height);
    };

    // Generación Táctica Procedural basada en el bioma y semilla de la sesión
    const generateEnvironment = (w: number, h: number) => {
      const biome = biomeRef.current;
      const seed = mapSeedRef.current;

      // Generar el mapa táctico completo
      const mapaGenerado = generarMapaTactico(seed, biome, w, h);

      // Aplicar la propiedad isDestructible a todos los obstáculos según su tipo
      const obstaculosFinales = mapaGenerado.obstacles.map(obs => ({
        ...obs,
        isDestructible: obs.type === 'silicon',
      }));

      obstaclesRef.current = obstaculosFinales;
      trapsRef.current = []; // Las trampas son reemplazadas por elementos interactivos
      debrisRef.current = [];

      // Guardar waypoints y elementos interactivos en sus refs
      waypointsRef.current = mapaGenerado.waypoints;
      interactiveElementsRef.current = mapaGenerado.interactiveElements;

      // Invalidar el offscreen canvas para que se redibuje con el nuevo mapa
      bgReadyRef.current = false;

    };



    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

    // ─── Iniciar grabación de la partida ───────────────────────────────
    videoChunksRef.current = [];
    yaGuardadoRef.current = false; // Reset: nueva partida, nueva grabación
    try {
      const stream = canvas.captureStream(30);

      // Elige el mejor codec disponible en el navegador
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        ? 'video/webm;codecs=vp8'
        : 'video/webm';

      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 2_500_000
      });

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          videoChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        // Guardar solo UNA vez (evita doble disparo: game over + cleanup)
        if (yaGuardadoRef.current) return;
        if (videoChunksRef.current.length === 0) return;

        yaGuardadoRef.current = true;

        const blob = new Blob(videoChunksRef.current, { type: 'video/webm' });
        if (blob.size < 1000) return; // Descartar archivo corrupto/vacío

        const timestamp = new Date()
          .toISOString()
          .slice(0, 19)
          .replace('T', '_')
          .replace(/:/g, '-');
        const nombreArchivo = `batalla_${timestamp}.webm`;

        // saveAs (file-saver) es la única forma garantizada de forzar el nombre
        // correcto en Chrome, Edge y Firefox sin importar la política de blob URLs
        saveAs(blob, nombreArchivo);
        console.debug(`[REPLAY] ✅ Video guardado: ${nombreArchivo} (${(blob.size / 1_048_576).toFixed(1)} MB)`);
      };


      recorder.start(1000); // Chunk cada 1s — más estable que 500ms
      mediaRecorderRef.current = recorder;
      console.debug('[REPLAY] Grabación iniciada:', mimeType);
    } catch (err) {
      console.warn('[REPLAY] MediaRecorder no disponible:', err);
      mediaRecorderRef.current = null;
    }
    // ──────────────────────────────────────────────────────────────────





    // Reset state on mount with dynamic positions based on orientation
    const radius = Math.min(canvas.width, canvas.height) / 2 * 0.8;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    
    activeUnitsRef.current = activeUnitsConfig.map((config, index) => {
      // Initialize brain for this class if not exists
      if (!brainsRef.current.has(config.classId)) {
        brainsRef.current.set(config.classId, new AIBrain(config.classId));
      }
      if (!decidersRef.current.has(config.classId)) {
        decidersRef.current.set(config.classId, new AdaptiveDecider(config.classId));
      }

      // Distribute units in a circle
      const angle = (index / activeUnitsConfig.length) * Math.PI * 2;
      return {
        ...config,
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
        angle: angle + Math.PI, // Face towards center
        currentHealth: config.health,
        currentCooldown: 0,
        frustration: 0,
        flankDirection: Math.random() > 0.5 ? 1 : -1,
        overload: 0,
        isDashing: false,
        dashTimer: 0,
        learningPenaltyTimer: 0,
        comboState: undefined,
        combos: ComboSynthesizer.loadRegistry(config.classId, config)
      };
    });
    projectilesRef.current = [];
    const particlesRef = { current: [] as any[] };
    const floatingTextsRef = { current: [] as { x: number, y: number, text: string, color: string, life: number, maxLife: number }[] };
    isGameOverRef.current = false;
    lastUpdateRef.current = Date.now();

    const addFloatingText = (x: number, y: number, text: string, color: string) => {
      floatingTextsRef.current.push({ x, y, text, color, life: 1, maxLife: 60 });
    };

    const DASH_DURATION = 90; // 1.5 seconds at 60fps

    // Listen for manual dash trigger from Dashboard
    const handleTriggerDash = () => {
      const player = activeUnitsRef.current.find(u => u.id === 'player_1');
      if (player && (player.overload || 0) >= 100 && !player.isDashing) {
        player.overload = 0;
        player.isDashing = true;
        player.dashTimer = DASH_DURATION; // Frames of dash
        player.learningPenaltyTimer = 180; // 3 seconds of no learning (at 60fps)
        onLog(`[HANDLER] Override activado: Dash Evasivo. Aprendizaje suspendido.`, 'info');
      }
    };
    window.addEventListener('trigger-dash', handleTriggerDash);

    const resolveCollision = (robot: RobotState, obs: Obstacle) => {
      const closestX = Math.max(obs.x, Math.min(robot.x, obs.x + obs.width));
      const closestY = Math.max(obs.y, Math.min(robot.y, obs.y + obs.height));
      
      const dx = robot.x - closestX;
      const dy = robot.y - closestY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      if (distance < robot.radius) {
        const overlap = robot.radius - distance;
        // If exactly inside, push right to avoid NaN
        const nx = distance === 0 ? 1 : dx / distance;
        const ny = distance === 0 ? 0 : dy / distance;
        
        robot.x += nx * overlap;
        robot.y += ny * overlap;
      }
    };

    const findTarget = (unit: RobotState, allUnits: RobotState[]): RobotState | null => {
      let bestTarget: RobotState | null = null;
      let minDistance = Infinity;

      for (const other of allUnits) {
        if (other.id === unit.id) continue;
        if (other.currentHealth <= 0) continue;
        if (unit.team && other.team && unit.team === other.team) continue;

        const dx = other.x - unit.x;
        const dy = other.y - unit.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        // VAPOR: Si el objetivo está oculto y a más de 200px, ignorarlo
        if (other.isHidden && dist > 200) continue;

        if (dist < minDistance) {
          minDistance = dist;
          bestTarget = other;
        }
      }
      return bestTarget;
    };


    const updateUnit = (robot: RobotState, allUnits: RobotState[], obstacles: Obstacle[], shouldEvalAI: boolean) => {
      if (robot.currentHealth <= 0) return;

      if (robot.currentCooldown > 0) robot.currentCooldown--;

      if (robot.comboLock && robot.comboLock.timer > 0) {
          robot.comboLock.timer--;
          if (robot.comboLock.timer <= 0) {
              robot.comboLock = undefined;
          }
      }

      if (robot.targetLockTimer && robot.targetLockTimer > 0) {
          robot.targetLockTimer--;
          if (robot.targetLockTimer <= 0) {
              robot.targetLockId = undefined;
              robot.targetLockTimer = undefined;
          }
      }

      // Initial target find if null
      if (robot.targetLockId) {
          const t = allUnits.find(u => u.id === robot.targetLockId && u.currentHealth > 0);
          if (t) robot.currentTargetId = t.id;
      } else if (!robot.currentTargetId) {
        const t = findTarget(robot, allUnits);
        if (t) robot.currentTargetId = t.id;
      }

      let target: RobotState | null = robot.currentTargetId 
          ? allUnits.find(u => u.id === robot.currentTargetId && u.currentHealth > 0) || null 
          : null;

      let targetObstacle: Obstacle | null = null;
      let hasClearLOS = false;

      // Intelligent Target Switching & Environmental Check
      if (target) {
        const losResult = checkLineOfSight(robot.x, robot.y, target.x, target.y, obstacles);
        if (losResult.isBlocked) {
          if (losResult.obstacleHit?.isDestructible) {
            // Breaching: Attack the destructible wall.
            targetObstacle = losResult.obstacleHit;
          } else {
            // Blocked by indestructible! Check if another enemy is open.
            let newTarget = null;
            let minD = Infinity;
            for (const other of allUnits) {
              if (other.id === robot.id || other.currentHealth <= 0 || other.team === robot.team) continue;
              const d = Math.hypot(other.x - robot.x, other.y - robot.y);
              if (d < minD && !checkLineOfSight(robot.x, robot.y, other.x, other.y, obstacles).isBlocked) {
                minD = d;
                newTarget = other;
              }
            }
            if (newTarget) {
              target = newTarget;
              robot.currentTargetId = target.id;
              hasClearLOS = true;
            }
          }
        } else {
          hasClearLOS = true;
        }
      } else {
        // Fallback target find
        target = findTarget(robot, allUnits);
        if (target) {
           robot.currentTargetId = target.id;
           const losResult = checkLineOfSight(robot.x, robot.y, target.x, target.y, obstacles);
           hasClearLOS = !losResult.isBlocked;
           if (losResult.isBlocked && losResult.obstacleHit?.isDestructible) {
               targetObstacle = losResult.obstacleHit;
           }
        }
      }

      if (!target) {
        robot.frustration = 0;
        return;
      }

      const aimTarget = targetObstacle 
        ? { x: targetObstacle.x + targetObstacle.width / 2, y: targetObstacle.y + targetObstacle.height / 2 } 
        : { x: target.x, y: target.y };

      const dx = aimTarget.x - robot.x;
      const dy = aimTarget.y - robot.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const angleToEnemy = Math.atan2(dy, dx);
      
      // We consider having LOS if we can shoot our intended physical aimTarget
      const hasLOS = hasClearLOS || !!targetObstacle;

      // Visual Debug Line Property
      let debugLineColor = 'rgba(16, 185, 129, 0.8)'; // Green (clear LOS)
      if (!hasLOS) debugLineColor = 'rgba(239, 68, 68, 0.8)'; // Red (Blocked LOS)

      (robot as any)._debugLosObj = {
        x2: aimTarget.x,
        y2: aimTarget.y,
        isBlocked: !hasLOS,
        color: debugLineColor
      };

      const healthPercent = robot.currentHealth / robot.health;
      let targetAngle = robot.angle;
      let moving = false;
      let speedMult = 1;

      // Frustration logic for deadlock resolution
      robot.frustration = robot.frustration || 0;
      robot.flankDirection = robot.flankDirection || 1;

      const hpPercent = robot.currentHealth / robot.health;
      const deciderParaNav = decidersRef.current.get(robot.classId);
      const waypointsNav = waypointsRef.current;

      if (!hasLOS && !hasClearLOS && target) {
        // --- Sin línea de visión: intentar flanquear usando waypoints ---
        robot.frustration++;
        const wpActual = robot.currentWaypointIdx ?? -1;
        if (deciderParaNav && waypointsNav.length > 0 && robot.frustration > 20) {
          const wpIdx = deciderParaNav.elegirWaypointFlanqueo(
            robot.x, robot.y,
            target.x, target.y,
            waypointsNav, wpActual
          );
          if (wpIdx >= 0) {
            robot.currentWaypointIdx = wpIdx;
            robot.frustration = 0; // Reiniciar frustración al tener nuevo objetivo
          }
        }

        // Navegar hacia el waypoint asignado (si existe), si no: oscilar hacia el enemigo
        const wp = robot.currentWaypointIdx !== undefined && waypointsNav[robot.currentWaypointIdx];
        if (wp) {
          targetAngle = Math.atan2(wp.y - robot.y, wp.x - robot.x);
          // Si llegó cerca del waypoint, liberarlo
          if (Math.hypot(wp.x - robot.x, wp.y - robot.y) < 40) {
            robot.currentWaypointIdx = undefined;
          }
        } else {
          targetAngle = angleToEnemy + Math.sin(Date.now() / 300) * 0.4 * robot.flankDirection;
        }
        moving = true;
        speedMult = 0.8 + (robot.aggressiveness * 0.4);
      } else if (hasClearLOS && deciderParaNav?.necesitaCobertura(hpPercent, distance)) {
        // --- HP bajo: buscar cobertura detrás de obstáculo ---
        if (robot.frustration > 0) robot.frustration -= 2;
        if (robot.frustration < 0) robot.frustration = 0;
        // Moverse lateralmente al enemigo para pasar detrás de obstáculo
        targetAngle = angleToEnemy + (Math.PI / 2) * robot.flankDirection;
        moving = true;
        speedMult = 0.9; // Movimiento más rápido para buscar cobertura
      } else {
        // --- Comportamiento estándar de combate ---
        if (robot.frustration > 0) robot.frustration -= 2;
        if (robot.frustration < 0) robot.frustration = 0;
        const optimalDistance = 100 + (robot.evasion * 200) - (robot.aggressiveness * 100);
        if (distance > optimalDistance + 50) {
          targetAngle = angleToEnemy;
          moving = true;
          speedMult = 0.8 + (robot.aggressiveness * 0.4);
        } else if (distance < optimalDistance - 50) {
          targetAngle = angleToEnemy + Math.PI;
          moving = true;
          speedMult = 0.6 + (robot.evasion * 0.5);
        } else {
          targetAngle = angleToEnemy + (Math.PI / 2) * robot.flankDirection;
          moving = true;
          speedMult = 0.5 + (robot.evasion * 0.5);
        }
      }


      let logicActionTriggered = false;
      
      // Execute active ability
      if (robot.activeAbilityId) {
        logicActionTriggered = true;
        // Ability execution is mostly handled by modifiers attached during evaluation
        // but we halt standard combat logic to let it channel or resolve.
      } 
      else if (robot.comboState && !robot.comboState.isFinished) {
        logicActionTriggered = true;
        const combo = robot.combos?.find(c => c.id === robot.comboState?.comboId);
        const brain = brainsRef.current.get(robot.classId);
        if (combo) {
          ComboExecutor.process(robot, combo, onLog, projectilesRef.current, particlesRef.current, targetAngle, brain);
        } else {
            robot.comboState.isFinished = true;
        }
      } else {
          const brain = brainsRef.current.get(robot.classId);
          const decider = decidersRef.current.get(robot.classId);
          if (brain && decider && shouldEvalAI) {
              const threats = brain.analyzeThreats(robot, projectilesRef.current);
              
              const abilityContext = {
                  hpPercent: robot.currentHealth / robot.health,
                  ovrPercent: (robot.overload || 0) / 100,
                  enemyCount: allUnits.filter(u => u.id !== robot.id && u.team !== robot.team && u.currentHealth > 0).length,
                  avgEnemyDist: distance, 
                  isPinned: threats.length > 2,
                  targetBehindWall: !hasClearLOS
              };
              
              const aiContext = {
                  hpPercent: robot.currentHealth / robot.health,
                  incomingProjectiles: threats.length,
                  nearestEnemyDist: threats.length > 0 ? threats[0].distance : distance,
                  overheatPercent: 0,
                  ovrPercent: (robot.overload || 0) / 100,
                  recentDamageTaken: robot.damageFlashTimer || 0
              };

              const activeEnemies = allUnits.filter(u => u.id !== robot.id && u.team !== robot.team && u.currentHealth > 0);
              const decision = decider.evaluateAbilitiesAndChains(
                  robot.id,
                  aiContext,
                  abilityContext,
                  robot.abilityCooldowns || {}, // cooldowns
                  hasClearLOS, 
                  [], // availableChains
                  isAutonomousMode,
                  robot.robotAbilities || [],
                  robot,
                  activeEnemies,
                  projectilesRef.current
              );

              if (decision?.debugInfo) {
                  (robot as any)._decisionDebug = decision.debugInfo;
              }

              if (decision?.ability) {
                 const ability = decision.ability;
                 // Reduce OVR
                 robot.overload = (robot.overload || 0) * 100 - ability.ovrCost;
                 if (robot.overload < 0) robot.overload = 0; // fallback if math drift
                 robot.overload /= 100; // Assuming previous code treats overload as 0..100 directly. WAIT. The previous code does `ovrPercent: (robot.overload || 0) / 100`, so overload is 0..100.
                 robot.overload = Math.max(0, (robot.overload || 0) - ability.ovrCost);

                 // Set cooldown map
                 robot.abilityCooldowns = robot.abilityCooldowns || {};
                 robot.abilityCooldowns[ability.id] = ability.cooldown;

                 robot.lastSkillUsed = ability.id;
                 robot.skillTimestamp = Date.now();

                 addFloatingText(robot.x, robot.y - 40, `⚡ ${ability.name}`, '#c084fc');
                 onLog(`[IA] ${robot.name} usa: ${ability.name}`, 'combat');
                 loggerRef.current.logEvent({ robotId: robot.id, type: 'ability_use', detail: ability.name });

                 // Apply ability effect timings & state
                 if (ability.id === 'dash_burst' || ability.id === 'evasive_step') {
                    robot.isDashing = true;
                    robot.dashTimer = ability.id === 'dash_burst' ? 20 : 10;
                 } else if (ability.id === 'overheat') {
                    robot.overheatTimer = ability.duration || 300;
                 } else if (ability.id === 'stasis_shield') {
                    robot.stasisShieldTimer = ability.duration || 180;
                 } else if (ability.id === 'temporal_shift') {
                    robot.isInvulnerable = true;
                    robot.rockShieldTimer = ability.duration || 24;
                    robot.x += Math.cos(robot.angle) * 120;
                    robot.y += Math.sin(robot.angle) * 120;
                    for (let i = 0; i < 5; i++) {
                        particlesRef.current.push({
                          x: robot.x - Math.cos(robot.angle) * (i * 20),
                          y: robot.y - Math.sin(robot.angle) * (i * 20),
                          vx: 0, vy: 0, life: 1, decay: 0.05, color: robot.color, size: robot.radius
                        });
                    }
                 } else if (ability.id === 'gravity_well') {
                    interactiveElementsRef.current.push({
                      id: 'grav_' + Date.now() + Math.random(),
                      x: aimTarget.x,
                      y: aimTarget.y,
                      radius: 120,
                      type: 'gravity_well',
                      isActive: true,
                      timer: ability.duration || 90
                    });
                 } else if (ability.id === 'phase_barrier') {
                    robot.isPhaseShielded = true;
                    robot.phaseShieldTimer = ability.duration || 150;
                    robot.phaseShieldHp = 100;
                 } else if (ability.id === 'kinetic_burst') {
                    projectilesRef.current.push({
                        id: `proj_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                        x: robot.x + Math.cos(targetAngle) * robot.radius,
                        y: robot.y + Math.sin(targetAngle) * robot.radius,
                        vx: Math.cos(targetAngle) * 25,
                        vy: Math.sin(targetAngle) * 25,
                        damage: 35, ownerId: robot.id, active: true, life: 150, color: '#00FFFF', radius: 8, weaponType: 'gauss',
                        isNova: false,
                        pierces: true
                    });
                 } else if (ability.id === 'quantum_leap') {
                    robot.x = aimTarget.x - Math.cos(targetAngle) * 80;
                    robot.y = aimTarget.y - Math.sin(targetAngle) * 80;
                    interactiveElementsRef.current.push({
                      id: 'quant_' + Date.now() + Math.random(),
                      x: robot.x,
                      y: robot.y,
                      radius: 150,
                      type: 'quantum_shockwave',
                      isActive: true,
                      timer: 15
                    });
                 }
                 // activeAbilityId could be used for channelled ones
                 robot.activeAbilityId = ability.id;
              }
              // Fallback disabled legacy
              else if (robot.combos && robot.combos.length > 0) {
                 const chosenCombo = brain.decideCombo(robot, threats, robot.combos, isAutonomousMode);
                 if (chosenCombo) {
                   addFloatingText(robot.x, robot.y - 40, `⚡ USANDO: ${chosenCombo.name}`, '#c084fc');
                   onLog(`[IA] ${robot.name} inicia Combo: ${chosenCombo.name}`, 'combat');
                   loggerRef.current.logEvent({ robotId: robot.id, type: 'ability_use', detail: chosenCombo.name });
                   robot.comboState = { comboId: chosenCombo.id, comboName: chosenCombo.name, currentStepIndex: 0, stepTimer: 0, isFinished: false, isFailed: false };
                   logicActionTriggered = true;
                   ComboExecutor.process(robot, chosenCombo, onLog, projectilesRef.current, particlesRef.current, targetAngle, brain);
                 }
              }
          }
      }

      if (robot.isInvulnerable) {
        moving = false;
        if (robot.rockShieldTimer && robot.rockShieldTimer > 0) {
          robot.rockShieldTimer--;
        } else {
          robot.isInvulnerable = false;
        }
      }

      if (robot.isDashing) {
        moving = true;
        speedMult = 2.5;
        targetAngle = robot.angle;
        for (let i = 0; i < 3; i++) {
          particlesRef.current.push({
            x: robot.x + (Math.random() - 0.5) * 10,
            y: robot.y + (Math.random() - 0.5) * 10,
            vx: -Math.cos(robot.angle) * (Math.random() * 2 + 1),
            vy: -Math.sin(robot.angle) * (Math.random() * 2 + 1),
            life: 1, decay: Math.random() * 0.05 + 0.02, color: robot.color, size: Math.random() * 4 + 2
          });
        }
      }

      if (!robot.isDashing && robot.currentCooldown <= 0 && distance < 500 && hasLOS) {
          const inaccuracy = (1 - robot.aggressiveness) * 0.15 * (Math.random() - 0.5);
          const shootAngle = angleToEnemy + inaccuracy;
          
          let projSpeed = 10;
          let projColor = robot.color;
          let isNova = false;

          let fireCooldown = robot.cooldown;

          if (robot.weaponType === 'plasma') {
             projSpeed = 6;
             if (robot.activeAbilityId === 'plasma_nova') {
                isNova = true; // Use nova flag for VisualEffects
                projSpeed = 8;
                robot.activeAbilityId = null; // Consume
             }
          } else if (robot.weaponType === 'gauss') {
             projSpeed = 16;
          } else if (robot.weaponType === 'blaster') {
             if (robot.overheatTimer && robot.overheatTimer > 0) {
                fireCooldown = Math.max(10, robot.cooldown / 2); // Double fire rate
                projColor = '#f97316'; // Orange shots during overheat
             }
          }

          projectilesRef.current.push({
            id: `proj_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            x: robot.x + Math.cos(shootAngle) * robot.radius,
            y: robot.y + Math.sin(shootAngle) * robot.radius,
            vx: Math.cos(shootAngle) * projSpeed,
            vy: Math.sin(shootAngle) * projSpeed,
            damage: robot.damage, ownerId: robot.id, active: true, life: 100, color: projColor, radius: 4, weaponType: robot.weaponType,
            isNova
          });

          // Tank recoil application
          if (robot.robotAbilities?.includes('stab_mode')) {
             robot.tankRecoilOffset = {
                x: -Math.cos(shootAngle) * 2,
                y: -Math.sin(shootAngle) * 2
             };
          }

          robot.currentCooldown = fireCooldown;
          onLog(`${robot.name} dispara!`, 'combat');
      }

      let diff = targetAngle - robot.angle;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      robot.angle += diff * 0.1;

      // Smart Movement with Wall Sliding + modificadores de terreno (Dunas)
      if (moving) {
        const terrenoMult = robot.speedModifier ?? 1.0;
        let vx = Math.cos(robot.angle) * robot.speed * speedMult * terrenoMult;
        let vy = Math.sin(robot.angle) * robot.speed * speedMult * terrenoMult;

        const checkOverlap = (nx: number, ny: number) => {
          for (const obs of obstacles) {
            const closestX = Math.max(obs.x, Math.min(nx, obs.x + obs.width));
            const closestY = Math.max(obs.y, Math.min(ny, obs.y + obs.height));
            const distSq = (nx - closestX)**2 + (ny - closestY)**2;
            if (distSq < robot.radius * robot.radius) return true;
          }
          return false;
        };

        if (checkOverlap(robot.x + vx, robot.y + vy)) {
          if (!checkOverlap(robot.x + vx, robot.y)) {
             vy = 0; // Slide along X
          } else if (!checkOverlap(robot.x, robot.y + vy)) {
             vx = 0; // Slide along Y
          } else {
             vx = 0; vy = 0; // Stuck in corner
          }
        }
        
        robot.x += vx;
        robot.y += vy;
      }

      robot.x = Math.max(robot.radius, Math.min(canvas.width - robot.radius, robot.x));
      robot.y = Math.max(robot.radius, Math.min(canvas.height - robot.radius, robot.y));
    };

    let screenShake = 0;
    let globalRedFlash = 0;

    const gameLoop = () => {
      if (isGameOverRef.current) return;

      const activeUnits = activeUnitsRef.current;
      const currentObstacles = obstaclesRef.current;

      // === ZONA DE CONTENCIÓN (Storm) ===
      // Tasa de contracción: 3 px/s → el mapa se vuelve peligroso en ~30-45s
      const elapsed = (Date.now() - startTimeRef.current) / 1000;
      const shrinkRate = 3.0;

      const minRadius = 80;
      const newRadius = Math.max(minRadius, (Math.min(canvas.width, canvas.height) / 2) - (elapsed * shrinkRate));
      setMapRadius(newRadius);

      // Daño por INTERVALO de 1 segundo (no por frame) → 5 HP/s manejable
      const zonaFrameCount = Math.floor(elapsed * 60); // Frame lógico aproximado
      anyOutsideZoneRef.current = false; // Reset por frame
      activeUnits.forEach(robot => {
        if (robot.currentHealth <= 0) return;
        const dx = robot.x - canvas.width / 2;
        const dy = robot.y - canvas.height / 2;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > newRadius - robot.radius) {
          anyOutsideZoneRef.current = true; // Al menos un robot está afuera
          // Daño solo en frames múltiplos de 60 (~1 vez por segundo)
          if (zonaFrameCount % 60 === 0) {
            robot.currentHealth -= 5; // 5 HP por segundo fuera de zona
          }
          robot.damageFlashTimer = 5; // Flash visual sí cada frame (para feedback)
        }
      });


      // Passive Overload Charge and Timers
      activeUnits.forEach(robot => {
        if (robot.currentHealth <= 0) return;
        if ((robot.overload || 0) < 100) robot.overload = Math.min(100, (robot.overload || 0) + 0.1);
        
        if (robot.dashTimer && robot.dashTimer > 0) {
          robot.dashTimer--;
          if (robot.dashTimer <= 0) robot.isDashing = false;
        }
        
        if (robot.learningPenaltyTimer && robot.learningPenaltyTimer > 0) {
          robot.learningPenaltyTimer--;
        }

        if (robot.overheatTimer && robot.overheatTimer > 0) robot.overheatTimer--;
        if (robot.stasisShieldTimer && robot.stasisShieldTimer > 0) robot.stasisShieldTimer--;
        if (robot.tankRecoilOffset) {
           robot.tankRecoilOffset.x *= 0.5;
           robot.tankRecoilOffset.y *= 0.5;
           if (Math.abs(robot.tankRecoilOffset.x) < 0.1 && Math.abs(robot.tankRecoilOffset.y) < 0.1) {
              robot.tankRecoilOffset = undefined;
           }
        }
        
        if (robot.abilityCooldowns) {
           for (const key of Object.keys(robot.abilityCooldowns)) {
              const v = robot.abilityCooldowns[key];
              if (typeof v === 'number' && v > 0) {
                 robot.abilityCooldowns[key] = v - 1;
              }
           }
        }
      });

      // Temporizador de evaluación de IA (cada 100ms)
      const now = Date.now();
      const shouldEvalAI = now - aiEvalTimerRef.current > 100;
      if (shouldEvalAI) {
        aiEvalTimerRef.current = now;
      }

      // ============================================================
      // ELEMENTOS INTERACTIVOS (VAPOR / DUNAS)
      // ============================================================

      // Filtrar elementos caducados
      interactiveElementsRef.current = interactiveElementsRef.current.filter(elem => {
        if (elem.timer !== undefined) {
          elem.timer--;
          return elem.timer > 0;
        }
        return true;
      });

      const elementosInteractivos = interactiveElementsRef.current;

      // Resetear estados derivados del entorno antes de recalcularlos
      activeUnits.forEach(robot => { robot.isHidden = false; robot.speedModifier = 1.0; });

      elementosInteractivos.forEach(elem => {
        activeUnits.forEach(robot => {
          if (robot.currentHealth <= 0) return;
          const dx = robot.x - elem.x;
          const dy = robot.y - elem.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < elem.radius + robot.radius) {
            if (elem.type === 'vapor') {
              robot.isHidden = true;
            } else if (elem.type === 'duna') {
              robot.speedModifier = 0.7;
            } else if (elem.type === 'gravity_well') {
              const pullFactor = 2.0;
              robot.x -= (dx / dist) * pullFactor;
              robot.y -= (dy / dist) * pullFactor;
            } else if (elem.type === 'quantum_shockwave') {
              if (elem.timer && elem.timer > 8) {
                const pushFactor = 10;
                robot.x += (dx / dist) * pushFactor;
                robot.y += (dy / dist) * pushFactor;
              }
            }
          }
        });
      });

      // ============================================================
      // ACTUALIZACIÓN CON NAVEGACIÓN TÁCTICA (WAYPOINTS)
      // ============================================================
      const waypoints = waypointsRef.current;

      activeUnits.forEach(robot => {
        if (robot.currentHealth <= 0) return;

        // --- Detección de bloqueo (stuck detection) ---
        const dx = robot.x - (robot.lastX ?? robot.x);
        const dy = robot.y - (robot.lastY ?? robot.y);
        const movPorFrame = Math.sqrt(dx * dx + dy * dy);

        if (movPorFrame < 0.5) {
          robot.stuckTimer = (robot.stuckTimer ?? 0) + 1;
        } else {
          robot.stuckTimer = 0;
        }
        robot.lastX = robot.x;
        robot.lastY = robot.y;

        // Si lleva >180 frames (~3s) sin moverse, elige un nuevo waypoint
        if (robot.stuckTimer && robot.stuckTimer > 180 && waypoints.length > 0) {
          robot.stuckTimer = 0;
          // Buscar el waypoint más cercano que no esté bloqueado
          let mejorWp: { x: number; y: number } | null = null;
          let menorDist = Infinity;
          waypoints.forEach((wp, idx) => {
            const d = Math.hypot(wp.x - robot.x, wp.y - robot.y);
            if (d < menorDist && idx !== (robot.currentWaypointIdx ?? -1)) {
              const losResult = checkLineOfSight(robot.x, robot.y, wp.x, wp.y, currentObstacles);
              if (!losResult.isBlocked) {
                menorDist = d;
                mejorWp = wp;
                robot.currentWaypointIdx = idx;
              }
            }
          });
          if (mejorWp) {
            onLog(`[IA] ${robot.name} atascado → redirigiendo a waypoint seguro.`, 'info');
          }
        }

        updateUnit(robot, activeUnits, currentObstacles, shouldEvalAI);
      });



      // Resolve Obstacle Collisions for Robots
      currentObstacles.forEach(obs => {
        activeUnits.forEach(robot => resolveCollision(robot, obs));
      });

      // Update Projectiles & Collisions
      const expiredProjectiles: string[] = [];

      projectilesRef.current.forEach(p => {
        if (!p.active) return;
        
        interactiveElementsRef.current.forEach(elem => {
          if (elem.type === 'gravity_well') {
            const dx = p.x - elem.x;
            const dy = p.y - elem.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < elem.radius) {
              p.vx -= (dx / (dist || 1)) * 1.5;
              p.vy -= (dy / (dist || 1)) * 1.5;
            }
          }
        });

        p.x += p.vx;
        p.y += p.vy;

        // Spawn trail particles
        particlesRef.current.push({
          x: p.x,
          y: p.y,
          vx: p.vx * -0.1,
          vy: p.vy * -0.1,
          life: 1,
          decay: 0.1,
          color: p.color,
          size: 2
        });

        let hitRobot = false;

        // Bounds check
        if (p.x < 0 || p.x > canvas.width || p.y < 0 || p.y > canvas.height) {
          p.active = false;
        }

        // Obstacle check
        if (p.active) {
          const hitObstacle = currentObstacles.find(obs => 
            p.x > obs.x && p.x < obs.x + obs.width &&
            p.y > obs.y && p.y < obs.y + obs.height
          );
          if (hitObstacle) {
            p.active = false;
            if (hitObstacle.type === 'silicon' && hitObstacle.hp !== undefined) {
              hitObstacle.hp -= p.damage;
              if (hitObstacle.hp <= 0) {
                // Remove obstacle
                obstaclesRef.current = obstaclesRef.current.filter(o => o.id !== hitObstacle.id);
                // Spawn debris
                for (let i = 0; i < 5; i++) {
                  debrisRef.current.push({
                    id: Math.random().toString(),
                    x: hitObstacle.x + hitObstacle.width / 2,
                    y: hitObstacle.y + hitObstacle.height / 2,
                    vx: (Math.random() - 0.5) * 10,
                    vy: (Math.random() - 0.5) * 10,
                    size: Math.random() * 10 + 5,
                    life: 300, // 5 seconds at 60fps
                    maxLife: 300,
                    angle: Math.random() * Math.PI * 2,
                    vAngle: (Math.random() - 0.5) * 0.2,
                    color: '#9CA3AF'
                  });
                }
                onLog(`Obstáculo destruido.`, 'info');
                screenShake = 5; // Small shake on obstacle destruction
              }
            }
          }
        }

        // Collision check against all units
        const owner = activeUnits.find(u => u.id === p.ownerId);

        if (p.active && owner) {
          for (const target of activeUnits) {
            if (target.id === p.ownerId) continue;
            if (target.currentHealth <= 0) continue;
            if (owner.team && target.team && owner.team === target.team) continue; // Friendly fire disabled

            const dx = p.x - target.x;
            const dy = p.y - target.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < target.radius) {
              if (target.isInvulnerable) {
                // Rock Shield: Refleja UNA sola vez para evitar bucle infinito.
                // Si el proyectil ya fue reflejado (bounces >= 1), se destruye.
                if ((p as any).bounces >= 1) {
                  p.active = false;
                  break;
                }
                // Reflejar en la dirección correcta (inverso normalizado)
                const nx = dx / (dist || 1);
                const ny = dy / (dist || 1);
                const dot = p.vx * nx + p.vy * ny;
                p.vx = p.vx - 2 * dot * nx;
                p.vy = p.vy - 2 * dot * ny;
                p.ownerId = target.id; // Ahora pertenece al defensor
                (p as any).bounces = ((p as any).bounces || 0) + 1;

                // === GAME JUICE: Spark de rebote en punto de impacto ===
                bounceSparkRef.current = { x: p.x, y: p.y, life: 1, maxLife: 1 };
                // Traza la nueva trayectoria durante ~18 frames (0.3s a 60fps)
                bounceTrailRef.current = {
                  x1: p.x, y1: p.y,
                  x2: p.x + p.vx * 18, y2: p.y + p.vy * 18,
                  life: 1, maxLife: 1
                };

                // Spawn deflect particles
                for (let i = 0; i < 4; i++) {
                  particlesRef.current.push({
                    x: p.x,
                    y: p.y,
                    vx: (Math.random() - 0.5) * 5,
                    vy: (Math.random() - 0.5) * 5,
                    life: 1,
                    decay: Math.random() * 0.05 + 0.05,
                    color: '#a8a29e', // Stone color
                    size: Math.random() * 3 + 2
                  });
                }
                onLog(`[IA] ${target.name} repele el ataque con Piel de Roca!`, 'combat');
                break; // Stop checking other targets, but keep projectile active
              }

              if (target.isPhaseShielded) {
                target.phaseShieldHp = (target.phaseShieldHp || 100) - p.damage;
                if (target.phaseShieldHp <= 0) {
                   target.isPhaseShielded = false;
                   p.damage = -target.phaseShieldHp; // daño restante
                   target.phaseShieldHp = 0;
                } else {
                   p.active = false;
                   break;
                }
              }

              hitRobot = true;
              if (!p.pierces) p.active = false;
              target.currentHealth -= p.damage;
              target.damageFlashTimer = 20; // Flash for 20 frames
              
              loggerRef.current.logEvent({ robotId: target.id, type: 'damage_taken', value: p.damage });
              if (p.ownerId) {
                loggerRef.current.logEvent({ robotId: p.ownerId, type: 'damage_dealt', value: p.damage });
              }

              // Notify AI Brain of hit
              const targetBrain = brainsRef.current.get(target.classId);
              if (targetBrain) {
                targetBrain.evaluateHit(target.id, p.damage);
              }

              const damagePercent = p.damage / target.health;
              if (damagePercent > 0.3) {
                screenShake = 20;
                globalRedFlash = 15;
              } else {
                screenShake = 5;
              }

              onLog(`${target.name} recibe ${p.damage} de daño.`, 'combat');

              // Spawn damage particles
              for (let i = 0; i < 6; i++) {
                particlesRef.current.push({
                  x: p.x,
                  y: p.y,
                  vx: (Math.random() - 0.5) * 8,
                  vy: (Math.random() - 0.5) * 8,
                  life: 1,
                  decay: Math.random() * 0.05 + 0.05,
                  color: '#ef4444', // Red sparks
                  size: Math.random() * 3 + 2
                });
              }

              // Combo learning checks + atribución de kill
              if (target.currentHealth <= 0) {
                loggerRef.current.logEvent({ robotId: target.id, type: 'death' });
                if (p.ownerId) {
                  loggerRef.current.logEvent({ robotId: p.ownerId, type: 'kill' });
                }
                // === FIX: Atribuir kill al atacante correcto ===
                // Solo quien disparó el proyectil final recibe el learning de eliminación
                const killerDecider = decidersRef.current.get(owner.classId);
                if (killerDecider) {
                  const killerContext = {
                    hpPercent: owner.currentHealth / owner.health,
                    incomingProjectiles: 0,
                    nearestEnemyDist: Math.hypot(owner.x - (target?.x ?? owner.x), owner.y - (target?.y ?? owner.y)),
                    overheatPercent: 0,
                    ovrPercent: (owner.overload || 0) / 100,
                    recentDamageTaken: 0
                  };

                  killerDecider.evaluateOutcome(owner.id, killerContext, true); // ← Kill confirmado

                  // === GAME JUICE: Texto flotante dorado de eliminación ===
                  addFloatingText(owner.x, owner.y - 55, '🏆 ELIMINACIÓN', '#FFD700');

                  // === LOG DE APRENDIZAJE: Qué habilidad ganó puntaje ===
                  const topMetric = killerDecider.getConfidenceMetrics()[0];
                  if (topMetric) {
                    const nuevoWeight = killerDecider.weights[topMetric.action] ?? 0;
                    console.debug(`[LEARN] ${owner.name} +10 reward → ${topMetric.action} weight: ${nuevoWeight.toFixed(2)}`);
                  }
                }
                if (owner.comboState && !owner.comboState.isFinished) {
                  const ownerBrain = brainsRef.current.get(owner.classId);
                  ownerBrain?.evaluateComboResult(owner, owner.comboState.comboId, 'kill');
                }
              }


              if (target.currentHealth / target.health < 0.3) {
                // target low health, lethal risk
                if (target.comboState && !target.comboState.isFinished) {
                  const targetBrain = brainsRef.current.get(target.classId);
                  targetBrain?.evaluateComboResult(target, target.comboState.comboId, 'lethal');
                }
              }

              // Learning Mechanics (Skip if penalized)
              if ((owner.learningPenaltyTimer || 0) <= 0) {
                const oldAgg = owner.aggressiveness;
                const oldEva = owner.evasion;
                owner.aggressiveness = Math.min(1, owner.aggressiveness + 0.05);
                owner.evasion = Math.max(0, owner.evasion - 0.02);
                if (owner.aggressiveness !== oldAgg || owner.evasion !== oldEva) {
                  onLog(`[IA] ${owner.name}: Impacto confirmado. Agresividad +${(owner.aggressiveness - oldAgg).toFixed(2)}, Evasión ${(owner.evasion - oldEva).toFixed(2)}`, 'learning');
                }
              }

              if ((target.learningPenaltyTimer || 0) <= 0) {
                const oldEva = target.evasion;
                const oldAgg = target.aggressiveness;
                target.evasion = Math.min(1, target.evasion + 0.05);
                target.aggressiveness = Math.max(0, target.aggressiveness - 0.02);
                if (target.evasion !== oldEva || target.aggressiveness !== oldAgg) {
                  onLog(`[IA] ${target.name}: Daño recibido. Evasión +${(target.evasion - oldEva).toFixed(2)}, Agresividad ${(target.aggressiveness - oldAgg).toFixed(2)}`, 'learning');
                }
              }
              break; // Projectile destroyed, stop checking targets
            }
          }
        }

        if (!p.active && !hitRobot) {
          expiredProjectiles.push(p.id);
        }
      });

      // Notify brains of evaded threats
      expiredProjectiles.forEach(projId => {
        brainsRef.current.forEach(brain => brain.evaluateEvadedThreat(projId, activeUnits));
      });

      // Cleanup inactive projectiles
      projectilesRef.current = projectilesRef.current.filter(p => p.active);

      // Update Particles
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= p.decay;
        if (p.life <= 0) {
          particlesRef.current.splice(i, 1);
        }
      }

      // Update Floating Texts
      for (let i = floatingTextsRef.current.length - 1; i >= 0; i--) {
        const ft = floatingTextsRef.current[i];
        ft.y -= 0.5; // Float upwards
        ft.life -= 1 / ft.maxLife;
        if (ft.life <= 0) {
          floatingTextsRef.current.splice(i, 1);
        }
      }

      // Update Debris
      for (let i = debrisRef.current.length - 1; i >= 0; i--) {
        const d = debrisRef.current[i];
        d.x += d.vx;
        d.y += d.vy;
        d.vx *= 0.95; // Friction
        d.vy *= 0.95;
        d.angle += d.vAngle;
        d.life--;
        
        // Collision with robots
        activeUnits.forEach(robot => {
          if (robot.currentHealth <= 0) return;
          const dx = d.x - robot.x;
          const dy = d.y - robot.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < robot.radius + d.size) {
            const overlap = robot.radius + d.size - dist;
            const nx = dist === 0 ? 1 : dx / dist;
            const ny = dist === 0 ? 0 : dy / dist;
            d.x += nx * overlap;
            d.y += ny * overlap;
            d.vx += nx * 2;
            d.vy += ny * 2;
          }
        });

        if (d.life <= 0) {
          debrisRef.current.splice(i, 1);
        }
      }

      // Draw Background
      const biome = biomeRef.current;
      const s = Math.min(1, Math.min(canvas.width, canvas.height) / 600); // Scale factor for rendering
      const ambientEffect = biome.ambientEffect;

      
      // --- 0. UPDATE AMBIENT EFFECTS ---

      const ambParticles = ambientParticlesRef.current;
      
      // Spawn ambient particles
      if (ambParticles.length < 100) {
        if (ambientEffect === 'steam' && Math.random() < 0.2) {
          ambParticles.push({
            x: Math.random() * canvas.width,
            y: canvas.height + 20,
            vx: -0.5 + Math.random(),
            vy: -1 - Math.random(),
            life: 100 + Math.random() * 100,
            size: 20 + Math.random() * 30,
            opacity: 0.3
          });
        } else if (ambientEffect === 'rain' && Math.random() < 0.8) {
          ambParticles.push({
            x: Math.random() * canvas.width * 1.5 - (canvas.width * 0.25),
            y: -20,
            vx: Math.cos(rainAngleRef.current * Math.PI / 180) * 15,
            vy: Math.sin(rainAngleRef.current * Math.PI / 180) * 15, // Falling down
            life: 80,
            size: 1 + Math.random() * 2,
            opacity: 0.4
          });
        } else if (ambientEffect === 'sandstorm' && Math.random() < 0.5) {
          ambParticles.push({
            x: -20,
            y: Math.random() * canvas.height,
            vx: 5 + Math.random() * 8,
            vy: -0.5 + Math.random(),
            life: 120,
            size: 2 + Math.random() * 4,
            opacity: 0.5
          });
        }
      }

      // Update ambient particles
      for (let i = ambParticles.length - 1; i >= 0; i--) {
        const p = ambParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        if (p.life <= 0) ambParticles.splice(i, 1);
      }

      // --- 1 & 2. FONDO ESTÁTICO (Offscreen Canvas Cache) ---
      // Se dibuja UNA sola vez en bgReadyRef. Cada frame solo hace drawImage().
      if (!bgReadyRef.current || !offscreenBgRef.current ||
          offscreenBgRef.current.width !== canvas.width ||
          offscreenBgRef.current.height !== canvas.height) {

        // Crear o redimensionar el canvas offscreen
        if (!offscreenBgRef.current) {
          offscreenBgRef.current = document.createElement('canvas');
        }
        offscreenBgRef.current.width = canvas.width;
        offscreenBgRef.current.height = canvas.height;

        const bgCtx = offscreenBgRef.current.getContext('2d')!;

        // --- Suelo base ---
        bgCtx.fillStyle = biome.floor;
        bgCtx.fillRect(0, 0, canvas.width, canvas.height);

        // --- Patrón de suelo (grid / tiles / cracks) ---
        bgCtx.save();
        bgCtx.strokeStyle = biome.grid;
        bgCtx.lineWidth = 1;
        if (biome.floorPattern === 'grid') {
          bgCtx.globalAlpha = 0.3;
          const spacing = 50 * s;
          for (let gx = 0; gx < canvas.width; gx += spacing) {
            bgCtx.beginPath(); bgCtx.moveTo(gx, 0); bgCtx.lineTo(gx, canvas.height); bgCtx.stroke();
          }
          for (let gy = 0; gy < canvas.height; gy += spacing) {
            bgCtx.beginPath(); bgCtx.moveTo(0, gy); bgCtx.lineTo(canvas.width, gy); bgCtx.stroke();
          }
        } else if (biome.floorPattern === 'tiles') {
          bgCtx.globalAlpha = 0.2;
          const tsize = 80 * s;
          bgCtx.setLineDash([5, 5]);
          for (let tx = 0; tx < canvas.width; tx += tsize) {
            for (let ty = 0; ty < canvas.height; ty += tsize) {
              bgCtx.strokeRect(tx, ty, tsize, tsize);
            }
          }
          bgCtx.setLineDash([]);
        } else if (biome.floorPattern === 'cracks') {
          bgCtx.globalAlpha = 0.05;
          // Textura arena/polvo estática (usa seed del mapa para consistencia)
          const rng = (n: number) => ((Math.sin(n * 9301 + 49297) * 233280) % 1 + 1) % 1;
          for (let ci = 0; ci < 200; ci++) {
            bgCtx.fillStyle = ci % 2 === 0 ? '#fff' : '#000';
            bgCtx.fillRect(rng(ci) * canvas.width, rng(ci + 1000) * canvas.height, 2, 2);
          }
        }
        bgCtx.restore();

        // --- Ground clutter (no colisionante) ---
        decorationsRef.current.forEach(deco => {
          bgCtx.save();
          bgCtx.translate(deco.x, deco.y);
          bgCtx.rotate(deco.rotation);
          bgCtx.globalAlpha = deco.opacity;
          bgCtx.fillStyle = biome.grid;
          switch(deco.type) {
            case 'pipe':
              bgCtx.lineWidth = 4 * s;
              bgCtx.strokeStyle = biome.wallSide;
              bgCtx.beginPath(); bgCtx.moveTo(-deco.size, 0); bgCtx.bezierCurveTo(-deco.size, deco.size, deco.size, -deco.size, deco.size, 0); bgCtx.stroke();
              break;
            case 'bolt':
              bgCtx.beginPath(); bgCtx.arc(0, 0, deco.size * 0.3, 0, Math.PI * 2); bgCtx.fill();
              break;
            case 'oil_stain':
              bgCtx.beginPath(); bgCtx.ellipse(0, 0, deco.size, deco.size * 0.6, 0, 0, Math.PI * 2); bgCtx.fill();
              break;
            case 'cable':
              bgCtx.strokeStyle = biome.glow;
              bgCtx.lineWidth = 1;
              bgCtx.beginPath(); bgCtx.moveTo(-deco.size, -deco.size); bgCtx.quadraticCurveTo(0, deco.size, deco.size, -deco.size); bgCtx.stroke();
              break;
            case 'rock':
            case 'crack':
              bgCtx.strokeStyle = biome.grid;
              if (deco.points) {
                bgCtx.beginPath();
                bgCtx.moveTo(deco.points[0].x, deco.points[0].y);
                for (let j = 1; j < deco.points.length; j++) bgCtx.lineTo(deco.points[j].x, deco.points[j].y);
                bgCtx.closePath();
                if (deco.type === 'rock') bgCtx.fill(); else bgCtx.stroke();
              }
              break;
            case 'hologram':
              bgCtx.fillStyle = biome.glow;
              bgCtx.globalAlpha = deco.opacity * 0.6; // Estático en offscreen (sin parpadeo)
              bgCtx.fillRect(-deco.size/2, -deco.size/4, deco.size, deco.size/8);
              break;
          }
          bgCtx.restore();
        });

        // --- Viñeta de iluminación (siempre estática) ---
        const vig = bgCtx.createRadialGradient(
          canvas.width / 2, canvas.height / 2, 0,
          canvas.width / 2, canvas.height / 2, Math.max(canvas.width, canvas.height) * 0.9
        );
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(0,0,0,0.4)');
        bgCtx.fillStyle = vig;
        bgCtx.fillRect(0, 0, canvas.width, canvas.height);

        bgReadyRef.current = true;
      }

      // Copiar el fondo precalculado al canvas principal (1 sola operación de GPU)
      ctx.drawImage(offscreenBgRef.current, 0, 0);

      ctx.save(); // Save context before screen shake



      // --- RENDER ELEMENTOS INTERACTIVOS (VAPOR / DUNAS) ---
      interactiveElementsRef.current.forEach(elem => {
        ctx.save();
        if (elem.type === 'vapor') {
          // Nube de vapor pulsante
          const pulso = 0.3 + Math.abs(Math.sin(Date.now() / 600)) * 0.3;
          const grad = ctx.createRadialGradient(elem.x, elem.y, 0, elem.x, elem.y, elem.radius);
          grad.addColorStop(0, `rgba(180, 220, 220, ${pulso})`);
          grad.addColorStop(1, 'rgba(160, 200, 200, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath(); ctx.arc(elem.x, elem.y, elem.radius, 0, Math.PI * 2); ctx.fill();
          // Borde sutil
          ctx.strokeStyle = 'rgba(200, 240, 240, 0.3)';
          ctx.lineWidth = 2;
          ctx.stroke();
          // Etiqueta
          ctx.fillStyle = 'rgba(200, 240, 240, 0.6)';
          ctx.font = `${10 * s}px monospace`;
          ctx.textAlign = 'center';
          ctx.fillText('◌ VAPOR', elem.x, elem.y + elem.radius + 12);
        } else if (elem.type === 'duna') {
          // Zona de arena con gradiente duna
          const pulsoDuna = 0.2 + Math.abs(Math.sin(Date.now() / 800)) * 0.15;
          const gradDuna = ctx.createRadialGradient(elem.x, elem.y, 0, elem.x, elem.y, elem.radius);
          gradDuna.addColorStop(0, `rgba(194, 154, 80, ${pulsoDuna + 0.1})`);
          gradDuna.addColorStop(1, 'rgba(194, 154, 80, 0)');
          ctx.fillStyle = gradDuna;
          ctx.beginPath(); ctx.arc(elem.x, elem.y, elem.radius, 0, Math.PI * 2); ctx.fill();
          // Líneas de duna
          ctx.strokeStyle = 'rgba(220, 180, 100, 0.15)';
          ctx.lineWidth = 1;
          for (let r = 20; r < elem.radius; r += 18) {
            ctx.beginPath(); ctx.arc(elem.x, elem.y, r, 0, Math.PI * 2); ctx.stroke();
          }
          ctx.fillStyle = 'rgba(220, 180, 100, 0.5)';
          ctx.font = `${10 * s}px monospace`;
          ctx.textAlign = 'center';
          ctx.fillText('≈ DUNA', elem.x, elem.y + elem.radius + 12);
        } else if (elem.type === 'gravity_well') {
          const gradGrav = ctx.createRadialGradient(elem.x, elem.y, 0, elem.x, elem.y, elem.radius);
          gradGrav.addColorStop(0, 'rgba(0, 0, 0, 0.9)');
          gradGrav.addColorStop(0.3, 'rgba(139, 92, 246, 0.7)');
          gradGrav.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = gradGrav;
          ctx.beginPath(); ctx.arc(elem.x, elem.y, elem.radius, 0, Math.PI * 2); ctx.fill();
        } else if (elem.type === 'quantum_shockwave') {
          const maxRadius = elem.radius;
          const progress = 1 - ((elem.timer || 1) / 15);
          const currentRadius = maxRadius * progress;
          ctx.strokeStyle = `rgba(6, 182, 212, ${1 - progress})`;
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(elem.x, elem.y, currentRadius, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = `rgba(255, 255, 255, ${(1 - progress) * 0.3})`;
          ctx.fill();
        }
        ctx.restore();
      });


      // --- 4. RENDER OBSTACLES (STRUCTURAL ASSETS POR visualShape) ---
      currentObstacles.forEach(obs => {
        const { x, y, width, height } = obs;
        const depth = Math.min(10, height * 0.3) * s;
        const shape = obs.visualShape;
        ctx.save();

        // ---- BARRILES (Industrial) ----
        if (shape === 'barrel') {
          const cx2 = x + width / 2; const cy2 = y + height / 2;
          ctx.fillStyle = biome.wallSide;
          ctx.beginPath(); ctx.ellipse(cx2, cy2 + depth * 1.5, width / 2 * 0.85, height / 2 * 0.35, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = biome.wallTop;
          ctx.strokeStyle = biome.wallSide; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(cx2, cy2, width / 2 * 0.85, height / 2 * 0.85, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(cx2, cy2 - height * 0.2, width / 2 * 0.75, height / 2 * 0.2, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.ellipse(cx2, cy2 + height * 0.2, width / 2 * 0.75, height / 2 * 0.2, 0, 0, Math.PI * 2); ctx.stroke();

        // ---- ROCA ORGÁNICA (Desierto) ----
        } else if (shape === 'rock') {
          const drawRock = (ox: number, oy: number, w: number, h: number) => {
            ctx.beginPath();
            ctx.moveTo(ox + 5, oy + h * 0.2);
            ctx.bezierCurveTo(ox + w * 0.2, oy - 6, ox + w * 0.8, oy - 6, ox + w - 5, oy + h * 0.2);
            ctx.bezierCurveTo(ox + w + 6, oy + h * 0.5, ox + w, oy + h + 4, ox + w * 0.5, oy + h + 2);
            ctx.bezierCurveTo(ox, oy + h + 4, ox - 6, oy + h * 0.5, ox + 5, oy + h * 0.2);
            ctx.closePath();
          };
          ctx.fillStyle = biome.wallSide; drawRock(x, y + depth, width, height); ctx.fill();
          ctx.fillStyle = biome.wallTop; drawRock(x, y, width, height); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.07)';
          ctx.beginPath(); ctx.ellipse(x + width * 0.3, y + height * 0.3, width * 0.12, height * 0.08, -0.5, 0, Math.PI * 2); ctx.fill();

        // ---- COLUMNA CYBER (Neón) ----
        } else if (shape === 'column') {
          const cx2 = x + width / 2; const cy2 = y + height / 2;
          ctx.fillStyle = biome.wallSide;
          ctx.beginPath(); ctx.ellipse(cx2, cy2 + depth, width / 2, height / 2 * 0.4, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillRect(x, cy2, width, depth);
          ctx.fillStyle = biome.wallTop;
          ctx.strokeStyle = biome.glow; ctx.lineWidth = 1.5;
          ctx.shadowBlur = 8; ctx.shadowColor = biome.glow;
          ctx.beginPath(); ctx.ellipse(cx2, cy2, width / 2, height / 2 * 0.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 0.15; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
          for (let ly = y + 4; ly < y + height; ly += 6) {
            ctx.beginPath(); ctx.moveTo(x + 3, ly); ctx.lineTo(x + width - 3, ly); ctx.stroke();
          }

        // ---- ESCOMBROS / RUBBLE ----
        } else if (shape === 'rubble') {
          const piezas = 3 + Math.floor(width / 14);
          for (let pi = 0; pi < piezas; pi++) {
            const px2 = x + (pi / piezas) * width + 2;
            const py2 = y + (pi % 2) * (height * 0.25);
            const pw = (width / piezas) * 0.8;
            const ph = height * 0.65 + (pi % 3) * 4;
            ctx.fillStyle = pi % 2 === 0 ? biome.wallTop : biome.wallSide;
            ctx.save(); ctx.translate(px2 + pw / 2, py2 + ph / 2);
            ctx.rotate((pi - piezas / 2) * 0.12); ctx.fillRect(-pw / 2, -ph / 2, pw, ph); ctx.restore();
          }

        // ---- PANEL METÁLICO (fallback / choke walls / industrial) ----
        } else {
          // Sombra lateral 3D
          ctx.fillStyle = biome.wallSide; ctx.fillRect(x, y + depth, width, height);
          ctx.fillStyle = biome.wallTop; ctx.fillRect(x, y, width, height);
          if (biome.wallType === 'plated') {
            // Líneas de placa
            ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1;
            const paso = Math.max(18, width / 3);
            for (let px2 = x + paso; px2 < x + width; px2 += paso) {
              ctx.beginPath(); ctx.moveTo(px2, y); ctx.lineTo(px2, y + height); ctx.stroke();
            }
            // Remaches en esquinas
            ctx.fillStyle = 'rgba(0,0,0,0.4)';
            ([{ bx: x + 4, by: y + 4 }, { bx: x + width - 4, by: y + 4 }, { bx: x + 4, by: y + height - 4 }, { bx: x + width - 4, by: y + height - 4 }]).forEach(b => {
              ctx.beginPath(); ctx.arc(b.bx, b.by, 2 * s, 0, Math.PI * 2); ctx.fill();
            });
          } else if (biome.wallType === 'cyber') {
            ctx.strokeStyle = biome.glow; ctx.lineWidth = 1; ctx.strokeRect(x, y, width, height);
            if (Math.random() > 0.05) { ctx.fillStyle = biome.glow; ctx.fillRect(x + 4 * s, y + height * 0.4, width - 8 * s, 3 * s); }
          } else {
            // Organic fallback
            ctx.strokeStyle = biome.wallSide; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(x, y + height * 0.5); ctx.lineTo(x + width, y + height * 0.5); ctx.stroke();
          }
        }

        // Barra de vida (obstáculos destructibles)
        if (obs.type === 'silicon' && obs.hp !== undefined && obs.maxHp !== undefined) {
          const hpP = Math.max(0, obs.hp / obs.maxHp);
          ctx.globalAlpha = 1;
          ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(obs.x + 2, obs.y + obs.height / 2 - 2, obs.width - 4, 4);
          ctx.fillStyle = hpP > 0.5 ? '#10B981' : hpP > 0.2 ? '#f59e0b' : '#ef4444';
          ctx.fillRect(obs.x + 2, obs.y + obs.height / 2 - 2, (obs.width - 4) * hpP, 4);
        }

        ctx.restore();
      });




      // Draw Debris
      debrisRef.current.forEach(d => {
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.angle);
        ctx.globalAlpha = d.life / d.maxLife;
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.rect(-d.size/2, -d.size/2, d.size, d.size);
        ctx.fill();
        ctx.restore();
      });

      // --- 5. RENDER PROJECTILES (TACTICAL + BIO-AURA) ---
      projectilesRef.current.forEach(p => {
        if (!p.active) return;
        ctx.save();
        
        // Adaptive Biome Aura (Glow)
        ctx.shadowBlur = 15 * s;
        ctx.shadowColor = biome.glow;
        ctx.globalAlpha = 0.8;
        
        // Projectile Core (Tactical Base Color)
        ctx.fillStyle = p.color;
        
        const pRadius = (p.radius || 4) * s;
        
        if (p.isNova) {
           renderPlasmaNova(ctx, p);
        } else if (p.weaponType === 'plasma') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, pRadius * 1.2, 0, Math.PI * 2);
          ctx.fill();
          // White core
          ctx.fillStyle = '#fff';
          ctx.beginPath(); ctx.arc(p.x, p.y, pRadius * 0.5, 0, Math.PI * 2); ctx.fill();
        } else if (p.weaponType === 'gauss') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.atan2(p.vy, p.vx));
          ctx.fillRect(-12 * s, -2 * s, 24 * s, 4 * s);
          ctx.restore();
        } else {
          // Blaster
          ctx.beginPath();
          ctx.arc(p.x, p.y, pRadius, 0, Math.PI * 2);
          ctx.fill();
        }
        
        ctx.restore();
      });


      // Draw Particles
      particlesRef.current.forEach(p => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.life;
        ctx.fill();
        ctx.globalAlpha = 1;
      });

      // Draw Robots
      activeUnits.forEach(robot => {
        if (robot.currentHealth <= 0) return;

        // Draw Reaction Ring (Debug Visual)
        const brain = brainsRef.current.get(robot.classId);
        if (brain) {
          const panic = brain.weights.panicLevel;
          const r = Math.floor(panic * 255);
          const g = Math.floor((1 - panic) * 255);
          
          ctx.beginPath();
          ctx.arc(robot.x, robot.y, brain.weights.bestDodgeDistance, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${r}, ${g}, 0, 0.3)`;
          ctx.lineWidth = 2;
          if (panic > 0.7) ctx.setLineDash([5, 5]); // Dashed if panicking
          else ctx.setLineDash([]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Draw Line of Sight Debug
        const losObj = (robot as any)._debugLosObj;
        if (losObj) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(robot.x, robot.y);
          ctx.lineTo(losObj.x2, losObj.y2);
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = losObj.color || (losObj.isBlocked ? 'rgba(239, 68, 68, 0.8)' : 'rgba(16, 185, 129, 0.8)');
          ctx.stroke();
          ctx.restore();
        }

        // Decrement flash timer
        if (robot.damageFlashTimer && robot.damageFlashTimer > 0) {
          robot.damageFlashTimer--;
        }

        const isFlashing = robot.damageFlashTimer && robot.damageFlashTimer > 0;
        const flashIntensity = isFlashing ? (robot.damageFlashTimer || 0) / 20 : 0;

        // Add glitch/shake effect to the robot model itself when damaged
        let rx = 0;
        let ry = 0;
        if (isFlashing) {
          rx = (Math.random() - 0.5) * flashIntensity * 6;
          ry = (Math.random() - 0.5) * flashIntensity * 6;
        }

        ctx.save();
        ctx.translate(robot.x + rx, robot.y + ry);
        ctx.rotate(robot.angle);

        const baseColor = isFlashing ? '#ffffff' : robot.color;
        const strokeColor = isFlashing ? '#ef4444' : '#ffffff';

        ctx.shadowBlur = isFlashing ? 20 + (flashIntensity * 10) : 15;
        ctx.shadowColor = isFlashing ? '#ef4444' : robot.color;

        // 1. Draw Locomotion (Bottom Layer)
        ctx.fillStyle = '#4B5563'; // Gray for mechanical parts
        ctx.strokeStyle = '#1F2937';
        ctx.lineWidth = 1;
        
        if (robot.locomotionType === 'tracks') {
          ctx.fillRect(-robot.radius, -robot.radius - 4, robot.radius * 2, 6);
          ctx.strokeRect(-robot.radius, -robot.radius - 4, robot.radius * 2, 6);
          ctx.fillRect(-robot.radius, robot.radius - 2, robot.radius * 2, 6);
          ctx.strokeRect(-robot.radius, robot.radius - 2, robot.radius * 2, 6);
        } else if (robot.locomotionType === 'thrusters') {
          ctx.fillRect(-robot.radius - 6, -robot.radius / 2, 8, robot.radius);
          ctx.strokeRect(-robot.radius - 6, -robot.radius / 2, 8, robot.radius);
          if (robot.speed > 0 && !robot.isDashing) {
            ctx.fillStyle = '#F59E0B';
            ctx.beginPath();
            ctx.moveTo(-robot.radius - 6, -robot.radius / 2 + 2);
            ctx.lineTo(-robot.radius - 16 - Math.random() * 5, 0);
            ctx.lineTo(-robot.radius - 6, robot.radius / 2 - 2);
            ctx.fill();
          }
        } else if (robot.locomotionType === 'bipedal') {
          ctx.fillRect(-robot.radius / 2, -robot.radius - 2, robot.radius, 4);
          ctx.fillRect(-robot.radius / 2, robot.radius - 2, robot.radius, 4);
        }

        // 2. Draw Chassis (Middle Layer)
        ctx.fillStyle = robot.isInvulnerable ? '#a8a29e' : baseColor; // Stone color if invulnerable
        ctx.strokeStyle = robot.isInvulnerable ? '#78716c' : strokeColor;
        ctx.lineWidth = isFlashing ? 4 : (robot.isInvulnerable ? 3 : 2);

        let bobOffset = 0;
        // Approximation of movement check: if speed > 0 and not dashing
        if (robot.locomotionType === 'bipedal' && !robot.isInvulnerable) {
          bobOffset = Math.sin(Date.now() / 100) * 2;
        }

        ctx.save();
        ctx.translate(0, bobOffset);

        ctx.beginPath();
        if (robot.chassisType === 'light') {
          ctx.arc(0, 0, robot.radius, 0, Math.PI * 2);
        } else if (robot.chassisType === 'heavy') {
          const size = robot.radius * 2;
          ctx.roundRect(-robot.radius, -robot.radius, size, size, 4);
        } else {
          for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i;
            const px = Math.cos(angle) * robot.radius * 1.2;
            const py = Math.sin(angle) * robot.radius * 1.2;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();

        // Draw rock texture if invulnerable
        if (robot.isInvulnerable) {
          ctx.strokeStyle = '#57534e';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-robot.radius * 0.5, -robot.radius * 0.5);
          ctx.lineTo(robot.radius * 0.2, -robot.radius * 0.8);
          ctx.moveTo(robot.radius * 0.3, robot.radius * 0.4);
          ctx.lineTo(-robot.radius * 0.6, robot.radius * 0.2);
          ctx.stroke();
        }

        // Draw damage cracks if flashing heavily
        if (isFlashing && flashIntensity > 0.5) {
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(robot.radius * 0.8, robot.radius * 0.5);
          ctx.moveTo(0, 0);
          ctx.lineTo(-robot.radius * 0.6, robot.radius * 0.7);
          ctx.stroke();
        }
        renderShieldDome(ctx, robot);

        if (robot.isPhaseShielded) {
          ctx.save();
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i;
            const px = Math.cos(angle) * (robot.radius + 10);
            const py = Math.sin(angle) * (robot.radius + 10);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.strokeStyle = `rgba(236, 72, 153, ${(robot.phaseShieldTimer || 100) / 150})`; // Pink
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = `rgba(236, 72, 153, 0.2)`;
          ctx.fill();
          ctx.restore();
        }

        ctx.restore();

        // 3. Draw Weapon (Top Layer)
        ctx.save();
        renderTankRecoil(ctx, robot);
        
        ctx.fillStyle = isFlashing ? '#ef4444' : '#d1d5db';
        renderOverheat(ctx, robot);
        
        if (robot.weaponType === 'blaster') {
          ctx.fillRect(robot.radius - 2, -4, 10, 3);
          ctx.fillRect(robot.radius - 2, 1, 10, 3);
        } else if (robot.weaponType === 'plasma') {
          ctx.fillRect(robot.radius - 4, -5, 8, 10);
          ctx.fillStyle = '#3B82F6';
          ctx.fillRect(robot.radius, -3, 6, 6);
        } else if (robot.weaponType === 'gauss') {
          ctx.fillRect(robot.radius - 2, -2, 16, 4);
        } else {
          ctx.fillRect(0, -3, robot.radius + 12, 6);
        }

        ctx.shadowBlur = 0;
        ctx.restore();
        
        renderDashTrail(ctx, robot, particlesRef.current);

        ctx.restore(); // Finalize model translation

        // Health bar (Floating above robot)
        const hpPercent = Math.max(0, robot.currentHealth / robot.health);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.5)';
        ctx.fillRect(robot.x - 20, robot.y - robot.radius - 20, 40, 4);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(robot.x - 20, robot.y - robot.radius - 20, 40 * hpPercent, 4);

        // OVR bar
        const ovrPercent = Math.max(0, (robot.overload || 0) / 100);
        ctx.fillStyle = 'rgba(168, 85, 247, 0.3)'; // Purple background
        ctx.fillRect(robot.x - 20, robot.y - robot.radius - 14, 40, 3);
        ctx.fillStyle = '#a855f7'; // Purple foreground
        ctx.fillRect(robot.x - 20, robot.y - robot.radius - 14, 40 * ovrPercent, 3);

        // Cooldown HUD for equipped parts
        let hudY = robot.y - robot.radius - 8;
        let hudX = robot.x - 12; // Center 3 blocks (8px each + 2px gap = 28px width total. Target X: -14)
        if (robot.parts && robot.robotAbilities) {
          const partsList = [robot.parts.system, robot.parts.weapon, robot.parts.movement];
          partsList.forEach((pid) => {
            if (!pid) return;
            const partInfo = PARTS_DB[pid];
            if (partInfo && partInfo.activeAbility) {
               const ability = partInfo.activeAbility;
               const cd = (robot.abilityCooldowns || {})[ability.id] || 0;
               const cost = ability.ovrCost || 0;
               
               // Box 8x8
               ctx.beginPath();
               ctx.rect(hudX, hudY, 8, 8);
               
               if (cd > 0) {
                 // Cooldown active -> Gray
                 ctx.fillStyle = '#4b5563';
                 ctx.fill();
               } else if ((robot.overload || 0) < cost) {
                 // Blink Red -> Not enough OVR
                 ctx.fillStyle = (Date.now() % 500 < 250) ? '#ef4444' : '#7f1d1d';
                 ctx.fill();
               } else {
                 // Ready -> Bright indicator (based on type)
                 ctx.fillStyle = ability.type === 'ACTIVE' ? '#10b981' : '#3b82f6'; // Green for active, Blue for passive
                 ctx.fill();
               }
               ctx.strokeStyle = '#111827';
               ctx.lineWidth = 1;
               ctx.stroke();
               
               hudX += 10; // next box
            }
          });
        }

        // (Debug label removed — ability probabilities no longer rendered over units)
      });

      ctx.restore(); // Restore from screen shake

      // Draw Panel & Throttled Diagnostic logic
      const diagnosticNow = Date.now();
      if (diagnosticNow - diagnoseThrottleRef.current > 200) {
         diagnoseThrottleRef.current = diagnosticNow;
         activeUnits.forEach(robot => {
           const debugInfo = (robot as any)._decisionDebug;
           if (debugInfo) {
              diagnosticCacheRef.current.set(robot.id, [
                 `[${robot.name}] AI Diagnostic`,
                 `Mejor Habilidad: ${debugInfo.bestAbilityName.replace('combo_','')}`,
                 `Score: ${debugInfo.score.toFixed(2)} (Thr: ${debugInfo.threshold})`,
                 `Razón: ${debugInfo.reason}`
              ]);
           }
         });
      }

      ctx.save();
      let panelY = 20;
      ctx.font = '11px monospace';
      ctx.textAlign = 'left';
      diagnosticCacheRef.current.forEach((lines, rid) => {
         const isActive = activeUnits.find(u => u.id === rid && u.currentHealth > 0);
         if (!isActive) return;
         ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
         ctx.fillRect(10, panelY - 12, 300, lines.length * 14 + 10);
         ctx.fillStyle = '#10B981'; // Green text
         lines.forEach((line, idx) => {
           ctx.fillText(line, 15, panelY + (idx * 14));
         });
         panelY += lines.length * 14 + 15;
      });
      ctx.restore();

      // ═══════════════════════════════════════════════════════════════
      // GAME JUICE: Efectos visuales de feedback (encima de todo)
      // ═══════════════════════════════════════════════════════════════

      // --- GJ1: ZONA DE CONTENCIÓN — Círculo punteado rojo ─────────────
      ctx.save();
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, newRadius, 0, Math.PI * 2);
      // Pulso lento: alpha oscila entre 0.5 y 0.9
      const zonaPulso = 0.5 + Math.abs(Math.sin(Date.now() / 1200)) * 0.4;
      ctx.strokeStyle = `rgba(239, 68, 68, ${zonaPulso.toFixed(2)})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 8]);
      ctx.lineDashOffset = -(Date.now() / 60) % 20; // Marching ants lento
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // --- GJ1b: Flash de borde rojo cuando hay robot fuera de zona ────
      if (anyOutsideZoneRef.current) {
        const ahoraFlash = Date.now();
        // Throttle a ~2 veces por segundo (cada 500ms cambia de estado)
        const flashActivo = Math.floor(ahoraFlash / 500) % 2 === 0;
        if (flashActivo) {
          ctx.save();
          // Gradiente radial desde los bordes hacia el centro (vignette roja)
          const gradBorde = ctx.createRadialGradient(cx, cy, newRadius * 0.75, cx, cy, Math.max(canvas.width, canvas.height));
          gradBorde.addColorStop(0, 'rgba(239, 68, 68, 0)');
          gradBorde.addColorStop(1, 'rgba(239, 68, 68, 0.15)');
          ctx.fillStyle = gradBorde;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.restore();
        }
      }

      // --- GJ2: FRUSTRACIÓN — Ícono sobre robots atascados ─────────────
      activeUnits.forEach(robot => {
        if (robot.currentHealth <= 0) return;
        const frustración = robot.frustration || 0;
        if (frustración > 15) {
          ctx.save();
          // Fade in/out sutil
          const iconAlpha = Math.min(1, (frustración - 15) / 10) * (0.7 + Math.abs(Math.sin(Date.now() / 300)) * 0.3);
          ctx.globalAlpha = iconAlpha;
          ctx.font = `${14 * s}px serif`;
          ctx.textAlign = 'center';
          ctx.fillStyle = '#FFF';
          ctx.shadowColor = '#000';
          ctx.shadowBlur = 4;
          // Posición: encima de la cabeza, flotando ligeramente
          const iconY = robot.y - robot.radius - 20 - Math.sin(Date.now() / 400) * 3;
          ctx.fillText('🔄', robot.x, iconY);
          ctx.restore();
        }
      });

      // --- GJ2b: DEBUG — Línea verde al waypoint objetivo ─────────────
      // (Solo visible si DEBUG_MODE está activo via query param)
      if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug')) {
        activeUnits.forEach(robot => {
          if (robot.currentHealth <= 0) return;
          const wpIdx = robot.currentWaypointIdx;
          if (wpIdx !== undefined && waypointsRef.current[wpIdx]) {
            const wp = waypointsRef.current[wpIdx];
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(robot.x, robot.y);
            ctx.lineTo(wp.x, wp.y);
            ctx.strokeStyle = 'rgba(34, 197, 94, 0.4)'; // Verde tenue
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.arc(wp.x, wp.y, 5, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(34, 197, 94, 0.6)';
            ctx.fill();
            ctx.restore();
          }
        });
      }

      // --- GJ3: REBOTE DE PROYECTIL — Spark + Trail ─────────────────────
      if (bounceSparkRef.current) {
        const spark = bounceSparkRef.current;
        spark.life -= 0.06; // Dura ~16 frames (0.27s a 60fps)
        if (spark.life > 0) {
          ctx.save();
          const sparkAlpha = spark.life;
          const sparkRadius = (1 - spark.life) * 22 + 4; // Se expande al aparecer
          // Halo blanco exterior
          ctx.beginPath();
          ctx.arc(spark.x, spark.y, sparkRadius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255, 255, 255, ${(sparkAlpha * 0.6).toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.stroke();
          // Núcleo brillante
          ctx.beginPath();
          ctx.arc(spark.x, spark.y, sparkRadius * 0.4, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 200, ${sparkAlpha.toFixed(2)})`;
          ctx.shadowBlur = 12;
          ctx.shadowColor = '#FFF';
          ctx.fill();
          ctx.restore();
        } else {
          bounceSparkRef.current = null;
        }
      }

      if (bounceTrailRef.current) {
        const trail = bounceTrailRef.current;
        trail.life -= 0.05; // Dura ~20 frames (0.33s)
        if (trail.life > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(trail.x1, trail.y1);
          ctx.lineTo(trail.x2, trail.y2);
          ctx.strokeStyle = `rgba(255, 255, 255, ${(trail.life * 0.5).toFixed(2)})`;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        } else {
          bounceTrailRef.current = null;
        }
      }

      // ═══════════════════════════════════════════════════════════════

      // Draw Floating Texts

      floatingTextsRef.current.forEach(ft => {
        ctx.save();
        ctx.globalAlpha = ft.life;
        ctx.fillStyle = ft.color;
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.shadowColor = '#000';
        ctx.shadowBlur = 4;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      });

      // Draw Global Red Flash Overlay
      if (globalRedFlash > 0) {
        ctx.fillStyle = `rgba(239, 68, 68, ${(globalRedFlash / 20).toFixed(2)})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        globalRedFlash--;
      }

      // Check Game Over
      const aliveUnits = activeUnits.filter(u => u.currentHealth > 0);
      const aliveTeams = new Set(aliveUnits.map(u => u.team));

      if (aliveTeams.size <= 1) {
        isGameOverRef.current = true;
        const winningTeam = aliveTeams.size === 1 ? Array.from(aliveTeams)[0] : 'None';
        const winnerName = aliveUnits.length > 0 ? aliveUnits[0].name : 'Empate';
        const summary = loggerRef.current.getSummary(winnerName, (winningTeam as string) || 'None', activeUnitsRef.current);

        // ─── Detener grabación y generar video de la partida ─────────
        const recorder = mediaRecorderRef.current;
        if (recorder && recorder.state !== 'inactive') {
          // Pequeño delay para capturar el frame final (pantalla de victoria)
          setTimeout(() => {
            recorder.stop(); // Dispara recorder.onstop → descarga automática
          }, 800);
        }
        // ──────────────────────────────────────────────────────────────

        onGameOver(summary);
        return;
      }


      // Throttle React state updates
      const currentNow = Date.now();
      if (currentNow - lastUpdateRef.current > 100) {
        onStatsUpdate(activeUnits.map(u => ({ ...u })));
        lastUpdateRef.current = currentNow;
      }

      requestRef.current = requestAnimationFrame(gameLoop);
    };

    requestRef.current = requestAnimationFrame(gameLoop);

    return () => {
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('trigger-dash', handleTriggerDash);
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      // Detener la grabación si el componente se desmonta antes del Game Over
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      }

    };
  }, [activeUnitsConfig]); // Re-run if configs change

  return (
    <div className="relative w-full h-full">
      <canvas
        ref={canvasRef}
        className="block w-full h-full"
      />
      
      {/* AI Learning Overlay */}
      <div className="absolute top-4 left-4 flex flex-col gap-2 pointer-events-none">
        <div className="bg-black/60 backdrop-blur-sm border border-purple-500/30 rounded-lg p-3 text-xs text-purple-300 font-mono shadow-[0_0_15px_rgba(168,85,247,0.2)]">
          <div className="flex items-center gap-2 mb-1">
            <span className="animate-pulse">🧠</span>
            <span className="font-bold text-purple-400">IA Aprendiendo...</span>
          </div>
          <div className="text-gray-400">
            Decisor Adaptativo: {isAutonomousMode ? 'Autónomo' : 'Asistido'}
          </div>
        </div>

        {/* Memory Panel (Shows for first active unit) */}
        {activeUnitsRef.current.length > 0 && brainsRef.current.has(activeUnitsRef.current[0].classId) && (
          <div className="bg-black/60 backdrop-blur-sm border border-blue-500/30 rounded-lg p-3 text-xs text-blue-300 font-mono w-64">
            <div className="font-bold text-blue-400 mb-2 border-b border-blue-500/30 pb-1">
              Memoria: {activeUnitsRef.current[0].name}
            </div>
            <div className="flex flex-col gap-1">
              {brainsRef.current.get(activeUnitsRef.current[0].classId)?.memory.slice(0, 3).map((log, i) => {
                const actionName = log.action.startsWith('combo_') 
                  ? activeUnitsRef.current[0].combos?.find(c => c.id === log.action)?.name || 'Combo'
                  : log.action.split('->')[1] || log.action;

                return (
                  <div key={i} className="flex justify-between items-center bg-black/40 p-1 rounded">
                    <span className="truncate w-32" title={actionName}>{actionName}</span>
                    <span className={log.wasIncapacitated ? 'text-yellow-400' : 'text-gray-400'}>
                      {log.wasIncapacitated ? 'Bloqueado' : 'Libre'}
                    </span>
                  </div>
                );
              })}
              {(!brainsRef.current.get(activeUnitsRef.current[0].classId)?.memory || brainsRef.current.get(activeUnitsRef.current[0].classId)?.memory.length === 0) && (
                <div className="text-gray-500 italic">Sin recuerdos recientes</div>
              )}
            </div>
            
            <div className="mt-2 pt-2 border-t border-blue-500/30">
              <span className="text-gray-400">Último Combo: </span>
              <span className="text-amber-400 font-bold">
                 {activeUnitsRef.current[0].comboState?.comboName || 'Ninguno'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Autonomous Toggle (Interactive) */}
      <div className="absolute top-4 right-4">
        <button
          onClick={() => setIsAutonomousMode(!isAutonomousMode)}
          className={`px-4 py-2 rounded-lg font-mono text-xs font-bold transition-all ${
            isAutonomousMode 
              ? 'bg-purple-600 text-white shadow-[0_0_15px_rgba(147,51,234,0.5)] border border-purple-400' 
              : 'bg-gray-800 text-gray-400 border border-gray-600 hover:bg-gray-700'
          }`}
        >
          {isAutonomousMode ? 'MODO AUTÓNOMO: ON' : 'MODO AUTÓNOMO: OFF'}
        </button>
      </div>
    </div>
  );
}
