# Documentacion de combate, habilidades y organismos

Estado revisado: 2026-05-16

Este documento organiza lo que existe programado hoy en AutoBattler IA sobre habilidades, combos, ataques, equipamiento, clases, organos sinteticos y doctrinas. La intencion es separar claramente lo que ya funciona en combate de lo que esta declarado pero todavia necesita una conexion mas completa.

## 1. Mapa general del sistema

El juego combina varias capas:

| Capa | Que decide | Donde vive principalmente |
| --- | --- | --- |
| Clase base | Identidad inicial de la unidad, vida, velocidad, dano, agresividad, evasion y piezas iniciales | `src/constants.ts` |
| Equipamiento | Arma, movimiento y sistema instalado; entrega estadisticas, habilidades activas y pasivas | `src/data/partsData.ts`, `src/utils/buildRobot.ts` |
| Organos sinteticos | Modifican comportamiento, rol tactico, prioridad de objetivo, estadisticas y efectos biologicos | `src/constants.ts`, `src/ai/NaturalScience.ts`, `src/components/Arena.tsx` |
| Habilidades activas | Acciones con coste de OVR, cooldown, duracion y efecto directo | `src/ai/AbilityPool.ts`, `src/game/AbilityEffectExecutor.ts` |
| Canales de habilidad | Efectos que duran varios frames: curas, escudos, campos, camuflaje, overclock | `src/game/AbilityChannelSystem.ts` |
| Sinergias | Combinaciones temporales entre habilidades usadas en una ventana corta | `src/data/abilitySynergies.ts`, `src/ai/AbilityComboEngine.ts` |
| Combos basicos | Secuencias generadas de acciones simples como disparar, dash, escudo, EMP o flanqueo | `src/ai/ComboSynthesizer.ts`, `src/ai/ComboExecutor.ts` |
| Doctrinas | Patrones emergentes aprendidos a partir de resultados reales de combate | `src/ai/TacticalScribe.ts` |
| Ataques y proyectiles | Disparo, dano, perforacion, escudos, reflejos, obstaculos, aprendizaje por impacto | `src/game/ProjectileCombatSystem.ts`, `src/components/Arena.tsx` |

## 2. Habilidades activas implementadas

Estas son las habilidades que existen en el `AbilityPool`. Cada una tiene coste de OVR, cooldown, duracion y un efecto ejecutado en arena.

