/**
 * LevelGenerator.ts
 * Motor de Generación Táctica Procedural de Arenas.
 * Genera mapas con intención de diseño usando una grilla 5x5 de "celdas tácticas",
 * micro-cobertura, waypoints para la IA y elementos interactivos por bioma.
 */

import { Obstacle, TacticalCell, TacticalCellType, TacticalMap, Landmark, InteractiveElement } from '../types';
import { VisualBiome } from '../types';

// --------------------------------------------------------
// GENERADOR DE NÚMEROS PSEUDOALEATORIOS CON SEMILLA
// Permite mapas reproducibles: misma semilla = mismo mapa.
// --------------------------------------------------------
function crearGenerador(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

// --------------------------------------------------------
// DISTRIBUCIÓN DE TIPOS DE CELDA
// OPEN: 30% | COVER: 40% | CHOKE: 20% | LANDMARK: 10%
// --------------------------------------------------------
function asignarTipoCelda(rand: number): TacticalCellType {
  if (rand < 0.10) return 'LANDMARK';
  if (rand < 0.30) return 'CHOKE';
  if (rand < 0.70) return 'COVER';
  return 'OPEN';
}

// --------------------------------------------------------
// GARANTÍAS DE DISEÑO MÍNIMO
// Los bordes extremos siempre son OPEN para que los robots
// tengan espacio de spawn. El centro tiende a CHOKE.
// --------------------------------------------------------
function tipoCeldaConReglas(col: number, row: number, randVal: number): TacticalCellType {
  const esBorde = col === 0 || col === 4 || row === 0 || row === 4;
  const esCentro = col === 2 && row === 2;

  if (esBorde) return 'OPEN';
  if (esCentro) return 'CHOKE';

  return asignarTipoCelda(randVal);
}

// --------------------------------------------------------
// GENERACIÓN DE OBSTÁCULOS POR TIPO DE CELDA Y BIOMA
// Obstáculos pequeños: radio de colisión 15-25px máximo.
// --------------------------------------------------------
function generarObstaculosEnCelda(
  col: number,
  row: number,
  tipo: TacticalCellType,
  celdaW: number,
  celdaH: number,
  biome: VisualBiome,
  rng: () => number,
  idBase: string
): Obstacle[] {
  const obstacles: Obstacle[] = [];

  const ox = col * celdaW;
  const oy = row * celdaH;

  if (tipo === 'OPEN') {
    // Zona abierta: sin obstáculos físicos
    return [];
  }

  if (tipo === 'LANDMARK') {
    // El landmark se genera por separado con su propia lógica
    return [];
  }

  if (tipo === 'COVER') {
    // 2-3 elementos pequeños de micro-cobertura dispersos en la celda
    const cantidad = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < cantidad; i++) {
      const margen = 25;
      const cx = ox + margen + rng() * (celdaW - margen * 2);
      const cy = oy + margen + rng() * (celdaH - margen * 2);
      const esTitanio = rng() > 0.4;

      const shape = elegirFormaVisual(biome.id, rng);
      const { w, h } = tamañoParaForma(shape);

      obstacles.push({
        id: `${idBase}_cover_${col}_${row}_${i}`,
        x: cx - w / 2,
        y: cy - h / 2,
        width: w,
        height: h,
        type: esTitanio ? 'titanium' : 'silicon',
        isDestructible: !esTitanio,
        hp: esTitanio ? undefined : 40 + Math.floor(rng() * 20),
        maxHp: esTitanio ? undefined : 60,
        coverValue: 0.6 + rng() * 0.3,
        visualShape: shape,
      });
    }
    return obstacles;
  }

  if (tipo === 'CHOKE') {
    // Pasillo: dos muros largos que dejan un corredor estrecho
    // La orientación varía (horizontal o vertical)
    const horizontal = rng() > 0.5;
    const anchoCorredor = 55 + rng() * 20; // Espacio para 2 robots

    if (horizontal) {
      const grosor = 18 + rng() * 8;
      const largo = celdaW * 0.75;
      const sx = ox + celdaW * 0.125;
      const midY = oy + celdaH / 2;

      // Muro superior
      obstacles.push({
        id: `${idBase}_choke_${col}_${row}_top`,
        x: sx, y: midY - anchoCorredor / 2 - grosor,
        width: largo, height: grosor,
        type: 'titanium', coverValue: 0.9, visualShape: 'panel',
      });
      // Muro inferior
      obstacles.push({
        id: `${idBase}_choke_${col}_${row}_bot`,
        x: sx, y: midY + anchoCorredor / 2,
        width: largo, height: grosor,
        type: 'titanium', coverValue: 0.9, visualShape: 'panel',
      });
    } else {
      const grosor = 18 + rng() * 8;
      const largo = celdaH * 0.75;
      const sy = oy + celdaH * 0.125;
      const midX = ox + celdaW / 2;

      // Muro izquierdo
      obstacles.push({
        id: `${idBase}_choke_${col}_${row}_left`,
        x: midX - anchoCorredor / 2 - grosor, y: sy,
        width: grosor, height: largo,
        type: 'titanium', coverValue: 0.9, visualShape: 'panel',
      });
      // Muro derecho
      obstacles.push({
        id: `${idBase}_choke_${col}_${row}_right`,
        x: midX + anchoCorredor / 2, y: sy,
        width: grosor, height: largo,
        type: 'titanium', coverValue: 0.9, visualShape: 'panel',
      });
    }
    return obstacles;
  }

  return obstacles;
}

