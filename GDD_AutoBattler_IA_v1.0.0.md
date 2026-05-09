# GDD — Auto-Battler IA
### "Arquitecto de Nucleos" — Game Design Document Tecnico
> **v1.0.0** · Commit `f2f6734` · 2026-04-18  
> *Formato de version: SemVer MAJOR.MINOR.PATCH — ver Changelog interno para detalles de cambios entre versiones*

---

## INDICE

0. [Glosario de Terminos](#0-glosario)
1. [Vision General del Proyecto](#1-vision-general)
2. [Arquitectura Tecnica](#2-arquitectura-tecnica)
3. [Flujo de Estado del Juego](#3-flujo-de-estado)
4. [El Garaje Modular — Setup Screen](#4-el-garaje-modular)
5. [Sistema de Piezas (PARTS_DB)](#5-sistema-de-piezas)
6. [Economia: Fragmentos de Datos](#6-economia)
7. [El Motor de Arena (Arena.tsx)](#7-el-motor-de-arena)
8. [Sistema de IA — Cerebros Adaptativos](#8-ia-cerebros-adaptativos)
9. [Sistema de Habilidades (AbilityPool)](#9-sistema-de-habilidades)
10. [Motor de Combos](#10-motor-de-combos)
11. [Generacion Procedural de Mapas](#11-generacion-de-mapas)
12. [Sistema de Biomas Visuales](#12-biomas-visuales)
13. [Fisicas y Combate](#13-fisicas-y-combate)
14. [Sistema de Logging y Post-Batalla](#14-post-batalla)
15. [Efectos Visuales](#15-efectos-visuales)
16. [Grabacion de Partidas](#16-grabacion)
17. [Persistencia en LocalStorage](#17-persistencia)
18. [Modos de Juego](#18-modos-de-juego)
19. [Roadmap y Proximas Iteraciones](#19-roadmap)
20. [Testing y Herramientas de Debug](#20-testing-debug)

---

## 0. Glosario de Terminos

| Sigla | Termino completo | Definicion |
|-------|-----------------|------------|
| **OVR** | Overload | Recurso de habilidades (0-100). Cada habilidad consume una cantidad de OVR al usarse. Se regenera pasivamente cada frame. |
| **TTC** | Time to Contact | Tiempo estimado hasta que un proyectil impacta = distancia / velocidad. Usado por AIBrain para priorizar amenazas. |
| **LOS** | Line of Sight | Linea de vision despejada entre robot y enemigo. Se calcula con geometria line-vs-rectangle contra obstaculos. |
| **FD** | Fragmentos de Datos | Moneda unica del juego. Se obtienen por victorias y se gastan en el Workshop. |
| **CD** | Cooldown | Tiempo de recarga de una habilidad, medido en frames (a 60fps). |
| **SPD** | Speed | Velocidad base de movimiento del robot, multiplicada por modificadores de terreno y habilidades. |
| **DMG** | Damage | Dano base por disparo, determinado por el arma equipada. |
| **HP** | Health Points | Puntos de vida. Base 100 + bonus de piezas de SISTEMA. |
| **EVA** | Evasion | Probabilidad/destreza de esquiva (0.0 - 1.0). Afecta distancia de reaccion y patrones de movimiento defensivo. |
| **AGR** | Aggressiveness | Agresividad (0.0 - 1.0). Determina frecuencia de disparo, distancia de engagement y decisiones ofensivas de la IA. |
| **LCG** | Linear Congruential Generator | Algoritmo de generacion de numeros pseudoaleatorios con semilla reproducible. Usado para la generacion procedural de mapas. |
| **FFA** | Free For All | Modo de juego "todos contra todos" sin equipos. |
| **LOS** | Line of Sight | (Ya definido arriba) |
| **SemVer** | Semantic Versioning | Esquema de versionado MAJOR.MINOR.PATCH. MAJOR = cambios rupturistas, MINOR = nuevas features, PATCH = fixes. |

---

## 1. Vision General

**Auto-Battler IA** es un juego de simulacion tactica en el que el jugador configura robots modulares y los despliega en arenas de combate generadas proceduralmente. La diferencia central: **la IA aprende** entre batallas usando un sistema de Q-Learning heuristico.

### Stack Tecnologico
| Capa | Tecnologia |
|------|-----------|
| Framework | **React 18** + **TypeScript** |
| Build Tool | **Vite** |
| Renderizado | **Canvas 2D API** (sin WebGL) |
| Persistencia | **LocalStorage** del navegador |
| Iconos | **Lucide React** |
| Video | **MediaRecorder API** + **file-saver** |

### Pilares del Diseno
1. **Modularidad** — Cada robot se construye con 3 piezas intercambiables
2. **Aprendizaje Real** — Las IAs ajustan sus pesos entre batallas (Q-Learning)
3. **Generacion Procedural** — Cada mapa es unico, generado con semilla reproducible
4. **Reactividad Tactica** — La IA reacciona a amenazas, HP, distancias y combos

---

## 2. Arquitectura Tecnica

```
src/
├── App.tsx                  ← Controlador maestro de estado global
├── types.ts                 ← 389 lineas de tipos TypeScript (toda la ontologia del juego)
├── constants.ts             ← Configuraciones base: ROBOT_CONFIGS, WEAPONS, PROTECTIONS, BIOMES
├── main.tsx                 ← Entry point React
│
├── components/
│   ├── Arena.tsx            ← Motor de simulacion (~2300 lineas, Canvas 2D)
│   ├── SetupScreen.tsx      ← Garaje modular de configuracion
│   ├── Dashboard.tsx        ← Contenedor principal durante la batalla
│   ├── Workshop.tsx         ← Taller de modificacion de blueprints
│   ├── RobotCarousel.tsx    ← Selector visual de robots
│   ├── PartsSelectorModal.ts← Modal para elegir piezas
│   ├── LivePreviewPanel.tsx ← Vista previa en tiempo real de stats
│   ├── AIVisualizer.tsx     ← Visualizador del cerebro IA (debug)
│   ├── ActiveConfigPanel.tsx← Panel de configuracion activa
│   ├── BattleHistoryPanel.tsx← Historial de batallas
│   ├── PostBattleStats.tsx  ← Estadisticas post-batalla
│   └── PostBattleAdviceModal.tsx← Modal de consejos de derrota
│
├── ai/
│   ├── AbilityPool.ts       ← Catalogo de 15 habilidades disponibles
│   ├── AdaptiveDecider.ts   ← Motor de decision con Q-Learning
│   ├── ComboEngine.ts       ← Evaluador de combos situacionales
│   ├── ComboExecutor.ts     ← Ejecutor frame-a-frame de combos
│   └── ComboSynthesizer.ts  ← Generador procedural de combos por robot
│
├── data/
│   └── partsData.ts         ← PARTS_DB: 13 piezas con stats y habilidades innatas
│
└── utils/
    ├── AIBrain.ts           ← Cerebro de reaccion tactica y evaluacion de amenazas
    ├── AdaptiveDecider.ts   ← (referenciado desde ai/)
    ├── AdviceEngine.ts      ← Generador de consejos post-derrota
    ├── BattleHistoryManager.ts← Gestor de historial en localStorage
    ├── BattleLogger.ts      ← Logger de eventos de batalla con throttle
    ├── buildRobot.ts        ← Constructor de RobotBuild desde piezas
    ├── LevelGenerator.ts    ← Generador procedural de mapas tacticos
    └── VisualEffects.ts     ← Funciones de renderizado de efectos especiales
```

---

## 3. Flujo de Estado

El juego opera con un **enum de 4 estados** controlado desde `App.tsx`:

```
GameState = 'setup' | 'playing' | 'gameover' | 'workshop' | 'history'
```

### Diagrama de Flujo

```
[setup] ──→ [playing] ──→ [gameover]
   ↑              |            |
   |              |     [PostBattleModal]
   |              |       ↙        ↘
   |         [workshop]  [Retry]  [Garage]
   |              |
   └──────────────┘
```

### Responsabilidades de App.tsx
- Mantiene `dataShards` (moneda del juego) — persiste en localStorage
- Mantiene `playerInventory` (piezas desbloqueadas) — persiste en localStorage
- Mantiene `customConfigs` (blueprints personalizados) — persiste en localStorage
- Mantiene `sessionConfig` (robot seleccionado + modo de juego) — persiste en sesion React
- Gestiona el **ciclo de recompensa**: victoria = +50..100 shards, derrota = modal de consejos
- Guarda los "cerebros" IA en localStorage al terminar cada batalla

---

## 4. El Garaje Modular (SetupScreen)

El SetupScreen es el **hub pre-batalla**. Aqui el jugador configura su robot antes de desplegarlo.

### Fases de la pantalla Setup

#### 4.1 Seleccion de Robot (RobotCarousel)
- Carrusel horizontal con todos los robots disponibles: base + personalizados
- Los robots base son: **Tanque Pesado**, **Agil Francotirador**, **Unidad Estandar**
- Los custom configs se anaden al mismo array con `useMemo`
- Al seleccionar un robot, se construye un `RobotBuild` via `buildRobot()`

#### 4.2 Build System — Slots Visuales
Cada robot tiene **3 slots modificables** en el UI:

| Slot | Piezas disponibles | Afecta |
|------|-------------------|--------|
| `SISTEMA` | 3 estandar + 3 epicas | HP + habilidad de sistema |
| `ARMA` | 3 estandar + 1 epica | Dano + tipo de proyectil |
| `MOVIMIENTO` | 3 estandar + 1 epico | Velocidad + radio fisico |

Cuando el jugador hace click en un slot, se abre el `PartsSelectorModal` que muestra todas las piezas de ese tipo disponibles en `PARTS_DB`.

#### 4.3 Telemetria en Tiempo Real (LivePreviewPanel)
Mientras el jugador modifica slots, el panel de **Telemetria** actualiza instantaneamente:
- `HP` = 100 base + suma de `stats.hp` de todas las piezas
- `DMG` = valor del arma equipada
- `EVA` = promedio de `stats.eva` entre las piezas que lo definen
- `AGR` = promedio de `stats.agr`
- Lista de **habilidades activas** derivadas de las piezas equipadas

Esto usa `buildRobot()` de `utils/buildRobot.ts`:

```typescript
function buildRobot(id, name, parts): RobotBuild {
  // Suma HP de todas las piezas
  // Toma DMG del arma
  // Promedia EVA y AGR de las piezas que los definen
  // Extrae IDs de habilidades de las activeAbility de cada pieza
  return { id, name, parts, derivedStats, abilities }
}
```

#### 4.4 Acciones del Garaje
- **Guardar Cambios**: Si es robot base → clona automaticamente. Si es custom → sobrescribe
- **Cancelar**: Revierte `build` al estado guardado del robot seleccionado
- **Clonar**: Crea un nuevo custom config con sufijo `(Clon)` y `id: custom_<timestamp>`
- **Eliminar**: Solo disponible para robots custom. Pide confirmacion
- **Desplegar**: Finaliza el build, construye el array de unidades y llama `onDeploy()`

#### 4.5 Sistema de Enemigos Adaptativos (spawnAdaptiveEnemy)
Cuando el jugador hace deploy, el juego genera automaticamente **enemigos que escalan** al presupuesto del jugador:

```typescript
// Si budget >= 300 → Tier Alto (piezas caras)
// Si budget >= 150 → Tier Medio
// Si budget < 150  → Tier Bajo
```

Cada enemigo recibe:
- Piezas aleatorias de su tier
- `aggressiveness` y `evasion` aleatorios (0.3 a 0.9)
- `team: 'team_red'` (o `ffa_X` en modo caos)

---

## 5. Sistema de Piezas (PARTS_DB)

`src/data/partsData.ts` — **13 piezas** con identidad propia.

### Piezas de MOVIMIENTO

| ID | Nombre | SPD | Habilidad Innata | Tipo |
|----|--------|-----|-----------------|------|
| `part_orugas` | Orugas Pesadas | 0.36 | Modo Tanque (PASIVA) — retroceso visual + miniescudo | Estandar |
| `part_bipedo` | Piernas Bipedas | 0.60 | Paso Evasivo (20 OVR) — esquiva lateral corta | Estandar |
| `part_propulsores` | Propulsores a Chorro | 0.84 | Dash Burst (40 OVR) — dash invulnerable con estela | Estandar |
| `part_quantum_thruster` | Motor Cuantico | 1.20 | Salto Cuantico (60 OVR) — teletransporte + onda expansiva | **Epica** |

### Piezas de ARMA

| ID | Nombre | DMG | CD | Habilidad Innata | Tipo |
|----|--------|-----|----|-----------------|------|
| `part_blaster` | Blaster Rapido | 10 | 25 | Sobrecalentamiento (30 OVR) — doble cadencia temporal | Estandar |
| `part_plasma` | Canon de Plasma | 16 | 45 | Nova de Plasma (40 OVR) — proyectil enorme perforante | Estandar |
| `part_gauss` | Rifle Gauss | 25 | 80 | Disparo Perforante (PASIVA) — multiple impacto en linea | Estandar |
| `part_kinetic_cannon` | Canon Cinetico Absoluto | 35 | 60 | Rafaga Cinetica (80 OVR) — proyectil que ralentiza y perfora | **Epica** |

### Piezas de SISTEMA

| ID | Nombre | HP bonus | Habilidad Innata | Tipo |
|----|--------|----------|-----------------|------|
| `part_radar` | Radar Tactico | +80 | Vision Absoluta (PASIVA) — deteccion tras muros | Estandar |
| `part_stasis` | Nucleo de Estasis | +120 | Escudo Estatico (35 OVR) — cupula hexagonal anti-impacto | Estandar |
| `part_overclocker` | Overclocker | +100 | Sobrecarga de Red (50 OVR) — -30% cooldowns por 4s | Estandar |
| `part_chrono_core` | Nucleo Cronos | +150 + EVA 0.3 | Salto Temporal (60 OVR) — invulnerabilidad + teleport breve | **Epica** |
| `part_grav_projector` | Proyector Gravitacional | +200 + AGR 0.2 | Pozo de Gravedad (70 OVR) — atrae entidades cercanas | **Epica** |
| `part_phase_shield` | Escudo de Fase Epico | +180 | Barrera de Fase (50 OVR) — absorbe dano, restaura OVR al romperse | **Epica** |

### Como se conectan las piezas al combate

Cuando el jugador hace **Desplegar**, `SetupScreen.handleDeployUnit()` construye el `playerConfig`:

```typescript
const playerConfig: RobotConfig = {
  ...selectedRobot,
  health: build.derivedStats.hp,      // HP final calculado
  damage: build.derivedStats.dmg,     // Dano del arma
  evasion: build.derivedStats.eva,    // Evasion promediada
  aggressiveness: build.derivedStats.agr,
  robotAbilities: build.abilities,    // ['stasis_shield', 'gauss_pierce', 'stab_mode']
}
```

El array `robotAbilities` es la lista de IDs de habilidades que la IA tendra disponibles en combate.

---

## 6. Economia — Fragmentos de Datos (FD)

**Moneda unica** del juego. Se persiste con `localStorage('dataShards')`.

| Evento | Cambio |
|--------|--------|
| Estado inicial | +500 FD |
| Victoria | +50 a +100 FD (aleatorio) |
| Derrota | ±0 FD |
| Comprar item en Workshop | −precio del item |
| Desmantelar custom robot | +refund (porcentaje del coste) |

### Inventario del Jugador
`localStorage('playerInventory')` guarda los IDs de piezas desbloqueadas.
- Estado inicial: `['prot_light', 'wpn_fast', 'mov_treads']`
- Workshop permite comprar piezas adicionales de `SHOP_CATALOG`

---

## 7. El Motor de Arena (Arena.tsx)

**El corazon del juego.** Arena.tsx es el componente mas grande (~2,300 lineas) y contiene todo el game loop.

### 7.1 Inicializacion

Al montarse el componente:
1. Se crea el canvas y se ajusta al contenedor padre (responsive)
2. Se genera el bioma visual aleatoriamente entre los 3 disponibles
3. Se genera la semilla del mapa (`Math.random() * 999999`)
4. Se llama a `generarMapaTactico()` → obstaculos, waypoints, elementos interactivos
5. Se inicializa el `MediaRecorder` para grabar la partida
6. Se instancian los robots en circulo alrededor del centro
7. Para cada robot: se crea/recupera su `AIBrain` y `AdaptiveDecider`
8. Se carga el registro de combos desde localStorage via `ComboSynthesizer.loadRegistry()`
9. Se dispara el `requestAnimationFrame` loop

### 7.2 Game Loop Principal

```
requestAnimationFrame
  ↓
updateAllUnits(dt)          ← IA, movimiento, disparo
updateProjectiles()         ← Fisica de proyectiles
updateInteractiveElements() ← Vapor, Dunas, Gravity Wells
updateDebris()              ← Escombros de obstaculos destruidos
updateParticles()           ← Sistema de particulas
checkGameOver()             ← Quedan rivales vivos?
renderFrame()               ← Dibuja todo en canvas
```

El loop usa `dt` (delta time en ms) para fisica independiente de framerate.

La IA se evalua cada **16 frames** (aprox. cada ~267ms a 60fps) para evitar sobrecargar el hilo principal. Esto se controla con `aiEvalTimerRef`.

### 7.3 Sistema de Overload (OVR)

La **Sobrecarga** (OVR) es el recurso de habilidades:
- Escala de 0 a 100 puntos
- **Se recarga pasivamente** cada frame: `robot.overload += REGEN_RATE`
- Las habilidades cuestan OVR (entre 10 y 80 puntos)
- La IA no usa una habilidad a menos que tenga suficiente OVR
- Formula de evalacion: `ovrPercent: (robot.overload || 0) / 100`

### 7.4 Zona de Combate (Map Radius)

Existe una **zona activa circular** que hace dano al salir:
- Radio calculado como `Math.min(canvas.width, canvas.height) / 2`
- Al detectar robots fuera, el borde de la zona parpadea
- Se aplica `zoneBorderFlashRef` con throttle de 0.5s para el efecto visual

### 7.5 Disparo y Proyectiles

Cuando un robot tiene linea de vision limpia (`hasClearLOS`) y su cooldown es 0:

```typescript
// Inaccuracy basada en (1 - aggressiveness)
const inaccuracy = (1 - robot.aggressiveness) * 0.15 * (Math.random() - 0.5);
const shootAngle = angleToEnemy + inaccuracy;

// Velocidad por tipo de arma
blaster → projSpeed = 10
plasma  → projSpeed = 6 (8 si es Nova)
gauss   → projSpeed = 16

// Proyectil se anade a projectilesRef
```

Los proyectiles tienen `life` que decrementa cada frame. Al llegar a 0 o colisionar, se desactivan.

---

## 8. IA — Cerebros Adaptativos

El juego implementa **dos clases de IA** que trabajan en paralelo:

### 8.1 AIBrain.ts — Cerebro Reactivo

Responsable de analisis de amenazas en tiempo real y evaluacion de resultados.

#### Analisis de Amenazas
```typescript
analyzeThreats(robot, projectiles): ThreatAnalysis[]
```
- Itera todos los proyectiles activos que **no** son del robot
- Calcula el **Time to Contact (TTC)** = distancia / velocidad
- Solo incluye proyectiles con `dotProduct > 0` (se dirigen hacia el robot)
- Retorna lista ordenada por TTC ascendente (amenaza mas inmediata primero)

#### Evaluacion de Combos Deprecated
```typescript
decideCombo(robot, threats, combos, isAutonomousMode): ComboDefinition | null
```
Este metodo es el sistema legacy de combos. Evalua cada combo activo y le asigna un score basado en:
- Coincidencia de tags con el contexto (survival/anti-swarm/flank/burst)
- `learnedWeight` del combo (se actualiza por Q-Learning)
- `synergyScore` calculado al sintetizar el combo
- Penalizacion por costo OVR vs. OVR disponible

#### Aprendizaje por Resultado
```typescript
evaluateHit(robotId, damage)      // Robot recibio dano pese a usar habilidad defensiva
evaluateEvadedThreat(threatId)    // Proyectil paso sin danar al robot
evaluateComboResult(robot, comboId, 'kill'|'evade'|'interrupted'|'waste'|'lethal')
evaluateAbilityOutcome(abilityId, resultado)
```

Cuando una habilidad defensiva falla (robot recibe dano):
- `bestDodgeDistance += 20` → la IA intentara esquivar antes
- `reactionThreshold += 10` → reacciona con mas anticipacion
- `panicLevel += 0.3` → nivel de panico aumenta

Cuando una evasion es exitosa:
- `bestDodgeDistance -= 10` → distancia optima se calibra
- `panicLevel -= 0.1` → panico disminuye

**Persistencia**: Todo se guarda en `localStorage('brain_{classId}_matrix')`

### 8.2 AdaptiveDecider.ts — Sistema de Decision Principal

Este es el cerebro principal que **decide que habilidad usar** en cada evaluacion de IA.

#### Arquitectura del Decisor

```
evaluateAbilitiesAndChains()
  │
  ├─ 1. Integracion con ComboEngine (evaluateCombos)
  │      → Si hay combo activo, aplica priorityBoost al ability relevante
  │
  ├─ 2. Para cada habilidad disponible:
  │      a. Esta en robotAbilities del robot?
  │      b. ¿Su cooldown es 0?
  │      c. ¿Hay OVR suficiente?
  │      d. matchAbilityContext() → score por tags vs contexto
  │      e. experienceWeight (aprendido)
  │      f. noveltyBonus (+0.25 si nunca se uso)
  │      g. riskPenalty (costo OVR vs OVR disponible)
  │      h. comboBoost (si el ComboEngine lo indica)
  │
  ├─ 3. Filtrar por threshold dinamico:
  │      HP > 40% → threshold = 0.65
  │      HP < 40% → threshold = 0.45
  │      HP < 20% → threshold = 0.30
  │
  ├─ 4. Elegir el candidato con mayor score
  │
  └─ 5. Registrar la accion como "pendiente" para feedback posterior
```

#### matchAbilityContext — Evaluacion de Relevancia Contextual

```typescript
// Tags verificados contra el contexto actual:
'survival'  → hp < 40%                     → +0.4
'burst'     → enemigo visible y cerca       → +0.4
'flank'     → objetivo detras de muro       → +0.5
'anti-swarm'→ > 1 enemigo                   → +0.5
'stealth'   → hp < 30% y enemigos presentes → +0.5
'utility'   → hp < 60%                     → +0.3
'control'   → enemigos muy cerca (<200px)   → +0.4
'mobility'  → enemigo lejano (>400px)       → +0.4
```

#### Aprendizaje del Decisor (Q-Learning Heuristico)

```typescript
evaluateOutcome(robotId, currentContext, didEliminateEnemy)
```

Se llama ~500ms despues de ejecutar la accion. Calcula recompensa:
- +10 si elimino un enemigo
- +10 si habia proyectiles entrantes y no recibio dano
- -5 si recibio dano despues de usar la habilidad
- -2 si uso OVR sin necesidad (no habia proyectiles y no mato)

Actualiza el peso:
```
weight[action] += LEARNING_RATE * (reward - baseline)
LEARNING_RATE = 0.1
```

**Persistencia**: `localStorage('brain_{classId}_weights')`

#### Navegacion Tactica

El `AdaptiveDecider` tambien tiene metodos de navegacion:

```typescript
necesitaCobertura(hpPercent, distanciaEnemigo): boolean
// HP < 50% y distancia > 200px → buscar cobertura
// HP < 20% sin importar distancia → buscar cobertura

elegirWaypointFlanqueo(robotX, robotY, enemigoX, enemigoY, waypoints, wpActualIdx): number
// Prioriza waypoints en angulo opuesto al enemigo (flanqueo)
// Penaliza distancia excesiva
// Retorna indice del mejor waypoint, -1 si ninguno adecuado
```

---

## 9. Sistema de Habilidades (AbilityPool)

`src/ai/AbilityPool.ts` — **15 habilidades** divididas en estandar y epicas.

### Habilidades Estandar (10)

| ID | Nombre | Tipo | OVR | CD | Efecto | Tags |
|----|--------|------|-----|----|--------|------|
| `emp_pulse` | Pulso EMP | Action | 30 | 600f | Radio 150px, stun 90f | anti-swarm, control |
| `grapple_hook` | Gancho de Agarre | Action | 20 | 420f | Rango 300px, pull speed 15 | mobility, flank |
| `diffraction_shield` | Escudo de Difraccion | Modifier | 40 | 900f | -80% dano, 50% reflect | survival |
| `holographic_decoy` | Senuelo Holografico | Action | 25 | 720f | Senuelo con 50 HP por 5s | survival, stealth |
| `kinetic_overload` | Sobrecarga Cinetica | Modifier | 50 | 1200f | x2.5 dano, x1.5 vel por 2s | burst |
| `thermal_camo` | Camuflaje Termico | Modifier | 35 | 800f | 90% invisibilidad, sin aggro por 4s | stealth, flank |
| `slow_field` | Campo de Ralentizacion | Action | 30 | 600f | Radio 200px, 40% slow por 3s | control, anti-swarm |
| `ricochet_shot` | Disparo Ricochet | Action | 15 | 180f | 3 rebotes, x1.5 rango | burst, flank |
| `emergency_repair` | Reparacion de Emergencia | Action | 60 | 1500f | Heal 2/tick × 60 ticks (channelled) | survival, utility |
| `adaptive_fury` | Furia Adaptativa | Modifier | 10 | 300f | x1.8 attack speed por 5s, activa < 30% HP | burst, survival |

### Habilidades Epicas (5)

| ID | Nombre | Tipo | OVR | CD | Efecto | Tags |
|----|--------|------|-----|----|--------|------|
| `temporal_shift` | Salto Temporal | Action | 60 | 600f | Invulnerable + teleport 120px hacia adelante | survival, mobility |
| `gravity_well` | Pozo de Gravedad | Action | 70 | 800f | Crea elemento interactivo que atrae entidades | control, anti-swarm |
| `phase_barrier` | Barrera de Fase | Action | 50 | 500f | PhaseShield 100HP absorbe dano → restaura OVR | survival |
| `kinetic_burst` | Rafaga Cinetica | Action | 80 | 700f | Proyectil special veloz (v=25), dano 35, perfora | burst, anti-swarm |
| `quantum_leap` | Salto Cuantico | Action | 60 | 450f | Teletransporte + onda expansiva quantum_shockwave | mobility, control |

### Habilidades de las Piezas Base (activadas por partes)

Estas son las habilidades del sistema antiguo de "partes", integradas con `robotAbilities`:

| ID | Pieza origen | Implementacion en Arena.tsx |
|----|-------------|---------------------------|
| `stab_mode` | Orugas Pesadas | Visual: `tankRecoilOffset` al disparar |
| `dash_burst` | Propulsores | `isDashing=true`, `dashTimer=20f`, particulas azules |
| `evasive_step` | Bipedo | `isDashing=true`, `dashTimer=10f` |
| `overheat` | Blaster | `overheatTimer=300f`, doble cadencia + proyectiles naranja |
| `plasma_nova` | Plasma | `isNova=true` en el proyectil siguiente |
| `gauss_pierce` | Gauss | Pasiva: ya implementada en el tipo de proyectil |
| `tactical_vision` | Radar | Pasiva: afecta frustracion en `AIBrain` |
| `stasis_shield` | Estasis | `stasisShieldTimer=180f`, renderShieldDome() |
| `overclock` | Overclocker | Reduce cooldowns (logica en Arena) |
| `temporal_shift` | Nucleo Cronos | `isInvulnerable=true`, teleport 120px + after-images |
| `gravity_well` | Proyector Gravitacional | Anade `{type:'gravity_well'}` a interactiveElements |
| `phase_barrier` | Escudo de Fase | `isPhaseShielded=true`, `phaseShieldHp=100` |
| `kinetic_burst` | Canon Cinetico | Proyectil especial: v=25, dmg=35, pierces=true, color cian |
| `quantum_leap` | Motor Cuantico | Teleport a objetivo + crea `quantum_shockwave` element |

---

## 10. Motor de Combos

### 10.1 ComboSynthesizer — Generacion Procedural de Combos

Cuando se carga un robot por primera vez, si no hay combos guardados, `ComboSynthesizer.synthesize()` genera entre **5 y 10 combos unicos**:

```
Para cada combo (max 10 intentos por combo):
  1. Elegir 2-4 pasos aleatorios de allowedActionsForChassis()
  2. Verificar que totalOvrCost <= 100
  3. Verificar isValidCombination (sin conflictos):
     - rock_shield + phase_shift → invalido
     - thermal_camo + emergency_repair → invalido
     - adaptive_fury + emergency_repair → invalido
     - No repetir misma accion consecutivamente (excepto shoot)
  4. Detectar Sinergia Especial:
     - grapple_hook + kinetic_overload → "Impacto Aereo" (bonus burst)
     - holographic_decoy + thermal_camo → "Fantasma Tactico" (bonus stealth)
  5. Generar nombre aleatorio: [Prefijo] + [Sufijo]
     Prefijos: Tactico, Aura, Fenix, Sombra, Tormenta, Acero...
     Sufijos: Veloz, Implacable, Electrica, Vanguardia...
```

Los combos se guardan en `localStorage('brain_{classId}_combos')`.

### 10.2 ComboEngine — Decision Situacional de Combos

`evaluateCombos(robot, enemies, projectiles, dt)` detecta **5 combos situacionales predefinidos**:

#### Vortice Devastador
- **Trigger**: Robot uso `gravity_well` hace < 1.5s Y hay ≥ 2 enemigos cerca (< 200px)
- **Accion siguiente**: `kinetic_burst`
- **Power Window**: 60 frames (1s)
- **Priority Boost**: 1000

#### Salto Depredador
- **Trigger**: Robot uso `quantum_leap` hace < 500ms
- **Efecto**: Ventana de poder pasiva (dano aumentado por 2s)
- **Priority Boost**: 0 (solo marca la ventana)

#### Barrera de Contraataque
- **Trigger**: `phase_barrier` fue usada hace < 5s Y ya no esta activa
- **Accion siguiente**: `kinetic_burst` o `vulcan_salvo` (lo que este disponible)
- **Power Window**: 90 frames (1.5s)
- **Priority Boost**: 800

#### Trampa Temporal
- **Trigger**: `temporal_shift` usado hace < 1s Y hay enemigos cerca
- **Power Window**: 90 frames
- **Priority Boost**: 500

#### Clutch
- **Trigger**: HP < 20% Y OVR > 30%
- **Accion**: `quantum_leap` → `stasis_shield` → lo que haya
- **Power Window**: 120 frames
- **Priority Boost**: 1000

### 10.3 Integracion en AdaptiveDecider

Cuando el `ComboEngine` detecta un combo activo:
1. Anade el `priorityBoost` al score de la habilidad relevante
2. Si hay un `comboLock` activo con timer > 0, su score se multiplica por `+1000` para **forzar la ejecucion**
3. Se establece `targetLockId` al enemigo mas cercano por 120 frames

### 10.4 ComboExecutor — Ejecucion Frame a Frame

`ComboExecutor.process(robot, combo, ...)` ejecuta los pasos del combo secuencialmente.

Cada paso tiene un `ovrCost` y una accion (`shoot`, `defend`, `dodge`, `emp`, etc.). El executor:
1. Verifica si el paso anterior completo
2. Paga el OVR del paso actual
3. Genera el efecto (proyectiles, particulas, etc.)
4. Avanza `currentStepIndex`
5. Al terminar todos los pasos: `isFinished = true`
6. Llama a `brain.evaluateComboResult()` con el resultado

---

## 11. Generacion Procedural de Mapas

`src/utils/LevelGenerator.ts` — Sistema de 5 pasos para generar arenas unicas y reproducibles.

### 11.1 Semilla Reproducible

Usa una implementacion de **LCG (Linear Congruential Generator)**:
```typescript
function crearGenerador(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}
```
**Misma semilla = mismo mapa.** La semilla de sesion es aleatoria pero se puede reproducir.

### 11.2 Grilla Tactica 5×5

El mapa se divide en una grilla de **25 celdas** (5 columnas × 5 filas), cada celda recibe un tipo:

| Tipo | Probabilidad | Reglas especiales |
|------|-------------|------------------|
| `OPEN` | 30% | **Forzado** en los 4 bordes extremos (spawn seguro) |
| `COVER` | 40% | 2-3 elementos de micro-cobertura |
| `CHOKE` | 20% | Pasillo con 2 muros (orientacion aleatoria) |
| `LANDMARK` | 10% | **Solo 1 por mapa**. Ignorado en bordes |

La celda central `(2,2)` siempre es `CHOKE` (punto de conflicto central garantizado).

### 11.3 Generacion de Obstaculos por Celda

**OPEN**: 0 obstaculos (zona despejada)

**COVER**: 2-3 obstaculos pequenos con formas segun bioma:
- Industrial: `barrel` (28×28), `panel` (45×18), `rubble` (35×22)
- Neon: `column` (22×22), `panel` (45×18)
- Desert: `rock` (38×30), `rubble` (35×22)

Los obstaculos de tipo `titanium` son indestructibles. Los de `silicon` tienen HP (40-60) y se pueden destruir.

**CHOKE**: Dos muros (`titanium`, coverValue=0.9) que dejan un corredor de 55-75px de ancho.

**LANDMARK**: Los obstaculos del landmark se generan aparte (ver 11.4).

Limite maximo: **30 obstaculos** totales por rendimiento.

### 11.4 Landmarks — Elementos Unicos por Bioma

Cada bioma tiene su landmark caracteristico:

| Bioma | Landmark | Composicion |
|-------|---------|-------------|
| Industrial | Torre de Tuberias | Nucleo central (column 30×30) + 4 pilares/barrels |
| Neon | Mercado Neon | 4 columnas en esquinas + panel central (destructible) |
| Desert | Canon Erosionado | 4 rocas grandes formando pasillo sinuoso |

### 11.5 Waypoints para la IA Tactica

Se generan automaticamente hasta 12 waypoints:
- **OPEN**: 1 waypoint central con variacion
- **CHOKE**: 2 waypoints en las entradas del pasillo  
- **COVER**: 1 waypoint en esquina (util para flanqueo)

Estos waypoints son consumidos por `AdaptiveDecider.elegirWaypointFlanqueo()` cuando la IA no tiene linea de vision.

### 11.6 Elementos Interactivos

Se generan hasta **3 elementos** interactivos segun el bioma:

| Bioma | Elemento | Radio | Efecto |
|-------|---------|-------|--------|
| Industrial | `vapor` | 50-80px | Hace al robot `isHidden = true` si esta dentro. Los enemigos no pueden apuntar a robots ocultos mas alla de 200px |
| Desert | `duna` | 60-100px | `speedModifier` reduce velocidad al atravesarla |
| Neon | (post-MVP) | — | No implementado aun |

Ademas, las habilidades `gravity_well` y `quantum_leap` anaden elementos dinamicos en tiempo real:
- `gravity_well`: Atrae robots y proyectiles cercanos
- `quantum_shockwave`: Onda expansiva repelente tras un Salto Cuantico

---

## 12. Biomas Visuales

3 biomas implementados en `constants.ts` → `VISUAL_BIOMES`:

### Industrial
- **Floor**: `#111827` (gray-950)
- **Grid**: `#1f2937` (gray-800)
- **Glow**: `#3b82f6` (azul)
- **Particles**: `#fbbf24` (ambar — chispas)
- **Wall Type**: plated
- **Floor Pattern**: grid
- **Ambient Effect**: steam (zonas de vapor)
- **Decorations**: pipe, bolt, oil_stain

### Neon City
- **Floor**: `#020617` (slate-950)
- **Grid**: `#1e1b4b` (indigo-950)
- **Glow**: `#f472b6` (pink-400)
- **Particles**: `#f472b6` (rosa)
- **Wall Type**: cyber
- **Floor Pattern**: tiles
- **Ambient Effect**: rain
- **Decorations**: cable, hologram, trash

### Zona Arida
- **Floor**: `#451a03` (orange-950)
- **Grid**: `#78350f` (orange-900)
- **Glow**: `#f59e0b` (ambar)
- **Particles**: `#f59e0b`
- **Wall Type**: organic
- **Floor Pattern**: cracks
- **Ambient Effect**: sandstorm
- **Decorations**: rock, crack, bone

---

## 13. Fisicas y Combate

### 13.1 Movimiento de Robots

Cada frame, `updateUnit()` calcula:

1. **Target Finding** → `findTarget()` elige el enemigo mas cercano (respetando teams y `isHidden`)
2. **Line of Sight Check** → `checkLineOfSight()` geometry (line vs rectangle)
3. **Navegacion segun estado**:
   - **Sin LOS** → Frustracion++, si > 20 frames: elegir waypoint de flanqueo
   - **LOS + HP bajo** → Buscar cobertura lateralmente
   - **Combate estandar** → Mantener distancia optima = `100 + (evasion * 200) - (aggressiveness * 100)`
4. **Aplicar velocidad** = `robot.speed × speedMult × robotSpeedModifier (terrain)`

### 13.2 Colision Robot-Obstaculo

`resolveCollision(robot, obstacle)`:
- Encuentra el punto mas cercano del obstaculo al robot
- Si hay penetracion: empuja el robot en direccion normal
- Maneja el caso `distance = 0` pushando hacia la derecha

### 13.3 Colision Proyectil-Robot

Por cada proyectil activo, verifica distancia circular a cada robot:
- Si `dist < robot.radius + proj.radius` → impacto
- Aplica dano respetando `stasisShieldTimer` (absorbe 1 impacto)
- Aplica dano respetando `phaseShieldHp` (la Phase Barrier absorbe hasta agotar su HP)
- Si el robot tiene `isInvulnerable = true` → no dano
- Genera particulas de impacto
- Activa `damageFlashTimer` para efecto visual de dano

### 13.4 Colision Proyectil-Obstaculo

- Si el obstaculo es `isDestructible` (silicon): reduce `obs.hp`
- Si `obs.hp <= 0`: se elimina el obstaculo y se generan `Debris` (escombros voladores)
- Si no es destructible: el proyectil se desactiva (a menos que `pierces = true`)

### 13.5 Deteccion de Game Over

```typescript
const survivors = allUnits.filter(u => u.currentHealth > 0);
// ¿Gano un equipo unico?
const teams = new Set(survivors.map(u => u.team));
if (teams.size === 1 || survivors.length <= 1) → GameOver
```

---

## 14. Post-Batalla — Logging y Aprendizaje

### 14.1 BattleLogger

Instanciado al inicio de cada batalla. Registra eventos con throttle (max 10/s por robot):

| Evento | Trigger |
|--------|---------|
| `ability_use` | Robot usa una habilidad (con `detail` = nombre) |
| `damage_dealt` | Robot inflige dano (con `value`) |
| `damage_taken` | Robot recibe dano (con `value`) |
| `kill` | Robot elimina a otro |
| `death` | Robot es eliminado |

Al terminar la batalla, `getSummary()` agrega todos los eventos en un `BattleSummary`.

### 14.2 BattleHistoryManager

Guarda hasta N batallas en `localStorage('battleHistory')`. Permite al jugador ver el historial completo en `BattleHistoryPanel`.

### 14.3 AdviceEngine — Consejos Post-Derrota

Solo se activa en **derrota**. Analiza el `BattleSummary` y genera hasta 3 consejos:

| Condicion | Consejo | Categoria |
|-----------|---------|-----------|
| `damageDealt < 50` | Equipar Plasma o Gauss | pieza |
| `damageTaken > 150` | Equipar Estasis u Orugas | pieza |
| `OVR efficiency < 1.0` | Reducir costes, usar Overclocker | tactica |
| `abilitiesUsed = 0` | Verificar OVR o activar Autonomo | habilidad |
| `durationSeconds < 40` | Mejorar HP o usar Propulsores | tactica |

El `PostBattleAdviceModal` ofrece dos opciones:
- **[Ir al Garaje]** → `handleRestart()` → vuelve a setup
- **[Reintentar]** → `handleRetryFromAdvice()` → reutiliza el mismo `activeUnitsConfig` (misma batalla instantaneamente)

---

## 15. Efectos Visuales

`src/utils/VisualEffects.ts` — Funciones de renderizado especificas de habilidades:

### renderDashTrail
- Activo cuando `isDashing = true` o `dashTimer > 0`
- Genera 3 particulas azules (`#3b82f6`) por frame con vida corta
- Crea estela de fuego de propulsores

### renderPlasmaNova
- Dibuja el proyectil de Nova de Plasma
- Radio doble (8px vs 4px normal)
- Color `#a855f7` (purple) con glow `#d946ef` (fuchsia)
- `shadowBlur = 20`

### renderOverheat
- Activo cuando `overheatTimer > 0`
- Brillo naranja alrededor del canon del robot
- `shadowBlur = 15`, color `#f97316`

### renderShieldDome
- Activo cuando `stasisShieldTimer > 0`
- Dibuja hexagono (panal de abeja)
- `color = #06b6d4` (cyan), relleno semitransparente
- Lineas internas del panal

### renderTankRecoil
- Aplica `ctx.translate()` con el offset almacenado en `tankRecoilOffset`
- Crea efecto visual de retroceso al disparar con Orugas

### Sistema de Particulas (global)
- Pool de particulas en `particlesRef.current`
- Cada particula tiene: posicion, velocidad, `life`, `decay`, color, tamano
- Se actualizan cada frame: `life -= decay`, se eliminan cuando `life <= 0`

### Floating Texts
- Textos flotantes efimeros (nombre de habilidad, dano, etc.)
- Suben gradualmente y se desvanecen con `life`
- Ejemplo: `Nova de Plasma` en color `#c084fc`

### Bounce Sparks & Trails
- Al detectar un proyectil que rebota en una surface
- `bounceSparkRef`: chispas en el punto de impacto
- `bounceTrailRef`: linea de la trayectoria post-rebote

---

## 16. Grabacion de Partidas

Implementado con **MediaRecorder API** + **file-saver**.

```typescript
const stream = canvas.captureStream(30); // 30fps
const mimeType = 'video/webm;codecs=vp9' (o fallback a vp8/webm)
const recorder = new MediaRecorder(stream, { videoBitsPerSecond: 2_500_000 })

recorder.ondataavailable → acumula chunks
recorder.onstop → Blob → saveAs(`batalla_${timestamp}.webm`)
```

- Se inicia automaticamente al comienzo de cada batalla
- Chunk cada 1 segundo (mas estable que intervalos cortos)
- Al terminar la batalla (game over o desmontaje del componente):
  - `yaGuardadoRef` previene doble descarga
  - Si el blob > 1KB → se descarga automaticamente con nombre con timestamp
  - Formato: `batalla_2026-04-17_20-30-15.webm`

---

## 17. Persistencia en LocalStorage

Mapa completo de todas las claves utilizadas:

| Clave | Contenido | Quien la gestiona |
|-------|-----------|------------------|
| `dataShards` | numero entero | App.tsx |
| `playerInventory` | string[] de IDs de piezas | App.tsx |
| `customBlueprints` | RobotConfig[] | App.tsx |
| `battleHistory` | BattleSummary[] | BattleHistoryManager |
| `brain_{classId}` | `{aggressiveness, evasion}` | App.tsx (legacy) |
| `brain_{classId}_matrix` | AIReactionWeights | AIBrain |
| `brain_{classId}_weights` | `{weights, usageCount}` | AdaptiveDecider |
| `brain_{classId}_combos` | ComboDefinition[] | ComboSynthesizer / AIBrain |

---

## 18. Modos de Juego

Configurados en `SetupScreen` antes del deploy:

### Duelo 1v1 (duel)
- 2 robots: jugador (`team_blue`) vs 1 enemigo adaptativo (`team_red`)
- Modo mas simple para aprender mecanicas

### Caos Total — FFA (chaos)
- 4 robots: jugador (`ffa_player`) vs 3 enemigos (`ffa_1`, `ffa_2`, `ffa_3`)
- Sin equipos: todos contra todos
- Victoria si el jugador es el ultimo en pie

### Peloton 3v3 (squad)
- 6 robots: jugador + 2 clones (`team_blue`) vs 3 enemigos (`team_red`)
- Los clones del jugador usan la misma configuracion pero con IDs distintos
- Victoria cuando el equipo rojo es eliminado completamente

---

## 19. Roadmap y Proximas Iteraciones

Este roadmap organiza las proximas funcionalidades por prioridad y complejidad estimada.

### Fase 1 — Balanceo y Pulido (v1.1.x)
| Item | Prioridad | Complejidad | Notas |
|------|-----------|-------------|-------|
| Balanceo de habilidades epicas | Alta | Media | `kinetic_burst` (80 OVR) y `quantum_leap` (60 OVR) necesitan ajuste de costes |
| Implementar elementos interactivos del bioma Neon | Alta | Baja | Pendiente desde MVP — efecto `rain` con impacto en visibilidad |
| Revisar scaling de enemigos adaptativos | Media | Baja | Los enemigos Tier Alto son demasiado predecibles |
| Sonido de habilidades faltantes | Media | Media | 7 de 15 habilidades no tienen SFX asignado |

### Fase 2 — Nuevas Features (v1.2.x)
| Item | Prioridad | Complejidad | Notas |
|------|-----------|-------------|-------|
| Nuevo bioma: Neon Interactivo | Alta | Alta | Elementos destructibles, neon dinamico, landmark activo |
| Sistema de logros/desafios | Media | Media | "Gana 5 veces sin usar habilidades", etc. |
| Replay viewer para grabaciones WebM | Media | Media | UI para reproducir `batalla_*.webm` sin salir del juego |
| Exportar/importar blueprints (JSON) | Baja | Baja | Compartir builds entre jugadores |

### Fase 3 — Expansion de IA (v1.3.x)
| Item | Prioridad | Complejidad | Notas |
|------|-----------|-------------|-------|
| AIBrain v2 — prediccion de movimiento | Media | Alta | Los proyectiles actuales no lideran al enemigo |
| Memoria de combate entre sesiones | Media | Alta | La IA deberia recordar builds del jugador |
| Dificultad adaptativa global | Baja | Media | Escalar agresividad enemiga segun win-rate del jugador |

### Backlog — Ideas a evaluar
- [ ] Modo espectador con camara libre
- [ ] Torneo automatico IA-vs-IA sin intervencion del jugador
- [ ] Editor de mapas manual (fijar semilla + editar grilla 5x5)
- [ ] Multiplayer local (2 jugadores en mismo teclado/pantalla)

---

## 20. Testing y Herramientas de Debug

El proyecto incluye varias herramientas para facilitar el desarrollo, testing y depuracion.

### 20.1 Componentes de Visualizacion

#### AIVisualizer.tsx
Ubicacion: `src/components/AIVisualizer.tsx`

Panel de debug que se renderiza **solo en modo desarrollo** (`import.meta.env.DEV`). Muestra en tiempo real:
- **Estado actual** del AIBrain (amenazas detectadas, nivel de panico, distancia de esquiva optima)
- **Pesos Q-Learning** del AdaptiveDecider para cada habilidad disponible
- **Combo activo** (si hay uno en ejecucion) con paso actual y timer restante
- **Decisiones frame a frame** con score de cada habilidad evaluada

Como activarlo:
```typescript
// En Arena.tsx o Dashboard.tsx
{import.meta.env.DEV && <AIVisualizer robotId={activeRobot.id} />}
```

### 20.2 Flags de Desarrollo

Flags disponibles en `constants.ts` o via `localStorage`:

| Flag | Tipo | Efecto |
|------|------|--------|
| `DEBUG_AI_DECISIONS` | `boolean` | Loguea en consola cada decision de IA con score detallado |
| `DEBUG_RENDER_WAYPOINTS` | `boolean` | Dibuja waypoints de navegacion en el canvas (circulos magenta) |
| `DEBUG_RENDER_LOS` | `boolean` | Traza lineas de vision verdes (LOS ok) y rojas (bloqueado) |
| `DISABLE_AI_LEARNING` | `boolean` | Las IAs no actualizan pesos entre batallas (para testing reproducible) |
| `INSTANT_OVR_REGEN` | `boolean` | OVR se regenera 10x mas rapido (para testing de habilidades) |

Activacion via consola del navegador:
```javascript
// Ejemplos de uso en consola durante una batalla
localStorage.setItem('DEBUG_AI_DECISIONS', 'true');
localStorage.setItem('DEBUG_RENDER_LOS', 'true');
// Recargar pagina para aplicar cambios
```

### 20.3 Comandos de Consola (Debug Shell)

En modo desarrollo, el objeto `window.DEBUG` expone funciones utilitarias:

```javascript
// En consola del navegador (solo en dev)
window.DEBUG.getBrainState('player')     // Dump completo del cerebro del jugador
window.DEBUG.getBrainState('enemy_0')    // Dump del primer enemigo
window.DEBUG.forceAbility('emp_pulse')   // Forzar uso de habilidad en siguiente tick
window.DEBUG.setOVR(100)                 // Setear OVR a 100 para el robot del jugador
window.DEBUG.killAllEnemies()            // Eliminar todos los enemigos (test game over)
window.DEBUG.spawnObstacle('barrel', x, y) // Spawnear obstaculo en coordenadas
window.DEBUG.setBiome('neon')            // Forzar bioma en proxima batalla
window.DEBUG.exportBattleLog()           // Descargar battleLog como JSON
window.DEBUG.resetAllBrains()            // Limpiar todos los localStorage de IA
```

### 20.4 Testing Manual Recomendado

| Escenario | Pasos | Resultado Esperado |
|-----------|-------|-------------------|
| IA aprende a esquivar | 1. Usar build con `evasive_step` + `diffraction_shield`. 2. Perder 3 veces contra Blaster. 3. Ganar la 4ta. | La IA deberia usar `evasive_step` antes en la 4ta batalla |
| Combo Vortice Devastador | 1. Equipar `gravity_well` + `kinetic_burst`. 2. Jugar modo FFA con 3 enemigos. | El combo deberia activarse cuando >=2 enemigos esten cerca post-gravity_well |
| Destruccion de obstaculos | 1. Equipar Gauss + Overclocker. 2. Disparar a obstaculos `silicon`. | Obstaculos deberian destruirse en 2-3 impactos y generar escombros |
| Grabacion WebM | 1. Jugar batalla completa. 2. Esperar game over. | Deberia descargarse archivo `batalla_YYYY-MM-DD_HH-mm-ss.webm` automaticamente |
| Persistencia de shards | 1. Ganar batalla (+50-100 FD). 2. Refrescar pagina. | Los FD deberian mantenerse (ver localStorage `dataShards`) |

### 20.5 Performance Budgets

| Metrica | Target | Herramienta de medicion |
|---------|--------|------------------------|
| Frame time | < 16.6ms (60fps) | `performance.now()` en game loop |
| Evaluacion IA | < 2ms cada 16 frames | Timer interno `aiEvalTimerRef` |
| Renderizado canvas | < 10ms por frame | Chrome DevTools → Performance |
| Memoria | < 50MB heap | Chrome DevTools → Memory |
| Tiempo de carga inicial | < 3s | Lighthouse / Network tab |

---

## Estado Actual del Proyecto — Lo que Funciona

| Sistema | Estado |
|---------|--------|
| Garaje modular — 3 slots + telemetria | Completo |
| 13 piezas con habilidades innatas | Completo |
| 15 habilidades en AbilityPool | Definidas |
| 8 habilidades con efecto real en Arena | Implementadas |
| Motor de combate Canvas 2D | Completo |
| Fisica de proyectiles y colisiones | Completo |
| Generacion procedural de mapas (5×5) | Completo |
| 3 biomas con landmarks unicos | Completo |
| Waypoints de navegacion IA | Completo |
| Elementos interactivos (vapor, dunas) | Completo |
| AIBrain — analisis de amenazas (TTC) | Completo |
| AdaptiveDecider — Q-Learning heuristico | Completo |
| ComboEngine — 5 combos situacionales | Completo |
| ComboSynthesizer — generacion procedural | Completo |
| ComboExecutor — ejecucion frame a frame | Completo |
| Persistencia en localStorage (7 claves) | Completo |
| Economia de Fragmentos de Datos | Completo |
| 3 modos de juego (1v1, FFA, 3v3) | Completo |
| Sistema de recompensas por victoria | Completo |
| AdviceEngine — consejos post-derrota | Completo |
| BattleLogger — historial de batallas | Completo |
| Grabacion de partida en WebM | Completo |
| Efectos visuales (dash, plasma, shield) | Completo |
| Modo Autonomo de IA | Completo |
| Enemigos adaptativos escalables | Completo |
| Line of Sight + flanqueo inteligente | Completo |
| Obstaculos destructibles | Completo |
| Garage History Panel | Completo |

---

*Documento generado automaticamente por analisis de codigo fuente — Auto-Battler IA v1.0.0*
