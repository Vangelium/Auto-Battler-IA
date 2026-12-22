import { GlobalRNG } from "../shared/deterministicRNG";
import React, { useState, useEffect, useRef } from 'react';
import { RobotConfig, RobotState, Projectile, Obstacle, Debris, TrapZone, AIContext, LogicChain, Particle, ComboDefinition, ArenaSnapshot, EnemyInstance, SocialBond } from '../types';
import { AIBrain } from '../utils/AIBrain';
import { ComboExecutor } from '../ai/ComboExecutor';
import { NaturalScience } from '../ai/NaturalScience';
import { TacticalScribe } from '../ai/TacticalScribe';
import { connectToRoom, sendOverrideDash, getSocket } from '../lib/socket';
import { ComboSynthesizer } from '../ai/ComboSynthesizer';
import { getBiomeForWave } from '../constants';
import { WaveManager } from '../game/WaveManager';
import { handleRobotDeath, updateRespawn, findSafeSpawnLocation, notifyRelationalTrauma, processCognitiveRecovery } from '../game/RobotLifecycle';
import { getEffectiveDamage, getEffectiveSpeed, getEffectiveHealthMax } from '../utils/robotStats';
import { AudioEcology } from '../utils/AudioEcology';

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

function lineIntersectsPolygon(x1: number, y1: number, x2: number, y2: number, vertices: {x:number, y:number}[]): boolean {
  for (let i = 0; i < vertices.length; i++) {
    const next = (i + 1) % vertices.length;
    if (lineIntersectsLine(x1, y1, x2, y2, vertices[i].x, vertices[i].y, vertices[next].x, vertices[next].y)) {
      return true;
    }
  }
  return false;
}

function checkLineOfSight(
  x1: number, y1: number, x2: number, y2: number,
  obstacles: Obstacle[]
): { isBlocked: boolean, obstacleHit: Obstacle | null } {
  for (const obs of obstacles) {
    if (obs.shape === 'triangle' && obs.vertices) {
      if (lineIntersectsPolygon(x1, y1, x2, y2, obs.vertices)) {
        return { isBlocked: true, obstacleHit: obs };
      }
    } else {
      if (lineIntersectsRect(x1, y1, x2, y2, obs.x, obs.y, obs.width, obs.height)) {
        return { isBlocked: true, obstacleHit: obs };
      }
    }
  }
  return { isBlocked: false, obstacleHit: null };
}

interface ArenaProps {
  activeUnitsConfig: RobotConfig[];
  onLog: (msg: string, type: 'info' | 'combat' | 'learning') => void;
  onStatsUpdate: (units: RobotState[]) => void;
  onReward: (amount: number) => void;
  onWaveChange?: (wave: number) => void;
  onGameOver: (winner: string, winningTeam: string) => void;
  roomId?: string | null;
  isMultiplayer?: boolean;
  selectedRobotId: string | null;
  onSelectRobot: (id: string | null) => void;
  isSlowMotion?: boolean;
  onWaveStateChange?: (state: 'downtime' | 'active', wave?: number) => void;
  triggerNextWave?: number;
  manualEnemyRequests?: EnemyInstance[];
  disableWaveAutostart?: boolean;
}

