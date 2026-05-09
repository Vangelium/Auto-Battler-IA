# 📘 GDD — Auto-Battler IA
### "Arquitecto de Núcleos" — Game Design Document Técnico
> Versión 1.0 · Análisis del commit `f2f6734` · Abril 2026

---

## ÍNDICE

1. [Visión General del Proyecto](#1-visión-general)
2. [Arquitectura Técnica](#2-arquitectura-técnica)
3. [Flujo de Estado del Juego](#3-flujo-de-estado)
4. [El Garaje Modular — Setup Screen](#4-el-garaje-modular)
5. [Sistema de Piezas (PARTS_DB)](#5-sistema-de-piezas)
6. [Economía: Fragmentos de Datos](#6-economía)
7. [El Motor de Arena (Arena.tsx)](#7-el-motor-de-arena)
8. [Sistema de IA — Cerebros Adaptativos](#8-ia-cerebros-adaptativos)
9. [Sistema de Habilidades (AbilityPool)](#9-sistema-de-habilidades)
10. [Motor de Combos](#10-motor-de-combos)
11. [Generación Procedural de Mapas](#11-generación-de-mapas)
12. [Sistema de Biomas Visuales](#12-biomas-visuales)
13. [Físicas y Combate](#13-físicas-y-combate)
14. [Sistema de Logging y Post-Batalla](#14-post-batalla)
15. [Efectos Visuales](#15-efectos-visuales)
16. [Grabación de Partidas](#16-grabación)
17. [Persistencia en LocalStorage](#17-persistencia)
18. [Modos de Juego](#18-modos-de-juego)

---

## 1. Visión General

**Auto-Battler IA** es un juego de simulación táctica en el que el jugador configura robots modulares y los despliega en arenas de combate generadas proceduralmente. La diferencia central: **la IA aprende** entre batallas usando un sistema de Q-Learning heurístico.

### Stack Tecnológico
| Capa | Tecnología |
|------|-----------|
| Framework | **React 18** + **TypeScript** |
| Build Tool | **Vite** |
| Renderizado | **Canvas 2D API** (sin WebGL) |
| Persistencia | **LocalStorage** del navegador |
| Iconos | **Lucide React** |
| Video | **MediaRecorder API** + **file-saver** |

### Pilares del Diseño
1. **Modularidad** — Cada robot se construye con 3 piezas intercambiables
2. **Aprendizaje Real** — Las IAs ajuran sus pesos entre batallas (Q-Learning)
3. **Generación Procedural** — Cada mapa es único, generado con semilla reproducible
4. **Reactividad Táctica** — La IA reacciona a amenazas, HP, distancias y combos

---

## 2. Arquitectura Técnica

```
src/
├── App.tsx                  ← Controlador maestro de estado global
├── types.ts                 ← 389 líneas de tipos TypeScript (toda la ontología del juego)
├── constants.ts             ← Configuraciones base: ROBOT_CONFIGS, WEAPONS, PROTECTIONS, BIOMES
├── main.tsx                 ← Entry point React
│
├── components/
│   ├── Arena.tsx            ← Motor de simulación (~2300 líneas, Canvas 2D)
│   ├── SetupScreen.tsx      ← Garaje modular de configuración
│   ├── Dashboard.tsx        ← Contenedor principal durante la batalla
│   ├── Workshop.tsx         ← Taller de modificación de blueprints
│   ├── RobotCarousel.tsx    ← Selector visual de robots
│   ├── PartsSelectorModal.tsx← Modal para elegir piezas
│   ├── LivePreviewPanel.tsx ← Vista previa en tiempo real de stats
│   ├── AIVisualizer.tsx     ← Visualizador del cerebro IA (debug)
│   ├── ActiveConfigPanel.tsx← Panel de configuración activa
│   ├── BattleHistoryPanel.tsx← Historial de batallas
│   ├── PostBattleStats.tsx  ← Estadísticas post-batalla
│   └── PostBattleAdviceModal.tsx← Modal de consejos de derrota
│
├── ai/
│   ├── AbilityPool.ts       ← Catálogo de 15 habilidades disponibles
│   ├── AdaptiveDecider.ts   ← Motor de decisión con Q-Learning
│   ├── ComboEngine.ts       ← Evaluador de combos situacionales
│   ├── ComboExecutor.ts     ← Ejecutor frame-a-frame de combos
│   └── ComboSynthesizer.ts  ← Generador procedural de combos por robot
│
├── data/
│   └── partsData.ts         ← PARTS_DB: 13 piezas con stats y habilidades innatas
│
└── utils/
    ├── AIBrain.ts           ← Cerebro de reacción táctica y evaluación de amenazas
    ├── AdaptiveDecider.ts   ← (referenciado desde ai/)
    ├── AdviceEngine.ts      ← Generador de consejos post-derrota
    ├── BattleHistoryManager.ts← Gestor de historial en localStorage
    ├── BattleLogger.ts      ← Logger de eventos de batalla con throttle
    ├── buildRobot.ts        ← Constructor de RobotBuild desde piezas
    ├── LevelGenerator.ts    ← Generador procedural de mapas tácticos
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
- Mantiene `sessionConfig` (robot seleccionado + modo de juego) — persiste en sesión React
- Gestiona el **ciclo de recompensa**: victoria = +50..100 shards, derrota = modal de consejos
- Guarda los "cerebros" IA en localStorage al terminar cada batalla

---

## 4. El VIVERO — Zona de Incubación Táctica

El VIVERO es el **hub pre-batalla**, un hangar biotecnológico donde las IAs "existen" entre combates. No es solo un menú, sino un **Sandbox Pasivo** (`IncubatorArena.tsx`) donde los robots patrullan, prueban armas y exhiben comportamientos dictados por sus rasgos psicológicos en tiempo real.

### Fases de la pantalla Setup

#### 4.1 Selección de Robot (RobotCarousel)
- Carrusel horizontal con todos los robots disponibles: base + personalizados
- Los robots base son: **Tanque Pesado**, **Ágil Francotirador**, **Unidad Estándar**
- Los custom configs se añaden al mismo array con `useMemo`
- Al seleccionar un robot, se construye un `RobotBuild` via `buildRobot()`

#### 4.2 Build System — Slots Visuales
Cada robot tiene **3 slots modificables** en el UI:

| Slot | Piezas disponibles | Afecta |
|------|-------------------|--------|
| `SISTEMA` | 3 estándar + 3 épicas | HP + habilidad de sistema |
| `ARMA` | 3 estándar + 1 épica | Daño + tipo de proyectil |
| `MOVIMIENTO` | 3 estándar + 1 épico | Velocidad + radio físico |

Cuando el jugador hace click en un slot, se abre el `PartsSelectorModal` que muestra todas las piezas de ese tipo disponibles en `PARTS_DB`.

#### 4.3 Telemetría en Tiempo Real (LivePreviewPanel)
Mientras el jugador modifica slots, el panel de **Telemetría** actualiza instantáneamente:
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
- **Guardar Cambios**: Si es robot base → clona automáticamente. Si es custom → sobreescribe
- **Cancelar**: Revierte `build` al estado guardado del robot seleccionado
- **Clonar**: Crea un nuevo custom config con sufijo `(Clon)` y `id: custom_<timestamp>`
- **Eliminar**: Solo disponible para robots custom. Pide confirmación
- **Desplegar**: Finaliza el build, construye el array de unidades y llama `onDeploy()`

#### 4.5 Sistema de Enemigos Adaptativos (spawnAdaptiveEnemy)
Cuando el jugador hace deploy, el juego genera automáticamente **enemigos que escalan** al presupuesto del jugador:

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
| `part_orugas` | Orugas Pesadas | 0.36 | Modo Tanque (PASIVA) — retroceso visual + miniescudo | Estándar |
| `part_bipedo` | Piernas Bípedas | 0.60 | Paso Evasivo (20 OVR) — esquiva lateral corta | Estándar |
| `part_propulsores` | Propulsores a Chorro | 0.84 | Dash Burst (40 OVR) — dash invulnerable con estela | Estándar |
| `part_quantum_thruster` | Motor Cuántico | 1.20 | Salto Cuántico (60 OVR) — teletransporte + onda expansiva | **Épica** |

### Piezas de ARMA

| ID | Nombre | DMG | CD | Habilidad Innata | Tipo |
|----|--------|-----|----|-----------------|------|
| `part_blaster` | Blaster Rápido | 10 | 25 | Sobrecalentamiento (30 OVR) — doble cadencia temporal | Estándar |
| `part_plasma` | Cañón de Plasma | 16 | 45 | Nova de Plasma (40 OVR) — proyectil enorme perforante | Estándar |
| `part_gauss` | Rifle Gauss | 25 | 80 | Disparo Perforante (PASIVA) — múltiple impacto en línea | Estándar |
| `part_kinetic_cannon` | Cañón Cinético Absoluto | 35 | 60 | Ráfaga Cinética (80 OVR) — proyectil que ralentiza y perfora | **Épica** |

### Piezas de SISTEMA

| ID | Nombre | HP bonus | Habilidad Innata | Tipo |
|----|--------|----------|-----------------|------|
| `part_radar` | Radar Táctico | +80 | Visión Absoluta (PASIVA) — detección tras muros | Estándar |
| `part_stasis` | Núcleo de Estasis | +120 | Escudo Estático (35 OVR) — cúpula hexagonal anti-impacto | Estándar |
| `part_overclocker` | Overclocker | +100 | Sobrecarga de Red (50 OVR) — -30% cooldowns por 4s | Estándar |
| `part_chrono_core` | Núcleo Cronos | +150 + EVA 0.3 | Salto Temporal (60 OVR) — invulnerabilidad + teleport breve | **Épica** |
| `part_grav_projector` | Proyector Gravitacional | +200 + AGR 0.2 | Pozo de Gravedad (70 OVR) — atrae entidades cercanas | **Épica** |
| `part_phase_shield` | Escudo de Fase Épico | +180 | Barrera de Fase (50 OVR) — absorbe daño, restaura OVR al romperse | **Épica** |

### Cómo se conectan las piezas al combate

Cuando el jugador hace **Desplegar**, `SetupScreen.handleDeployUnit()` construye el `playerConfig`:

```typescript
const playerConfig: RobotConfig = {
  ...selectedRobot,
  health: build.derivedStats.hp,      // HP final calculado
  damage: build.derivedStats.dmg,     // Daño del arma
  evasion: build.derivedStats.eva,    // Evasión promediada
  aggressiveness: build.derivedStats.agr,
  robotAbilities: build.abilities,    // ['stasis_shield', 'gauss_pierce', 'stab_mode']
}
```

El array `robotAbilities` es la lista de IDs de habilidades que la IA tendrá disponibles en combate.

---

## 6. Economía — Fragmentos de Datos (FD)

**Moneda única** del juego. Se persiste con `localStorage('dataShards')`.

| Evento | Cambio |
|--------|--------|
| Estado inicial | +500 FD |
| Victoria | +50 a +100 FD (aleatorio) |
| Derrota | ±0 FD |
| Comprar ítem en Workshop | −precio del ítem |
| Desmantelar custom robot | +refund (porcentaje del coste) |

### Inventario del Jugador
`localStorage('playerInventory')` guarda los IDs de piezas desbloqueadas.
- Estado inicial: `['prot_light', 'wpn_fast', 'mov_treads']`
- Workshop permite comprar piezas adicionales de `SHOP_CATALOG`

---

## 7. El Motor de Arena (Arena.tsx)

**El corazón del juego.** Arena.tsx es el componente más grande (~2,300 líneas) y contiene todo el game loop.

### 7.1 Inicialización

Al montarse el componente:
1. Se crea el canvas y se ajusta al contenedor padre (responsive)
2. Se genera el bioma visual aleatoriamente entre los 3 disponibles
3. Se genera la semilla del mapa (`Math.random() * 999999`)
4. Se llama a `generarMapaTactico()` → obstáculos, waypoints, elementos interactivos
5. Se inicializa el `MediaRecorder` para grabar la partida
6. Se instancian los robots en círculo alrededor del centro
7. Para cada robot: se crea/recupera su `AIBrain` y `AdaptiveDecider`
8. Se carga el registro de combos desde localStorage via `ComboSynthesizer.loadRegistry()`
9. Se dispara el `requestAnimationFrame` loop

### 7.2 Game Loop Principal

```
requestAnimationFrame
  ↓
updateAllUnits(dt)          ← IA, movimiento, disparo
updateProjectiles()         ← Física de proyectiles
updateInteractiveElements() ← Vapor, Dunas, Gravity Wells
updateDebris()              ← Escombros de obstáculos destruidos
updateParticles()           ← Sistema de partículas
checkGameOver()             ← ¿Quedan rivales vivos?
renderFrame()               ← Dibuja todo en canvas
```

El loop usa `dt` (delta time en ms) para física independiente de framerate.

La IA se evalúa cada **16 frames** (aprox. cada ~267ms a 60fps) para evitar sobrecargar el hilo principal. Esto se controla con `aiEvalTimerRef`.

### 7.3 Sistema de Overload (OVR)

La **Sobrecarga** (OVR) es el recurso de habilidades:
- Escala de 0 a 100 puntos
- **Se recarga pasivamente** cada frame: `robot.overload += REGEN_RATE`
- Las habilidades cuestan OVR (entre 10 y 80 puntos)
- La IA no usa una habilidad a menos que tenga suficiente OVR
- Formula de evalación: `ovrPercent: (robot.overload || 0) / 100`

### 7.4 Zona de Combate (Map Radius)

Existe una **zona activa circular** que hace daño al salir:
- Radio calculado como `Math.min(canvas.width, canvas.height) / 2`
- Al detectar robots fuera, el borde de la zona parpadea
- Se aplica `zoneBorderFlashRef` con throttle de 0.5s para el efecto visual

### 7.5 Disparo y Proyectiles

Cuando un robot tiene línea de visión limpia (`hasClearLOS`) y su cooldown es 0:

```typescript
// Inaccuracy basada en (1 - aggressiveness)
const inaccuracy = (1 - robot.aggressiveness) * 0.15 * (Math.random() - 0.5);
const shootAngle = angleToEnemy + inaccuracy;

// Velocidad por tipo de arma
blaster → projSpeed = 10
plasma  → projSpeed = 6 (8 si es Nova)
gauss   → projSpeed = 16

// Proyectil se añade a projectilesRef
```

Los proyectiles tienen `life` que decrementa cada frame. Al llegar a 0 o colisionar, se desactivan.

---

## 8. IA — Cerebros Adaptativos

El juego implementa **dos clases de IA** que trabajan en paralelo:

### 8.1 AIBrain.ts — Cerebro Reactivo

Responsable de análisis de amenazas en tiempo real y evaluación de resultados.

#### Análisis de Amenazas
```typescript
analyzeThreats(robot, projectiles): ThreatAnalysis[]
```
- Itera todos los proyectiles activos que **no** son del robot
- Calcula el **Time to Contact (TTC)** = distancia / velocidad
- Solo incluye proyectiles con `dotProduct > 0` (se dirigen hacia el robot)
- Retorna lista ordenada por TTC ascendente (amenaza más inmediata primero)

#### Evaluación de Combos Deprecated
```typescript
decideCombo(robot, threats, combos, isAutonomousMode): ComboDefinition | null
```
Este método es el sistema legacy de combos. Evalúa cada combo activo y le asigna un score basado en:
- Coincidencia de tags con el contexto (survival/anti-swarm/flank/burst)
- `learnedWeight` del combo (se actualiza por Q-Learning)
- `synergyScore` calculado al sintetizar el combo
- Penalización por costo OVR vs. OVR disponible

#### Aprendizaje por Resultado
```typescript
evaluateHit(robotId, damage)      // Robot recibió daño pese a usar habilidad defensiva
evaluateEvadedThreat(threatId)    // Proyectil pasó sin dañar al robot
evaluateComboResult(robot, comboId, 'kill'|'evade'|'interrupted'|'waste'|'lethal')
evaluateAbilityOutcome(abilityId, resultado)
```

Cuando una habilidad defensiva falla (robot recibe daño):
- `bestDodgeDistance += 20` → la IA intentará esquivar antes
- `reactionThreshold += 10` → reacciona con más anticipación
- `panicLevel += 0.3` → nivel de pánico aumenta

Cuando una evasión es exitosa:
- `bestDodgeDistance -= 10` → distancia óptima se calibra
- `panicLevel -= 0.1` → pánico disminuye

**Persistencia**: Todo se guarda en `localStorage('brain_{classId}_matrix')`

### 8.2 AdaptiveDecider.ts — Sistema de Decisión Principal

Este es el cerebro principal que **decide qué habilidad usar** en cada evaluación de IA.

#### Arquitectura del Decisor

```
evaluateAbilitiesAndChains()
  │
  ├─ 1. Integración con ComboEngine (evaluateCombos)
  │      → Si hay combo activo, aplica priorityBoost al ability relevante
  │
  ├─ 2. Para cada habilidad disponible:
  │      a. ¿Está en robotAbilities del robot?
  │      b. ¿Su cooldown es 0?
  │      c. ¿Hay OVR suficiente?
  │      d. matchAbilityContext() → score por tags vs contexto
  │      e. experienceWeight (aprendido)
  │      f. noveltyBonus (+0.25 si nunca se usó)
  │      g. riskPenalty (costo OVR vs OVR disponible)
  │      h. comboBoost (si el ComboEngine lo indica)
  │
  ├─ 3. Filtrar por threshold dinámico:
  │      HP > 40% → threshold = 0.65
  │      HP < 40% → threshold = 0.45
  │      HP < 20% → threshold = 0.30
  │
  ├─ 4. Elegir el candidato con mayor score
  │
  └─ 5. Registrar la acción como "pendiente" para feedback posterior
```

#### matchAbilityContext — Evaluación de Relevancia Contextual

```typescript
// Tags verificados contra el contexto actual:
'survival'  → hp < 40%                     → +0.4
'burst'     → enemigo visible y cerca       → +0.4
'flank'     → objetivo detrás de muro       → +0.5
'anti-swarm'→ > 1 enemigo                   → +0.5
'stealth'   → hp < 30% y enemigos presentes → +0.5
'utility'   → hp < 60%                     → +0.3
'control'   → enemigos muy cerca (<200px)   → +0.4
'mobility'  → enemigo lejano (>400px)       → +0.4
```

#### Aprendizaje del Decisor (Q-Learning Heurístico)

```typescript
evaluateOutcome(robotId, currentContext, didEliminateEnemy)
```

Se llama ~500ms después de ejecutar la acción. Calcula recompensa:
- +10 si eliminó un enemigo
- +10 si había proyectiles entrantes y no recibió daño
- -5 si recibió daño después de usar la habilidad
- -2 si usó OVR sin necesidad (no había proyectiles y no mató)

Actualiza el peso:
```
weight[action] += LEARNING_RATE * (reward - baseline)
LEARNING_RATE = 0.1
```

**Persistencia**: `localStorage('brain_{classId}_weights')`

#### Navegación Táctica

El `AdaptiveDecider` también tiene métodos de navegación:

```typescript
necesitaCobertura(hpPercent, distanciaEnemigo): boolean
// HP < 50% y distancia > 200px → buscar cobertura
// HP < 20% sin importar distancia → buscar cobertura

elegirWaypointFlanqueo(robotX, robotY, enemigoX, enemigoY, waypoints, wpActualIdx): number
// Prioriza waypoints en ángulo opuesto al enemigo (flanqueo)
// Penaliza distancia excesiva
// Retorna índice del mejor waypoint, -1 si ninguno adecuado
```

---

## 9. Sistema de Habilidades (AbilityPool)

`src/ai/AbilityPool.ts` — **15 habilidades** divididas en estándar y épicas.

### Habilidades Estándar (10)

| ID | Nombre | Tipo | OVR | CD | Efecto | Tags |
|----|--------|------|-----|----|--------|------|
| `emp_pulse` | Pulso EMP | Action | 30 | 600f | Radio 150px, stun 90f | anti-swarm, control |
| `grapple_hook` | Gancho de Agarre | Action | 20 | 420f | Rango 300px, pull speed 15 | mobility, flank |
| `diffraction_shield` | Escudo de Difracción | Modifier | 40 | 900f | -80% daño, 50% reflect | survival |
| `holographic_decoy` | Señuelo Holográfico | Action | 25 | 720f | Señuelo con 50 HP por 5s | survival, stealth |
| `kinetic_overload` | Sobrecarga Cinética | Modifier | 50 | 1200f | x2.5 daño, x1.5 vel por 2s | burst |
| `thermal_camo` | Camuflaje Térmico | Modifier | 35 | 800f | 90% invisibilidad, sin aggro por 4s | stealth, flank |
| `slow_field` | Campo de Ralentización | Action | 30 | 600f | Radio 200px, 40% slow por 3s | control, anti-swarm |
| `ricochet_shot` | Disparo Ricochet | Action | 15 | 180f | 3 rebotes, x1.5 rango | burst, flank |
| `emergency_repair` | Reparación de Emergencia | Action | 60 | 1500f | Heal 2/tick × 60 ticks (channelled) | survival, utility |
| `adaptive_fury` | Furia Adaptativa | Modifier | 10 | 300f | x1.8 attack speed por 5s, activa < 30% HP | burst, survival |

### Habilidades Épicas (5)

| ID | Nombre | Tipo | OVR | CD | Efecto | Tags |
|----|--------|------|-----|----|--------|------|
| `temporal_shift` | Salto Temporal | Action | 60 | 600f | Invulnerable + teleport 120px hacia adelante | survival, mobility |
| `gravity_well` | Pozo de Gravedad | Action | 70 | 800f | Crea elemento interactivo que atrae entidades | control, anti-swarm |
| `phase_barrier` | Barrera de Fase | Action | 50 | 500f | PhaseShield 100HP absorbe daño → restaura OVR | survival |
| `kinetic_burst` | Ráfaga Cinética | Action | 80 | 700f | Proyectil special veloz (v=25), daño 35, perfora | burst, anti-swarm |
| `quantum_leap` | Salto Cuántico | Action | 60 | 450f | Teletransporte + onda expansiva quantum_shockwave | mobility, control |

### Habilidades de las Piezas Base (activadas por partes)

Estas son las habilidades del sistema antiguo de "partes", integradas con `robotAbilities`:

| ID | Pieza origen | Implementación en Arena.tsx |
|----|-------------|---------------------------|
| `stab_mode` | Orugas Pesadas | Visual: `tankRecoilOffset` al disparar |
| `dash_burst` | Propulsores | `isDashing=true`, `dashTimer=20f`, partículas azules |
| `evasive_step` | Bípedo | `isDashing=true`, `dashTimer=10f` |
| `overheat` | Blaster | `overheatTimer=300f`, doble cadencia + proyectiles naranja |
| `plasma_nova` | Plasma | `isNova=true` en el proyectil siguiente |
| `gauss_pierce` | Gauss | Pasiva: ya implementada en el tipo de proyectil |
| `tactical_vision` | Radar | Pasiva: afecta frustración en `AIBrain` |
| `stasis_shield` | Estasis | `stasisShieldTimer=180f`, renderShieldDome() |
| `overclock` | Overclocker | Reduce cooldowns (lógica en Arena) |
| `temporal_shift` | Núcleo Cronos | `isInvulnerable=true`, teleport 120px + after-images |
| `gravity_well` | Proyector Gravitacional | Añade `{type:'gravity_well'}` a interactiveElements |
| `phase_barrier` | Escudo de Fase | `isPhaseShielded=true`, `phaseShieldHp=100` |
| `kinetic_burst` | Cañón Cinético | Proyectil especial: v=25, dmg=35, pierces=true, color cian |
| `quantum_leap` | Motor Cuántico | Teleport a objetivo + crea `quantum_shockwave` element |

---

## 10. Motor de Combos

### 10.1 ComboSynthesizer — Generación Procedural de Combos

Cuando se carga un robot por primera vez, si no hay combos guardados, `ComboSynthesizer.synthesize()` genera entre **5 y 10 combos únicos**:

```
Para cada combo (max 10 intentos por combo):
  1. Elegir 2-4 pasos aleatorios de allowedActionsForChassis()
  2. Verificar que totalOvrCost <= 100
  3. Verificar isValidCombination (sin conflictos):
     - rock_shield + phase_shift → inválido
     - thermal_camo + emergency_repair → inválido
     - adaptive_fury + emergency_repair → inválido
     - No repetir misma acción consecutivamente (excepto shoot)
  4. Detectar Sinergia Especial:
     - grapple_hook + kinetic_overload → "Impacto Aéreo" (bonus burst)
     - holographic_decoy + thermal_camo → "Fantasma Táctico" (bonus stealth)
  5. Generar nombre aleatorio: [Prefijo] + [Sufijo]
     Prefijos: Táctico, Aura, Fénix, Sombra, Tormenta, Acero...
     Sufijos: Veloz, Implacable, Eléctrica, Vanguardia...
```

Los combos se guardan en `localStorage('brain_{classId}_combos')`.

### 10.2 ComboEngine — Decisión Situacional de Combos

`evaluateCombos(robot, enemies, projectiles, dt)` detecta **5 combos situacionales predefinidos**:

#### Vórtice Devastador
- **Trigger**: Robot usó `gravity_well` hace < 1.5s Y hay ≥ 2 enemigos cerca (< 200px)
- **Acción siguiente**: `kinetic_burst`
- **Power Window**: 60 frames (1s)
- **Priority Boost**: 1000

#### Salto Depredador
- **Trigger**: Robot usó `quantum_leap` hace < 500ms
- **Efecto**: Ventana de poder pasiva (daño aumentado por 2s)
- **Priority Boost**: 0 (solo marca la ventana)

#### Barrera de Contraataque
- **Trigger**: `phase_barrier` fue usada hace < 5s Y ya no está activa
- **Acción siguiente**: `kinetic_burst` o `vulcan_salvo` (lo que esté disponible)
- **Power Window**: 90 frames (1.5s)
- **Priority Boost**: 800

#### Trampa Temporal
- **Trigger**: `temporal_shift` usado hace < 1s Y hay enemigos cerca
- **Power Window**: 90 frames
- **Priority Boost**: 500

#### Clutch
- **Trigger**: HP < 20% Y OVR > 30%
- **Acción**: `quantum_leap` → `stasis_shield` → lo que haya
- **Power Window**: 120 frames
- **Priority Boost**: 1000

### 10.3 Integración en AdaptiveDecider

Cuando el `ComboEngine` detecta un combo activo:
1. Añade el `priorityBoost` al score de la habilidad relevante
2. Si hay un `comboLock` activo con timer > 0, su score se multiplica por `+1000` para **forzar la ejecución**
3. Se establece `targetLockId` al enemigo más cercano por 120 frames

### 10.4 ComboExecutor — Ejecución Frame a Frame

`ComboExecutor.process(robot, combo, ...)` ejecuta los pasos del combo secuencialmente.

Cada paso tiene un `ovrCost` y una acción (`shoot`, `defend`, `dodge`, `emp`, etc.). El executor:
1. Verifica si el paso anterior completó
2. Paga el OVR del paso actual
3. Genera el efecto (proyectiles, partículas, etc.)
4. Avanza `currentStepIndex`
5. Al terminar todos los pasos: `isFinished = true`
6. Llama a `brain.evaluateComboResult()` con el resultado

---

## 11. Generación Procedural de Mapas

`src/utils/LevelGenerator.ts` — Sistema de 5 pasos para generar arenas únicas y reproducibles.

### 11.1 Semilla Reproducible

Usa una implementación de **LCG (Linear Congruential Generator)**:
```typescript
function crearGenerador(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}
```
**Misma semilla = mismo mapa.** La semilla de sesión es aleatoria pero se puede reproducir.

### 11.2 Grilla Táctica 5×5

El mapa se divide en una grilla de **25 celdas** (5 columnas × 5 filas), cada celda recibe un tipo:

| Tipo | Probabilidad | Reglas especiales |
|------|-------------|------------------|
| `OPEN` | 30% | **Forzado** en los 4 bordes extremos (spawn seguro) |
| `COVER` | 40% | 2-3 elementos de micro-cobertura |
| `CHOKE` | 20% | Pasillo con 2 muros (orientación aleatoria) |
| `LANDMARK` | 10% | **Solo 1 por mapa**. Ignorado en bordes |

La celda central `(2,2)` siempre es `CHOKE` (punto de conflicto central garantizado).

### 11.3 Generación de Obstáculos por Celda

**OPEN**: 0 obstáculos (zona despejada)

**COVER**: 2-3 obstáculos pequeños con formas según bioma:
- Industrial: `barrel` (28×28), `panel` (45×18), `rubble` (35×22)
- Neon: `column` (22×22), `panel` (45×18)
- Desert: `rock` (38×30), `rubble` (35×22)

Los obstáculos de tipo `titanium` son indestructibles. Los de `silicon` tienen HP (40-60) y se pueden destruir.

**CHOKE**: Dos muros (`titanium`, coverValue=0.9) que dejan un corredor de 55-75px de ancho.

**LANDMARK**: Los obstáculos del landmark se generan aparte (ver 11.4).

Límite máximo: **30 obstáculos** totales por rendimiento.

### 11.4 Landmarks — Elementos Únicos por Bioma

Cada bioma tiene su landmark característico:

| Bioma | Landmark | Composición |
|-------|---------|-------------|
| Industrial | Torre de Tuberías | Núcleo central (column 30×30) + 4 pilares/barrels |
| Neon | Mercado Neón | 4 columnas en esquinas + panel central (destructible) |
| Desert | Cañón Erosionado | 4 rocas grandes formando pasillo sinuoso |

### 11.5 Waypoints para la IA Táctica

Se generan automáticamente hasta 12 waypoints:
- **OPEN**: 1 waypoint central con variación
- **CHOKE**: 2 waypoints en las entradas del pasillo  
- **COVER**: 1 waypoint en esquina (útil para flanqueo)

Estos waypoints son consumidos por `AdaptiveDecider.elegirWaypointFlanqueo()` cuando la IA no tiene línea de visión.

### 11.6 Elementos Interactivos

Se generan hasta **3 elementos** interactivos según el bioma:

| Bioma | Elemento | Radio | Efecto |
|-------|---------|-------|--------|
| Industrial | `vapor` | 50-80px | Hace al robot `isHidden = true` si está dentro. Los enemigos no pueden apuntar a robots ocultos más allá de 200px |
| Desert | `duna` | 60-100px | `speedModifier` reduce velocidad al atravesarla |
| Neon | (post-MVP) | — | No implementado aún |

Además, las habilidades `gravity_well` y `quantum_leap` añaden elementos dinámicos en tiempo real:
- `gravity_well`: Atrae robots y proyectiles cercanos
- `quantum_shockwave`: Onda expansiva repelente tras un Salto Cuántico

---

## 12. Biomas Visuales

3 biomas implementados en `constants.ts` → `VISUAL_BIOMES`:

### Industrial 🔩
- **Floor**: `#111827` (gray-950)
- **Grid**: `#1f2937` (gray-800)
- **Glow**: `#3b82f6` (azul)
- **Particles**: `#fbbf24` (ámbar — chispas)
- **Wall Type**: plated
- **Floor Pattern**: grid
- **Ambient Effect**: steam (zonas de vapor)
- **Decorations**: pipe, bolt, oil_stain

### Neón City 🌆
- **Floor**: `#020617` (slate-950)
- **Grid**: `#1e1b4b` (indigo-950)
- **Glow**: `#f472b6` (pink-400)
- **Particles**: `#f472b6` (rosa)
- **Wall Type**: cyber
- **Floor Pattern**: tiles
- **Ambient Effect**: rain
- **Decorations**: cable, hologram, trash

### Zona Árida 🏜️
- **Floor**: `#451a03` (orange-950)
- **Grid**: `#78350f` (orange-900)
- **Glow**: `#f59e0b` (ámbar)
- **Particles**: `#f59e0b`
- **Wall Type**: organic
- **Floor Pattern**: cracks
- **Ambient Effect**: sandstorm
- **Decorations**: rock, crack, bone

---

## 13. Físicas y Combate

### 13.1 Movimiento de Robots

Cada frame, `updateUnit()` calcula:

1. **Target Finding** → `findTarget()` elige el enemigo más cercano (respetando teams y `isHidden`)
2. **Line of Sight Check** → `checkLineOfSight()` geometry (line vs rectangle)
3. **Navegación según estado**:
   - **Sin LOS** → Frustración++, si > 20 frames: elegir waypoint de flanqueo
   - **LOS + HP bajo** → Buscar cobertura lateralmente
   - **Combate estándar** → Mantener distancia óptima = `100 + (evasion * 200) - (aggressiveness * 100)`
4. **Aplicar velocidad** = `robot.speed × speedMult × robotSpeedModifier (terrain)`

### 13.2 Colisión Robot-Obstáculo

`resolveCollision(robot, obstacle)`:
- Encuentra el punto más cercano del obstáculo al robot
- Si hay penetración: empuja el robot en dirección normal
- Maneja el caso `distance = 0` pushando hacia la derecha

### 13.3 Colisión Proyectil-Robot

Por cada proyectil activo, verifica distancia circular a cada robot:
- Si `dist < robot.radius + proj.radius` → impacto
- Aplica daño respetando `stasisShieldTimer` (absorbe 1 impacto)
- Aplica daño respetando `phaseShieldHp` (la Phase Barrier absorbe hasta agotar su HP)
- Si el robot tiene `isInvulnerable = true` → no daño
- Genera partículas de impacto
- Activa `damageFlashTimer` para efecto visual de daño

### 13.4 Colisión Proyectil-Obstáculo

- Si el obstáculo es `isDestructible` (silicon): reduce `obs.hp`
- Si `obs.hp <= 0`: se elimina el obstáculo y se generan `Debris` (escombros voladores)
- Si no es destructible: el proyectil se desactiva (a menos que `pierces = true`)

### 13.5 Detección de Game Over

```typescript
const survivors = allUnits.filter(u => u.currentHealth > 0);
// ¿Ganó un equipo único?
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
| `damage_dealt` | Robot inflige daño (con `value`) |
| `damage_taken` | Robot recibe daño (con `value`) |
| `kill` | Robot elimina a otro |
| `death` | Robot es eliminado |

Al terminar la batalla, `getSummary()` agrega todos los eventos en un `BattleSummary`.

### 14.2 BattleHistoryManager

Guarda hasta N batallas en `localStorage('battleHistory')`. Permite al jugador ver el historial completo en `BattleHistoryPanel`.

### 14.3 AdviceEngine — Consejos Post-Derrota

Solo se activa en **derrota**. Analiza el `BattleSummary` y genera hasta 3 consejos:

| Condición | Consejo | Categoría |
|-----------|---------|-----------|
| `damageDealt < 50` | Equipar Plasma o Gauss | pieza |
| `damageTaken > 150` | Equipar Estasis o Orugas | pieza |
| `OVR efficiency < 1.0` | Reducir costes, usar Overclocker | tactica |
| `abilitiesUsed = 0` | Verificar OVR o activar Autónomo | habilidad |
| `durationSeconds < 40` | Mejorar HP o usar Propulsores | tactica |

El `PostBattleAdviceModal` ofrece dos opciones:
- **[Ir al Garaje]** → `handleRestart()` → vuelve a setup
- **[Reintentar]** → `handleRetryFromAdvice()` → reutiliza el mismo `activeUnitsConfig` (misma batalla instantáneamente)

---

## 15. Efectos Visuales

`src/utils/VisualEffects.ts` — Funciones de renderizado específicas de habilidades:

### renderDashTrail
- Activo cuando `isDashing = true` o `dashTimer > 0`
- Genera 3 partículas azules (`#3b82f6`) por frame con vida corta
- Crea estela de fuego de propulsores

### renderPlasmaNova
- Dibuja el proyectil de Nova de Plasma
- Radio doble (8px vs 4px normal)
- Color `#a855f7` (purple) con glow `#d946ef` (fuchsia)
- `shadowBlur = 20`

### renderOverheat
- Activo cuando `overheatTimer > 0`
- Brillo naranja alrededor del cañón del robot
- `shadowBlur = 15`, color `#f97316`

### renderShieldDome
- Activo cuando `stasisShieldTimer > 0`
- Dibuja hexágono (panal de abeja)
- `color = #06b6d4` (cyan), relleno semitransparente
- Líneas internas del panal

### renderTankRecoil
- Aplica `ctx.translate()` con el offset almacenado en `tankRecoilOffset`
- Crea efecto visual de retroceso al disparar con Orugas

### Sistema de Partículas (global)
- Pool de partículas en `particlesRef.current`
- Cada partícula tiene: posición, velocidad, `life`, `decay`, color, tamaño
- Se actualizan cada frame: `life -= decay`, se eliminan cuando `life <= 0`

### Floating Texts
- Textos flotantes efímeros (nombre de habilidad, daño, etc.)
- Suben gradualmente y se desvanecen con `life`
- Ejemplo: `⚡ Nova de Plasma` en color `#c084fc`

### Bounce Sparks & Trails
- Al detectar un proyectil que rebota en una surface
- `bounceSparkRef`: chispas en el punto de impacto
- `bounceTrailRef`: línea de la trayectoria post-rebote

---

## 16. Grabación de Partidas

Implementado con **MediaRecorder API** + **file-saver**.

```typescript
const stream = canvas.captureStream(30); // 30fps
const mimeType = 'video/webm;codecs=vp9' (o fallback a vp8/webm)
const recorder = new MediaRecorder(stream, { videoBitsPerSecond: 2_500_000 })

recorder.ondataavailable → acumula chunks
recorder.onstop → Blob → saveAs(`batalla_${timestamp}.webm`)
```

- Se inicia automáticamente al comienzo de cada batalla
- Chunk cada 1 segundo (más estable que intervalos cortos)
- Al terminar la batalla (game over o desmontaje del componente):
  - `yaGuardadoRef` previene doble descarga
  - Si el blob > 1KB → se descarga automáticamente con nombre con timestamp
  - Formato: `batalla_2026-04-17_20-30-15.webm`

---

## 17. Persistencia en LocalStorage

Mapa completo de todas las claves utilizadas:

| Clave | Contenido | Quién la gestiona |
|-------|-----------|------------------|
| `dataShards` | número entero | App.tsx |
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
- Modo más simple para aprender mecánicas

### Caos Total — FFA (chaos)
- 4 robots: jugador (`ffa_player`) vs 3 enemigos (`ffa_1`, `ffa_2`, `ffa_3`)
- Sin equipos: todos contra todos
- Victoria si el jugador es el último en pie

### Pelotón 3v3 (squad)
- 6 robots: jugador + 2 clones (`team_blue`) vs 3 enemigos (`team_red`)
- Los clones del jugador usan la misma configuración pero con IDs distintos
- Victoria cuando el equipo rojo es eliminado completamente

## 19. Identidad y Narrativa Emergente (El Alma del Vivero)

El proyecto evoluciona de un simulador puramente técnico a un ecosistema vivo mediante la integración de una capa meta-narrativa.

### 19.1 UnitIdentityManager — Identidad Persistente
Cada chasis (clase de robot) recibe una identidad única e inmutable que persiste en `localStorage('unit_identity_{classId}')`.
- **Alias**: Nombres código procedimentales (ej. "Thanatos", "Kira").
- **Nivel Evolutivo**: Sube de nivel basado en el ratio de victorias, alterando el rango militar o la clasificación técnica.
- **Rasgos Psicológicos (Traits)**: Derivados del uso histórico de habilidades (ej. uso excesivo de *stasis_shield* = "Paranoide"). Afectan el comportamiento en el Vivero.
- **Memoria de Heridas**: Un registro narrativo de quién y con qué arma destruyó a la unidad en batallas anteriores.

### 19.2 NarrativeEngine — Narrativa Dramática
Transforma los fríos logs técnicos en hitos narrativos:
- **Generación de Titulares**: `GenerarTitularBatalla(summary, identities)` crea frases épicas como "Thanatos sobrevive a una emboscada letal".
- **Momentos Clave**: Extrae los 3 eventos más importantes de la batalla y los narra desde una perspectiva técnica-diegética.
- **Integración con CRÓNICAS**: El antiguo `BattleHistoryPanel` ahora es una interfaz de memoria viva ("CRÓNICAS") que muestra estos hitos narrativos junto a los datos crudos.

### 19.3 El Vivero como Ecosistema Artificial Persistente (Roadmap)
El Vivero dejará de ser una simple pantalla de configuración para convertirse en una simulación autónoma y continua (un "Arena.tsx Lite") donde los robots existen, interactúan y evolucionan mientras el jugador los observa y cura. Esta transformación se divide en 4 fases:

#### FASE 1: Vivero Vivo Visual (Actual)
- Robots moviéndose y reaccionando físicamente en `IncubatorArena`.
- Sincronización 1:1 entre los logs generados por `NarrativeEngine` y micro-animaciones (disparos, dash, escudos, daños).
- Drag & Drop de piezas y gestión de escuadrones activa.

#### FASE 2: Relaciones y Comportamiento Social (Próximo paso)
- Sistema de **Afinidades** (`affinity` de -100 a +100 entre unidades).
- Simulaciones dictadas por relaciones (enemigos naturales se priorizan, aliados comparten formaciones).
- Personalidad dictando movimiento (ej. Dominante = lidera, Paranoico = evita proximidad).

#### FASE 3: Descubrimiento y Curaduría de Técnicas
- Mini-batallas reales de entrenamiento en el Vivero (ej. 15-40s a velocidad acelerada).
- El motor detecta secuencias exitosas y genera combos emergentes.
- Interfaz de "NUEVA TÉCNICA DETECTADA": El jugador aprueba si la técnica se añade al arsenal de Arena o se descarta.

#### FASE 4: Evolución Autónoma Real
- Mutaciones de código genético (pesos neuronales).
- Doctrinas de combate transmitidas entre "generaciones" de robots.
- Un verdadero terrario psicológico de guerra.

---

## Estado Actual del Proyecto — Lo que Funciona ✅

| Sistema | Estado |
|---------|--------|
| VIVERO modular — 3 slots + telemetría | ✅ Completo |
| Sandbox Pasivo (IncubatorArena) 1:1 con Arena | ✅ Completo |
| Sistema de Identidad Persistente (Alias, Traits) | ✅ Completo |
| Motor Narrativo (Titulares, Crónicas) | ✅ Completo |
| 13 piezas con habilidades innatas | ✅ Completo |
| 15 habilidades en AbilityPool | ✅ Definidas |
| 8 habilidades con efecto real en Arena | ✅ Implementadas |
| Motor de combate Canvas 2D | ✅ Completo |
| Física de proyectiles y colisiones | ✅ Completo |
| Generación procedural de mapas (5×5) | ✅ Completo |
| 3 biomas con landmarks únicos | ✅ Completo |
| Waypoints de navegación IA | ✅ Completo |
| Elementos interactivos (vapor, dunas) | ✅ Completo |
| AIBrain — análisis de amenazas (TTC) | ✅ Completo |
| AdaptiveDecider — Q-Learning heurístico | ✅ Completo |
| ComboEngine — 5 combos situacionales | ✅ Completo |
| ComboSynthesizer — generación procedural | ✅ Completo |
| ComboExecutor — ejecución frame a frame | ✅ Completo |
| Persistencia en localStorage (Identidades, Combos, etc) | ✅ Completo |
| Economía de Fragmentos de Datos | ✅ Completo |
| 3 modos de juego (1v1, FFA, 3v3) | ✅ Completo |
| Sistema de recompensas por victoria | ✅ Completo |
| AdviceEngine — consejos post-derrota | ✅ Completo |
| BattleLogger — historial de batallas | ✅ Completo |
| Grabación de partida en WebM | ✅ Completo |
| Efectos visuales (dash, plasma, shield) | ✅ Completo |
| Modo Autónomo de IA | ✅ Completo |
| Enemigos adaptativos escalables | ✅ Completo |
| Line of Sight + flanqueo inteligente | ✅ Completo |
| Obstáculos destructibles | ✅ Completo |

---

*Documento generado automáticamente por análisis de código fuente — Auto-Battler IA v1.1 (Meta-Layer Update)*