| ID | Nombre | Coste / cooldown | Tipo | Comportamiento real en combate | Estado |
| --- | --- | --- | --- | --- | --- |
| `temporal_shift` | Salto Temporal | 60 OVR / 600 | Accion | Mueve la unidad 120 px hacia el angulo objetivo, la vuelve invulnerable por 12 frames y crea afterimages visuales. | Implementada |
| `phase_barrier` | Barrera de Fase | 50 OVR / 500 | Modificador | Activa escudo de fase con 100 HP durante 150 frames. Si el escudo se rompe por dano de proyectil, devuelve 30 OVR. | Implementada |
| `emergency_repair` | Reparacion de Emergencia | 60 OVR / 1500 | Accion canalizada | Inicia canal de 180 frames. Cura 2 HP por frame mientras dura. La habilidad esta marcada como interrumpible por golpe. | Implementada |
| `adaptive_fury` | Furia Adaptativa | 10 OVR / 300 | Modificador | Si la unidad tiene menos de 30% de vida, activa furia por 300 frames y reduce cooldown de arma cada frame. Si no esta herida, recupera el coste y termina. | Implementada |
| `life_drain` | Drenaje Vampirico | 35 OVR / 650 | Accion | Busca una presa enemiga dentro de 220 px, le drena dano biologico, cura al lanzador por parte del dano causado y aumenta levemente su moral. | Implementada |
| `emp_pulse` | Pulso EMP | 30 OVR / 600 | Accion | Aplica empuje radial y aturde enemigos en 150 px por 90 frames. Tambien genera visuales de pulso. | Implementada |
| `gravity_well` | Pozo de Gravedad | 70 OVR / 800 | Accion | Activa un campo por 90 frames que atrae unidades y proyectiles en 200 px hacia el lanzador. | Implementada |
| `slow_field` | Campo de Ralentizacion | 30 OVR / 600 | Accion | Aplica ralentizacion por 180 frames a enemigos dentro de 200 px al activarse. El temporizador del campo sigue activo, pero el slow principal se aplica en el momento de lanzamiento. | Implementada con nota |
| `kinetic_burst` | Rafaga Cinetica | 80 OVR / 700 | Accion | Dispara un proyectil gauss rapido, dano 35, velocidad 25, radio 6, con 1 perforacion. | Implementada |
| `kinetic_overload` | Sobrecarga Cinetica | 50 OVR / 1200 | Modificador | Durante 120 frames multiplica el dano de disparo por 2.5 y agranda el proyectil. | Implementada |
| `quantum_leap` | Salto Cuantico | 60 OVR / 450 | Accion | Teletransporta cerca o detras del objetivo si existe y emite una onda de choque de 120 px. | Implementada |
| `thermal_camo` | Camuflaje Termico | 35 OVR / 800 | Modificador | Oculta la unidad durante 240 frames. Se rompe al disparar o recibir ciertas interrupciones. | Implementada |
| `spawn_progeny` | Parto de Drones | 50 OVR / 1800 | Accion canalizada | Tras 60 frames de canalizacion, genera 3 drones temporales mediante `NaturalScience.createProgeny`. | Implementada |
| `bio_resonance` | Resonancia Colmena | 20 OVR / 600 | Modificador | Activa estado resonante por 300 frames. Sirve ademas como disparador de sinergia de colmena. | Implementada |
| `dash_burst` | Sobrecarga de Propulsores | 40 OVR / 400 | Accion | Dash de 18 frames con 8 frames de invulnerabilidad inicial. | Implementada |
| `climb_jump` | Salto Aracnido | 30 OVR / 250 | Accion | Salta 90 px hacia el angulo objetivo e inicia estado de dash corto. | Implementada |
| `plasma_nova` | Nova de Plasma | 40 OVR / 500 | Accion | Dispara proyectil de plasma lento, dano 30, velocidad 5, radio 10. | Implementada |
| `stasis_shield` | Escudo Estatico | 35 OVR / 700 | Modificador | Activa escudo estatico de 60 HP durante 120 frames. Absorbe dano hasta agotarse o expirar. | Implementada |
| `stealth_field` | Campo de Sigilo | 50 OVR / 600 | Modificador | Oculta la unidad durante 300 frames. Usa el mismo estado interno de camuflaje que `thermal_camo`. | Implementada |
| `nano_repair` | Nanorreparacion | 40 OVR / 450 | Accion | Durante 180 frames cura aliados cercanos en 150 px. Cura 1.5 HP cada 3 frames. | Implementada |
| `overclock` | Sobrecarga de Red | 50 OVR / 900 | Modificador | Durante 240 frames reduce cooldown de arma y cooldowns de habilidades en 0.3 por frame. | Implementada |

### Alias de habilidades

Algunos nombres antiguos se normalizan a habilidades actuales:

| Alias antiguo | Habilidad real |
| --- | --- |
| `phase_shift` | `phase_barrier` |
| `invisibility` | `stealth_field` |
| `assassin_strike` | `kinetic_burst` |
| `area_heal` | `nano_repair` |
| `nano_shield` | `stasis_shield` |
| `emp_blast` | `emp_pulse` |
| `repair_drone` | `nano_repair` |
| `stealth_dash` | `dash_burst` |

Nota actualizada: `life_drain` ya existe como habilidad activa ejecutable. El Reactor Vampirico conserva ademas su efecto pasivo de curarse al matar.

## 3. Sinergias de habilidades

Las sinergias se activan cuando una habilidad se usa poco despues de otra compatible. La ventana por defecto es de 6500 ms.

