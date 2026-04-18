export interface GamePartAbility {
  id: string;
  name: string;
  type: 'PASSIVE' | 'ACTIVE';
  effect: string;
  visual: string;
  ovrCost?: number;
  cooldown?: number; // en frames
  duration?: number; // en frames
}

export interface GamePart {
  id: string;
  name: string;
  slot: 'SISTEMA' | 'ARMA' | 'MOVIMIENTO';
  stats: Record<string, number>;
  activeAbility: GamePartAbility;
}

export const PARTS_DB: Record<string, GamePart> = {
  // MOVIMIENTO
  "part_orugas": {
    id: "part_orugas", name: "Orugas Pesadas", slot: "MOVIMIENTO",
    stats: { spd: 0.36, rad: 9 }, // health buff implicit in logic wrapper or chassis stats if separated
    activeAbility: {
      id: "stab_mode", name: "Modo Tanque", type: "PASSIVE",
      effect: "Disparo estable (retroceso visual mínimo, genera escudo menor)",
      visual: "Pequeño retroceso al disparar + cúpula verde breve"
    }
  },
  "part_propulsores": {
    id: "part_propulsores", name: "Propulsores a Chorro", slot: "MOVIMIENTO",
    stats: { spd: 0.84, rad: 5 },
    activeAbility: {
      id: "dash_burst", name: "Sobrecarga", type: "ACTIVE",
      effect: "Dash rápido invulnerable. Coste: 40 OVR.",
      visual: "Estela de fuego azul, icono de turbina",
      ovrCost: 40,
      cooldown: 400,
      duration: 15
    }
  },
  "part_bipedo": {
    id: "part_bipedo", name: "Piernas Bípedas Estándar", slot: "MOVIMIENTO",
    stats: { spd: 0.60, rad: 7 },
    activeAbility: {
      id: "evasive_step", name: "Paso Evasivo", type: "ACTIVE",
      effect: "Esquiva rápida. Coste: 20 OVR.",
      visual: "Imagen residual gris",
      ovrCost: 20,
      cooldown: 200,
      duration: 10
    }
  },
  
  // ARMAS
  "part_blaster": {
    id: "part_blaster", name: "Blaster Rápido", slot: "ARMA",
    stats: { dmg: 10, cd: 25 },
    activeAbility: {
      id: "overheat", name: "Sobrecalentamiento", type: "ACTIVE",
      effect: "Doble cadencia temporal. Coste: 30 OVR.",
      visual: "Arma brilla en rojo, proyectiles naranjas",
      ovrCost: 30,
      cooldown: 600,
      duration: 180
    }
  },
  "part_plasma": {
    id: "part_plasma", name: "Cañón de Plasma", slot: "ARMA",
    stats: { dmg: 16, cd: 45 },
    activeAbility: {
      id: "plasma_nova", name: "Nova de Plasma", type: "ACTIVE",
      effect: "Disparo extra explosivo. Coste: 40 OVR.",
      visual: "Proyectil enorme morado",
      ovrCost: 40,
      cooldown: 500
    }
  },
  "part_gauss": {
    id: "part_gauss", name: "Rifle Gauss", slot: "ARMA",
    stats: { dmg: 25, cd: 80 },
    activeAbility: {
      id: "gauss_pierce", name: "Disparo Perforante", type: "PASSIVE",
      effect: "Múltiples impactos en línea recta a veces",
      visual: "Rayo azul centellante tras proyectil regular"
    }
  },

  // SISTEMAS
  "part_radar": {
    id: "part_radar", name: "Radar Táctico", slot: "SISTEMA",
    stats: { hp: 80 }, // Example health buff
    activeAbility: {
      id: "tactical_vision", name: "Visión Absoluta", type: "PASSIVE",
      effect: "Visión tras muros. Menos frustración de IA.",
      visual: "Líneas verdes de detección circulares"
    }
  },
  "part_stasis": {
    id: "part_stasis", name: "Núcleo de Estasis", slot: "SISTEMA",
    stats: { hp: 120 },
    activeAbility: {
      id: "stasis_shield", name: "Escudo Estático", type: "ACTIVE",
      effect: "Escudo que absorbe 1 impacto fuerte. Coste: 35 OVR.",
      visual: "Cúpula de panal azul",
      ovrCost: 35,
      cooldown: 700,
      duration: 120
    }
  },
  "part_overclocker": {
    id: "part_overclocker", name: "Overclocker", slot: "SISTEMA",
    stats: { hp: 100 },
    activeAbility: {
      id: "overclock", name: "Sobrecarga de Red", type: "ACTIVE",
      effect: "-30% Cooldowns generales por 4s. Coste: 50 OVR.",
      visual: "Chispas eléctricas violetas",
      ovrCost: 50,
      cooldown: 900,
      duration: 240
    }
  },

  // === PIEZAS ÉPICAS (TIER 3) ===
  "part_chrono_core": {
    id: "part_chrono_core", name: "Núcleo Cronos", slot: "SISTEMA",
    stats: { hp: 150, eva: 0.3 },
    activeAbility: {
      id: "temporal_shift", name: "Salto Temporal", type: "ACTIVE",
      effect: "Invulnerabilidad y salto espacial breve. Coste: 60 OVR.",
      visual: "Afterimages y salto brusco",
      ovrCost: 60, cooldown: 600, duration: 12
    }
  },
  "part_grav_projector": {
    id: "part_grav_projector", name: "Proyector Gravitacional", slot: "SISTEMA",
    stats: { hp: 200, agr: 0.2 },
    activeAbility: {
      id: "gravity_well", name: "Pozo de Gravedad", type: "ACTIVE",
      effect: "Atrae fuertemente entidades cercanas. Coste: 70 OVR.",
      visual: "Agujero negro y distorsión espacial",
      ovrCost: 70, cooldown: 800, duration: 90
    }
  },
  "part_phase_shield": {
    id: "part_phase_shield", name: "Escudo de Fase Epico", slot: "SISTEMA",
    stats: { hp: 180 },
    activeAbility: {
      id: "phase_barrier", name: "Barrera de Fase", type: "ACTIVE",
      effect: "Absorbe gran daño y restaura OVR al recibir impactos. Coste: 50 OVR.",
      visual: "Hexágono protector y disparo de partículas al romper",
      ovrCost: 50, cooldown: 500, duration: 150
    }
  },
  "part_kinetic_cannon": {
    id: "part_kinetic_cannon", name: "Cañón Cinético Absoluto", slot: "ARMA",
    stats: { dmg: 35, cd: 60 },
    activeAbility: {
      id: "kinetic_burst", name: "Ráfaga Cinética", type: "ACTIVE",
      effect: "Súper proyectil que ralentiza y perfora. Coste: 80 OVR.",
      visual: "Estela de energía cian",
      ovrCost: 80, cooldown: 700, duration: 1
    }
  },
  "part_quantum_thruster": {
    id: "part_quantum_thruster", name: "Motor Cuántico", slot: "MOVIMIENTO",
    stats: { spd: 1.2, rad: 6 },
    activeAbility: {
      id: "quantum_leap", name: "Salto Cuántico", type: "ACTIVE",
      effect: "Teletransporte con onda expansiva. Coste: 60 OVR.",
      visual: "Flash cuántico y pulso repelente",
      ovrCost: 60, cooldown: 450, duration: 20
    }
  }
};
