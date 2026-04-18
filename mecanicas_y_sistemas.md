# MANUAL MAESTRO DE MECÁNICAS Y SISTEMAS: Auto-Battler IA

Este documento detalla exhaustivamente el funcionamiento interno, las jerarquías de datos y el flujo de los tres pilares del juego: **Piezas, Habilidades y Cerebros de IA**, así como el recientementamente integrado **Ciclo Estructurado del Jugador (Fases 4 y 5)**.

---

## 1. SISTEMA FÍSICO: Las Piezas (`PARTS_DB`)
El nuevo paradigma del juego asocia características físicas tangibles (estadísticas) directamente con una **Capacidad Única** (activa o pasiva). Las piezas se dividen en 3 ranuras urológicas (Slots).

### [MOVIMIENTO] - Locomoción y Desplazamiento
*   **Orugas Pesadas (`part_orugas`)**:
    *   **Estadísticas**: Velocidad (0.36), Radio Físico (9).
    *   **Habilidad Innata**: *Modo Tanque (Pasiva).* Disparo súper estable. Genera un mínimo impacto inercial al disparar (retroceso) y envuelve al robot en un *miniescudo* verde fugaz tras detonar el arma.
*   **Propulsores a Chorro (`part_propulsores`)**:
    *   **Estadísticas**: Velocidad (0.84), Radio Físico (5) (Más ágil y evasivo).
    *   **Habilidad Innata**: *Sobrecarga (Dash_Burst) (Activa).* Efectúa un salto/dash rápido consumiendo 40 puntos de Sobrecarga (OVR), dejando una estela de fuego azul y otorgando *frames* de invulnerabilidad parcial. 
*   **Piernas Bípedas Estándar (`part_bipedo`)**:
    *   **Estadísticas**: Velocidad (0.60), Radio Físico (7) (Balance absoluto).
    *   **Habilidad Innata**: *Paso Evasivo (Activa).* Movimiento lateral corto dejando una imagen residual gris. Cuesta solo 20 OVR, facilitando maniobras esquivas constantes.

### [ARMA] - Potencia de Fuego
*   **Blaster Rápido (`part_blaster`)**:
    *   **Estadísticas**: Daño (10), Cadencia CD (25).
    *   **Habilidad Innata**: *Sobrecalentamiento (Activa).* Invierte 30 OVR para bufear el arma internamente; se torna roja y dispara proyectiles naranjas duplicando la taza de disparo temporalmente.
*   **Cañón de Plasma (`part_plasma`)**:
    *   **Estadísticas**: Daño (16), Cadencia CD (45).
    *   **Habilidad Innata**: *Nova de Plasma (Activa).* Dispara un colosal proyectil especial color púrpura que perfora por un coste de 40 OVR.
*   **Rifle Gauss (`part_gauss`)**:
    *   **Estadísticas**: Daño (25), Cadencia CD (80).
    *   **Habilidad Innata**: *Disparo Perforante (Pasiva).* El proyectil obtiene probabilidad de múltiple impacto (atraviesa barreras y proyectiles) marcando un rastro relampagueante azul.

### [SISTEMA] - Táctica y Supervivencia
*   **Radar Táctico (`part_radar`)**:
    *   **Estadísticas**: Concede +80 HP adicionales y algoritmos sensoriales.
    *   **Habilidad Innata**: *Visión Absoluta (Pasiva).* Desbloquea la habilidad de deducir posiciones detrás de colisiones (Radar con aros verdes de escaneo rítmico).
*   **Núcleo de Estasis (`part_stasis`)**:
    *   **Estadísticas**: Tanque masivo, +120 HP.
    *   **Habilidad Innata**: *Escudo Estático (Activa).* Al consumirse 35 OVR genera una cúpula geométrica gruesa (estilo panal) capaz de nulificar un ataque pesado directo antes de romperse.
*   **Overclocker (`part_overclocker`)**:
    *   **Estadísticas**: Genera +100 HP.
    *   **Habilidad Innata**: *Sobrecarga de Red (Activa).* Coste gigante (50 OVR). Reduce TODOS los Cooldowns restantes un -30% durante los próximos segundos. Se expresa con chispas violetas constantes.

---

## 2. CICLO DEL JUGADOR: El Garaje Modular (Arquitectura Fases 4 y 5)
El flujo de configuración se ha profesionalizado. Ahora existe una **Persistencia Global de Sesión**:

1. **Estado Controlado (`sessionConfig`)**: La selección del robot principal y el modo de juego viven en `App.tsx`. Al transitar de la Arena al Menú, el jugador encuentra sus decisiones visuales exactamente donde las dejó.
2. **Edición Efímera y Sobrescritura (`tempParts`)**: Al seleccionar un slot (`SISTEMA`, `ARMA`, `MOVIMIENTO`), se navega dentro del `PartsSelectorModal` sin afectar automáticamente la base de datos local. Los atributos se previsualizan instantáneamente en el **`LivePreviewPanel`**.
3. **Guardado Inmediato**: "Editar" sobreescribe de forma transparente usando `handleUpdateCustomConfig`, o el usuario puede "Clonar" creando configuraciones `.custom_` separadas.
4. **Verdad Única**: Extraída de `PARTS_DB`, la selección modular alimenta inyectivamente a `tempParts`, mapeando en vivo Estadísticas Topes, Costos Máximos y Habilidades Innatas al instante, y construyendo arrays unificados como `robotAbilities: ["dash_burst", "overheat"]` antes de despacharlos al simulador.

---

## 3. LOS CEREBROS ENTRENADOS (Lógica Adaptativa IA)
Tu sistema implementa verdaderamente un bucle de **Q-Learning heurístico** con castigos y recompensas asíncronos. 

### ¿Dónde vive el Cerebro?
Todo cerebro está indexado por su Configuración Física Exacta, almacenado en el `localStorage` del navegador para simular una persistencia local estilo base de datos per-usuario.

Existen 2 Claves Primarias por Cerebro:
*   `brain_{classId}`: Archivo de "Actitud y Genoma". Contiene Valores Flotantes Base (Ej. `aggressiveness: 0.85, evasion: 0.12`).
*   `brain_{classId}_weights`: La "Memoria Sináptica Operativa". Guardando `usageCount` (Frecuencias) y los pesos `weights` resultantes.

### ¿Cómo "Deciden" y "Conectan"? (`AdaptiveDecider.ts`)
1. **Análisis por Frame**: A intervalos fijados, `decider.evaluateAbilitiesAndChains(...)` lee TODO el tablero de visión: HP contra el rival, balas entrantes y Sobrecarga restante (`context.ovrPercent`).
2. **Context Relevance (Sinergia de Momento)**: La IA computa matemática pura sobre las variables físicas; asigna una "Relevancia".
3. **El Penalty (Sistema Económico OVR)**: Automáticamente resta el costo total OVR a cada habilidad valiosa. No quemará *Sobrecarga (40 OVR)* a menos de que el retorno matemático lo valide.
4. **Umbrales Modificables (`Dynamic Thresholds`)**: La IA en 100% de HP es estructurada. Con HP decaído (`hpPercent < 40%`) el filtro de acción de supervivencia disminuye (Threshold baja de `0.82` a `0.30`).
5. **Apetito de Novedad (`Novelty Bonus`)**: Inyecta falsamente un bonus (+0.25) a acciones completamente inéditas (jamás intentadas histórico=0) promoviendo exploración temprana.

---

## 4. SISTEMA POST-BATALLA: Aprendizaje y Retroalimentación

### El Cierre de Ciclo de Aprendizaje de IA (`BattleLogger`)
Durante el juego, el `BattleLogger` capturó a ráfagas decisiones críticas. Al concluir:
1. Revisa el `BattleSummary`.
2. Otorga Recompensa a las sinapsis causadas entre habilidades y acciones directas.
3. Empaqueta el Hash actualizado y lo sobrescribe en el navegador en forma de nuevos `weights`.

### El Sistema Asesor del Jugador (`AdviceEngine.ts` y Modal)
En una integración simbiótica UX, la derrota despliega la nueva capa Post-Batalla:
*   **Alertas Telemétricas**: La función `generateAdvice` extrae métricas forenses del jugador en el instante:
    *   *Si `totalDamageDealt < 50`* -> Sugiere el ensamblaje de Armas Pesadas.
    *   *Si `totalDamageTaken > 150`* -> Promueve el engranaje de Núcleo de Estasis/Orugas.
    *   *Si el uso de Habilidades fue ciego o cero* -> Advierte sobre el consumo residual de OVR o activación Autónoma.
*   **Flujo Directo**: El `PostBattleAdviceModal` prioriza estos aprendizajes en UI táctica, ofreciendo **[Ir al Garaje]** o salto directo de venganza con **[Reintentar]** conservando intacta la capa abstracta general (`sessionConfig`). 