| ID | Nombre | Primero debe ocurrir | Disparador | Efecto real |
| --- | --- | --- | --- | --- |
| `implosion_controlada` | Implosion Controlada | `gravity_well` o `slow_field` | `kinetic_burst` o `plasma_nova` | Crea dano de area en torno al objetivo o lanzador. Radio 230. Dano 18 con rafaga cinetica o 14 con plasma. Aumenta entropia de enemigos afectados. |
| `protocolo_emboscada` | Protocolo de Emboscada | `thermal_camo` o `stealth_field` | `quantum_leap`, `dash_burst` o `climb_jump` | Otorga +18 OVR, reinicia cooldown del arma y activa `ambushProtocolTimer` por 180 frames. El siguiente disparo recibe multiplicador 1.35 y texto `GOLPE FANTASMA`. |
| `contra_pulso` | Contra-Pulso | `phase_barrier` o `stasis_shield` | `emp_pulse` | Empuja enemigos en 180 px y les agrega penalizacion de cooldown. Funciona como contraataque defensivo. |
| `pulso_colmena` | Pulso de Colmena | `nano_repair` o `emergency_repair` | `bio_resonance` | Cura aliados cercanos por 16 HP en radio 180 y aumenta su moral. |
| `lanza_roja` | Lanza Roja | `adaptive_fury` u `overclock` | `kinetic_overload` | Crea un proyectil rojo especial con velocidad 22 y dano basado en `robot.damage * 1.8`. |

## 4. Combos basicos generados

Ademas de habilidades activas, cada cerebro puede sintetizar combos de acciones simples. Estos combos no son lo mismo que las habilidades del `AbilityPool`; son secuencias tacticas basicas.

| Accion | Coste | Comportamiento |
| --- | ---: | --- |
| `shoot` | 5 OVR | Dispara el arma normal si el cooldown lo permite. Usa dano, velocidad de proyectil y tipo de arma de la unidad. |
| `dash` | 15 OVR | Movimiento lateral rapido durante 18 frames. |
| `retreat` | 10 OVR | Dash corto alejandose del objetivo durante 14 frames. |
| `shield` | 25 OVR | Activa invulnerabilidad temporal y escudo de roca durante 60 frames. Puede reflejar proyectiles. |
| `emp` | 30 OVR | Pulso radial menor, radio 120, fuerza 6, con breve proteccion. |
| `flank` | 10 OVR | Dash lateral de flanqueo durante 20 frames, alternando direccion. |

### Reglas de generacion de combos

| Chasis | Acciones permitidas |
| --- | --- |
| `heavy` | `shoot`, `shield`, `emp`, `retreat` |
| `light` | `shoot`, `dash`, `flank`, `retreat`, `emp` |
| `standard` | Todas las acciones basicas |

El sintetizador genera entre 5 y 8 combos por clase, con 2 o 3 pasos, coste maximo 70 OVR y evita combinaciones incoherentes como `shield + dash` o `retreat + flank`.

### Combos con nombre especial

| Patron | Nombre generado | Tendencia |
| --- | --- | --- |
| `flank + shoot` | Emboscada Tactica | Rafaga / ataque |
| `shield + shoot` | Contraataque Blindado | Supervivencia |
| `emp + shoot` | Ejecucion EMP | Anti-enjambre |
| `dash + shoot` | Asalto Relampago | Rafaga / movilidad |

## 5. Ataques, proyectiles y dano

El disparo normal depende del arma equipada y de los modificadores activos.

| Arma / tipo | Velocidad aproximada | Comportamiento |
| --- | ---: | --- |
| `blaster` | 10 | Disparo estandar. Puede tener rafaga extra si la pieza tiene `rapid_fire`. |
| `plasma` | 6 | Proyectil mas lento y pesado. Usado por Nova de Plasma y algunas piezas. |
| `gauss` | 16 | Proyectil rapido. Puede perforar si la pieza tiene `gauss_pierce`. |
| Proyectil cinetico especial | 25 | Sale de `kinetic_burst`, dano 35 y 1 perforacion. |
| Lanza Roja | 22 | Sale de la sinergia `lanza_roja`, dano escalado por dano base. |

### Modificadores de dano ya activos

| Modificador | Efecto |
| --- | --- |
| `kinetic_overload` | Multiplica dano de disparo por 2.5. |
| `shadow_strike` | Si la unidad esta oculta, el ataque con hoja asesina hace +50% dano. |
| `protocolo_emboscada` | El golpe de emboscada hace x1.35. |
| Sobrecarga de estres | Segun la firma o clase, puede mejorar dano, punteria, escudo o evasion. |
| Resonancia / prestigio / trauma acumulado | `getEffectiveDamage` suma pequenas bonificaciones narrativas y de progreso. |

### Defensas de proyectiles

