import { PARTS_DB } from '../data/partsData';
import { RobotBuild, DerivedStats } from '../types';

export function buildRobot(
  id: string,
  name: string,
  parts: RobotBuild['parts']
): RobotBuild {
  let hp = 100; // Base HP
  let dmg = 10; // Base DMG
  let evaList: number[] = [];
  let agrList: number[] = [];

  const partIds = [parts.sistema, parts.arma, parts.movimiento].filter(Boolean) as string[];
  const abilities: string[] = [];

  partIds.forEach(partId => {
    const part = PARTS_DB[partId];
    if (!part) return;

    // Sumar HP
    if (part.stats.hp) hp += part.stats.hp;
    
    // Tomar DMG del arma
    if (part.slot === 'ARMA' && part.stats.dmg) {
      dmg = part.stats.dmg;
    }

    // Recolectar o simular stats de EV y AGR si existen, sino usar defaults
    // En las piezas actuales no todos tienen, así que usamos el stat de evasion/aggressiveness si lo tienen (podemos parsear de stats.rad o similares, pero mantendremos la regla pedida)
    if (part.stats.eva !== undefined) evaList.push(part.stats.eva);
    if (part.stats.agr !== undefined) agrList.push(part.stats.agr);

    if (part.activeAbility) {
      abilities.push(part.activeAbility.id);
    }
  });

  // Promediar EVA y AGR (o defaults 0.5)
  const eva = evaList.length > 0 ? evaList.reduce((a, b) => a + b, 0) / evaList.length : 0.5;
  const agr = agrList.length > 0 ? agrList.reduce((a, b) => a + b, 0) / agrList.length : 0.5;

  const derivedStats: DerivedStats = {
    hp,
    dmg,
    eva,
    agr
  };

  return {
    id,
    name,
    parts,
    derivedStats,
    abilities
  };
}