/**
 * Elige la forma visual según el bioma (puramente estética).
 */
function elegirFormaVisual(biomeId: string, rng: () => number): Obstacle['visualShape'] {
  if (biomeId === 'industrial') {
    const formas: Obstacle['visualShape'][] = ['barrel', 'panel', 'rubble'];
    return formas[Math.floor(rng() * formas.length)];
  }
  if (biomeId === 'neon') {
    const formas: Obstacle['visualShape'][] = ['column', 'panel'];
    return formas[Math.floor(rng() * formas.length)];
  }
  // desert
  const formas: Obstacle['visualShape'][] = ['rock', 'rubble'];
  return formas[Math.floor(rng() * formas.length)];
}

/**
 * Devuelve dimensiones para la forma.
 * Todos los valores mantienen la hitbox ≤ 50px en cualquier eje.
 */
function tamañoParaForma(shape: Obstacle['visualShape']): { w: number; h: number } {
  switch (shape) {
    case 'barrel':   return { w: 28, h: 28 };
    case 'rock':     return { w: 38, h: 30 };
    case 'panel':    return { w: 45, h: 18 };
    case 'column':   return { w: 22, h: 22 };
    case 'rubble':   return { w: 35, h: 22 };
    default:         return { w: 30, h: 30 };
  }
}