| Defensa | Comportamiento |
| --- | --- |
| Invulnerabilidad | Puede reflejar proyectiles y cambiarles el propietario. |
| Barrera de fase | Absorbe dano con HP propio. Al romperse por proyectil devuelve 30 OVR. |
| Escudo estatico | Absorbe dano con HP propio hasta agotarse. |
| Placas quitinosas | Reducen el dano de proyectil recibido en 18%. |
| Fantasma / glitch / organo espectral | Puede esquivar proyectiles mediante efecto de desvio o desaparicion. |
| Compatibilidad colmena | Puede repartir 50% del dano hacia un aliado conectado cercano. |
| Obstaculos | Los proyectiles chocan contra obstaculos; el silicio recibe dano y puede romperse. |
| Perforacion | Si el proyectil tiene `pierces`, atraviesa el primer objetivo, reduce su dano a 72% y no golpea dos veces al mismo objetivo. |

## 6. Equipamiento y piezas

Las piezas son la base jugable para diferenciar unidades. Al construir un robot, las piezas activas entregan habilidades y las pasivas agregan efectos permanentes.

### Movimiento

| ID | Nombre | Estadisticas | Habilidad / pasiva | Comportamiento |
| --- | --- | --- | --- | --- |
| `part_orugas` | Orugas Pesadas | Velocidad 0.36, radio 9 | `stab_mode` pasiva | Modo tanque. Al disparar puede activar un escudo estatico menor de 18 HP por 55 frames. |
| `part_propulsores` | Propulsores | Velocidad 0.84, radio 5 | `dash_burst` activa | Permite dash con invulnerabilidad breve. |
| `part_spider_legs` | Patas Aracnidas | Velocidad 0.75, radio 6 | `climb_jump` activa | Permite salto corto tactico. |
| `part_quantum_thruster` | Propulsor Cuantico | Velocidad 1.2, radio 6 | `quantum_leap` activa | Teletransporte ofensivo con onda de choque. |

### Armas

| ID | Nombre | Estadisticas | Habilidad / pasiva | Comportamiento |
| --- | --- | --- | --- | --- |
| `part_blaster` | Blaster Ligero | Dano 10, cooldown 25 | `rapid_fire` pasiva | 25% de probabilidad de disparo extra al 70% de dano. |
| `part_assassin_blade` | Hoja Asesina | Dano 45, cooldown 100 | `shadow_strike` pasiva | Si ataca oculto, hace +50% dano. |
| `part_plasma` | Canon de Plasma | Dano 16, cooldown 45 | `plasma_nova` activa | Dispara nova de plasma de area. |
| `part_gauss` | Rifle Gauss | Dano 25, cooldown 80 | `gauss_pierce` pasiva | Los disparos normales tienen 1 perforacion. |
| `part_kinetic_cannon` | Canon Cinetico | Dano 35, cooldown 60 | `kinetic_burst` activa | Dispara rafaga gauss perforante especial. |

### Sistemas

| ID | Nombre | Estadisticas | Habilidad / pasiva | Comportamiento |
| --- | --- | --- | --- | --- |
| `part_radar` | Radar Tactico | +80 vida | `tactical_vision` pasiva | Aumenta rango de vision en +110. La descripcion habla de ver tras muros, pero hoy su efecto real es rango extra. |
| `part_stasis` | Nucleo de Estasis | +120 vida | `stasis_shield` activa | Escudo estatico de 60 HP por 120 frames. |
| `part_cloak_module` | Modulo de Camuflaje | +0.1 velocidad, -1 radio | `stealth_field` activa | Campo de sigilo por 300 frames. |
| `part_nanobot_hive` | Colmena Nanobot | +50 vida | `nano_repair` activa | Cura aliados cercanos durante varios frames. |
| `part_overclocker` | Overclocker | +100 vida | `overclock` activa | Reduce cooldowns durante 240 frames. |
| `part_chrono_core` | Nucleo Crono | +150 vida, +0.3 evasion | `temporal_shift` activa | Salto temporal con invulnerabilidad. |
| `part_grav_projector` | Proyector Gravitacional | +200 vida, +0.2 agresividad | `gravity_well` activa | Campo gravitacional que atrae unidades y proyectiles. |
| `part_phase_shield` | Escudo de Fase | +180 vida | `phase_barrier` activa | Barrera de fase con devolucion de OVR al romperse. |

### Catalogo antiguo y chips

