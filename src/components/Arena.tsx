import React, { useState, useEffect, useRef } from 'react';
import { RobotConfig, RobotState, Projectile, Obstacle, Debris, TrapZone, AIContext, LogicChain, Particle, ComboDefinition, BattleSummary, AbilityContextSnapshot } from '../types';
import { AIBrain } from '../utils/AIBrain';
import { ComboExecutor } from '../ai/ComboExecutor';
import { ComboSynthesizer } from '../ai/ComboSynthesizer';
import { AdaptiveDecider, DecisionDebugInfo } from '../ai/AdaptiveDecider';
import { battleLogger } from '../utils/BattleLogger';
import { PostBattleStats } from './PostBattleStats';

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
  onGameOver: (winner: string, winningTeam: string, summary?: BattleSummary) => void;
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

  // Debug state for diagnostic panel
  const [debugDecision, setDebugDecision] = useState<DecisionDebugInfo | null>(null);
  const [robotWeights, setRobotWeights] = useState<Map<string, { name: string; weight: number }[]>>(new Map());

  // Battle logging state
  const [battleSummary, setBattleSummary] = useState<BattleSummary | null>(null);
  const [showPostBattleStats, setShowPostBattleStats] = useState(false);

  const projectilesRef = useRef<Projectile[]>([]);
  const obstaclesRef = useRef<Obstacle[]>([]);
  const debrisRef = useRef<Debris[]>([]);
  const trapsRef = useRef<TrapZone[]>([]);
  const isGameOverRef = useRef(false);

  const [mapRadius, setMapRadius] = useState<number>(0);
  const [isAutonomousMode, setIsAutonomousMode] = useState(false);
  const [selectedUnitForMemory, setSelectedUnitForMemory] = useState<string | null>(null);
  const startTimeRef = useRef<number>(Date.now());

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Initial map radius
    setMapRadius(Math.min(canvas.width, canvas.height) / 2);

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

        const randomLayout = layouts[Math.floor(Math.random() * layouts.length)];
        randomLayout(w, h, s);
      }
      
      newObstacles = newObstacles.map(obs => ({
        ...obs,
        isDestructible: obs.type === 'silicon'
      }));
      
      obstaclesRef.current = newObstacles;
      trapsRef.current = newTraps;
      debrisRef.current = [];
    };

    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

  // Reset state on mount with dynamic positions based on orientation
  const radius = Math.min(canvas.width, canvas.height) / 2 * 0.8;
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  
  // Iniciar el logger de batalla
  battleLogger.start();
  setBattleSummary(null);
  setShowPostBattleStats(false);
  
  activeUnitsRef.current = activeUnitsConfig.map((config, index) => {
      // Initialize brain for this class if not exists
      if (!brainsRef.current.has(config.classId)) {
        brainsRef.current.set(config.classId, new AIBrain(config.classId));
      }
      // Initialize AdaptiveDecider for this class if not exists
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

    const updateUnit = (robot: RobotState, allUnits: RobotState[], obstacles: Obstacle[], shouldEvalAI: boolean) => {
      if (robot.currentHealth <= 0) return;

      if (robot.currentCooldown > 0) robot.currentCooldown--;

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

      const healthPercent = robot.currentHealth / robot.health;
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

      const optimalDistance = 100 + (robot.evasion * 200) - (robot.aggressiveness * 100);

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
                  avgEnemyDist: distance, // Simplified for now
                  isPinned: threats.length > 2,
                  targetBehindWall: !hasClearLOS
              };
              
              const aiContext = {
                  hpPercent: robot.currentHealth / robot.health,
                  incomingProjectiles: threats.length,
                  nearestEnemyDist: threats.length > 0 ? threats[0].distance : distance,
                  overheatPercent: 0,
                  ovrPercent: (robot.overload || 0) / 100,
                  recentDamageTaken: robot.damageFlashTimer || 0,
                  lastAbilityUsed: null,
                  timeSinceLastAbility: 0
              };

              // Use AdaptiveDecider for ability evaluation
              const cooldowns = robot.abilityCooldowns || {};
              const decision = decider.evaluateAbilitiesAndChains(
                robot.id,
                aiContext,
                abilityContext,
                cooldowns,
                hasClearLOS,
                robot.logicChains || [],
                isAutonomousMode
              );

  // Update debug state with latest decision (for first robot only)
  if (robot.id === activeUnitsRef.current[0]?.id && decider.lastDecision) {
  setDebugDecision(decider.lastDecision);
  }
  
  // Registrar decisión de IA
  if (decider.lastDecision) {
    battleLogger.logAIDecision(
      robot.id,
      decider.lastDecision.bestCandidateName,
      decider.lastDecision.bestScore,
      decider.lastDecision.reason,
      decider.lastDecision.bestScore >= 0.65
    );
  }
  
  // Registrar estado del robot (cada 5s por throttling)
  battleLogger.logRobotState(robot);
  
  // Update robot weights for all robots
  const topWeights = decider.getTopWeightedAbilities(3);
  setRobotWeights(prev => {
  const newMap = new Map(prev);
  newMap.set(robot.id, topWeights);
  return newMap;
              });

  // If AdaptiveDecider chose an ability, trigger floating text
  if (decision?.ability) {
  addFloatingText(robot.x, robot.y - 40, `USANDO: ${decision.ability.name}`, '#22d3ee');
  onLog(`[IA] ${robot.name} usa habilidad: ${decision.ability.name}`, 'combat');
  
  // Registrar uso de habilidad
  battleLogger.logAbilityUsed(
    robot.id,
    decision.ability.id,
    decision.ability.name,
    abilityContext as AbilityContextSnapshot,
    decider.lastDecision?.bestScore || 0,
    true,
    decision.ability.ovrCost
  );
  
  // Deduct OVR and set cooldown
  robot.overload = Math.max(0, (robot.overload || 0) - decision.ability.ovrCost);
  if (!robot.abilityCooldowns) robot.abilityCooldowns = {};
  robot.abilityCooldowns[decision.ability.id] = decision.ability.cooldown;
  
  logicActionTriggered = true;
  }

              // Also check combos as fallback
              if (!logicActionTriggered && robot.combos && robot.combos.length > 0) {
                 const chosenCombo = brain.decideCombo(robot, threats, robot.combos, isAutonomousMode);
                 if (chosenCombo) {
                   addFloatingText(robot.x, robot.y - 40, `USANDO: ${chosenCombo.name}`, '#c084fc');
                   onLog(`[IA] ${robot.name} inicia Combo: ${chosenCombo.name}`, 'combat');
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
          if (robot.weaponType === 'plasma') projSpeed = 6;
          else if (robot.weaponType === 'gauss') projSpeed = 16;

          projectilesRef.current.push({
            id: `proj_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            x: robot.x + Math.cos(shootAngle) * robot.radius,
            y: robot.y + Math.sin(shootAngle) * robot.radius,
            vx: Math.cos(shootAngle) * projSpeed,
            vy: Math.sin(shootAngle) * projSpeed,
            damage: robot.damage, ownerId: robot.id, active: true, life: 100, color: robot.color, radius: 4, weaponType: robot.weaponType
          });
          robot.currentCooldown = robot.cooldown;
          onLog(`${robot.name} dispara!`, 'combat');
      }

      let diff = targetAngle - robot.angle;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      robot.angle += diff * 0.1;

      // Smart Movement with Wall Sliding
      if (moving) {
        let vx = Math.cos(robot.angle) * robot.speed * speedMult;
        let vy = Math.sin(robot.angle) * robot.speed * speedMult;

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

      // Shrink map over time (e.g., 60 seconds to shrink)
      const elapsed = (Date.now() - startTimeRef.current) / 1000;
      const shrinkRate = 0.5; // pixels per second
      const minRadius = 100;
      const newRadius = Math.max(minRadius, (Math.min(canvas.width, canvas.height) / 2) - (elapsed * shrinkRate));
      setMapRadius(newRadius);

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

        // Decrement ability cooldowns
        if (robot.abilityCooldowns) {
          for (const abilityId of Object.keys(robot.abilityCooldowns)) {
            if (robot.abilityCooldowns[abilityId] > 0) {
              robot.abilityCooldowns[abilityId]--;
            }
          }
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
            if ((robot.learningPenaltyTimer || 0) <= 0 && Math.random() < 0.05) {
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
      }

      activeUnits.forEach(robot => {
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
                // Rock Shield: Reflect projectile
                p.vx *= -1;
                p.vy *= -1;
                p.ownerId = target.id; // Now it belongs to the defender
                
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

  hitRobot = true;
  p.active = false;
  target.currentHealth -= p.damage;
  target.damageFlashTimer = 20; // Flash for 20 frames
  
  // Registrar evento de combate
  battleLogger.logCombatEvent('hit', p.ownerId, target.id, p.damage);
  
  // Verificar si es kill
  if (target.currentHealth <= 0) {
    battleLogger.logCombatEvent('kill', p.ownerId, target.id, 0);
    battleLogger.logCombatEvent('death', target.id, p.ownerId, 0);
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
      ctx.fillStyle = '#0a0a0a'; // Very dark gray/black
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save(); // Save context before screen shake

      // Apply Screen Shake
      if (screenShake > 0) {
        const dx = (Math.random() - 0.5) * screenShake;
        const dy = (Math.random() - 0.5) * screenShake;
        ctx.translate(dx, dy);
        screenShake *= 0.9; // Decay shake
        if (screenShake < 0.5) screenShake = 0;
      }

      // Draw Shrinking Boundary
      ctx.beginPath();
      ctx.arc(canvas.width / 2, canvas.height / 2, mapRadius, 0, Math.PI * 2);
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
        ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
        ctx.strokeStyle = obs.type === 'titanium' ? '#1F2937' : '#374151';
        ctx.lineWidth = 2;
        ctx.strokeRect(obs.x, obs.y, obs.width, obs.height);
        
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
          ctx.shadowBlur = 15;
          ctx.shadowColor = p.color;
          ctx.fill();
        } else if (p.weaponType === 'gauss') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.atan2(p.vy, p.vx));
          ctx.fillRect(-8, -1, 16, 2);
          ctx.restore();
          ctx.shadowBlur = 5;
          ctx.shadowColor = p.color;
        } else {
          // Blaster or default
          ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 8;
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

        ctx.restore();

        // 3. Draw Weapon (Top Layer)
        ctx.fillStyle = isFlashing ? '#ef4444' : '#d1d5db';
        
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

        // Draw Top Skills weights below robot
        const weights = robotWeights.get(robot.id);
        if (weights && weights.length > 0) {
          ctx.save();
          ctx.font = '9px monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#a3e635'; // Lime color
          ctx.shadowColor = '#000';
          ctx.shadowBlur = 2;
          
          const weightText = weights
            .map(w => `${w.name.split(' ')[0]}(${w.weight.toFixed(1)})`)
            .join(' ');
          ctx.fillText(weightText, robot.x, robot.y + robot.radius + 18);
          ctx.restore();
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

      // Check Game Over
      const aliveUnits = activeUnits.filter(u => u.currentHealth > 0);
      const aliveTeams = new Set(aliveUnits.map(u => u.team));

  if (aliveTeams.size <= 1) {
  isGameOverRef.current = true;
  const winningTeam = aliveTeams.size === 1 ? Array.from(aliveTeams)[0] : 'None';
  const winnerName = aliveUnits.length > 0 ? aliveUnits[0].name : 'Empate';
  
  // Generar resumen de batalla
  battleLogger.stop();
  const summary = battleLogger.generateSummary(activeUnits, winnerName);
  setBattleSummary(summary);
  setShowPostBattleStats(true);
  
  onGameOver(winnerName, (winningTeam as string) || 'None');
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
            <span className="animate-pulse">*</span>
            <span className="font-bold text-purple-400">IA Aprendiendo...</span>
          </div>
          <div className="text-gray-400">
            Decisor Adaptativo: {isAutonomousMode ? 'Autónomo' : 'Asistido'}
          </div>
        </div>

        {/* AI Decision Debug Panel */}
        <div className="bg-black/80 backdrop-blur-sm border border-cyan-500/50 rounded-lg p-3 text-xs font-mono w-72 shadow-[0_0_20px_rgba(34,211,238,0.3)]">
          <div className="font-bold text-cyan-400 mb-2 border-b border-cyan-500/30 pb-1 flex items-center gap-2">
            <span className="text-cyan-300">[DEBUG]</span> Panel de Decisión IA
          </div>
          
          {debugDecision ? (
            <>
              <div className="mb-2">
                <span className="text-gray-400">Best Ability Candidate: </span>
                <span className="text-yellow-400 font-bold">{debugDecision.bestCandidateName}</span>
              </div>
              <div className="mb-2">
                <span className="text-gray-400">Score: </span>
                <span className={`font-bold ${debugDecision.bestScore >= 0.65 ? 'text-green-400' : 'text-red-400'}`}>
                  {debugDecision.bestScore.toFixed(3)}
                </span>
                <span className="text-gray-500 ml-1">(threshold: 0.65)</span>
              </div>
              <div className="mb-2">
                <span className="text-gray-400">Reason: </span>
                <span className="text-cyan-300">{debugDecision.reason}</span>
              </div>
              
              {/* All candidates list */}
              <div className="mt-2 pt-2 border-t border-cyan-500/20">
                <div className="text-gray-500 mb-1">Top Candidates:</div>
                {debugDecision.allCandidates.slice(0, 4).map((c, i) => (
                  <div key={i} className="flex justify-between text-[10px] py-0.5">
                    <span className={i === 0 ? 'text-yellow-300' : 'text-gray-400'}>{c.name}</span>
                    <span className={c.score >= 0.65 ? 'text-green-400' : 'text-red-400'}>{c.score.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="text-gray-500 italic">Esperando evaluación...</div>
          )}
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
      <div className="absolute top-4 right-4 flex gap-2">
        <button
          onClick={() => setIsAutonomousMode(!isAutonomousMode)}
          className={`px-4 py-2 rounded-lg font-mono text-xs font-bold transition-all ${
            isAutonomousMode 
              ? 'bg-purple-600 text-white shadow-[0_0_15px_rgba(147,51,234,0.5)] border border-purple-400' 
              : 'bg-gray-800 text-gray-400 border border-gray-600 hover:bg-gray-700'
          }`}
        >
          {isAutonomousMode ? 'MODO AUTONOMO: ON' : 'MODO AUTONOMO: OFF'}
        </button>
        
        {/* Botón para ver estadísticas (si hay resumen disponible) */}
        {battleSummary && (
          <button
            onClick={() => setShowPostBattleStats(true)}
            className="px-4 py-2 rounded-lg font-mono text-xs font-bold bg-cyan-600 text-white border border-cyan-400 hover:bg-cyan-500 transition-all shadow-[0_0_10px_rgba(34,211,238,0.3)]"
          >
            VER ESTADISTICAS
          </button>
        )}
      </div>

      {/* Panel de estadísticas post-batalla */}
      {showPostBattleStats && battleSummary && (
        <PostBattleStats
          summary={battleSummary}
          onClose={() => setShowPostBattleStats(false)}
        />
      )}
    </div>
  );
}
