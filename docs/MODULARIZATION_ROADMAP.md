# AutoBattler IA - Modularization Roadmap

## Objetivo

Reducir el riesgo al agregar, quitar o balancear habilidades, combos, organos y telemetria. La Arena debe actuar como orquestador de simulacion y render, no como contenedor de todas las reglas del juego.

## Principios

- Una habilidad se define en datos y se ejecuta en un modulo dedicado.
- Un combo no debe modificar directamente UI, historial y balance a la vez.
- La telemetria debe registrarse en un solo lugar.
- Los efectos visuales deben recibir eventos claros, no inspeccionar toda la logica.
- Cada extraccion debe compilar y mantener el gameplay estable antes de pasar a la siguiente.

## Fronteras Recomendadas

### `src/ai`

Responsable de decisiones:

- `AdaptiveDecider.ts`: decide que habilidad o cadena conviene.
- `ComboSynthesizer.ts`: genera combos basicos disponibles.
- `ComboExecutor.ts`: ejecuta combos basicos.
- `AbilityComboEngine.ts`: detecta y aplica sinergias entre habilidades.

No debe encargarse de guardar historial, recompensas globales o UI.

### `src/game`

Responsable de reglas de combate y estado:

- `BattleStatsRecorder.ts`: registra kills, muertes, dano y habilidades.
- `RobotLifecycle.ts`: muerte, respawn, trauma y recuperacion.
- `WaveManager.ts`: oleadas y enemigos.

Siguiente extraccion recomendada: `AbilityEffectExecutor.ts`, para sacar los `switch` de habilidades fuera de `Arena.tsx`.

### `src/components`

Responsable de UI y presentacion:

- `Arena.tsx`: canvas, loop principal y orquestacion.
- `Dashboard.tsx`: HUD, overlays y modales de combate.
- `BattleHistoryPanel.tsx`: cronicas.
- `PostBattleAdviceModal.tsx`: lectura posterior.

No debe contener reglas profundas de balance.

### `src/utils`

Responsable de persistencia, calculos auxiliares y sistemas no visuales:

- `BattleHistoryManager.ts`
- `AdviceEngine.ts`
- `AIBrain.ts`
- `UnitIdentityManager.ts`

## Orden De Refactor Seguro

1. Extraer telemetria de batalla.
   - Estado: hecho con `BattleStatsRecorder.ts`.

2. Extraer ejecucion de habilidades.
   - Crear `src/game/AbilityEffectExecutor.ts`.
   - Mover cada `case` de habilidad desde `Arena.tsx`.
   - Pasar dependencias por un contexto controlado: unidades, proyectiles, particulas, texto flotante, canvas.

3. Extraer efectos visuales de combate.
   - Crear `src/game/CombatFeedback.ts`.
   - Centralizar textos como `IMPLOSION`, `CONTRA-PULSO`, `EMBOSCADA`.

4. Convertir sinergias a datos.
   - Crear `src/data/abilitySynergies.ts`.
   - Dejar `AbilityComboEngine` leyendo definiciones en lugar de tener reglas hardcodeadas.

5. Crear eventos de combate.
   - Ejemplos: `ability_used`, `synergy_triggered`, `unit_death`, `organ_behavior`.
   - El HUD, logs, historial y consejos reaccionan a eventos.

6. Dividir `Arena.tsx`.
   - Mantener ahi solo loop, input, canvas y llamadas a modulos.
   - Objetivo: que Arena sea facil de leer de arriba a abajo.

## Regla Para Nuevas Habilidades

Una habilidad nueva debe tocar como maximo:

- `AbilityPool.ts` para definicion.
- `AbilityEffectExecutor.ts` para efecto.
- `abilitySynergies.ts` si participa en combos.
- UI solo si necesita icono o descripcion.

Si una habilidad obliga a tocar `Arena.tsx` en muchos sitios, la arquitectura necesita otra extraccion antes de agregarla.