El catalogo de tienda mantiene IDs antiguos que se convierten a piezas modernas. Por ejemplo, `wpn_fast` y `wpn_balanced` se normalizan a `part_blaster`, `wpn_heavy` a `part_gauss`, `mov_treads` a `part_orugas`, `mov_legs` a `part_spider_legs` y `mov_thrusters` a `part_propulsores`.

Los chips antiguos existen como modificadores de logica:

| Chip | Efecto declarado |
| --- | --- |
| `chip_energy_shield` | +20 vida y modificador `energy_shield`. |
| `chip_emp` | +10 dano, -10 cooldown y modificador `emp`. |
| `chip_dash` | +0.1 velocidad y accion `dash`. |

Nota: `part_volatile_core` aparece en el catalogo, pero no esta en la base principal `PARTS_DB`. Eso significa que, tal como esta ahora, necesita integracion si queremos que se comporte como pieza moderna completa.

## 7. Clases base y habilidades resultantes

Las clases no solo dan estadisticas; tambien definen piezas iniciales. Al desplegarse, `buildRobot` transforma esas piezas en habilidades activas y pasivas.

| Clase | Rol inicial | Piezas por defecto | Habilidades resultantes | Comportamiento jugable |
| --- | --- | --- | --- | --- |
| Tanque Pesado (`tank`) | Brawler pesado | `part_stasis`, `part_gauss`, `part_orugas` | Activa `stasis_shield`; pasivas `gauss_pierce`, `stab_mode` | Mucha vida, lento, proyectiles perforantes, escudo y microescudo al disparar. |
| Agil Francotirador (`agile`) | Ligero evasivo | `part_phase_shield`, `part_blaster`, `part_propulsores` | Activas `phase_barrier`, `dash_burst`; pasiva `rapid_fire` | Alta evasion y movilidad, barrera fuerte, dash, disparos extra ocasionales. |
| Sombra Acechante (`stalker`) | Asesino / flanqueador | `part_cloak_module`, `part_assassin_blade`, `part_spider_legs` | Activas `stealth_field`, `climb_jump`; pasiva `shadow_strike` | Usa sigilo, salto y dano alto; si golpea oculto gana dano extra. |
| Unidad de Rescate (`medic`) | Soporte | `part_nanobot_hive`, `part_blaster`, `part_spider_legs` | Activas `nano_repair`, `climb_jump`; pasiva `rapid_fire` | Cura aliados, mantiene movilidad y todavia puede disparar con blaster. |
| Unidad Estandar (`balanced`) | Hibrido | `part_radar`, `part_plasma`, `part_spider_legs` | Activas `plasma_nova`, `climb_jump`; pasiva `tactical_vision` | Vision extendida, plasma, salto y comportamiento adaptable. |

## 8. Organos sinteticos

Los organos son la capa mas biologica del juego. Afectan estadisticas, rol tactico, seleccion de objetivos y efectos pasivos.

| ID | Nombre | Tipo | Rol / objetivo | Efectos reales en arena |
| --- | --- | --- | --- | --- |
| `org_reactor_vampirico` | Reactor Vampirico | Depredador | Brawler, busca enemigos con poca vida | +0.35 agresividad, +8 dano. Prioriza remates. Al matar cura 15% de la vida maxima. Concede `life_drain` como habilidad activa y activa conducta `STALKER`. |
| `org_nodo_berserk` | Nodo Berserk | Berserker | Brawler, objetivo cercano | +0.6 agresividad, -0.4 evasion, +15 dano. Al recibir golpes puede entrar en cascada berserker, moverse mas agresivo y dejar de retirarse. |
| `org_matriz_medica` | Matriz Medica | Soporte | Support, protege aliados heridos | -0.3 agresividad, +30 vida, alta autopreservacion. Puede usar `nano_repair`, orbitar aliados heridos y emitir pulsos medicos pasivos. |
| `org_ocular_espectral` | Ocular Espectral | Fantasma | Sniper, busca amenazas altas | +0.3 evasion, +120 vision. Mejora lectura de amenaza, movimiento espectral y probabilidad de esquivar proyectiles. |
| `org_placas_quitinosas` | Placas Quitinosas | Defensivo | Brawler resistente | +45 vida, +0.2 evasion, alta autopreservacion. Reduce dano de proyectiles en 18% y tiende a retirarse antes. |
| `org_enjambre_neumatico` | Enjambre Neumatico | Colectivo | Flanker, busca aislados | Concede `spawn_progeny`. Mejora cohesion. Al morir libera 3 drones temporales durante unos 8 segundos. |
| `org_inyector_entropia` | Inyector de Entropia | Entropico / prohibido | Disruptor, busca grupos | +0.8 agresividad, +0.5 evasion, +20 dano. Movimiento caotico, drift entropico periodico y tendencia a romper formaciones. |
| `org_nucleo_adaptativo` | Nucleo Adaptativo | Defensivo | Brawler adaptable | +50 energia maxima. Aumenta capacidad de OVR y regenera OVR de forma pasiva mas rapido. |
| `org_tallos_sensoriales` | Tallos Sensoriales | Colectivo | Sniper, busca amenazas altas | +100 vision. Comparte deteccion con aliados cercanos, aumentando su lectura tactica. |
| `org_generador_esporas` | Generador de Esporas | Parasitario | Disruptor | Concede `spawn_progeny`. Cuando recibe impactos puede crear nube de esporas que ralentiza enemigos cercanos. Absorbe muertes cercanas para curarse y ganar OVR. |

