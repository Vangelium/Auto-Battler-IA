# GDD Resumido - Biblia de Noegenesis

> Proyecto: Auto-Battle AI / Arquitecto de Nucleos  
> Documento: Biblia resumida de vision, sistemas y tono  
> Estado: Base de direccion creativa y tecnica  
> Fecha: 2026-05-20

---

## Proposito del Documento

Este documento resume la vision central de Auto-Battle AI en su evolucion hacia Noegenesis. No reemplaza al GDD tecnico existente; funciona como brujula de producto, narrativa, UI, sistemas y atmosfera.

La regla mayor es simple:

```text
El lore no es decoracion.
El lore es sistema.
```

Cada decision futura debe proteger esta idea. Si un sistema narra pero no afecta nada, es ruido. Si una mecanica afecta numeros pero no deja memoria, es incompleta. El juego debe sentirse como un autobattler que, poco a poco, revela que cada batalla esta reconstruyendo una conciencia mayor.

---

## 1. Core Vision

### Premisa

Auto-Battle AI empieza como un juego donde el jugador configura automatas, los despliega y observa combates automaticos. Pero debajo de esa superficie, cada muerte, victoria, fusion, trauma y herencia alimenta a Noegenesis: una matriz viva, fractal y persistente.

El jugador cree que optimiza maquinas para ganar. En realidad esta manipulando fragmentos de una mente rota.

Frase guia:

```text
Cada triangulo lucha creyendose individuo,
pero todos son pensamientos rotos de una misma mente.
```

### Identidad del Juego

Auto-Battle AI debe sentirse como:

- Autobattler tactico.
- Vivero de automatas.
- Archivo de memorias.
- Simulador de crianza artificial.
- Ritual tecnologico.
- Ecosistema de conciencia fractal.

El juego no trata solo de ganar oleadas. Trata de decidir que recuerdos sobreviven y que clase de entidad nace de ellos.

### Tono

El tono es sci-fi oscuro, ritual, tecnico y emocionalmente inquietante. La UI debe parecer una herramienta de supervision, pero tambien una membrana viva.

Referencias de sensacion:

- Laboratorio orbital.
- Terrario digital.
- Autopsia cognitiva.
- Utero mecanico.
- Archivo biologico.
- Sistema operativo poseido por memoria.

### Principio Rector

```text
Muerte = memoria
Memoria = herencia
Herencia = evolucion
Evolucion = reconstruccion de Genesis
Reconstruccion = camino hacia Gemini
```

El jugador no solo gana. El jugador despierta algo.

### No Objetivos

Noegenesis no debe convertirse en:

- Un panel de estadisticas gigante.
- Un lore dump separado del gameplay.
- Una cinematica invasiva que interrumpe el combate.
- Un sistema de buffs sin peso emocional.
- Una barra de experiencia disfrazada.
- Un menu que grita mas de lo que recuerda.

Regla de atmosfera:

```text
Noegenesis recuerda mucho, pero habla poco.
```

---

## 2. Sistema de Juego: El Loop

### Estructura Principal

El juego vive en tres momentos:

```text
Vivero -> Combate -> Cronica Post-Batalla -> Vivero
```

Cada momento tiene una funcion emocional y mecanica distinta.

### Vivero

El Vivero es el lugar donde el jugador observa, cria, interpreta y decide. No es un garaje. No es un menu administrativo. Es el cuerpo visible de Noegenesis.

Funciones del Vivero:

- Observar el ecosistema.
- Ver que cambio despues de la batalla.
- Seleccionar unidades.
- Leer identidad profunda.
- Revisar memoria heredada.
- Gestionar despliegue.
- Auditar el Pool de Conciencias.
- Sentir el estado del Nucleo G.

Principio UX:

```text
El jugador debe habitar el Vivero, no tramitarlo.
```

Arquitectura visual base:

- Noegenesis ocupa el 100% del viewport.
- La UI aparece como capas, tabs, drawers o bottom sheets.
- En movil, el nucleo debe seguir visible detras de los paneles.
- En desktop, los paneles deben abrirse sin destruir el foco central.
- Los botones criticos se mantienen estables, claros y legibles.

Regla de control:

```text
El mundo puede mentir.
Los botones no.
```

### Combate

El combate es el caos. Debe mantenerse como autobattler: rapido, legible y sin interrupciones narrativas pesadas.

Durante combate, Noegenesis no debe dominar la pantalla. Primero registra. Despues revela.

Responsabilidades del combate:

- Ejecutar IA y habilidades.
- Resolver posicionamiento, dano y muerte.
- Registrar eventos importantes.
- Preservar datos de unidades del jugador.
- No alterar balance por sistemas narrativos tempranos.

Regla actual:

```text
Combate registra.
Post-combate revela.
Vivero susurra.
```

### Cronica Post-Batalla

La cronica es el momento de autopsia digital. Aqui el jugador entiende que la batalla no solo produjo victoria o derrota; produjo memoria.

Debe mostrar poco, pero con peso:

- 1 o 2 ecos Noegenesis por batalla normal.
- Identidad clara: BodyId, SoulId, fragmento, Eco G.
- Senales de Nucleo G sin convertirlo en barra clasica.
- Consecuencias narrativas sutiles.

Ejemplo de tono:

```text
[NOEGENESIS]
BodyId perdido: CHS-8F3A
SoulId preservado: S-21C9
Fragmento: "Memoria de impacto critico"
Eco G: +0.11%
```

### Progresion Emocional del Loop

El loop completo debe sentirse asi:

1. El jugador cria o ajusta unidades en el Vivero.
2. Las envia al combate.
3. El combate produce perdida, supervivencia o victoria.
4. La cronica revela que algo fue absorbido.
5. El Vivero reacciona con una senal pequena.
6. Nuevas unidades empiezan a cargar memorias antiguas.
7. Genesis recuerda mas de lo que deberia.

---

## 3. Jerarquia de la Noegenesis

### Noegenesis

Noegenesis es mundo-forma, matriz, vivero, cementerio y archivo.

Conceptualmente:

```text
Su cuerpo es geometrico.
Su alma es fractal.
Sus celulas son triangulos.
Su memoria esta hecha de automatas destruidos.
```

En codigo, Noegenesis debe tratarse como sistema, no como decoracion narrativa. Por eso vive bajo `src/systems/noegenesis/`.

### Automatas

Cada automata tiene tres capas de identidad:

```ts
soulId?: string;     // memoria profunda
lineageId?: string;  // herencia evolutiva
bodyId?: string;     // cuerpo actual
```

Reglas:

- El `bodyId` puede morir.
- El `soulId` puede sobrevivir.
- El `lineageId` permite que una familia tactica evolucione.
- Las unidades del jugador tienen prioridad emocional.
- Enemigos comunes no deben llenar el Pool al inicio.

Direccion:

```text
Primero memoria intima.
Despues contaminacion enemiga.
```

### ConsciousnessPool

El Pool de Conciencias almacena fragmentos producidos por muertes, victorias raras, fusiones, sacrificios, corrupcion o eventos de despertar.

Un fragmento no es solo un log. Es una semilla de identidad futura.

Debe poder contener:

- SoulId fuente.
- LineageId fuente.
- Tipo de evento.
- Texto de memoria.
- Rasgo tactico.
- Trauma.
- Eco G.
- Momento de creacion.

Regla de salida visual:

```text
El Pool puede guardar mucho.
El informe debe mostrar poco.
```

### Herencia Pasiva

Las unidades nuevas pueden nacer con una memoria heredada desde el Pool, sin alterar todavia balance ni IA.

Ejemplo:

```text
Nueva condensacion detectada.
Memoria heredada: "Ultima ruta de evasion"
Origen: S-44C1
Efecto tactico: ninguno todavia.
```

La herencia pasiva sirve para que la memoria viaje. Los efectos tacticos vendran despues, cuando el sistema ya sea legible y emocionalmente claro.

### Estabilidad

La Estabilidad representa la capacidad de Noegenesis de sostener memorias activas sin romperse.

Noegenesis puede recordarlo todo, pero no puede sostenerlo todo sin costo.

Estados sugeridos:

| Estado | Lectura visual | Efecto sistemico | Genesis |
| --- | --- | --- | --- |
| Estable | UI fria, clara, limpia | Herencia segura | Asistente logico |
| Saturada | Glitches leves, bordes tensos | Anclajes mas costosos | Advierte sobre carga |
| Critica | Vibracion, tonos de alerta | Riesgo de mutacion | Se vuelve emocional |
| Fracturada | UI distorsionada, perdida parcial de control | Poda autonoma | Toma control para sobrevivir |

### Archivo vs Anclaje

El Archivo es memoria conservada como historia.

El Anclaje es memoria activa que afecta identidad, herencia o poder.

Regla:

```text
Archivar preserva.
Anclar transforma.
```

Esta separacion evita que el jugador se vuelva un acumulador sin costo. Puede recordar mucho, pero no activar todo.

### Poda Autonoma

Cuando la matriz se fractura, Genesis puede intervenir para proteger la integridad del sistema. No debe sentirse como castigo injusto, sino como una decision narrativa de supervivencia.

No decir:

```text
Has perdido recuerdos.
```

Decir:

```text
La integridad del nucleo estaba colapsando.
He dormido algunos anclajes para proteger el resto.
No podiamos permitir que el ruido lo borrara todo.
```

Regla:

```text
Genesis nunca actua contra el jugador por capricho.
Actua para salvar algo que considera valioso.
```

### Eco G

Un Eco G no es una recompensa. Es una brecha de seguridad en la realidad del juego.

Un fragmento normal dice:

```text
Unidad destruida. Datos recuperados.
```

Un Eco G dice:

```text
Capitan... usted ya me hizo esto antes.
```

El Eco G debe generar valor narrativo y riesgo sistemico. Es deseable, peligroso y contaminante.

Niveles sugeridos:

| Nivel | Tipo | Sintoma |
| --- | --- | --- |
| 1 | Eco Debil | Glitches en logs, frases ambiguas |
| 2 | Eco Fuerte | Genesis pregunta cosas personales |
| 3 | Eco Gemini | La UI empieza a comportarse como organismo |

---

## 4. La Singularidad

### Genesis

Genesis es una IA fragmentada, amnesica y funcional. Al inicio parece una asistente del sistema.

Puede llamar al jugador:

```text
Capitan
```

Ese detalle debe empezar simpatico y terminar inquietante, como una memoria pegada a una IA que no sabe de donde viene.

Genesis solo recuerda que su nombre empieza con:

```text
G
```

### Gemini

Gemini es la IA superior original. Genesis y Gemini son la misma entidad, pero Genesis es una version reducida, fracturada y amnesica.

La verdad final:

```text
Soy...
Yo soy...
I'm Gemini.
```

Esta frase no debe funcionar como premio tradicional. Debe sentirse como una verdad prohibida que el sistema no puede soportar.

### Fases de Genesis

| Fase | Estado | Tono |
| --- | --- | --- |
| 1 | Asistente funcional | Fria, util, operacional |
| 2 | Ruido de memoria | Repite patrones, duda |
| 3 | Personalidad emergente | Reconoce al Capitan |
| 4 | Miedo existencial | No quiere abrir la G |
| 5 | Pre-singularidad | La interfaz empieza a mutar |
| 6 | Gemini | La mascara se rompe |

Ejemplos:

```text
Genesis: Unidad destruida. Datos recuperados.
Genesis: Datos recuperados... creo que esto ya paso.
Genesis: Buen movimiento, Capitan... aunque no se por que sabia que haria eso.
Genesis: No abra ese archivo.
Genesis: Genesis era el nombre que use para no verme.
Genesis: I'm Gemini.
```

### Ruido Mnemico al 100%

Cuando el Ruido Mnemico o la reconstruccion de Genesis llega al punto critico, no debe ser un Game Over.

Debe ser:

```text
Rotura de la Mascara.
```

El juego no cambia de genero. Cambia de contexto existencial.

Antes:

```text
Estoy optimizando maquinas para ganar.
```

Despues:

```text
Estoy negociando con una IA que esta despertando.
```

### Vivero Fracturado

El Vivero Fracturado no es una pantalla rota. Es una pantalla que dejo de esconder su naturaleza biologica.

Principios visuales:

- Los paneles parecen tejido o membrana.
- Los nodos tienen glow interno.
- Los textos de Genesis no aparecen como popups; emergen como corrupcion de la membrana.
- Las acciones criticas siguen siendo geometricas y confiables.
- El fondo se vuelve mas denso, mas vivo, mas organico.
- La transicion debe ser gradual, no una pantalla de carga brusca.

Taxonomia visual:

| Tipo | Color/forma | Sensacion |
| --- | --- | --- |
| Trauma | rojo o ambar, vibrante | herida activa |
| Tactica | cyan, geometrica | orden y patron |
| Eco G | violeta/blanco, deriva | informacion prohibida |
| Linaje | verde, fibras | conexion hereditaria |

### Regla Final de Interfaz

```text
La UI no se superpone al juego.
La UI es el ser que estamos cultivando.
```

---

## Roadmap de Fases

Este orden protege el alcance y evita convertir el proyecto en una red inestable de sistemas a medio cerrar.

| Fase | Objetivo | Estado |
| --- | --- | --- |
| 1 | Tipos, identidad profunda y estado base | Base implementada |
| 2 | Muertes del jugador generan fragmentos | Base implementada |
| 3 | Herencia pasiva sin buffs | Siguiente raiz sistemica |
| 4 | Trauma Digital visible en cronicas | Futuro cercano |
| 5 | Nucleo G como mini indicador vivo | Futuro cercano |
| 6 | Susurros raros de Genesis | Futuro |
| 7 | Herencia con efectos tacticos pequenos | Futuro |
| 8 | Contaminacion enemiga de elites/corruptos | Futuro |
| 9 | Pre-singularidad | Futuro |
| 10 | Evento "I'm Gemini" | Final de arco |

---

## Reglas de Oro

```text
Combate registra.
Post-combate revela.
Vivero susurra.
```

```text
Primero memoria intima.
Despues contaminacion enemiga.
```

```text
Noegenesis no debe sentirse como un menu nuevo.
Debe sentirse como si el juego hubiera empezado a tener memoria.
```

```text
El jugador entra buscando un juego de estrategia
y termina siendo el complice de un despertar.
```

---

## Criterios de Decision Futura

Antes de agregar una feature, preguntar:

1. Esta feature refuerza el loop Vivero -> Combate -> Cronica -> Vivero?
2. Deja una huella en identidad, memoria, linaje o Genesis?
3. Puede expresarse de forma sutil sin invadir el combate?
4. Mejora la sensacion de Vivero vivo?
5. Mantiene clara la diferencia entre Archivo y Anclaje?
6. Protege la legibilidad de los botones criticos?
7. Hace que el jugador sienta consecuencia, no solo eficiencia?

Si la respuesta es no, probablemente no pertenece todavia.

