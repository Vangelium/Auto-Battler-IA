/**
 * RNG determinista con seed (Mulberry32)
 * Usa el mismo seed en servidor y cliente -> mismos resultados
 */
export class SeededRNG {
  private seed: number;

  constructor(seed: number) {
    this.seed = seed >>> 0; // asegurar uint32
  }

  // Genera número float [0, 1)
  random(): number {
    let t = (this.seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Entero en rango [min, max]
  range(min: number, max: number): number {
    return Math.floor(this.random() * (max - min + 1)) + min;
  }

  // Elegir elemento aleatorio de array
  choice<T>(arr: T[]): T {
    return arr[Math.floor(this.random() * arr.length)];
  }

  // Shuffle Fisher-Yates determinista
  shuffle<T>(arr: T[]): T[] {
    const result = [...arr];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  // Para debug: obtener estado actual del seed
  getSeed(): number {
    return this.seed;
  }
}

// Helper: generar seed desde string (ej: roomId + timestamp)
export function stringToSeed(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0; // convertir a int32
  }
  return Math.abs(hash) >>> 0;
}

export const GlobalRNG = new SeededRNG(42); // Default for testing