// --------------------------------------------------------
// GENERACIÓN DE LANDMARK
// Cada bioma tiene su landmark único con posición variable.
// --------------------------------------------------------
function generarLandmark(
  biome: VisualBiome,
  celdaX: number,
  celdaY: number,
  celdaW: number,
  celdaH: number,
  rng: () => number
): Landmark {
  const cx = celdaX + celdaW / 2;
  const cy = celdaY + celdaH / 2;
  const rotacion = rng() * Math.PI * 2;

  let tipo: Landmark['type'];
  let obstaculos: Obstacle[] = [];

  if (biome.id === 'industrial') {
    tipo = 'torre_tuberias';
    // Torre central con 4 pilares de apoyo
    obstaculos = [
      { id: 'lm_core', x: cx - 15, y: cy - 15, width: 30, height: 30, type: 'titanium', coverValue: 1.0, visualShape: 'column' },
      { id: 'lm_n',    x: cx - 8,  y: cy - 50, width: 16, height: 20, type: 'titanium', coverValue: 0.7, visualShape: 'barrel' },
      { id: 'lm_s',    x: cx - 8,  y: cy + 30, width: 16, height: 20, type: 'titanium', coverValue: 0.7, visualShape: 'barrel' },
      { id: 'lm_e',    x: cx + 30, y: cy - 8,  width: 20, height: 16, type: 'titanium', coverValue: 0.7, visualShape: 'barrel' },
      { id: 'lm_o',    x: cx - 50, y: cy - 8,  width: 20, height: 16, type: 'titanium', coverValue: 0.7, visualShape: 'barrel' },
    ];
  } else if (biome.id === 'neon') {
    tipo = 'mercado_neon';
    // Varios puestos/columnas formando un mercado abierto en el centro
    obstaculos = [
      { id: 'lm_c1', x: cx - 40, y: cy - 40, width: 20, height: 20, type: 'titanium', coverValue: 0.8, visualShape: 'column' },
      { id: 'lm_c2', x: cx + 20, y: cy - 40, width: 20, height: 20, type: 'titanium', coverValue: 0.8, visualShape: 'column' },
      { id: 'lm_c3', x: cx - 40, y: cy + 20, width: 20, height: 20, type: 'titanium', coverValue: 0.8, visualShape: 'column' },
      { id: 'lm_c4', x: cx + 20, y: cy + 20, width: 20, height: 20, type: 'titanium', coverValue: 0.8, visualShape: 'column' },
      { id: 'lm_panel', x: cx - 15, y: cy - 8, width: 30, height: 16, type: 'silicon', isDestructible: true, hp: 50, maxHp: 50, coverValue: 0.5, visualShape: 'panel' },
    ];
  } else {
    tipo = 'canon_erosionado';
    // Pasillo sinuoso: rocas grandes a ambos lados con gap central
    obstaculos = [
      { id: 'lm_r1', x: cx - 55, y: cy - 48, width: 40, height: 35, type: 'titanium', coverValue: 0.9, visualShape: 'rock' },
      { id: 'lm_r2', x: cx + 15, y: cy - 48, width: 40, height: 35, type: 'titanium', coverValue: 0.9, visualShape: 'rock' },
      { id: 'lm_r3', x: cx - 55, y: cy + 13, width: 40, height: 35, type: 'titanium', coverValue: 0.9, visualShape: 'rock' },
      { id: 'lm_r4', x: cx + 15, y: cy + 13, width: 40, height: 35, type: 'titanium', coverValue: 0.9, visualShape: 'rock' },
    ];
  }

  return { id: 'landmark_0', x: cx, y: cy, type: tipo, rotation: rotacion, obstacles: obstaculos };
}

// --------------------------------------------------------
// GENERACIÓN DE WAYPOINTS
// Puntos colocados en: centros OPEN, aperturas de CHOKE,
// y esquinas detrás de cobertura.
// --------------------------------------------------------
function generarWaypoints(
  cells: TacticalCell[],
  celdaW: number,
  celdaH: number,
  rng: () => number
): { x: number; y: number }[] {
  const waypoints: { x: number; y: number }[] = [];

  for (const celda of cells) {
    const ox = celda.col * celdaW;
    const oy = celda.row * celdaH;

    if (celda.type === 'OPEN') {
      // Waypoint central con pequeña variación
      waypoints.push({
        x: ox + celdaW * (0.3 + rng() * 0.4),
        y: oy + celdaH * (0.3 + rng() * 0.4),
      });
    }

    if (celda.type === 'CHOKE') {
      // Dos waypoints en las entradas del pasillo
      waypoints.push({ x: ox + celdaW * 0.1, y: oy + celdaH * 0.5 });
      waypoints.push({ x: ox + celdaW * 0.9, y: oy + celdaH * 0.5 });
    }

    if (celda.type === 'COVER') {
      // Waypoint detrás de la esquina: útil para flanqueo
      const esquinaX = rng() > 0.5 ? ox + 15 : ox + celdaW - 15;
      const esquinaY = rng() > 0.5 ? oy + 15 : oy + celdaH - 15;
      waypoints.push({ x: esquinaX, y: esquinaY });
    }
  }

  // Limitar a 12 waypoints máximo, elegir los más distribuidos
  if (waypoints.length > 12) {
    const paso = Math.floor(waypoints.length / 12);
    return waypoints.filter((_, i) => i % paso === 0).slice(0, 12);
  }

  return waypoints;
}

