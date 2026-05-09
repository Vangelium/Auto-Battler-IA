import React, { useEffect, useRef } from 'react';
import { RobotConfig } from '../types';
import { UnitIdentity } from '../utils/UnitIdentityManager';
import { ViveroLogEntry, IncubatorEvent } from '../utils/NarrativeEngine';

interface IncubatorArenaProps {
  robots: RobotConfig[];
  identities: Record<string, UnitIdentity>;
  logs?: ViveroLogEntry[];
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

export default function IncubatorArena({ robots, identities, logs }: IncubatorArenaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reqRef = useRef<number>();
  const lastLogIdRef = useRef<number>(-1);
  const queuedEventsRef = useRef<IncubatorEvent[]>([]);
  // Diccionario por id — evita desalineación de identidad si se borra un robot del medio
  const simRobotsRef = useRef<Record<string, SimRobot>>({});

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
        simRobotsRef.current[r.id] = {
          id: r.id,
          classId: r.classId,
          x:      saved?.x     ?? Math.random() * width,
          y:      saved?.y     ?? Math.random() * height,
          vx: 0, vy: 0,
          targetX: Math.random() * width,
          targetY: Math.random() * height,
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

    const simRobots = Object.values(simRobotsRef.current);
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

      // Camera Drift Setup
      const camScale = 1.15;
      const camOffsetX = Math.sin(timestamp * 0.0002) * (width * 0.05);
      const camOffsetY = Math.cos(timestamp * 0.00015) * (height * 0.05);

      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(camScale, camScale);
      ctx.translate(-width / 2 + camOffsetX, -height / 2 + camOffsetY);

      // Grid de fondo tenue
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 1;
      for (let i = -100; i < width + 100; i += 40) {
        ctx.beginPath(); ctx.moveTo(i, -100); ctx.lineTo(i, height + 100); ctx.stroke();
      }
      for (let i = -100; i < height + 100; i += 40) {
        ctx.beginPath(); ctx.moveTo(-100, i); ctx.lineTo(width + 100, i); ctx.stroke();
      }

      // Draw Zones (Diegetic markings)
      const centerX = width / 2;
      const centerY = height / 2;

      const padX = 160;
      const padY = 120;
      const clampToArena = (tx: number, ty: number, r: number = 0) => ({
        x: Math.max(padX + r, Math.min(width - padX - r, tx)),
        y: Math.max(padY + r, Math.min(height - padY - r, ty))
      });
      
      // Core (Respawn / Idle)
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.1)'; // cyan blueprint
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(centerX, centerY, 80, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(6, 182, 212, 0.02)';
      ctx.fill();

      // Sparring Ring
      const sparringX = width * 0.25;
      const sparringY = height * 0.5;
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.1)'; // red blueprint
      ctx.beginPath();
      // Draw hexagon for sparring
      for (let i = 0; i < 6; i++) {
        const hexA = (Math.PI / 3) * i;
        const px = sparringX + Math.cos(hexA) * 120;
        const py = sparringY + Math.sin(hexA) * 120;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      
      // Repair Bay
      const repairX = width * 0.75;
      const repairY = height * 0.25;
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.1)'; // green blueprint
      ctx.beginPath();
      ctx.rect(repairX - 60, repairY - 60, 120, 120);
      ctx.stroke();
      
      // Observation Rail
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      ctx.setLineDash([10, 15]);
      ctx.beginPath();
      ctx.arc(centerX, centerY, Math.min(width, height) * 0.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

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

      // Update and draw robots
      simRobots.forEach(r => {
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
          
          // Set target based on state and zones
          let tx = r.x, ty = r.y;
          if (r.behaviorState === 'SPARRING') {
            tx = sparringX + (Math.random() - 0.5) * 150;
            ty = sparringY + (Math.random() - 0.5) * 150;
          } else if (r.behaviorState === 'OBSERVE' || r.behaviorState === 'PATROL') {
            const isIsolated = r.mood === 'ISOLATED' || r.mood === 'PARANOID';
            const angle = Math.random() * Math.PI * 2;
            const dist = Math.min(width, height) * (isIsolated ? 0.48 : 0.35);
            tx = centerX + Math.cos(angle) * dist;
            ty = centerY + Math.sin(angle) * dist;
          } else {
            tx = Math.random() * width;
            ty = Math.random() * height;
          }
          
          const clamped = clampToArena(tx, ty, r.radius);
          r.targetX = clamped.x;
          r.targetY = clamped.y;
          
          r.stateMaxTimer = r.stateTimer;
        }

        const hasTrait = (t: string) => r.traits.includes(t);

        // Distancia al target
        const dx = r.targetX - r.x;
        const dy = r.targetY - r.y;
        const dist = Math.hypot(dx, dy);

        let speedMult = r.behaviorState === 'SPARRING' ? 0.5 : (r.behaviorState === 'PATROL' ? 0.3 : 0.1);
        let targetAngle = Math.atan2(dy, dx);
        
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
              const angle = Math.random() * Math.PI * 2;
              const outerDist = Math.min(width, height) * 0.4;
              const c = clampToArena(centerX + Math.cos(angle) * outerDist, centerY + Math.sin(angle) * outerDist);
              r.targetX = c.x;
              r.targetY = c.y;
           } else if (r.behaviorState === 'SPARRING') {
             // Terminó un "intercambio" de sparring. Puede aburrirse y salir del estado.
             if (Math.random() < 0.3) {
               r.stateTimer = 0; // Forzar salida limpia
             } else {
               const c = clampToArena(r.targetX + (Math.random() - 0.5) * 120, r.targetY + (Math.random() - 0.5) * 120);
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

        // 1. Locomotion (Bottom Layer)
        ctx.fillStyle = '#4B5563'; // Gray for mechanical parts
        ctx.strokeStyle = '#1F2937';
        ctx.lineWidth = 1;
        
        if (r.locomotionType === 'tracks') {
          ctx.fillRect(-r.radius, -r.radius - 4, r.radius * 2, 6);
          ctx.strokeRect(-r.radius, -r.radius - 4, r.radius * 2, 6);
          ctx.fillRect(-r.radius, r.radius - 2, r.radius * 2, 6);
          ctx.strokeRect(-r.radius, r.radius - 2, r.radius * 2, 6);
        } else if (r.locomotionType === 'thrusters') {
          ctx.fillRect(-r.radius - 6, -r.radius / 2, 8, r.radius);
          ctx.strokeRect(-r.radius - 6, -r.radius / 2, 8, r.radius);
          if (r.speed > 0 && !r.isDashing) {
            ctx.fillStyle = '#F59E0B';
            ctx.beginPath();
            ctx.moveTo(-r.radius - 6, -r.radius / 2 + 2);
            ctx.lineTo(-r.radius - 16 - Math.random() * 5, 0);
            ctx.lineTo(-r.radius - 6, r.radius / 2 - 2);
            ctx.fill();
          }
        } else if (r.locomotionType === 'bipedal') {
          ctx.fillRect(-r.radius / 2, -r.radius - 2, r.radius, 4);
          ctx.fillRect(-r.radius / 2, r.radius - 2, r.radius, 4);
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
          ctx.arc(0, 0, r.radius, 0, Math.PI * 2);
        } else if (r.chassisType === 'heavy') {
          const size = r.radius * 2;
          ctx.roundRect(-r.radius, -r.radius, size, size, 4);
        } else {
          for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i;
            const px = Math.cos(angle) * r.radius * 1.2;
            const py = Math.sin(angle) * r.radius * 1.2;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();

        ctx.restore(); // end bob offset

        // 3. Weapon (Top Layer)
        ctx.save();
        ctx.fillStyle = '#d1d5db';
        if (r.weaponType === 'blaster') {
          ctx.fillRect(r.radius - 2, -4, 10, 3);
          ctx.fillRect(r.radius - 2, 1, 10, 3);
        } else if (r.weaponType === 'plasma') {
          ctx.fillRect(r.radius - 4, -5, 8, 10);
          ctx.fillStyle = '#3B82F6';
          ctx.fillRect(r.radius, -3, 6, 6);
        } else if (r.weaponType === 'gauss') {
          ctx.fillRect(r.radius - 2, -2, 16, 4);
        } else {
          ctx.fillRect(r.radius - 2, -2, 12, 4);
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

      reqRef.current = requestAnimationFrame(loop);
    };

    reqRef.current = requestAnimationFrame(loop);

    // ── Persistencia emocional cada 10s ──────────────────────────────────
    const persistInterval = setInterval(() => {
      const snapshot: Record<string, object> = {};
      Object.values(simRobotsRef.current).forEach(r => {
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
      Object.values(simRobotsRef.current).forEach(r => {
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
