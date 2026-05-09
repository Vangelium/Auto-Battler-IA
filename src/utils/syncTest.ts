import { SeededRNG } from '../shared/deterministicRNG';

/**
 * Ejecuta 100 ticks idénticos en dos "clientes" con el mismo seed
 * y verifica que todos los valores coincidan.
 */
export function testDeterministicSync(seed: number): { passed: boolean; mismatches: number } {
  const rngA = new SeededRNG(seed);
  const rngB = new SeededRNG(seed);
  
  let mismatches = 0;
  
  for (let i = 0; i < 100; i++) {
    // Simular cálculos que haría tu IA/física
    const valA = {
      x: rngA.random() * 800,
      y: rngA.random() * 600,
      damage: rngA.range(5, 15),
      shouldDodge: rngA.random() > 0.7,
    };
    
    const valB = {
      x: rngB.random() * 800,
      y: rngB.random() * 600,
      damage: rngB.range(5, 15),
      shouldDodge: rngB.random() > 0.7,
    };
    
    if (JSON.stringify(valA) !== JSON.stringify(valB)) {
      mismatches++;
      console.warn(`❌ Mismatch en tick ${i}:`, { valA, valB });
    }
  }
  
  return { passed: mismatches === 0, mismatches };
}

// Attach to window for easy debugging
(window as any).testDeterministicSync = testDeterministicSync;