## 9. Doctrinas emergentes

Las doctrinas no son habilidades fijas. Son patrones narrativos y tacticos que el juego registra cuando una secuencia de acciones produce un resultado fuerte.

### Como se crea una doctrina

Cada unidad registra sus acciones recientes: habilidad usada, momento, estado emocional, entropia y cantidad de enemigos. Cada cierto tiempo el sistema evalua si esa secuencia produjo algo memorable.

| Resultado | Condicion principal | Efecto documental |
| --- | --- | --- |
| Leyenda | 2 o mas kills, agresion alta o disrupcion alta | Guarda una doctrina positiva con peso aprendido +0.2. |
| Catastrofe | La unidad muere, no mata a nadie y recibe mas de 30 dano | Guarda una doctrina negativa con peso aprendido -0.5. |

### Intenciones detectadas

| Intencion | Se activa por acciones parecidas a |
| --- | --- |
| `engage` | teleport, dash, blink |
| `disrupt` | shockwave, EMP, quake |
| `execute` | slam, plasma, blaster |
| `harass` | shoot, flank |
| `escape` | retreat, dodge |
| `protect` | defend, shield |
| `sacrifice` | overload |

### Etiquetas posibles

Las doctrinas pueden etiquetarse como `legend`, `catastrophe`, `berserker`, `disruptor`, `martir`, `evasivo` o `asalto-choque`, segun la forma de la secuencia y su resultado.

## 10. Protocolos de comportamiento y firmas cognitivas

Ademas de clases, organos y habilidades, algunas unidades tienen protocolos o firmas que alteran su movimiento.

### Protocolos implementados

| Protocolo | Comportamiento actual |
| --- | --- |
| `MELEE` | Si esta cerca y tiene linea de vision, puede hacer una carga corta hacia el objetivo. |
| `SUPPORT` | Cura al aliado herido mas cercano dentro de 250 px. |
| `SUMMONER` | Puede generar micro-drones si no hay demasiadas unidades en arena. |
| `PARASITE` | Si esta cerca del objetivo, drena dano pequeno y aumenta entropia del enemigo. |
| `SURVIVALIST` | Si baja de vida, prioriza retirada y evasion. |
| `STALKER` | Acecha en angulo lateral, se reposiciona alrededor de la presa y puede entrar en dash sigiloso corto antes de atacar. |
| `GUARDIAN` | Busca al aliado mas herido, se interpone entre ese aliado y la amenaza cercana, y puede activar un escudo de guardia temporal. |
| `SPLITTER` | Si esta herido o rodeado, libera fragmentos temporales con conducta de acecho para distraer y presionar al enemigo. |

### Firmas cognitivas visibles

| Firma | Efecto jugable |
| --- | --- |
| `ORBITAL` | Tiende a circular alrededor del objetivo. |
| `BERSERK` | Carga de forma mas directa y agresiva. |
| `GLITCHED` | Crea comportamiento de desvio/ghost; ahora encaja mejor como esquiva o confusion, no como penalizacion permanente. |
| `COLLECTIVE` | Se mueve con mas cohesion y lectura de grupo. |

## 11. Seleccion automatica de habilidades

La IA decide usar habilidades segun contexto. La logica revisa OVR disponible, cooldown, enemigos visibles, distancia, vida actual y tags de cada habilidad.