const Arena = React.memo(function Arena({ activeUnitsConfig, onLog, onStatsUpdate, onReward, onWaveChange, onGameOver, roomId, isMultiplayer, selectedRobotId, onSelectRobot, isSlowMotion, onWaveStateChange, triggerNextWave, manualEnemyRequests, disableWaveAutostart }: ArenaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>();
  const lastUpdateRef = useRef<number>(0);
  const aiEvalTimerRef = useRef<number>(0);

  // Game state refs to avoid re-renders
  const activeUnitsRef = useRef<RobotState[]>([]);
  const brainsRef = useRef<Map<string, AIBrain>>(new Map());

  const projectilesRef = useRef<Projectile[]>([]);
  const obstaclesRef = useRef<Obstacle[]>([]);
  const debrisRef = useRef<Debris[]>([]);
  const trapsRef = useRef<TrapZone[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const floatingTextsRef = useRef<{ x: number, y: number, text: string, color: string, life: number, maxLife: number }[]>([]);
  const snapshotsBufferRef = useRef<ArenaSnapshot[]>([]);
  const isGameOverRef = useRef(false);

  const mapRadiusRef = useRef<number>(0);
  const birthQueueRef = useRef<RobotState[]>([]);
  const removalQueueRef = useRef<string[]>([]);
  const processedManualEnemiesRef = useRef<Set<string>>(new Set());
  const [wave, setWave] = useState(1);
  const [biome, setBiome] = useState(getBiomeForWave(1));
  const [showIAOverlay, setShowIAOverlay] = useState(false);
  const [isAutonomousMode, setIsAutonomousMode] = useState(true);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const waveManagerRef = useRef(new WaveManager());
  
  const onLogRef = useRef(onLog);
  const onStatsUpdateRef = useRef(onStatsUpdate);
  const onRewardRef = useRef(onReward);
  const onWaveChangeRef = useRef(onWaveChange);
  const onGameOverRef = useRef(onGameOver);
  const onWaveStateChangeRef = useRef(onWaveStateChange);
  const triggerNextWaveRef = useRef(triggerNextWave);

  const activeUnitsConfigRef = useRef(activeUnitsConfig);
  const isAutonomousModeRef = useRef(isAutonomousMode);
  const biomeRef = useRef(biome);
  const backgroundObjectsRef = useRef<{ asteroids: {x:number, y:number, r:number}[], particles: {x:number, y:number}[] }>({ asteroids: [], particles: [] });

  useEffect(() => {
    activeUnitsConfigRef.current = activeUnitsConfig;
  }, [activeUnitsConfig]);

  useEffect(() => {
    isAutonomousModeRef.current = isAutonomousMode;
  }, [isAutonomousMode]);

  useEffect(() => {
    biomeRef.current = biome;
  }, [biome]);

  useEffect(() => { onLogRef.current = onLog; }, [onLog]);
  useEffect(() => { onStatsUpdateRef.current = onStatsUpdate; }, [onStatsUpdate]);
  useEffect(() => { onRewardRef.current = onReward; }, [onReward]);
  useEffect(() => { onWaveChangeRef.current = onWaveChange; }, [onWaveChange]);
  useEffect(() => { onGameOverRef.current = onGameOver; }, [onGameOver]);
  useEffect(() => { onWaveStateChangeRef.current = onWaveStateChange; }, [onWaveStateChange]);

  useEffect(() => {
    if (triggerNextWave && triggerNextWave !== triggerNextWaveRef.current) {
      triggerNextWaveRef.current = triggerNextWave;
      waveManagerRef.current.startWave(triggerNextWave);
    }
  }, [triggerNextWave]);

  useEffect(() => {
    const wm = waveManagerRef.current;
    
    wm.onEnemySpawn = (enemy) => {
      // Determinar tipos visuales basados en la clase del enemigo
      const isTank = enemy.type === 'tank';
      const isAgile = enemy.type === 'agile';
      
      const casteNames: Record<string, string> = {
        'tank': 'GRIEVOUS GUARD',
        'agile': 'SWIFT HARVESTER',
        'standard': 'DRONE SCAVENGER',
        'stalker': 'NIGHT HUNTER',
        'queen': 'GENESIS MOTHER'
      };

      const newEnemy: RobotState = {
          id: enemy.id,
          classId: enemy.type,
          name: enemy.isBoss ? (casteNames[enemy.type] || `APEX ${enemy.type.toUpperCase()}`) : (casteNames[enemy.type]?.toLowerCase() || `Drone ${enemy.type}`),
          health: enemy.hp,
          currentHealth: enemy.hp,
          speed: enemy.speed,
          damage: 5 * (enemy.isBoss ? 4 : 1),
          cooldown: isAgile ? 30 : isTank ? 90 : 60,
          color: enemy.isBoss ? '#f43f5e' : (isTank ? '#3b82f6' : isAgile ? '#10b981' : '#f59e0b'),
          aggressiveness: isAgile ? 0.9 : 0.5,
          evasion: isAgile ? 0.7 : 0.2,
          radius: 6 + (enemy.isBoss ? 12 : (isTank ? 3 : 0)),
          team: 'enemy',
          x: enemy.position.x,
          y: enemy.position.y,
          angle: Math.PI,
          state: 'ACTIVE',
          currentCooldown: 0,
          isBoss: enemy.isBoss,
          chassisType: isTank ? 'heavy' : isAgile ? 'light' : 'standard',
          weaponType: isTank ? 'gauss' : isAgile ? 'plasma' : 'blaster',
          locomotionType: isTank ? 'tracks' : isAgile ? 'thrusters' : 'bipedal',
          organs: [],
          energy: 100,
          maxEnergy: 100,
          resonanceLevel: 1,
          resonanceScore: 0,
          morale: 1.0,
          trauma: 0,
          tacticalEntropy: 0,
          resonantCohesion: 1.0,
          dominantDoctrine: 'Standard Hostile',
          hiveCompatibility: 1.0,
          socialMemory: {},
          recentActions: [],
          currentActionWindow: 0,
          lastKillsInWindow: 0,
          lastDamageDealtInWindow: 0,
          lastDamageTakenInWindow: 0,
          lastKnockbackDealtInWindow: 0,
          behaviors: []
      };
      activeUnitsRef.current.push(newEnemy);
    };

    wm.onWaveStart = (waveNum) => {
      const currentBiome = getBiomeForWave(waveNum);
      setWave(waveNum);
      setBiome(currentBiome);
      onLogRef.current(`¡Nueva Oleada ${waveNum} iniciada en ${currentBiome.name}!`, 'info');
      
      // Regenerar entorno solo al inicio de la oleada
      const canvas = canvasRef.current;
      if (canvas) {
        generateEnvironment(canvas.width, canvas.height);
      }

      // Limpiar enemigos residuales y resetear jugadores
      activeUnitsRef.current = activeUnitsRef.current.filter(u => u.team === 'player');
      activeUnitsRef.current.forEach(u => {
        u.currentHealth = u.health;
        u.state = 'ACTIVE';
        u.respawnTimer = 0;
      });
    };

    wm.onWaveFail = (waveNum) => {
      onLogRef.current(`[CRÍTICO] Unidades destruidas. Reintentando Oleada ${waveNum}...`, 'combat');
    };

    wm.onWaveStateChange = (state, wave) => {
      if (onWaveStateChangeRef.current) {
        onWaveStateChangeRef.current(state, wave);
      }
    };

    wm.onWaveComplete = (waveNum, reward) => {
      if (onWaveChangeRef.current) onWaveChangeRef.current(waveNum);
      onRewardRef.current(reward);
      onLogRef.current(`[SISTEMA] Secuencia de Recuperación Cognitiva Iniciada.`, 'info');
      
      const textAdder = (x: number, y: number, text: string, color: string) => {
        floatingTextsRef.current.push({ x, y, text, color, life: 1, maxLife: 100 });
      };

      processCognitiveRecovery(activeUnitsRef.current, onLogRef.current, textAdder);
    };

    wm.getRobots = () => activeUnitsRef.current.filter(u => u.team !== 'enemy');
    wm.getEnemyCount = () => activeUnitsRef.current.filter(u => u.team === 'enemy').length;
    wm.setEnemiesState = (state) => {
        if (state === 'PATROL') {
            activeUnitsRef.current.filter(u => u.team === 'enemy').forEach(e => e.currentTargetId = undefined);
        }
    };
  }, []); // Sin dependencias para que solo se ejecute una vez

  useEffect(() => {
    if (!disableWaveAutostart) waveManagerRef.current.startWave(1);
  }, [disableWaveAutostart]);

  // Experimental Vivero: inject one real enemy into the same combat state used by the game.
  useEffect(() => {
    if (!manualEnemyRequests?.length) return;
    for (const enemy of manualEnemyRequests) {
      if (processedManualEnemiesRef.current.has(enemy.id)) continue;
      processedManualEnemiesRef.current.add(enemy.id);
      waveManagerRef.current.onEnemySpawn(enemy);
    }
  }, [manualEnemyRequests]);
  const [selectedUnitForMemory, setSelectedUnitForMemory] = useState<string | null>(null);
  const startTimeRef = useRef<number>(Date.now());

  // Dynamic Environment based on screen size and orientation
  const generateEnvironment = (w: number, h: number) => {
    const isPortrait = h > w;
    const s = Math.min(1, Math.min(w, h) / 600); // Scale factor

    let newObstacles: Obstacle[] = [];
    let newTraps: TrapZone[] = [];

    if (isPortrait) {
      newObstacles = [
        { id: 'obs1', x: w / 2 - 120 * s, y: h / 2 - 160 * s, width: 240 * s, height: 40 * s, type: 'titanium' },
        { id: 'obs2', x: w / 2 - 120 * s, y: h / 2 + 120 * s, width: 240 * s, height: 40 * s, type: 'silicon', hp: 50, maxHp: 50 },
      ];
      newTraps = [
        { id: 'trap1', x: w / 2, y: h / 2, radius: 60 * s }
      ];
    } else {
      const layouts = [
        // Layout A: Central Wall (Flanking)
        (w: number, h: number, s: number) => {
          newObstacles = [
            { id: 'obs1', x: w / 2 - 40 * s, y: h / 2 - 200 * s, width: 80 * s, height: 150 * s, type: 'titanium' },
            { id: 'obs2', x: w / 2 - 40 * s, y: h / 2 + 50 * s, width: 80 * s, height: 150 * s, type: 'silicon', hp: 50, maxHp: 50 }
          ];
          newTraps = [
            { id: 'trap1', x: w / 2 - 150 * s, y: h / 2, radius: 50 * s },
            { id: 'trap2', x: w / 2 + 150 * s, y: h / 2, radius: 50 * s }
          ];
        },
        // Layout B: Four Pillars (CQC & Evasion)
        (w: number, h: number, s: number) => {
          newObstacles = [
            { id: 'obs1', x: w * 0.25, y: h * 0.25, width: 80 * s, height: 80 * s, type: 'titanium' },
            { id: 'obs2', x: w * 0.75 - 80 * s, y: h * 0.25, width: 80 * s, height: 80 * s, type: 'silicon', hp: 50, maxHp: 50 },
            { id: 'obs3', x: w * 0.25, y: h * 0.75 - 80 * s, width: 80 * s, height: 80 * s, type: 'silicon', hp: 50, maxHp: 50 },
            { id: 'obs4', x: w * 0.75 - 80 * s, y: h * 0.75 - 80 * s, width: 80 * s, height: 80 * s, type: 'titanium' },
          ];
          newTraps = [
            { id: 'trap1', x: w / 2, y: h / 2, radius: 70 * s }
          ];
        },
        // Layout C: Narrow Corridor (Sniper)
        (w: number, h: number, s: number) => {
          newObstacles = [
            { id: 'obs1', x: 0, y: h / 2 - 100 * s, width: w / 2 - 100 * s, height: 200 * s, type: 'titanium' },
            { id: 'obs2', x: w / 2 + 100 * s, y: h / 2 - 100 * s, width: w / 2 - 100 * s, height: 200 * s, type: 'titanium' },
            { id: 'obs3', x: w / 2 - 40 * s, y: h / 2 - 40 * s, width: 80 * s, height: 80 * s, type: 'silicon', hp: 80, maxHp: 80 },
          ];
          newTraps = [
            { id: 'trap1', x: w / 2, y: h / 2 - 150 * s, radius: 40 * s },
            { id: 'trap2', x: w / 2, y: h / 2 + 150 * s, radius: 40 * s }
          ];
        },
        // Layout D: Standard Asymmetric
        (w: number, h: number, s: number) => {
          newObstacles = [
            { id: 'obs1', x: w / 2 - 150 * s, y: h / 2 - 200 * s, width: 300 * s, height: 60 * s, type: 'titanium' },
            { id: 'obs2', x: w / 2 - 150 * s, y: h / 2 + 140 * s, width: 300 * s, height: 60 * s, type: 'silicon', hp: 60, maxHp: 60 },
            { id: 'obs3', x: w / 2 - 350 * s, y: h / 2 - 80 * s, width: 60 * s, height: 160 * s, type: 'silicon', hp: 40, maxHp: 40 },
            { id: 'obs4', x: w / 2 + 290 * s, y: h / 2 - 80 * s, width: 60 * s, height: 160 * s, type: 'titanium' },
          ];
          newTraps = [
            { id: 'trap1', x: w / 2 - 200 * s, y: h / 2 + 50 * s, radius: 45 * s },
            { id: 'trap2', x: w / 2 + 200 * s, y: h / 2 - 50 * s, radius: 45 * s }
          ];
        }
      ];

      const randomLayout = layouts[Math.floor(GlobalRNG.random() * layouts.length)];
      randomLayout(w, h, s);
    }
    
    newObstacles = newObstacles.map(obs => {
      const cx = obs.x + obs.width / 2;
      const cy = obs.y + obs.height / 2;
      let vertices;
      if (cx < w / 2 && cy < h / 2) {
        vertices = [{ x: obs.x, y: obs.y }, { x: obs.x + obs.width, y: obs.y }, { x: obs.x, y: obs.y + obs.height }];
      } else if (cx >= w / 2 && cy < h / 2) {
        vertices = [{ x: obs.x, y: obs.y }, { x: obs.x + obs.width, y: obs.y }, { x: obs.x + obs.width, y: obs.y + obs.height }];
      } else if (cx < w / 2 && cy >= h / 2) {
        vertices = [{ x: obs.x, y: obs.y + obs.height }, { x: obs.x + obs.width, y: obs.y + obs.height }, { x: obs.x, y: obs.y }];
      } else {
        vertices = [{ x: obs.x + obs.width, y: obs.y + obs.height }, { x: obs.x, y: obs.y + obs.height }, { x: obs.x + obs.width, y: obs.y }];
      }
      return { ...obs, shape: 'triangle' as const, vertices, isDestructible: obs.type === 'silicon' };
    });
    
    obstaclesRef.current = newObstacles;
    trapsRef.current = newTraps;
    debrisRef.current = [];

    // Pre-generar fondo estático para evitar parpadeos y ahorrar CPU
    const asteroids = [];
    for (let i = 0; i < 20; i++) {
      asteroids.push({
        x: GlobalRNG.random() * w,
        y: GlobalRNG.random() * h,
        r: GlobalRNG.random() * 20 + 10
      });
    }
    const bgParticles = [];
    for (let i = 0; i < 30; i++) {
      bgParticles.push({
        x: GlobalRNG.random() * w,
        y: GlobalRNG.random() * h
      });
    }
    backgroundObjectsRef.current = { asteroids, particles: bgParticles };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Initial map radius
    mapRadiusRef.current = Math.min(canvas.width, canvas.height) / 2;

    // Handle Resize
    const resizeCanvas = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const parent = canvas.parentElement;
      if (parent) {
        canvas.width = parent.clientWidth;
        canvas.height = parent.clientHeight;
      } else {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
      }
      mapRadiusRef.current = Math.min(canvas.width, canvas.height) / 2;
      waveManagerRef.current.setDimensions(canvas.width, canvas.height);
    };

    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();
    
    // Generar entorno inicial
    generateEnvironment(canvas.width, canvas.height);

    // Sincronizar unidades activas - Prioridad: Cargar Jugadores primero
    const setupInitialRobots = () => {
      const radius = Math.min(canvas.width, canvas.height) / 2 * 0.8;
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const currentConfigs = activeUnitsConfigRef.current;

      const players: RobotState[] = (currentConfigs || []).map((config, index) => {
        if (!brainsRef.current.has(config.classId)) {
          brainsRef.current.set(config.classId, new AIBrain(config.classId));
        }
        
        // Mantener estado si ya existe para evitar parpadeos o teletransporte
        const existing = activeUnitsRef.current.find(u => u.id === config.id);
        if (existing) return existing;

        const angle = (index / (currentConfigs?.length || 1)) * Math.PI * 2;
        return {
          ...config,
          team: 'player',
          logicChains: config.logicChains || [],
          x: cx + Math.cos(angle) * radius,
          y: cy + Math.sin(angle) * radius,
          angle: angle + Math.PI,
          currentHealth: config.health,
          currentCooldown: 0,
          state: 'ACTIVE',
          respawnTimer: 0,
          frustration: 0,
          configVersion: config.configVersion || 0,
          flankDirection: GlobalRNG.random() > 0.5 ? 1 : -1,
          overload: 0,
          isDashing: false,
          dashTimer: 0,
          learningPenaltyTimer: 0,
          combos: ComboSynthesizer.loadRegistry(config.classId, config),
          organs: [],
          energy: 100,
          maxEnergy: 100,
          resonanceLevel: 1,
          recentActions: [],
          currentActionWindow: 0,
          lastKillsInWindow: 0,
          lastDamageDealtInWindow: 0,
          lastDamageTakenInWindow: 0,
          lastKnockbackDealtInWindow: 0,
          morale: config.morale ?? 1.0,
          trauma: config.trauma ?? 0,
          tacticalEntropy: 0,
          resonantCohesion: 1.0,
          socialMemory: {},
          hiveCompatibility: 1.0,
          behaviors: config.behaviors ?? [],
          cognitiveSignature: config.cognitiveSignature,
          aggressiveness: config.aggressiveness ?? 0.5,
          evasion: config.evasion ?? 0.5,
        };
      });

      // Conservar enemigos ya existentes
      const currentEnemies = activeUnitsRef.current.filter(u => u.team === 'enemy');
      activeUnitsRef.current = [...players, ...currentEnemies];
    };

    setupInitialRobots();
    projectilesRef.current = [];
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
        if (isMultiplayer && roomId) {
          sendOverrideDash(roomId, player.overload || 0);
        } else {
          executeDash('player_1');
        }
      }
    };
    
    const executeDash = (playerId: string) => {
      const player = activeUnitsRef.current.find(u => u.id === playerId);
      if (player && !player.isDashing) {
        player.overload = 0;
        player.isDashing = true;
        player.dashTimer = DASH_DURATION; // Frames of dash
        player.learningPenaltyTimer = 180; // 3 seconds of no learning (at 60fps)
        onLogRef.current(`[HANDLER] Override activado por ${playerId}: Dash Evasivo.`, 'info');
      }
    };

    window.addEventListener('trigger-dash', handleTriggerDash);

    let socket: ReturnType<typeof getSocket> | null = null;
    if (isMultiplayer && roomId) {
      socket = connectToRoom(roomId);
      
      socket.on('playerDashed', (playerId: string) => {
        executeDash(playerId);
      });

      socket.on('stateUpdate', (snapshot: ArenaSnapshot) => {
        snapshotsBufferRef.current.push(snapshot);
        // Keep buffer size manageable
        if (snapshotsBufferRef.current.length > 20) {
          snapshotsBufferRef.current.shift();
        }
      });
    }

  const resolveCollision = (robot: RobotState, obs: Obstacle) => {
    if (obs.shape === 'triangle' && obs.vertices) {
        // Find closest point on polygon to circle center
        let closestX = 0, closestY = 0;
        let minDistanceSq = Infinity;
        const vertices = obs.vertices;

        for (let i = 0; i < vertices.length; i++) {
          const next = (i + 1) % vertices.length;
          const start = vertices[i];
          const end = vertices[next];
          
          const l2 = (end.x - start.x) ** 2 + (end.y - start.y) ** 2;
          let t = Math.max(0, Math.min(1, ((robot.x - start.x) * (end.x - start.x) + (robot.y - start.y) * (end.y - start.y)) / (l2 === 0 ? 1 : l2)));
          const projX = start.x + t * (end.x - start.x);
          const projY = start.y + t * (end.y - start.y);
          
          const distSq = (robot.x - projX) ** 2 + (robot.y - projY) ** 2;
          if (distSq < minDistanceSq) {
            minDistanceSq = distSq;
            closestX = projX;
            closestY = projY;
          }
        }

        // Ray casting point inside polygon check
        let isInside = false;
        for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
          const xi = vertices[i].x, yi = vertices[i].y;
          const xj = vertices[j].x, yj = vertices[j].y;
          const intersect = ((yi > robot.y) !== (yj > robot.y)) && (robot.x < (xj - xi) * (robot.y - yi) / (yj - yi) + xi);
          if (intersect) isInside = !isInside;
        }

        const distance = Math.sqrt(minDistanceSq);
        if (isInside || distance < robot.radius) {
          if (isInside) {
             // Push outwards using the normal pointing from the inside to the closest edge
             const overlap = robot.radius + distance;
             const dx = closestX - robot.x;
             const dy = closestY - robot.y;
             const len = Math.sqrt(dx * dx + dy * dy);
             const nx = len === 0 ? 1 : dx / len;
             const ny = len === 0 ? 0 : dy / len;
             robot.x += nx * overlap;
             robot.y += ny * overlap;
          } else {
             const overlap = robot.radius - distance;
             const dx = robot.x - closestX;
             const dy = robot.y - closestY;
             const nx = distance === 0 ? 1 : dx / distance;
             const ny = distance === 0 ? 0 : dy / distance;
             robot.x += nx * overlap;
             robot.y += ny * overlap;
          }
        }
      } else {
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
      }
    };

    const findTarget = (unit: RobotState, allUnits: RobotState[]): RobotState | null => {
      let bestTarget: RobotState | null = null;
      let minDistance = Infinity;

      for (const other of allUnits) {
        if (other.id === unit.id) continue;
        if (other.currentHealth <= 0) continue;
        if (unit.team && other.team && unit.team === other.team) continue; // Don't target allies

        const dx = other.x - unit.x;
        const dy = other.y - unit.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < minDistance) {
          minDistance = dist;
          bestTarget = other;
        }
      }
      return bestTarget;
    };

    // Check for config change and additions/removals (Live Edit Sync)
    const syncRobotConfigs = () => {
      const radius = Math.min(canvas.width, canvas.height) / 2 * 0.8;
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const currentConfigs = activeUnitsConfigRef.current;

      // 1. Remove orphaned robots (those no longer in config, except enemies)
      activeUnitsRef.current = activeUnitsRef.current.filter(u => {
        if (u.team === 'enemy') return true;
        return currentConfigs.some(config => config.id === u.id);
      });

      // 2. Update existing or Add new
      currentConfigs.forEach((config, index) => {
        const existing = activeUnitsRef.current.find(u => u.id === config.id);
        
        if (existing) {
          // Update hardware if version changed
          if (config.configVersion !== existing.configVersion) {
            onLogRef.current(`[SISTEMA] Mutación Genética detectada en ${existing.name}. Resincronizando Instancia...`, 'info');
            
            const oldMaxHp = getEffectiveHealthMax(existing);
            
            // Override ALL root properties dynamically!
            Object.assign(existing, config);
            
            const newMaxHp = getEffectiveHealthMax(existing);
            
            // Adjust ratio
            if (oldMaxHp > 0) {
                const ratio = existing.currentHealth / oldMaxHp;
                existing.currentHealth = Math.min(newMaxHp, newMaxHp * ratio);
            }
            
            // Regenerate combinations to inherit newly learned traits
            existing.combos = ComboSynthesizer.loadRegistry(config.classId, config);
          }
        } else {
          // Add NEW robot arriving late
          onLogRef.current(`[SISTEMA] Nueva unidad ${config.name} desplegada en combate.`, 'info');
          if (!brainsRef.current.has(config.classId)) {
            brainsRef.current.set(config.classId, new AIBrain(config.classId));
          }
          const angle = (index / (currentConfigs?.length || 1)) * Math.PI * 2;
          const newRobot: RobotState = {
            ...config,
            team: 'player',
            logicChains: config.logicChains || [],
            x: cx + Math.cos(angle) * radius,
            y: cy + Math.sin(angle) * radius,
            angle: angle + Math.PI,
            currentHealth: config.health,
            currentCooldown: 0,
            state: 'ACTIVE',
            respawnTimer: 0,
            frustration: 0,
            configVersion: config.configVersion || 0,
            flankDirection: GlobalRNG.random() > 0.5 ? 1 : -1,
            overload: 0,
            isDashing: false,
            dashTimer: 0,
            learningPenaltyTimer: 0,
            combos: ComboSynthesizer.loadRegistry(config.classId, config),
            organs: [],
            energy: 100,
            maxEnergy: 100,
            resonanceLevel: 0,
            recentActions: [],
            currentActionWindow: 0,
            lastKillsInWindow: 0,
            lastDamageDealtInWindow: 0,
            lastDamageTakenInWindow: 0,
            lastKnockbackDealtInWindow: 0,
            behaviors: []
          };
          newRobot.currentHealth = getEffectiveHealthMax(newRobot);
          activeUnitsRef.current.push(newRobot);
        }
      });
    };

    // Biological Sanitizer: Prevents numerical corruption (NaN/Infinity) from infecting the simulation
  const sanitizeUnit = (unit: RobotState, canvasWidth: number, canvasHeight: number) => {
    if (!Number.isFinite(unit.x)) unit.x = canvasWidth / 2;
    if (!Number.isFinite(unit.y)) unit.y = canvasHeight / 2;
    if (!Number.isFinite(unit.angle)) unit.angle = 0;
    if (isNaN(unit.currentHealth) || !Number.isFinite(unit.currentHealth)) {
      unit.currentHealth = unit.health || 100;
    }
    if (!Number.isFinite(unit.resonanceScore)) unit.resonanceScore = 0;
    if (!Number.isFinite(unit.frustration)) unit.frustration = 0;
    if (!Number.isFinite(unit.overload)) unit.overload = 0;
  };

  const updateUnit = (robot: RobotState, allUnits: RobotState[], obstacles: Obstacle[], shouldEvalAI: boolean, dt: number, isAutonomous: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    // Safety check first
    sanitizeUnit(robot, canvas.width, canvas.height);

    // --- LEVELED SIMULATION (LOD) ---
    const totalUnits = allUnits.length;
    // If there are many units, reduce AI evaluation frequency for units further from camera or less relevant
    // (Simplified here: just skip frame-by-frame updates for non-essential systems if congested)
    const isOvercrowded = totalUnits > 150;
    const skipThisFrame = isOvercrowded && (robot.id.charCodeAt(0) % 2 === 0) && (Date.now() % 2 === 0);
    
    if (skipThisFrame) {
      // Minimal position update for skipped frames
      robot.x += (Math.cos(robot.angle) * getEffectiveSpeed(robot) * 0.5);
      robot.y += (Math.sin(robot.angle) * getEffectiveSpeed(robot) * 0.5);
      return;
    }

    // 1. Manejo de respawn/estados
      const prevState = robot.state;
      updateRespawn(robot, dt, canvas.width, canvas.height);
      
      // Si acaba de revivir, ya se reposicionó en updateRespawn
      if (prevState === 'RESPAWNING' && robot.state === 'ACTIVE') {
        onLogRef.current(`[SISTEMA] ${robot.name} reensamblado y listo.`, 'info');
      }

      if (robot.state !== 'ACTIVE') return;

      // --- Bio-Resonance Armor Logic ---
      if ((robot as any).isResonating) {
        const alliesNear = allUnits.filter(u => u.id !== robot.id && u.team === robot.team && Math.hypot(u.x - robot.x, u.y - robot.y) < 150).length;
        const resonanceBonus = Math.min(5, alliesNear) * 5;
        robot.defense += resonanceBonus; 
        
        // Visual cue: resonance particles
        if (GlobalRNG.random() < 0.1) {
          particlesRef.current.push({
            x: robot.x + (Math.random() - 0.5) * 50, y: robot.y + (Math.random() - 0.5) * 50,
            vx: 0, vy: -1, life: 0.5, decay: 0.05, color: '#3b82f6', size: 2
          });
        }
      }

      // --- Summon Lifecycle Management ---
      if (robot.isSummon) {
         robot.lifespan = (robot.lifespan || 600) - 1;
         if (robot.lifespan <= 0) {
           robot.currentHealth = 0; // Trigger death/removal
           addFloatingText(robot.x, robot.y, 'DESVINCULADO', '#94a3b8');
         }
      }

      // Throttle logs for combat
      const canLogCombat = GlobalRNG.random() < 0.1;

      // 2. Comprobación de muerte
      if (robot.currentHealth <= 0) {
        if (robot.team === 'player') {
          notifyRelationalTrauma(robot, allUnits);
          addFloatingText(robot.x, robot.y, '¡VÍNCULO ROTO!', '#ef4444');
        }
        
        AudioEcology.playDeath(robot.trauma || 0, (robot.hiveCompatibility || 0) > 0.5);
        
        handleRobotDeath(robot, waveManagerRef.current, onRewardRef.current);
        
        if (robot.team === 'enemy') {
          waveManagerRef.current.onEnemyDefeated();
          // Los enemigos no reviven, se eliminan directamente de la escena
          activeUnitsRef.current = activeUnitsRef.current.filter(u => u.id !== robot.id);
        }
        return;
      }

      if (robot.currentCooldown > 0) robot.currentCooldown--;

      // Tactical Scribe Window Management
      robot.currentActionWindow = (robot.currentActionWindow || 0) + 1;
      if (robot.currentActionWindow >= 300) { // Every 5 seconds evaluate sequence
        const discovery = TacticalScribe.evaluateRecentSequence(
          robot, 
          robot.lastKillsInWindow || 0,
          robot.lastDamageDealtInWindow || 0,
          robot.lastDamageTakenInWindow || 0,
          robot.lastKnockbackDealtInWindow || 0,
          wave
        );
        if (discovery) {
          addFloatingText(robot.x, robot.y - 60, `¡DOCTRINA EMERGENTE: ${discovery.name}!`, '#fbbf24');
          onLogRef.current(`[DESCUBRIMIENTO] ${robot.name} ha sintetizado una nueva técnica: ${discovery.name}.`, 'learning');
          
          // Visual flare
          for (let i = 0; i < 20; i++) {
            particlesRef.current.push({
              x: robot.x, y: robot.y,
              vx: (Math.random() - 0.5) * 10,
              vy: (Math.random() - 0.5) * 10,
              life: 1, decay: 0.02, color: '#fbbf24', size: 4
            });
          }
        }
        robot.currentActionWindow = 0;
        robot.lastKillsInWindow = 0;
        robot.lastDamageDealtInWindow = 0;
        robot.lastDamageTakenInWindow = 0;
        robot.lastKnockbackDealtInWindow = 0;
      }

      // Initial target find if null
      if (!robot.currentTargetId) {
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

      const healthPercent = robot.currentHealth / getEffectiveHealthMax(robot);
      let targetAngle = robot.angle;
      let moving = false;
      let speedMult = 1;

      // Frustration logic for deadlock resolution
      robot.frustration = robot.frustration || 0;
      robot.flankDirection = robot.flankDirection || 1;

      if (!hasLOS) {
        robot.frustration++;
      } else {
        if (robot.frustration > 0) robot.frustration -= 2;
        if (robot.frustration < 0) robot.frustration = 0;
      }

      // 1. Efecto Visible: Trauma -> Altera radicalmente la distancia óptima (fomenta huida)
      const optimalDistance = 100 + (robot.evasion * 200) - (robot.aggressiveness * 100) + ((robot.trauma || 0) * 250);

      if (distance > optimalDistance + 50 || !hasLOS) {
        targetAngle = angleToEnemy + (!hasLOS ? Math.sin(Date.now() / 300) * 0.3 * robot.flankDirection : 0);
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

      // 1. Efecto Visible Continúado: Trauma -> Glitches Visuales y Error Motriz
      if ((robot.trauma || 0) > 0.3 && GlobalRNG.random() < (robot.trauma! * 0.05)) {
           if (GlobalRNG.random() < 0.1) addFloatingText(robot.x, robot.y - 30, 'TRAUMA_GLITCH', '#ef4444');
           robot.angle += (GlobalRNG.random() - 0.5) * 2;
           speedMult *= (GlobalRNG.random() * 0.5 + 0.5); // Tropezones, lentitud aleatoria
      }

      // --- COGNITIVE SIGNATURE BEHAVIOR OVERRIDES ---
      const signature = robot.cognitiveSignature;
      const intensity = robot.signatureIntensity || 0.5;

      if (signature === 'ORBITAL') {
          // Circle around target dynamically
          const orbitalPhase = Date.now() / (1000 - robot.speed * 50);
          targetAngle = angleToEnemy + (Math.PI / 2 + Math.sin(orbitalPhase) * 0.8) * robot.flankDirection;
          moving = true;
          speedMult *= 1.2;
      } else if (signature === 'BERSERK') {
          // Direct aggression, ignores optimal distance
          targetAngle = angleToEnemy;
          moving = true;
          speedMult *= 1.4;
          if (distance < 120) speedMult *= 1.8; // Desperate push
      } else if (signature === 'GLITCHED') {
          // Erratic, unstable vectors
          if (GlobalRNG.random() < 0.05) {
              addFloatingText(robot.x, robot.y - 30, 'ERR_NUM_OVERFLOW', '#ef4444');
              robot.angle += (GlobalRNG.random() - 0.5) * 3;
          }
          targetAngle = robot.angle + (GlobalRNG.random() - 0.5) * 0.5;
          moving = true;
          speedMult *= 0.7;
      } else if (signature === 'COLLECTIVE') {
          // Moves strictly with the enjambre logic (handled below)
          speedMult *= 0.9;
      }

      // --- MODULAR BEHAVIOR EXECUTION ---
      if (robot.behaviors) {
        robot.behaviors.forEach(behavior => {
          if (behavior.cooldown && behavior.cooldown > 0) {
            behavior.cooldown--;
            return;
          }

          if (behavior.type === 'MELEE' && distance < 200 && hasLOS) {
             // Charge logic: Intense burst of speed
             if (GlobalRNG.random() < 0.05 * behavior.intensity) {
               robot.isDashing = true;
               robot.dashTimer = 30; // 0.5s dash
               addFloatingText(robot.x, robot.y, 'EMBESTIDA', '#ef4444');
               behavior.cooldown = 120;
             }
          } else if (behavior.type === 'SUPPORT') {
             // Heal nearest ally if wounded
             const allies = allUnits.filter(u => u.team === robot.team && u.id !== robot.id && u.currentHealth < getEffectiveHealthMax(u) * 0.9);
             if (allies.length > 0) {
                const nearestAlly = allies.sort((a,b) => Math.hypot(a.x-robot.x, a.y-robot.y) - Math.hypot(b.x-robot.x, b.y-robot.y))[0];
                const allyDist = Math.hypot(nearestAlly.x - robot.x, nearestAlly.y - robot.y);
                if (allyDist < 250) {
                    nearestAlly.currentHealth = Math.min(getEffectiveHealthMax(nearestAlly), nearestAlly.currentHealth + (10 * behavior.intensity));
                    if (GlobalRNG.random() < 0.1) addFloatingText(nearestAlly.x, nearestAlly.y, '+BIO_REP', '#10b981');
                    behavior.cooldown = 40;
                    
                    // Draw support line
                    particlesRef.current.push({
                        x: robot.x, y: robot.y,
                        vx: (nearestAlly.x - robot.x) / 10,
                        vy: (nearestAlly.y - robot.y) / 10,
                        life: 0.2, decay: 0.1, color: '#10b981', size: 2
                    });
                }
             }
          } else if (behavior.type === 'SUMMONER' && allUnits.length < 60) {
             // Spawn a micro-drone (Summon)
             if (GlobalRNG.random() < 0.008 * behavior.intensity) {
                const drone: RobotState = {
                    ...robot,
                    id: `sum_${robot.id}_${Date.now()}_${Math.floor(GlobalRNG.random()*1000)}`,
                    name: 'Micro-Zangano',
                    health: robot.health * 0.15,
                    currentHealth: robot.health * 0.15,
                    radius: 4,
                    speed: robot.speed * 1.6,
                    damage: robot.damage * 0.4,
                    team: robot.team,
                    isSummon: true,
                    lifespan: 500,
                    behaviors: [{ type: 'MELEE', intensity: 1.0 }],
                    organs: [], energy: 50, maxEnergy: 50, resonanceLevel: 1, recentActions: [], currentActionWindow: 0,
                    lastKillsInWindow: 0, lastDamageDealtInWindow: 0, lastDamageTakenInWindow: 0, lastKnockbackDealtInWindow: 0,
                    morale: 1.0, trauma: 0, resonantCohesion: 1.0, socialMemory: {}, hiveCompatibility: 1.0
                };
                birthQueueRef.current.push(drone);
                addFloatingText(robot.x, robot.y, 'GENESIS', '#60a5fa');
                behavior.cooldown = 400; // ~6 seconds
             }
          } else if (behavior.type === 'PARASITE' && distance < 100 && target) {
             // Infect enemy
             target.currentHealth -= 2 * behavior.intensity;
             target.currentEntropy = Math.min(1.0, (target.currentEntropy || 0) + 0.02);
             if (GlobalRNG.random() < 0.05) {
                addFloatingText(target.x, target.y, 'INFECTO', '#a855f7');
             }
             behavior.cooldown = 20;
          } else if (behavior.type === 'SURVIVALIST' && healthPercent < 0.4) {
             // Tactical retreat
             targetAngle = angleToEnemy + Math.PI + (GlobalRNG.random() - 0.5) * 0.5;
             moving = true;
             speedMult *= 1.3;
             if (GlobalRNG.random() < 0.05) addFloatingText(robot.x, robot.y, 'EVASIÓN', '#fbbf24');
          }
        });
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
          const enemiesCount = allUnits.filter(u => u.team !== robot.team && u.currentHealth > 0).length;
          ComboExecutor.process(robot, combo, onLogRef.current, projectilesRef.current, particlesRef.current, targetAngle, enemiesCount, brain);
        } else {
            robot.comboState.isFinished = true;
        }
      } else {
          const brain = brainsRef.current.get(robot.classId);
          
          robot.lastAIEvalTimer = robot.lastAIEvalTimer || Date.now() - Math.random() * 200;
          const timeSinceEval = Date.now() - robot.lastAIEvalTimer;
          const evalLatency = 100 + (robot.currentEntropy || 0) * 150 + (1 - (robot.currentMood || 0)) * 50; 
          
          if (brain && timeSinceEval > evalLatency) {
              robot.lastAIEvalTimer = Date.now() + Math.random() * 20; // Slight jitter on reset
              const threats = brain.analyzeThreats(robot, projectilesRef.current);
              
              // Dynamic Tactics Adjustment
              brain.updateTactics(robot, threats);
              
              const abilityContext = {
                  hpPercent: robot.currentHealth / getEffectiveHealthMax(robot),
                  ovrPercent: (robot.overload || 0) / 100,
                  enemyCount: allUnits.filter(u => u.id !== robot.id && u.team !== robot.team && u.currentHealth > 0).length,
                  avgEnemyDist: distance, // Simplified for now
                  isPinned: threats.length > 2,
                  targetBehindWall: !hasClearLOS
              };
              
              const aiContext = {
                  hpPercent: robot.currentHealth / getEffectiveHealthMax(robot),
                  incomingProjectiles: threats.length,
                  nearestEnemyDist: threats.length > 0 ? threats[0].distance : distance,
                  overheatPercent: 0,
                  ovrPercent: (robot.overload || 0) / 100,
                  recentDamageTaken: robot.damageFlashTimer || 0
              };

              // Re-use AdaptiveDecider instance that holds the integrated knowledge base
              // Note: For now using decideCombo to keep it simple, but wiring adaptiveDecider later
              // For now, let's keep the existing Combo selection, but update the evaluateAbility hook
              if (robot.combos && robot.combos.length > 0) {
                 const chosenCombo = brain.decideCombo(robot, threats, robot.combos, isAutonomous);
                 if (chosenCombo) {
                   addFloatingText(robot.x, robot.y - 40, `⚡ Ejecutando: ${chosenCombo.name}`, '#c084fc');
                   onLogRef.current(`[IA] ${robot.name} inicia Combo: ${chosenCombo.name}`, 'combat');
                   robot.comboState = { comboId: chosenCombo.id, comboName: chosenCombo.name, currentStepIndex: 0, stepTimer: 0, isFinished: false, isFailed: false };
                   logicActionTriggered = true;
                   const enemiesCount = allUnits.filter(u => u.team !== robot.team && u.currentHealth > 0).length;
                   ComboExecutor.process(robot, chosenCombo, onLogRef.current, projectilesRef.current, particlesRef.current, targetAngle, enemiesCount, brain);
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
            x: robot.x + (GlobalRNG.random() - 0.5) * 10,
            y: robot.y + (GlobalRNG.random() - 0.5) * 10,
            vx: -Math.cos(robot.angle) * (GlobalRNG.random() * 2 + 1),
            vy: -Math.sin(robot.angle) * (GlobalRNG.random() * 2 + 1),
            life: 1, decay: GlobalRNG.random() * 0.05 + 0.02, color: robot.color, size: GlobalRNG.random() * 4 + 2
          });
        }
      }

      if (!robot.isDashing && robot.currentCooldown <= 0 && distance < 500 && hasLOS) {
          // 1 y 2. Efecto Visible: Trauma causa dispersión, la Cohesión reduce la dispersión (bonus de precisión)
          const baseSpread = (1 - robot.aggressiveness) * 0.15;
          const traumaSpread = (robot.trauma || 0) * 0.8; // Fuerte dispersión por trauma
          const cohesionBonus = ((robot.resonantCohesion || 1.0) - 1.0) * 0.2; // Bonus de precisión basado en cohesión por encima de 1.0
          
          let totalSpread = baseSpread + traumaSpread - cohesionBonus;
          if (totalSpread < 0) totalSpread = 0; // Tiro de pura precisión si la cohesión es gigante
          
          const inaccuracy = totalSpread * (GlobalRNG.random() - 0.5);
          const shootAngle = angleToEnemy + inaccuracy;
          
          let projSpeed = 10;
          if (robot.weaponType === 'plasma') projSpeed = 6;
          else if (robot.weaponType === 'gauss') projSpeed = 16;

          projectilesRef.current.push({
            id: `proj_${Date.now()}_${GlobalRNG.random().toString(36).substr(2, 9)}`,
            x: robot.x + Math.cos(shootAngle) * robot.radius,
            y: robot.y + Math.sin(shootAngle) * robot.radius,
            vx: Math.cos(shootAngle) * projSpeed,
            vy: Math.sin(shootAngle) * projSpeed,
            damage: getEffectiveDamage(robot), ownerId: robot.id, active: true, life: 100, color: robot.color, radius: 4, weaponType: robot.weaponType
          });
          
          // Record core action
          const enemiesCount = allUnits.filter(u => u.team !== robot.team && u.currentHealth > 0).length;
          TacticalScribe.recordAction(robot, 'shoot', enemiesCount);

          robot.currentCooldown = robot.cooldown;
          
          // Audio Ecology Shoot
          AudioEcology.playShoot(robot.weaponType, robot.aggressiveness, robot.trauma || 0);
          
          if (canLogCombat) onLogRef.current(`${robot.name} dispara!`, 'combat');
      }

      let diff = targetAngle - robot.angle;
      // Normalize angle diff to -PI to PI
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      robot.angle += diff * 0.1;
      
      // Keep angle in common bounds
      if (!Number.isFinite(robot.angle)) {
        robot.angle = 0;
      }

      // Smart Movement & Resonance Swarming Phase
      if (moving) {
        let baseVx = Math.cos(robot.angle) * getEffectiveSpeed(robot) * speedMult;
        let baseVy = Math.sin(robot.angle) * getEffectiveSpeed(robot) * speedMult;

        // Neural Swarm Resonance (Flocking + Sincronización emergente)
        let sepX = 0;
        let sepY = 0;
        let resonanceCount = 0;
        const mood = robot.currentMood || 0;
        
        // Personal space varies drastically by mood:
        // Disciplined (+1 mood) = very tight formations (small space)
        // Panicked (-1 mood) = scattered, chaotic (large space)
        const personalSpace = robot.radius * 2 * (1 - (mood * 0.5)); 
        
        for (const other of allUnits) {
          if (other.id === robot.id || other.team !== robot.team || other.currentHealth <= 0) continue;
          
          const ox = other.x - robot.x;
          const oy = other.y - robot.y;
          const dist = Math.max(0.1, Math.hypot(ox, oy));

          // Biomechanical Bonding Logic
          if (dist < 150) {
            if (!robot.socialMemory) robot.socialMemory = {};
            if (!robot.socialMemory[other.id]) {
              robot.socialMemory[other.id] = { targetId: other.id, trust: 0, proximityTicks: 0, sharedCombatEvents: 0 };
            }
            const bond = robot.socialMemory[other.id];
            bond.proximityTicks++;
            if (bond.proximityTicks % 300 === 0) { // Every 5 seconds approx at 60fps
               const oldTrust = bond.trust;
               bond.trust = Math.min(1.0, bond.trust + 0.05);
               if (oldTrust < 0.5 && bond.trust >= 0.5) {
                 addFloatingText(robot.x, robot.y - 20, 'VÍNCULO ESTABLECIDO', '#2dd4bf');
               }
            }
          }
          
          if (dist < personalSpace * 2) {
            // Check resonance (Are we behaving similarly? similar mood, same target)
            const otherMood = other.currentMood || 0;
            const moodMatch = Math.abs(mood - otherMood) < 0.2;
            const targetMatch = robot.currentTargetId === other.currentTargetId;
            
            // 2. Efecto Visible Continúado: Cohesión y Hive Link unen orgánicamente a las unidades
            const hiveBonus = (robot.hiveCompatibility || 0) * 0.3; // Atracción por colmena
            const cohesionReach = (robot.resonantCohesion || 1.0);
            
            if ((moodMatch && targetMatch && dist < personalSpace) || dist < (personalSpace + 30) * cohesionReach) {
               resonanceCount++;
               // Fusión blanda permitida. Atracción hacia el centroide del enjambre.
               sepX += (ox / dist) * (0.2 + hiveBonus); 
               sepY += (oy / dist) * (0.2 + hiveBonus);
            } else if (dist < personalSpace) {
               // Soft Collision / Separation for strangers or different moods
               const force = (personalSpace - dist) / personalSpace;
               sepX -= (ox / dist) * force * 1.5;
               sepY -= (oy / dist) * force * 1.5;
            }
          }
        }
        
        robot.resonanceScore = resonanceCount;

        // Micro-desincronización orgánica (evita el "glitch" 100% perfecto)
        // Aplicamos muy pequeña variación dependiendo de la entropía de la unidad.
        const microDesync = (robot.currentEntropy || 0) * (GlobalRNG.random() - 0.5) * 1.5;
        
        let vx = baseVx + sepX + microDesync;
        let vy = baseVy + sepY + microDesync;

        const checkOverlap = (nx: number, ny: number) => {
          for (const obs of obstacles) {
            if (obs.shape === 'triangle' && obs.vertices) {
              let minDistanceSq = Infinity;
              const vertices = obs.vertices;
              for (let i = 0; i < vertices.length; i++) {
                const next = (i + 1) % vertices.length;
                const start = vertices[i];
                const end = vertices[next];
                const l2 = (end.x - start.x) ** 2 + (end.y - start.y) ** 2;
                let t = Math.max(0, Math.min(1, ((nx - start.x) * (end.x - start.x) + (ny - start.y) * (end.y - start.y)) / (l2 === 0 ? 1 : l2)));
                const projX = start.x + t * (end.x - start.x);
                const projY = start.y + t * (end.y - start.y);
                const distSq = (nx - projX) ** 2 + (ny - projY) ** 2;
                if (distSq < minDistanceSq) minDistanceSq = distSq;
              }
              let isInside = false;
              for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
                const xi = vertices[i].x, yi = vertices[i].y;
                const xj = vertices[j].x, yj = vertices[j].y;
                const intersect = ((yi > ny) !== (yj > ny)) && (nx < (xj - xi) * (ny - yi) / (yj - yi) + xi);
                if (intersect) isInside = !isInside;
              }
              if (isInside || minDistanceSq < robot.radius * robot.radius) return true;
            } else {
              const closestX = Math.max(obs.x, Math.min(nx, obs.x + obs.width));
              const closestY = Math.max(obs.y, Math.min(ny, obs.y + obs.height));
              const distSq = (nx - closestX)**2 + (ny - closestY)**2;
              if (distSq < robot.radius * robot.radius) return true;
            }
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
        
        if (isFinite(vx) && isFinite(vy)) {
          robot.x += vx;
          robot.y += vy;
        }
      }

      if (!isFinite(robot.x)) robot.x = canvas.width / 2;
      if (!isFinite(robot.y)) robot.y = canvas.height / 2;

      robot.x = Math.max(robot.radius, Math.min(canvas.width - robot.radius, robot.x));
      robot.y = Math.max(robot.radius, Math.min(canvas.height - robot.radius, robot.y));
    };

    let screenShake = 0;
    let globalRedFlash = 0;

    // Helper interpolator
    const lerp = (start: number, end: number, t: number) => start + (end - start) * t;
    let timeAccumulator = 0;

    const gameLoop = () => {
      if (isGameOverRef.current) return;

      const activeUnits = activeUnitsRef.current;
      const currentObstacles = obstaclesRef.current;
      const currentBiome = biomeRef.current;
      const currentAutonomous = isAutonomousModeRef.current;

      const buffer = snapshotsBufferRef.current;
      // ... we will skip some buffer lines for clarity, actually let's use the exact TargetContent

      if (isMultiplayer && buffer.length > 1) {
        // Interpolation
        const renderTime = Date.now() - 100; // 100ms INTERPOLATION DELAY
        
        let iterations = 0;
        while (buffer.length > 2 && buffer[1].timestamp <= renderTime && iterations < 100) {
          buffer.shift();
          iterations++;
        }

        const s0 = buffer[0];
        const s1 = buffer[1];
        
        if (s0.timestamp <= renderTime && s1.timestamp >= renderTime && s1.timestamp !== s0.timestamp) {
          const t = (renderTime - s0.timestamp) / (s1.timestamp - s0.timestamp);
          
          activeUnits.forEach(robot => {
            const r0 = s0.robots.find(r => r.id === robot.id);
            const r1 = s1.robots.find(r => r.id === robot.id);
            if (r0 && r1) {
              robot.x = lerp(r0.x, r1.x, t);
              robot.y = lerp(r0.y, r1.y, t);
              robot.angle = lerp(r0.angle, r1.angle, t); // Might need angle lerp fix for wrap around, but standard lerp is ok for test
              robot.currentHealth = r1.currentHealth;
              robot.overload = r1.overload;
              robot.isDashing = r1.isDashing;
            }
          });
          
          projectilesRef.current = s1.projectiles.map(p => ({...p}));
          obstaclesRef.current = s1.obstacles.map(o => ({...o}));
          particlesRef.current = s1.particles.map(p => ({...p}));
          floatingTextsRef.current = s1.floatingTexts.map(f => ({...f}));
          debrisRef.current = s1.debris.map(d => ({...d}));
          globalRedFlash = s1.globalRedFlash;
        }
      } else {
        // Local simulation fallback
        timeAccumulator += isSlowMotion ? 0.20 : 1.0;
        // Cap accumulator to prevent massive catch-up freezes
        if (timeAccumulator > 10) timeAccumulator = 10;

        let localIterations = 0;
        while (timeAccumulator >= 1.0 && localIterations < 10) {
          timeAccumulator -= 1.0;
          localIterations++;
        // Shrink map over time (e.g., 60 seconds to shrink)
      const elapsed = (Date.now() - startTimeRef.current) / 1000;
      const shrinkRate = 0.5; // pixels per second
      const minRadius = 100;
      const newRadius = Math.max(minRadius, (Math.min(canvas.width, canvas.height) / 2) - (elapsed * shrinkRate));
      mapRadiusRef.current = newRadius;

      // Apply damage if outside boundary
      activeUnits.forEach(robot => {
        if (robot.currentHealth <= 0) return;
        const dx = robot.x - canvas.width / 2;
        const dy = robot.y - canvas.height / 2;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > newRadius - robot.radius) {
          robot.currentHealth -= 0.5 / 60; // 0.5 HP per frame
          robot.damageFlashTimer = 5;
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
      });

      // Trap Damage
      trapsRef.current.forEach(trap => {
        activeUnits.forEach(robot => {
          if (robot.currentHealth <= 0) return;
          const dx = robot.x - trap.x;
          const dy = robot.y - trap.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < robot.radius + trap.radius) {
            robot.currentHealth -= 2 / 60; // 2 HP per second
            robot.damageFlashTimer = 5;
            
            // Evasion learning from traps
            if ((robot.learningPenaltyTimer || 0) <= 0 && GlobalRNG.random() < 0.05) {
              const oldEva = robot.evasion;
              const oldAgg = robot.aggressiveness;
              robot.evasion = Math.min(1, robot.evasion + 0.02);
              robot.aggressiveness = Math.max(0, robot.aggressiveness - 0.01);
              if (robot.evasion !== oldEva || robot.aggressiveness !== oldAgg) {
                onLog(`[IA] ${robot.name}: Daño por trampa. Evasión +${(robot.evasion - oldEva).toFixed(2)}, Agresividad ${(robot.aggressiveness - oldAgg).toFixed(2)}`, 'learning');
              }
            }
          }
        });
      });

      // Update AI
      const now = Date.now();
      const shouldEvalAI = now - aiEvalTimerRef.current > 100;
      if (shouldEvalAI) {
        aiEvalTimerRef.current = now;
        // Global AI Brain evolution and tactics adjustment
        brainsRef.current.forEach(brain => {
          brain.analyzePlayerTactics(activeUnits);
        });
        
        // Contagio Doctrinal: Durante el sueño de máquina, las unidades cercanas comparten WL/Ajustes
        if (!waveManagerRef.current.isWaveActive) {
           const players = activeUnits.filter(u => u.team === 'player' && u.currentHealth > 0);
           for (let i=0; i<players.length; i++) {
              for (let j=i+1; j<players.length; j++) {
                 const u1 = players[i];
                 const u2 = players[j];
                 const dist = Math.hypot(u1.x - u2.x, u1.y - u2.y);
                 if (dist < 150) { // Radio de contagio
                    const brain1 = brainsRef.current.get(u1.classId);
                    const brain2 = brainsRef.current.get(u2.classId);
                    if (brain1 && brain2) {
                       // Acercan sus valores de agresividad y evasión lentamente
                       const diffAgg = brain1.weights.aggressiveness - brain2.weights.aggressiveness;
                       const diffEva = brain1.weights.evasion - brain2.weights.evasion;
                       brain1.weights.aggressiveness -= diffAgg * 0.05;
                       brain2.weights.aggressiveness += diffAgg * 0.05;
                       brain1.weights.evasion -= diffEva * 0.05;
                       brain2.weights.evasion += diffEva * 0.05;
                       
                       // Comparten "mood" (resonancia emocional)
                       const mood1 = u1.currentMood || 0;
                       const mood2 = u2.currentMood || 0;
                       u1.currentMood = mood1 - (mood1 - mood2) * 0.1;
                       u2.currentMood = mood2 + (mood1 - mood2) * 0.1;
                    }
                 }
              }
           }
        }
      }

      // Live edit sync
      syncRobotConfigs();

      activeUnits.forEach(robot => {
        updateUnit(robot, activeUnits, currentObstacles, shouldEvalAI, 1/60, currentAutonomous);

        // --- Synthetic Biology Handlers (Ref-buffered) ---
        if ((robot as any).shouldSpawnProgeny) {
          const droneCount = 3;
          for(let j=0; j<droneCount; j++){
            const drone = NaturalScience.createProgeny(robot);
            birthQueueRef.current.push(drone);
          }
          (robot as any).shouldSpawnProgeny = false;
        }

        if ((robot as any).requestFusion) {
          const neighbors = activeUnits.filter(u => u.id !== robot.id && Math.hypot(u.x - robot.x, u.y - robot.y) < 120);
          if (neighbors.length > 0) {
            const partner = neighbors[0];
            const fused = NaturalScience.performFusion(robot, partner);
            birthQueueRef.current.push(fused);
            removalQueueRef.current.push(robot.id, partner.id);
          }
          (robot as any).requestFusion = false;
        }

        if ((robot as any).isResonating) {
           (robot as any).resonanceTimer = ((robot as any).resonanceTimer || 0) - 1;
           if ((robot as any).resonanceTimer <= 0) (robot as any).isResonating = false;
        }
      });

      // Process Births/Removals in Ref
      if (birthQueueRef.current.length > 0 || removalQueueRef.current.length > 0) {
        const births = [...birthQueueRef.current];
        const removals = [...removalQueueRef.current];
        birthQueueRef.current = [];
        removalQueueRef.current = [];
        
        activeUnitsRef.current = activeUnitsRef.current
          .filter(u => !removals.includes(u.id))
          .concat(births);
      }

      // Apply Radial Forces (Shockwaves / Overloads)
      activeUnits.forEach(robot => {
        if ((robot as any).applyRadialForce) {
          const range = (robot as any).radialForceRange || 150;
          const strength = (robot as any).radialForceStrength || 5;
          
          activeUnits.forEach(other => {
            if (other.id === robot.id || other.currentHealth <= 0) return;
            const dx = other.x - robot.x;
            const dy = other.y - robot.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < range && dist > 0) {
              const force = (1 - dist / range) * strength;
              other.x += (dx / dist) * force;
              other.y += (dy / dist) * force;
              
              robot.lastKnockbackDealtInWindow = (robot.lastKnockbackDealtInWindow || 0) + force;
              
              for (let i = 0; i < 3; i++) {
                particlesRef.current.push({
                   x: other.x, y: other.y,
                   vx: (dx / dist) * force * 0.5 + (Math.random() - 0.5) * 2,
                   vy: (dy / dist) * force * 0.5 + (Math.random() - 0.5) * 2,
                   life: 0.8, decay: 0.05, color: robot.color, size: 3
                });
              }
            }
          });
          (robot as any).applyRadialForce = false;
        }
      });

      // Resolve Obstacle Collisions for Robots
      currentObstacles.forEach(obs => {
        activeUnits.forEach(robot => resolveCollision(robot, obs));
      });

      // Update Projectiles & Collisions
      const expiredProjectiles: string[] = [];

      projectilesRef.current.forEach(p => {
        if (!p.active) return;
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
          const hitObstacle = currentObstacles.find(obs => {
            if (obs.shape === 'triangle' && obs.vertices) {
              // Point in polygon check using ray casting or just roughly checking bounding box + line intersects
              // Ray casting algorithm for point in polygon:
              let isInside = false;
              const vertices = obs.vertices;
              for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
                const xi = vertices[i].x, yi = vertices[i].y;
                const xj = vertices[j].x, yj = vertices[j].y;
                const intersect = ((yi > p.y) !== (yj > p.y)) && (p.x < (xj - xi) * (p.y - yi) / (yj - yi) + xi);
                if (intersect) isInside = !isInside;
              }
              return isInside;
            } else {
              return p.x > obs.x && p.x < obs.x + obs.width &&
                     p.y > obs.y && p.y < obs.y + obs.height;
            }
          });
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
                    id: GlobalRNG.random().toString(),
                    x: hitObstacle.x + hitObstacle.width / 2,
                    y: hitObstacle.y + hitObstacle.height / 2,
                    vx: (GlobalRNG.random() - 0.5) * 10,
                    vy: (GlobalRNG.random() - 0.5) * 10,
                    size: GlobalRNG.random() * 10 + 5,
                    life: 300, // 5 seconds at 60fps
                    maxLife: 300,
                    angle: GlobalRNG.random() * Math.PI * 2,
                    vAngle: (GlobalRNG.random() - 0.5) * 0.2,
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
                // Rock Shield: Reflect projectile
                p.vx *= -1;
                p.vy *= -1;
                p.ownerId = target.id; // Now it belongs to the defender
                
                // Spawn deflect particles
                for (let i = 0; i < 4; i++) {
                  particlesRef.current.push({
                    x: p.x,
                    y: p.y,
                    vx: (GlobalRNG.random() - 0.5) * 5,
                    vy: (GlobalRNG.random() - 0.5) * 5,
                    life: 1,
                    decay: GlobalRNG.random() * 0.05 + 0.05,
                    color: '#a8a29e', // Stone color
                    size: GlobalRNG.random() * 3 + 2
                  });
                }
                onLog(`[IA] ${target.name} repele el ataque con Piel de Roca!`, 'combat');
                break; // Stop checking other targets, but keep projectile active
              }

              hitRobot = true;
              p.active = false;

              // 3. Efecto Visible: Hive Link -> Compartir Daño (Absorción orgánica)
              let finalDamage = p.damage;
              if ((target.hiveCompatibility || 0) > 0.5) {
                // Buscar aliados cercanos en la misma colmena vibracional
                const linkedAllies = activeUnits.filter(u => u.team === target.team && u.id !== target.id && (u.hiveCompatibility || 0) > 0.5 && Math.hypot(u.x - target.x, u.y - target.y) < 250 && u.currentHealth > 0);
                
                if (linkedAllies.length > 0) {
                   const bestAlly = linkedAllies.sort((a,b) => Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y))[0];
                   
                   // Repartir 50% del daño a la colmena
                   const splitDamage = finalDamage * 0.5;
                   finalDamage -= splitDamage;
                   
                   bestAlly.currentHealth -= splitDamage;
                   bestAlly.damageFlashTimer = 10;
                   bestAlly.lastDamageTakenInWindow = (bestAlly.lastDamageTakenInWindow || 0) + splitDamage;
                   
                   // Chispa visual del vínculo de transferencia
                   particlesRef.current.push({
                     x: (target.x + bestAlly.x) / 2,
                     y: (target.y + bestAlly.y) / 2,
                     vx: (Math.random() - 0.5),
                     vy: (Math.random() - 0.5),
                     life: 0.8,
                     decay: 0.04,
                     color: '#fbbf24', // Energía de colmena
                     size: 5
                   });
                   if (GlobalRNG.random() < 0.2) addFloatingText(target.x, target.y - 15, 'HIVE-LINK', '#fbbf24');
                }
              }

              target.currentHealth -= finalDamage;
              target.damageFlashTimer = 20;

              // Audio Impact
              AudioEcology.playImpact((target.hiveCompatibility || 0) > 0.5, target.trauma || 0);

              // Track impact
              owner.lastDamageDealtInWindow = (owner.lastDamageDealtInWindow || 0) + p.damage;
              target.lastDamageTakenInWindow = (target.lastDamageTakenInWindow || 0) + p.damage;

              // Tactical Scribe: Catastrophe detection on death
              if (target.currentHealth <= 0) {
                const catastrophe = TacticalScribe.evaluateRecentSequence(
                  target, 
                  0, 
                  target.lastDamageDealtInWindow || 0,
                  target.lastDamageTakenInWindow || 0,
                  target.lastKnockbackDealtInWindow || 0,
                  wave
                );
                if (catastrophe) {
                  onLog(`[DESASTRE] ${target.name} ha perecido tras un fallo crítico: ${catastrophe.name}.`, 'learning');
                }
              }
              
              // Notify AI Brain of hit
              const targetBrain = brainsRef.current.get(target.classId);
              if (targetBrain) {
                targetBrain.evaluateHit(target.id, p.damage);
              }

              const ownerBrain = brainsRef.current.get(owner.classId);
              if (ownerBrain) {
                const isKill = target.currentHealth <= 0;
                ownerBrain.evaluateSuccess(owner.id, isKill ? 'kill' : 'damage');
                if (isKill) {
                  owner.lastKillsInWindow = (owner.lastKillsInWindow || 0) + 1;
                }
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
                  vx: (GlobalRNG.random() - 0.5) * 8,
                  vy: (GlobalRNG.random() - 0.5) * 8,
                  life: 1,
                  decay: GlobalRNG.random() * 0.05 + 0.05,
                  color: '#ef4444', // Red sparks
                  size: GlobalRNG.random() * 3 + 2
                });
              }

              // Combo learning checks
              if (target.currentHealth <= 0) {
                // target dead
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

      // Update Particles
      if (particlesRef.current.length > 500) particlesRef.current.splice(0, particlesRef.current.length - 500);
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
      if (floatingTextsRef.current.length > 30) floatingTextsRef.current.splice(0, floatingTextsRef.current.length - 30);
      for (let i = floatingTextsRef.current.length - 1; i >= 0; i--) {
        const ft = floatingTextsRef.current[i];
        ft.y -= 0.5; // Float upwards
        ft.life -= 1 / ft.maxLife;
        if (ft.life <= 0) {
          floatingTextsRef.current.splice(i, 1);
        }
      }

      // Update Debris
      if (debrisRef.current.length > 40) debrisRef.current.splice(0, debrisRef.current.length - 40);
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

      // Projectile cleanup and limits
      if (projectilesRef.current.length > 100) projectilesRef.current.splice(0, projectilesRef.current.length - 100);
      projectilesRef.current = projectilesRef.current.filter(p => p.active);
    }
    } // End of else

    // Draw Background
    ctx.fillStyle = currentBiome.backgroundColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw Biome Patterns
      ctx.save();
      if (currentBiome.gridPattern === 'nebula') {
        const time = Date.now() / 5000;
        ctx.globalAlpha = 0.1;
        for (let i = 0; i < 5; i++) {
          const x = (Math.sin(time + i) * 0.5 + 0.5) * canvas.width;
          const y = (Math.cos(time * 0.7 + i) * 0.5 + 0.5) * canvas.height;
          const grad = ctx.createRadialGradient(x, y, 0, x, y, 300);
          grad.addColorStop(0, '#4f46e5');
          grad.addColorStop(1, 'transparent');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
      } else if (currentBiome.gridPattern === 'asteroid') {
        ctx.globalAlpha = 0.05;
        ctx.fillStyle = '#f59e0b';
        // Draw static asteroids from ref
        backgroundObjectsRef.current.asteroids.forEach(ast => {
          ctx.beginPath();
          ctx.arc(ast.x, ast.y, ast.r, 0, Math.PI * 2);
          ctx.fill();
        });
        
        // Floating debris particles
        ctx.globalAlpha = 0.2;
        const timeOffset = Date.now() / 1000;
        backgroundObjectsRef.current.particles.forEach((p, i) => {
          const x = (p.x + timeOffset * 20) % canvas.width;
          const y = (p.y + timeOffset * 10) % canvas.height;
          ctx.fillRect(x, y, 2, 2);
        });
      } else if (currentBiome.gridPattern === 'crystal') {
        const time = Date.now() / 3000;
        ctx.globalAlpha = 0.15;
        ctx.strokeStyle = '#0ea5e9';
        for (let i = 0; i < 8; i++) {
          const x = (Math.sin(time * 0.5 + i) * 0.4 + 0.5) * canvas.width;
          const y = (Math.cos(time * 0.3 + i) * 0.4 + 0.5) * canvas.height;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const angle = (Math.PI / 3) * k + time;
            const r = 100;
            ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
          }
          ctx.closePath();
          ctx.stroke();
        }
      } else if (currentBiome.gridPattern === 'void') {
        const time = Date.now() / 2000;
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.1)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 10; i++) {
          const r = (time * 100 + i * 100) % 1000;
          ctx.beginPath();
          ctx.arc(canvas.width / 2, canvas.height / 2, r, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (currentBiome.gridPattern === 'cyber') {
        const time = Date.now() / 50;
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.05)';
        ctx.lineWidth = 1;
        for (let i = 0; i < canvas.width; i += 40) {
          ctx.beginPath();
          ctx.moveTo(i, (time + i) % canvas.height);
          ctx.lineTo(i + 40, (time + i + 40) % canvas.height);
          ctx.stroke();
        }
      }
      ctx.restore();

      ctx.save(); // Save context before screen shake

      // Apply Screen Shake
      if (screenShake > 0) {
        const dx = (GlobalRNG.random() - 0.5) * screenShake;
        const dy = (GlobalRNG.random() - 0.5) * screenShake;
        ctx.translate(dx, dy);
        screenShake *= 0.9; // Decay shake
        if (screenShake < 0.5) screenShake = 0;
      }

      // Draw Shrinking Boundary
      ctx.beginPath();
      ctx.arc(canvas.width / 2, canvas.height / 2, mapRadiusRef.current, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.05)';
      ctx.fill();

      // Draw Grid (Subtle)
      ctx.strokeStyle = '#171717'; 
      ctx.lineWidth = 1;
      for (let i = 0; i < canvas.width; i += 50) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, canvas.height); ctx.stroke();
      }
      for (let i = 0; i < canvas.height; i += 50) {
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(canvas.width, i); ctx.stroke();
      }

      // Draw Traps
      trapsRef.current.forEach(trap => {
        ctx.beginPath();
        ctx.arc(trap.x, trap.y, trap.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(239, 68, 68, ${0.1 + Math.sin(Date.now() / 150) * 0.1})`;
        ctx.fill();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.3)';
        ctx.lineWidth = 2;
        ctx.stroke();
      });

      // Draw Obstacles
      currentObstacles.forEach(obs => {
        ctx.fillStyle = obs.type === 'titanium' ? '#374151' : '#4B5563';
        ctx.strokeStyle = obs.type === 'titanium' ? '#1F2937' : '#374151';
        ctx.lineWidth = 2;

        if (obs.shape === 'triangle' && obs.vertices) {
          ctx.beginPath();
          ctx.moveTo(obs.vertices[0].x, obs.vertices[0].y);
          for (let i = 1; i < obs.vertices.length; i++) {
            ctx.lineTo(obs.vertices[i].x, obs.vertices[i].y);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
          ctx.strokeRect(obs.x, obs.y, obs.width, obs.height);
        }
        
        if (obs.type === 'silicon' && obs.hp !== undefined && obs.maxHp !== undefined) {
          const hpPercent = Math.max(0, obs.hp / obs.maxHp);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
          ctx.fillRect(obs.x + 2, obs.y + obs.height / 2 - 2, obs.width - 4, 4);
          ctx.fillStyle = '#10B981';
          ctx.fillRect(obs.x + 2, obs.y + obs.height / 2 - 2, (obs.width - 4) * hpPercent, 4);
        }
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

      // Draw Projectiles
      projectilesRef.current.forEach(p => {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        
        if (p.weaponType === 'plasma') {
          ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
          ctx.shadowBlur = 12;
          ctx.shadowColor = p.color;
          ctx.fill();
        } else if (p.weaponType === 'gauss') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.atan2(p.vy, p.vx));
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-8, -1, 16, 2);
          ctx.restore();
          ctx.shadowBlur = 5;
          ctx.shadowColor = p.color;
        } else {
          // Blaster or default
          ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
          ctx.shadowBlur = 3;
          ctx.shadowColor = p.color;
          ctx.fill();
        }
        
        ctx.shadowBlur = 0;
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
        // Dibujamos incluso si la vida es <= 0 si están en reparación (para que no desaparezcan)
        if (robot.currentHealth <= 0 && robot.state !== 'RESPAWNING') return;

        // Sueño de máquina (Fantasmas/ecos tácticos de simulaciones)
        const isDowntime = !waveManagerRef.current.isWaveActive;
        if (isDowntime && robot.team === 'player' && Math.random() < 0.05) {
            ctx.save();
            ctx.translate(robot.x + (Math.random()-0.5)*30, robot.y + (Math.random()-0.5)*30);
            ctx.rotate(robot.angle + (Math.random()-0.5) * Math.PI/2);
            ctx.globalAlpha = 0.2;
            ctx.fillStyle = 'rgba(0, 255, 255, 0.05)';
            ctx.fillRect(-robot.radius, -robot.radius, robot.radius*2, robot.radius*2);
            ctx.strokeStyle = 'cyan';
            ctx.lineWidth = 1;
            ctx.strokeRect(-robot.radius, -robot.radius, robot.radius*2, robot.radius*2);
            
            // Phantom movement line
            ctx.beginPath();
            ctx.moveTo(0,0);
            ctx.lineTo((Math.random()-0.5)*50, (Math.random()-0.5)*50);
            ctx.strokeStyle = 'rgba(0, 255, 255, 0.3)';
            ctx.setLineDash([2, 5]);
            ctx.stroke();
            ctx.restore();
        }

        // Hide Reaction Ring (Debug Visual) unless selected
        const isSelected = selectedRobotId === robot.id;
        const brain = brainsRef.current.get(robot.classId);
        if (brain && isSelected) {
          const panic = brain.weights.panicLevel;
          const r = Math.floor(panic * 255);
          const g = Math.floor((1 - panic) * 255);
          
          ctx.beginPath();
          ctx.arc(robot.x, robot.y, brain.weights.bestDodgeDistance, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${r}, ${g}, 0, 0.15)`; // Subtle
          ctx.lineWidth = 1;
          if (panic > 0.7) ctx.setLineDash([2, 4]); // Dashed if panicking
          else ctx.setLineDash([]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Removed Line of Sight Debug for a cleaner look

        // Decrement flash timer
        if (robot.damageFlashTimer && robot.damageFlashTimer > 0) {
          robot.damageFlashTimer--;
        }

        const isFlashing = robot.damageFlashTimer && robot.damageFlashTimer > 0;
        const flashIntensity = isFlashing ? (robot.damageFlashTimer || 0) / 20 : 0;

        if (isSelected) {
          ctx.save();
          // 1. Biological/Neural Halo instead of rigid RTS brackets
          const glowIntensity = 0.5 + Math.sin(Date.now() / 150) * 0.3;
          ctx.beginPath();
          for(let i=0; i<8; i++) {
             const angle = (i/8) * Math.PI * 2 + (Date.now()/2000);
             const dist = robot.radius * 2.5 + Math.sin(Date.now() / 200 + i) * 3;
             const px = robot.x + Math.cos(angle) * dist;
             const py = robot.y + Math.sin(angle) * dist;
             if(i===0) ctx.moveTo(px, py);
             else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.strokeStyle = `rgba(250, 204, 21, ${glowIntensity})`; 
          ctx.lineWidth = 2;
          ctx.shadowBlur = 15;
          ctx.shadowColor = '#facc15';
          ctx.stroke();
          
          // Selection pointer (Biological eye marker above)
          const bounce = Math.sin(Date.now() / 150) * 6;
          ctx.beginPath();
          ctx.ellipse(robot.x, robot.y - robot.radius - 20 + bounce, 4, 8, 0, 0, Math.PI * 2);
          ctx.fillStyle = '#facc15';
          ctx.fill();
          ctx.restore();
        }

        // Draw Social Bonds (Líneas de Resonancia) - Global Coordinates
        if (robot.socialMemory) {
          (Object.values(robot.socialMemory) as SocialBond[]).forEach(bond => {
            if (bond.trust > 0.4) {
              const target = activeUnits.find(u => u.id === bond.targetId && u.currentHealth > 0);
              if (target) {
                ctx.save();
                ctx.beginPath();
                // Organic curved link instead of straight line
                ctx.moveTo(robot.x, robot.y);
                const midX = (robot.x + target.x) / 2 + Math.sin(Date.now()/300 + robot.id.charCodeAt(0)) * 20;
                const midY = (robot.y + target.y) / 2 + Math.cos(Date.now()/300 + target.id.charCodeAt(0)) * 20;
                ctx.quadraticCurveTo(midX, midY, target.x, target.y);
                const isHiveNode = (robot.hiveCompatibility || 0) > 0.5 || (target.hiveCompatibility || 0) > 0.5;
                ctx.strokeStyle = isHiveNode ? `rgba(251, 191, 36, ${bond.trust * 0.5})` : `rgba(45, 212, 191, ${bond.trust * 0.3})`;
                ctx.lineWidth = 1 + bond.trust * 3;
                
                // Animated pulse along the line
                ctx.setLineDash([4, 12]);
                ctx.lineDashOffset = -Date.now() / 30;
                ctx.stroke();
                ctx.restore();
              }
            }
          });
        }

        // Add glitch/shake effect to the robot model itself when damaged
        let rx = 0;
        let ry = 0;
        
        // Efecto de glitcheo constante si estamos "en resonancia" (fusión de enjambre)
        const isResonant = (robot.resonanceScore || 0) > 0;
        
        // Trauma visual distortion
        const traumaLevel = robot.trauma || 0;
        if (traumaLevel > 0.2) {
           rx += (GlobalRNG.random() - 0.5) * (traumaLevel * 10);
           ry += (GlobalRNG.random() - 0.5) * (traumaLevel * 10);
           if (GlobalRNG.random() < traumaLevel * 0.1) {
              // Occasional severe visual tear
              ctx.save();
              ctx.translate(robot.x, robot.y);
              ctx.rotate(robot.angle);
              ctx.fillStyle = GlobalRNG.random() > 0.5 ? '#ef4444' : '#000000';
              ctx.fillRect(-robot.radius, -robot.radius * 2, robot.radius * 2, 4);
              ctx.restore();
           }
        }

        // --- COGNITIVE SIGNATURE VISUAL OVERRIDES ---
        const sig = robot.cognitiveSignature;
        if (sig === 'BERSERK') {
          rx += (GlobalRNG.random() - 0.5) * 2;
          ry += (GlobalRNG.random() - 0.5) * 2;
        } else if (sig === 'GLITCHED') {
          if (GlobalRNG.random() < 0.4) {
            rx += (GlobalRNG.random() - 0.5) * 12;
            ry += (GlobalRNG.random() - 0.5) * 12;
          }
        }

        if (isFlashing) {
          rx = (GlobalRNG.random() - 0.5) * flashIntensity * 6;
          ry = (GlobalRNG.random() - 0.5) * flashIntensity * 6;
        } else if (isResonant) {
          rx = (GlobalRNG.random() - 0.5) * 3;
          ry = (GlobalRNG.random() - 0.5) * 3;
        }

        const isHunting = !!robot.currentTargetId;
        const patrolWobble = isHunting ? 0 : Math.sin(Date.now() / 400) * 0.15;

        ctx.save();
        ctx.translate(robot.x + rx, robot.y + ry);
        ctx.rotate(robot.angle + patrolWobble);

        // Scale if Boss
        if (robot.isBoss) {
            ctx.scale(2.5, 2.5);
            ctx.shadowBlur = 15;
            ctx.shadowColor = robot.color;
        }
        
        // Aura de Resonancia (Organismo colectivo)
        const inHiveMode = isResonant || (robot.hiveCompatibility || 0) > 0.5;
        if (inHiveMode) {
           ctx.beginPath();
           const auraRadius = robot.radius * 1.8 + Math.sin(Date.now() / (100 + robot.id.charCodeAt(0))) * 4;
           // Amoeba-like aura, instead of perfect circle
           for(let i=0; i<6; i++) {
               const a = (i/6) * Math.PI * 2;
               const dist = auraRadius + Math.sin(Date.now()/200 + i*2)*2;
               const px = Math.cos(a)*dist;
               const py = Math.sin(a)*dist;
               if(i===0) ctx.moveTo(px, py);
               else ctx.lineTo(px, py);
           }
           ctx.closePath();
           
           // Softer if just hive compatibility, stronger if actively resonant
           const alphaFill = isResonant ? 0.08 : 0.03;
           ctx.fillStyle = `rgba(${robot.team === 'enemy' ? '255,0,0' : '251,191,36'}, ${alphaFill})`;
           ctx.fill();
           
           if (isResonant) {
               ctx.strokeStyle = `rgba(${robot.team === 'enemy' ? '255,0,0' : '251,191,36'}, 0.2)`;
               ctx.lineWidth = 1;
               ctx.setLineDash([1, 8]);
               ctx.lineDashOffset = Date.now()/100;
               ctx.stroke();
               ctx.setLineDash([]);
           }
        }

        const isInactive = robot.state !== 'ACTIVE';
        const baseColor = isFlashing ? '#ffffff' : (isInactive ? '#4b5563' : robot.color); 
        const strokeColor = isFlashing ? '#ef4444' : (isInactive ? '#9ca3af' : '#ffffff');
        
        ctx.globalAlpha = isInactive ? 0.3 : 1.0; 
        
        // Pulsating bio-glow instead of static shadow -> Clean unless hunting or trauma
        const pulse = isHunting ? (Math.sin(Date.now() / 120) * 5 + 8) : 0;
        if (traumaLevel > 0) {
            ctx.shadowBlur = 10 + Math.random() * traumaLevel * 20;
            ctx.shadowColor = Math.random() > 0.5 ? '#ef4444' : '#000000';
        } else {
            ctx.shadowBlur = isFlashing ? 20 + (flashIntensity * 10) : (isInactive ? 0 : pulse);
            ctx.shadowColor = isFlashing ? '#ef4444' : (isInactive || !isHunting ? 'transparent' : robot.color);
        }

        // 1. Draw Locomotion (Bottom Layer) biological/mechanical fusion
        ctx.fillStyle = (traumaLevel > 0.5 && Math.random()>0.8) ? '#000' : '#4B5563';
        ctx.strokeStyle = '#1F2937';
        ctx.lineWidth = 1;
        
        if (robot.locomotionType === 'tracks') {
          // Heavy treads
          ctx.fillRect(-robot.radius, -robot.radius - 4, robot.radius * 2.2, 5);
          ctx.strokeRect(-robot.radius, -robot.radius - 4, robot.radius * 2.2, 5);
          ctx.fillRect(-robot.radius, robot.radius - 1, robot.radius * 2.2, 5);
          ctx.strokeRect(-robot.radius, robot.radius - 1, robot.radius * 2.2, 5);
        } else if (robot.locomotionType === 'thrusters') {
          // Agil energy jets
          ctx.beginPath();
          ctx.moveTo(-robot.radius - 2, 0);
          ctx.lineTo(-robot.radius - 10, -5);
          ctx.lineTo(-robot.radius - 10, 5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          if (getEffectiveSpeed(robot) > 0 && !robot.isDashing) {
            ctx.fillStyle = '#10b981'; // Bio-energy thrust
            ctx.beginPath();
            ctx.moveTo(-robot.radius - 10, -3);
            ctx.lineTo(-robot.radius - 20 - GlobalRNG.random() * 8, 0);
            ctx.lineTo(-robot.radius - 10, 3);
            ctx.fill();
          }
        } else if (robot.locomotionType === 'bipedal') {
          // Insect-like/bipedal legs
          ctx.beginPath();
          ctx.moveTo(-2, -robot.radius);
          ctx.lineTo(-8, -robot.radius - 6);
          ctx.lineTo(-2, -robot.radius - 8);
          ctx.moveTo(-2, robot.radius);
          ctx.lineTo(-8, robot.radius + 6);
          ctx.lineTo(-2, robot.radius + 8);
          ctx.stroke();
        }

        // 2. Draw Chassis (Middle Layer) - STRONG SILHOUETTES
        const teamThemeColor = robot.team === 'player' ? '#22d3ee' : '#f87171';
        let outlineColor = isHunting ? (robot.team === 'player' ? '#ffffff' : '#ff0000') : (robot.team === 'player' ? teamThemeColor : strokeColor);
        
        // If traumatized, outline glitches
        if (traumaLevel > 0.2 && Math.random() < traumaLevel) {
            outlineColor = '#ff0055';
        }

        ctx.fillStyle = robot.isInvulnerable ? '#a8a29e' : (robot.team === 'player' ? baseColor : robot.color); 
        ctx.strokeStyle = robot.isInvulnerable ? '#78716c' : outlineColor;
        ctx.lineWidth = isFlashing ? 4 : (robot.isInvulnerable ? 3 : (isHunting ? 3 : 2));

        // Let's remove the predictive hunting line as it's too geometry/debug heavy.
        
        // Core glow for player units
        if (robot.team === 'player' && robot.state === 'ACTIVE') {
          ctx.shadowBlur = 10;
          ctx.shadowColor = teamThemeColor;
        }

        let bobOffset = 0;
        if (robot.locomotionType === 'bipedal' && !robot.isInvulnerable) {
          bobOffset = Math.sin(Date.now() / 150 + robot.id.charCodeAt(0)) * 2;
        }

        ctx.save();
        ctx.translate(0, bobOffset);

        ctx.beginPath();
        if (robot.chassisType === 'light') {
          // SLEEK DART / TRIANGLE for light/agile units
          ctx.moveTo(robot.radius * 1.5, 0); // Point forward
          ctx.lineTo(-robot.radius * 0.8, -robot.radius * 1.2);
          ctx.lineTo(-robot.radius * 0.4, 0);
          ctx.lineTo(-robot.radius * 0.8, robot.radius * 1.2);
          ctx.closePath();
        } else if (robot.chassisType === 'heavy') {
          // MASSIVE HEXAGON for tanks
          for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i;
            const px = Math.cos(angle) * robot.radius * 1.4;
            const py = Math.sin(angle) * robot.radius * 1.4;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        } else {
          // OCTAGON / ROTATED SQUARE for standard/balanced units
          ctx.moveTo(robot.radius, 0);
          ctx.lineTo(robot.radius * 0.5, robot.radius * 0.8);
          ctx.lineTo(-robot.radius * 0.5, robot.radius * 0.8);
          ctx.lineTo(-robot.radius, 0);
          ctx.lineTo(-robot.radius * 0.5, -robot.radius * 0.8);
          ctx.lineTo(robot.radius * 0.5, -robot.radius * 0.8);
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();

        // 3. Signature Specific Overlays
        if (sig === 'PARASITE') {
           // Spider/Parasite legs reaching out
           ctx.strokeStyle = '#a855f7'; // Purple
           ctx.lineWidth = 1.5;
           ctx.beginPath();
           for(let i=0; i<8; i++) {
              const angle = (i/8) * Math.PI * 2;
              const legWobble = Math.sin(Date.now()/50 + i) * 3;
              ctx.moveTo(0,0);
              ctx.lineTo(Math.cos(angle)* (robot.radius + 6 + legWobble), Math.sin(angle)*(robot.radius + 6 + legWobble));
           }
           ctx.stroke();
        } else if (sig === 'COLLECTIVE' || (robot.hiveCompatibility || 0) > 0.5) {
           // Pulsing neural core
           ctx.fillStyle = '#facc15';
           ctx.beginPath();
           ctx.arc(0, 0, (robot.radius * 0.4) + Math.sin(Date.now()/150)*2, 0, Math.PI * 2);
           ctx.fill();
        } else if (sig === 'BERSERK') {
          // Jagged maw/spikes
          ctx.beginPath();
          ctx.moveTo(robot.radius * 0.8, -robot.radius * 0.5);
          ctx.lineTo(robot.radius * 1.5, -robot.radius * 0.8);
          ctx.lineTo(robot.radius, 0);
          ctx.lineTo(robot.radius * 1.5, robot.radius * 0.8);
          ctx.lineTo(robot.radius * 0.8, robot.radius * 0.5);
          ctx.fillStyle = '#ef4444';
          ctx.fill();
        } else if (sig === 'GLITCHED') {
          if (GlobalRNG.random() < 0.2) {
            ctx.fillStyle = GlobalRNG.random() < 0.5 ? '#f472b6' : '#60a5fa';
            ctx.fillRect((GlobalRNG.random() - 0.5) * 30, (GlobalRNG.random() - 0.5) * 30, 6, 2);
          }
        }

        // 4. Modulos de Comportamiento Integrados orgánicamente
        // En vez de orbitar simétricamente, se ven como "nódulos/quistes" fusionados al chasis
        if (robot.behaviors && robot.behaviors.length > 0) {
          robot.behaviors.forEach((b, i) => {
            const nodeAngle = (i * Math.PI * 2 / robot.behaviors!.length) - Math.PI/4;
            const dist = robot.radius * 0.7;
            const bx = Math.cos(nodeAngle) * dist;
            const by = Math.sin(nodeAngle) * dist;

            ctx.save();
            ctx.translate(bx, by);
            ctx.beginPath();
            const color = b.type === 'MELEE' ? '#ef4444' : 
                           b.type === 'SUPPORT' ? '#10b981' : 
                           b.type === 'SUMMONER' ? '#3b82f6' : 
                           b.type === 'PARASITE' ? '#a855f7' : '#fbbf24';
            
            ctx.fillStyle = color;
            ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
            ctx.shadowBlur = 5;
            ctx.shadowColor = color;
            ctx.fill();
            ctx.restore();
          });
        }

        // Infection Visuals (Entropy/Trauma overlay)
        if ((robot.currentEntropy || 0) > 0.4 || traumaLevel > 0.4) {
           ctx.save();
           ctx.globalAlpha = Math.max(robot.currentEntropy || 0, traumaLevel);
           ctx.strokeStyle = traumaLevel > 0.4 ? '#ef4444' : '#a855f7'; // Red for trauma, purple for entropy
           ctx.lineWidth = 1;
           ctx.beginPath();
           // Draw fractured web over the unit
           ctx.moveTo(-robot.radius, Math.random()*robot.radius);
           ctx.lineTo(robot.radius*Math.random(), -robot.radius);
           ctx.lineTo(robot.radius, Math.random()*robot.radius);
           ctx.stroke();
           ctx.restore();
        }

        // Draw rock texture if invulnerable
        if (robot.isInvulnerable) {
          ctx.strokeStyle = '#57534e';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(-robot.radius * 0.5, -robot.radius * 0.5);
          ctx.lineTo(robot.radius * 0.2, -robot.radius * 0.8);
          ctx.moveTo(robot.radius * 0.3, robot.radius * 0.4);
          ctx.lineTo(-robot.radius * 0.6, robot.radius * 0.2);
          ctx.stroke();
        }

        ctx.restore(); // Restores from the bobOffset save

        // 3. Draw Weapon (Top Layer) - Integrated into body better
        ctx.fillStyle = isFlashing ? '#ffffff' : '#d1d5db';
        if (traumaLevel > 0.5 && Math.random()>0.8) ctx.fillStyle = '#000'; // Glitching weapon
        
        if (robot.weaponType === 'blaster') {
          ctx.fillRect(robot.radius * 0.8, -3, 8, 2);
          ctx.fillRect(robot.radius * 0.8, 1, 8, 2);
        } else if (robot.weaponType === 'plasma') {
          // Short wide nozzle
          ctx.fillRect(robot.radius * 0.5, -4, 6, 8);
          ctx.fillStyle = '#3B82F6';
          ctx.fillRect(robot.radius * 0.5 + 2, -2, 6, 4);
        } else if (robot.weaponType === 'gauss') {
          // Long sniper barrel
          ctx.fillRect(robot.radius * 0.4, -1.5, 20, 3);
        } else {
          ctx.fillRect(robot.radius * 0.5, -2, 10, 4);
        }

        ctx.shadowBlur = 0;
        ctx.restore(); // Restores from the robot translate/rotate save at 1486

        // Draw selection name/label above the robot
        if (robot.team === 'player' || isSelected) {
           ctx.save();
           
           let prefixes = [];
           if (robot.trauma && robot.trauma > 2) prefixes.push('TRM');
           if ((robot.evasion && robot.evasion >= 1.0) || (robot.aggressiveness && robot.aggressiveness >= 1.0)) prefixes.push('VET');
           
           const prefixStr = prefixes.length > 0 ? `[${prefixes.join('|')}] ` : '';
           const nameText = prefixStr + robot.name.toUpperCase();
           
           ctx.font = `bold ${isSelected ? '11px' : '9px'} font-mono`;
           const textWidth = ctx.measureText(nameText).width;
           
           // Background for name
           ctx.fillStyle = 'rgba(0,0,0,0.6)';
           ctx.fillRect(robot.x - textWidth/2 - 4, robot.y - robot.radius - 40, textWidth + 8, 14);
           
           ctx.textAlign = 'center';
           ctx.fillStyle = isSelected ? '#facc15' : 'rgba(255,255,255,0.9)';
           if (prefixes.includes('TRM')) ctx.fillStyle = '#f87171'; // red-400
           if (prefixes.includes('VET')) ctx.fillStyle = '#fde047'; // yellow-300
           
           ctx.fillText(nameText, robot.x, robot.y - robot.radius - 29);
           ctx.restore();
        }

        // Health bar (Floating above robot)
        const hpPercent = Math.max(0, robot.currentHealth / getEffectiveHealthMax(robot));
        const barWidth = robot.team === 'player' ? 50 : 40;
        const barHeight = robot.team === 'player' ? 5 : 4;
        
        ctx.fillStyle = 'rgba(239, 68, 68, 0.3)'; // Dark red background
        ctx.fillRect(robot.x - barWidth/2, robot.y - robot.radius - 20, barWidth, barHeight);
        
        ctx.fillStyle = robot.team === 'player' ? '#22d3ee' : '#ef4444'; // Cyan for player, Red for enemy
        ctx.fillRect(robot.x - barWidth/2, robot.y - robot.radius - 20, barWidth * hpPercent, barHeight);

        // Tactical Line for selected unit
        if (isSelected && robot.currentTargetId) {
          const target = activeUnits.find(u => u.id === robot.currentTargetId && u.currentHealth > 0);
          if (target) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(robot.x, robot.y);
            ctx.lineTo(target.x, target.y);
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.3)';
            ctx.lineWidth = 1;
            ctx.setLineDash([5, 5]);
            ctx.stroke();
            
            // Draw a small "Target" label at the target
            ctx.font = 'bold 8px font-mono';
            ctx.fillStyle = '#facc15';
            ctx.fillText('TARGET ACQUIRED', target.x, target.y - target.radius - 10);
            ctx.restore();
          }
        }

        // Selection Pulse/Ping -> Biological Expansion
        if (isSelected) {
          const pulse = (Date.now() % 1500) / 1500;
          ctx.beginPath();
          const pRadius = robot.radius * (1.5 + pulse * 2);
          for(let i=0; i<8; i++) {
             const angle = (i/8) * Math.PI * 2;
             const px = robot.x + Math.cos(angle) * (pRadius + Math.sin(pulse*10 + i)*2);
             const py = robot.y + Math.sin(angle) * (pRadius + Math.cos(pulse*10 + i)*2);
             if(i===0) ctx.moveTo(px, py);
             else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.strokeStyle = `rgba(250, 204, 21, ${(1 - pulse) * 0.4})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // OVR bar (Only for players)
        if (robot.team === 'player') {
          const ovrPercent = Math.max(0, (robot.overload || 0) / 100);
          ctx.fillStyle = 'rgba(168, 85, 247, 0.3)'; // Purple background
          ctx.fillRect(robot.x - barWidth/2, robot.y - robot.radius - 14, barWidth, 3);
          ctx.fillStyle = '#a855f7'; // Purple foreground
          ctx.fillRect(robot.x - barWidth/2, robot.y - robot.radius - 14, barWidth * ovrPercent, 3);
        }
      });

      ctx.restore(); // Restore from screen shake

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

      // 4. Update Game State / Wave
      const aliveUnits = activeUnits.filter(u => u.state === 'ACTIVE' || u.state === 'RESPAWNING');
      const aliveTeams = new Set(aliveUnits.map(u => u.team));
      
      // Check Game Over (Multiplayer only)
      if (isMultiplayer && aliveTeams.size <= 1) {
        isGameOverRef.current = true;
        const winningTeam = aliveTeams.size === 1 ? Array.from(aliveTeams)[0] : 'None';
        const winnerName = aliveUnits.length > 0 ? aliveUnits[0].name : 'Empate';
        onGameOverRef.current(winnerName, (winningTeam as string) || 'None');
        return;
      }

      // Check for player death
      const playersAlive = activeUnits.filter(u => u.team === 'player' && u.currentHealth > 0).length;
      if (playersAlive === 0 && waveManagerRef.current.isWaveActive) {
          waveManagerRef.current.handlePlayerFailure();
      }

      // Throttle React state updates
      const currentNow = Date.now();
      if (currentNow - lastUpdateRef.current > 100) {
        onStatsUpdateRef.current(activeUnits.map(u => ({ ...u })));
        lastUpdateRef.current = currentNow;
      }

      requestRef.current = requestAnimationFrame(gameLoop);
    };

    requestRef.current = requestAnimationFrame(gameLoop);

    const handleAudioInit = () => {
      AudioEcology.init();
      AudioEcology.resume();
    };
    window.addEventListener('pointerdown', handleAudioInit, { once: true });
    window.addEventListener('keydown', handleAudioInit, { once: true });

    // Audio Ecology continuous update (throttled)
    const audioInterval = setInterval(() => {
       AudioEcology.updateEcology(activeUnitsRef.current);
    }, 100);

    return () => {
      waveManagerRef.current.destroy();
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('trigger-dash', handleTriggerDash);
      window.removeEventListener('pointerdown', handleAudioInit);
      window.removeEventListener('keydown', handleAudioInit);
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      if (socket) socket.disconnect();
      clearInterval(audioInterval);
    };
  }, [isMultiplayer, roomId]);

  return (
    <div className="relative w-full h-full flex flex-col">
      <div className="relative w-full h-full bg-black overflow-hidden">
        {/* Robot Status Bar */}
        <div className="absolute top-20 right-6 z-20 flex flex-col gap-2 pointer-events-auto">
          {activeUnitsRef.current.filter(u => u.team !== 'enemy').map((robot) => (
            <div 
              key={`status-bar-${robot.id}`}
              onClick={() => {
                console.log('Robot clicked:', robot.id);
                onSelectRobot(robot.id);
              }}
              className={`px-3 py-1 rounded-full border text-[10px] font-mono transition-all backdrop-blur-sm cursor-pointer hover:scale-105 ${
                selectedRobotId === robot.id ? 'ring-2 ring-white scale-105' : ''
              } ${
                robot.state === 'ACTIVE' 
                  ? 'bg-green-500/20 border-green-500/50 text-green-300' 
                  : 'bg-yellow-500/20 border-yellow-500/50 text-yellow-300 animate-pulse'
              }`}
            >
              {robot.name} • {robot.state === 'ACTIVE' ? 'LISTO' : `REPARANDO (${Math.ceil(robot.respawnTimer || 0)}s)`}
            </div>
          ))}
        </div>

        <canvas
          ref={canvasRef}
          onClick={(e) => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            const rect = canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            
            // Check for units
            let found = false;
            for (const robot of activeUnitsRef.current) {
              const dx = robot.x - x;
              const dy = robot.y - y;
              const dist = Math.sqrt(dx * dx + dy * dy);
              if (dist < robot.radius * 2) {
                onSelectRobot(robot.id);
                found = true;
                break;
              }
            }
            if (!found) onSelectRobot(null);
          }}
          className="block w-full h-full cursor-crosshair"
        />
      </div>
      
      {/* HUD and other UI content */}
      <div className="flex-1 overflow-auto bg-gray-900 p-4">
        {/* Existing HUD and Panel content here */}
      </div>

      {/* HUD Toggle Button (Moved) */}
      <div className="absolute top-4 right-4 z-30 flex flex-col items-end gap-2 text-right pointer-events-auto">
        <div className="flex gap-2">
          <button
            onClick={() => {
              AudioEcology.init();
              AudioEcology.resume();
              setIsAudioMuted(AudioEcology.toggleMute());
            }}
            className={`flex items-center justify-center w-10 h-10 rounded-lg shadow-lg font-bold transition-all border ${
              isAudioMuted 
                ? 'bg-gray-800 border-red-500/50 text-red-400 hover:bg-gray-700' 
                : 'bg-gray-900 border-green-500/50 text-green-400 hover:bg-gray-800'
            }`}
             title={isAudioMuted ? "Unmute Audio Ecosystem" : "Mute Audio Ecosystem"}
          >
            {isAudioMuted ? '🔇' : '🔊'}
          </button>

          <button
            onClick={() => setShowIAOverlay(!showIAOverlay)}
            className="flex items-center gap-2 px-3 py-2 bg-gray-900 border border-purple-500/50 hover:bg-gray-800 text-purple-300 rounded-lg shadow-lg font-mono text-xs font-bold transition-all"
          >
            <span>🧠 Panel IA</span>
            <span className="text-gray-500">{showIAOverlay ? '▼' : '◀'}</span>
          </button>
        </div>

        {/* Expandable Panel */}
        {showIAOverlay && (
          <div className="flex flex-col gap-3 items-end pointer-events-auto">
            {/* Autonomous Toggle */}
            <button
              onClick={() => setIsAutonomousMode(!isAutonomousMode)}
              className={`px-4 py-2 rounded-lg font-mono text-xs font-bold transition-all w-full text-center ${
                isAutonomousMode 
                  ? 'bg-purple-600 text-white shadow-[0_0_15px_rgba(147,51,234,0.5)] border border-purple-400' 
                  : 'bg-gray-800 text-gray-400 border border-gray-600 hover:bg-gray-700'
              }`}
            >
              {isAutonomousMode ? 'MODO AUTÓNOMO: ON' : 'MODO AUTÓNOMO: OFF'}
            </button>

            {/* AI Learning Status */}
            <div className="bg-black/80 backdrop-blur-md border border-purple-500/30 rounded-lg p-3 text-xs text-purple-300 font-mono shadow-[0_0_15px_rgba(168,85,247,0.2)] w-64 text-left">
              <div className="flex items-center gap-2 mb-1">
                <span className="animate-pulse">🧠</span>
                <span className="font-bold text-purple-400">IA Aprendiendo...</span>
              </div>
              <div className="text-gray-400">
                Decisor: {isAutonomousMode ? 'Autónomo' : 'Asistido'}
              </div>
            </div>

            {/* Panel de Memoria de Robot Seleccionado */}
            {selectedRobotId && (
              (() => {
                const robot = activeUnitsRef.current.find(u => u.id === selectedRobotId);
                if (!robot) return null;
                const brain = brainsRef.current.get(robot.classId);
                return (
                  <div className="bg-black/80 backdrop-blur-md border border-emerald-500/30 rounded-lg p-3 text-xs text-emerald-300 font-mono w-64 text-left shadow-[0_0_15px_rgba(16,185,129,0.2)]">
                    <div className="font-bold text-emerald-400 mb-2 border-b border-emerald-500/30 pb-1 flex justify-between">
                      <span>Memoria: {robot.name}</span>
                      <span className="text-gray-400">{robot.team}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mb-2 pb-2 border-b border-emerald-500/20">
                      <div>
                        <span className="block text-gray-500 text-[10px]">TRAUMA</span>
                        <span className="text-red-400 font-bold">{robot.trauma ? robot.trauma.toFixed(1) : '0.0'}</span>
                      </div>
                      <div>
                        <span className="block text-gray-500 text-[10px]">MORALE</span>
                        <span className="text-blue-400 font-bold">{robot.morale ? Math.floor(robot.morale * 100) : 100}%</span>
                      </div>
                      <div className="col-span-2">
                        <span className="block text-gray-500 text-[10px]">FIRMA COGNITIVA</span>
                        <span className="text-indigo-400 font-bold tracking-widest">{robot.cognitiveSignature || 'DEFAULT'}</span>
                      </div>
                    </div>

                    <div className="text-gray-500 text-[10px] mb-1">ÚLTIMAS DECISIONES</div>
                    <div className="flex flex-col gap-1">
                      {brain?.memory?.slice(0, 3).map((log, i) => {
                        const actionName = log.action.startsWith('combo_') 
                          ? robot.combos?.find(c => c.id === log.action)?.name || 'Combo'
                          : log.action.split('->')[1] || log.action;

                        return (
                          <div key={`brain-memory-${log.timestamp}-${log.action}-${i}`} className="flex justify-between items-center bg-black/40 p-1 rounded">
                            <span className="truncate w-32" title={actionName}>{actionName}</span>
                            <span className={log.wasIncapacitated ? 'text-yellow-400' : 'text-gray-400'}>
                              {log.wasIncapacitated ? 'Bloqueado' : 'Libre'}
                            </span>
                          </div>
                        );
                      })}
                      {(!brain?.memory || brain.memory.length === 0) && (
                        <div className="text-gray-500 italic">Sin recuerdos recientes</div>
                      )}
                    </div>
                    
                    <div className="mt-2 pt-2 border-t border-emerald-500/30">
                      <span className="text-gray-400">Conducta Actual: </span>
                      <span className="text-amber-400 font-bold">
                        {robot.comboState?.comboName || 'Autónomo'}
                      </span>
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        )}
      </div>
    </div>
  );
});

export default Arena;