// --------------------------------------------------------
// GENERACIÓN DE ELEMENTOS INTERACTIVOS
// MVP: VAPOR (Industrial) y DUNAS (Árido).
// --------------------------------------------------------
function generarElementosInteractivos(
  biome: VisualBiome,
  w: number,
  h: number,
  rng: () => number
): InteractiveElement[] {
  const elementos: InteractiveElement[] = [];

  if (biome.id === 'industrial') {
    // 2-3 zonas de vapor, preferentemente en zonas medias del mapa
    const cantidad = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < cantidad; i++) {
      elementos.push({
        id: `vapor_${i}`,
        x: w * 0.2 + rng() * w * 0.6,
        y: h * 0.2 + rng() * h * 0.6,
        radius: 50 + rng() * 30,
        type: 'vapor',
        isActive: true,
        timer: 0,
      });
    }
  } else if (biome.id === 'desert') {
    // 2-3 zonas de duna que ralentizan
    const cantidad = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < cantidad; i++) {
      elementos.push({
        id: `duna_${i}`,
        x: w * 0.15 + rng() * w * 0.7,
        y: h * 0.15 + rng() * h * 0.7,
        radius: 60 + rng() * 40,
        type: 'duna',
        isActive: true,
        timer: 0,
      });
    }
  }
  // Neón: Hologramas están en post-MVP, no se generan aún.

  return elementos.slice(0, 3); // Máx 3 elementos interactivos
}

// --------------------------------------------------------
// FUNCIÓN PRINCIPAL DE EXPORTACIÓN
// --------------------------------------------------------
/**
 * Genera un mapa táctico completo con intención de diseño.
 * @param seed         Semilla para reproducibilidad
 * @param biome        Bioma visual activo
 * @param canvasW      Ancho del canvas en píxeles
 * @param canvasH      Alto del canvas en píxeles
 */
export function generarMapaTactico(
  seed: number,
  biome: VisualBiome,
  canvasW: number,
  canvasH: number
): TacticalMap {
  const rng = crearGenerador(seed);

  const COLS = 5;
  const FILAS = 5;
  const celdaW = canvasW / COLS;
  const celdaH = canvasH / FILAS;

  // --- Paso 1: Construir la grilla táctica ---
  const celdas: TacticalCell[] = [];
  let hayLandmark = false;
  let celdaLandmark: TacticalCell | null = null;

  for (let row = 0; row < FILAS; row++) {
    for (let col = 0; col < COLS; col++) {
      const randVal = rng();
      let tipo = tipoCeldaConReglas(col, row, randVal);

      // Solo puede haber 1 LANDMARK por mapa
      if (tipo === 'LANDMARK') {
        if (hayLandmark) {
          tipo = 'COVER'; // Degradar si ya existe uno
        } else {
          hayLandmark = true;
        }
      }

      const celda: TacticalCell = {
        col, row, type: tipo,
        coverDensity: tipo === 'CHOKE' ? 0.9 : tipo === 'COVER' ? 0.5 : tipo === 'LANDMARK' ? 0.8 : 0.1,
      };
      celdas.push(celda);
      if (tipo === 'LANDMARK' && !celdaLandmark) celdaLandmark = celda;
    }
  }

  // --- Paso 2: Generar obstáculos por celda ---
  const idBase = `mapa_${seed}`;
  let todosLosObstaculos: Obstacle[] = [];

  for (const celda of celdas) {
    if (celda.type === 'LANDMARK') continue; // Los del landmark se añaden aparte
    const obs = generarObstaculosEnCelda(
      celda.col, celda.row, celda.type,
      celdaW, celdaH, biome, rng, idBase
    );
    todosLosObstaculos.push(...obs);
  }

  // Limitar a 30 obstáculos máximo para rendimiento
  todosLosObstaculos = todosLosObstaculos.slice(0, 30);

  // --- Paso 3: Generar Landmark ---
  const landmarks: Landmark[] = [];
  if (celdaLandmark) {
    const lm = generarLandmark(
      biome,
      celdaLandmark.col * celdaW,
      celdaLandmark.row * celdaH,
      celdaW, celdaH, rng
    );
    landmarks.push(lm);
    // Añadir obstáculos físicos del landmark a la lista general
    todosLosObstaculos.push(...lm.obstacles);
  }

  // --- Paso 4: Generar Waypoints ---
  const waypoints = generarWaypoints(celdas, celdaW, celdaH, rng);

  // --- Paso 5: Generar Elementos Interactivos ---
  const elementosInteractivos = generarElementosInteractivos(biome, canvasW, canvasH, rng);

  return {
    seed,
    cells: celdas,
    obstacles: todosLosObstaculos,
    landmarks,
    waypoints,
    interactiveElements: elementosInteractivos,
  };
}