| Tag | Cuando tiende a usarse |
| --- | --- |
| `survival` | Cuando la vida esta bajo presion o el enemigo es peligroso. |
| `burst` | Cuando hay enemigo visible y a rango de ataque. |
| `flank` | Cuando conviene rodear o hay obstaculos. |
| `anti-swarm` | Cuando hay mas de un enemigo relevante. |
| `stealth` | Cuando hay enemigo cercano o la unidad esta vulnerable. |
| `utility` | Cuando hay vida que recuperar o ventaja general que ganar. |
| `control` | Cuando el enemigo esta a distancia media/corta y puede ser interrumpido. |
| `mobility` | Cuando hay objetivo visible pero hace falta cerrar distancia o escapar de presion. |

Si una unidad no tiene lista de habilidades definida, el sistema puede considerar todo el pool como fallback. En juego normal, las piezas deberian entregar una lista concreta para que cada unidad se sienta diferente.

## 12. Debug de habilidades

Existe un panel de Debug de Habilidades en el dashboard. Sirve para probar habilidades en combate real.

| Control | Uso |
| --- | --- |
| `OVR real` | Prueba la habilidad respetando OVR y cooldown reales. |
| `OVR libre` | Fuerza OVR y limpia cooldown para probar la habilidad sin esperar. |
| `Todas` | Muestra todas las habilidades disponibles del pool. |
| `Equipo` | Filtra las habilidades equipadas por la unidad seleccionada. |
| Historial | Registra exito o error al disparar habilidades desde laboratorio. |

Este panel es la herramienta principal para comprobar sensacion real: si la habilidad se entiende, si se nota, si rompe el ritmo o si necesita balance.

## 13. Puntos a ordenar o mejorar

| Tema | Estado actual | Recomendacion |
| --- | --- | --- |
| `life_drain` | Ya es habilidad activa y el Reactor Vampirico conserva curacion pasiva por baja. | Ajustar balance fino despues de probarlo en oleadas reales. |
| `part_volatile_core` | Aparece en catalogo, pero no en `PARTS_DB`. | Integrarla como pieza real o retirarla del catalogo jugable. |
| `tactical_vision` | La descripcion sugiere ver tras muros, pero el efecto real es +110 vision. | Elegir: cambiar texto o implementar vision especial. |
| `slow_field` | Ralentiza enemigos presentes al activar; no parece reaplicar continuamente a nuevos enemigos que entran. | Si queremos que sea campo real, aplicar slow durante todo el timer. |
| Protocolos `STALKER`, `GUARDIAN`, `SPLITTER` | Ya tienen conducta modular en arena. | Probarlos en oleadas reales para ajustar cooldowns, vida de fragmentos y lectura visual. |
| Catalogo antiguo | Algunos IDs se aliasan a piezas modernas. | Mantener tabla de conversion o migrar tienda al sistema de piezas nuevas. |
| Clases y piezas | Las clases funcionan mejor si cada slot de unidad conserva su loadout propio. | Continuar reforzando que comprar unidad nueva agregue copia unica y no reemplace la existente. |

## 14. Lectura jugable rapida

Si queremos que el sistema se sienta mas logico para el jugador:

| Fantasia | Que deberia equipar | Resultado esperado |
| --- | --- | --- |
| Tanque defensivo | Orugas + Gauss + Estasis + Placas Quitinosas | Aguanta, perfora, bloquea dano y avanza lento. |
| Asesino sigiloso | Camuflaje + Hoja Asesina + Patas Aracnidas | Se oculta, salta, golpea fuerte y busca ventanas de emboscada. |
| Medico de colmena | Nanobots + Matriz Medica + Bio Resonancia | Cura, acompana aliados y activa Pulso de Colmena. |
| Depredador vampirico | Reactor Vampirico + arma de alto dano | Remata objetivos debiles y se cura al matar. |
| Disruptor entropico | Inyector de Entropia + EMP / gravedad / esporas | Rompe formaciones, ralentiza, empuja o arrastra enemigos. |
| Francotirador espectral | Ocular Espectral + Gauss / Radar | Ve mas lejos, prioriza amenazas y esquiva mejor. |

Este documento deja la base organizada para el siguiente paso: decidir que fantasias queremos reforzar primero y convertir cada una en una clase, build o arquetipo claramente legible para el jugador.
