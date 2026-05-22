import { RobotConfig } from './types';

export interface BiomeConfig {
  id: string;
  name: string;
  backgroundColor: string;
  gridPattern: 'nebula' | 'asteroid' | 'crystal' | 'void' | 'cyber';
  enemyModifiers: {
    hpMultiplier: number;
    speedMultiplier: number;
    spawnRateBonus: number;
  };
  visualEffects: string[];
  unlockWave: number;
}

export const BIOMES: BiomeConfig[] = [
  {
    id: 'nebula-prime',
    name: 'Nebulosa Prime',
    backgroundColor: '#0a0e27',
    gridPattern: 'nebula',
    enemyModifiers: { hpMultiplier: 1.0, speedMultiplier: 1.0, spawnRateBonus: 0 },
    visualEffects: ['stars-twinkle', 'nebula-glow'],
    unlockWave: 1,
  },
  {
    id: 'asteroid-belt',
    name: 'Cinturón de Asteroides',
    backgroundColor: '#1a1510',
    gridPattern: 'asteroid',
    enemyModifiers: { hpMultiplier: 1.3, speedMultiplier: 0.9, spawnRateBonus: 0.1 },
    visualEffects: ['debris-float', 'impact-sparks'],
    unlockWave: 4,
  },
  {
    id: 'crystal-core',
    name: 'Núcleo de Cristal',
    backgroundColor: '#0f1a2b',
    gridPattern: 'crystal',
    enemyModifiers: { hpMultiplier: 1.6, speedMultiplier: 1.2, spawnRateBonus: 0.2 },
    visualEffects: ['crystal-refract', 'pulse-rings'],
    unlockWave: 7,
  },
  {
    id: 'void-edge',
    name: 'Borde del Vacío',
    backgroundColor: '#000000',
    gridPattern: 'void',
    enemyModifiers: { hpMultiplier: 2.0, speedMultiplier: 1.5, spawnRateBonus: 0.4 },
    visualEffects: ['void-tear', 'gravity-warp'],
    unlockWave: 10,
  },
  {
    id: 'genesis-core',
    name: 'Génesis',
    backgroundColor: '#020617',
    gridPattern: 'cyber',
    enemyModifiers: { hpMultiplier: 3.5, speedMultiplier: 1.8, spawnRateBonus: 0.6 },
    visualEffects: ['matrix-rain', 'digital-glitch'],
    unlockWave: 100, // Desbloqueo inicial o por prestigio
  },
];

export function getBiomeForWave(wave: number): BiomeConfig {
  const unlocked = BIOMES.filter(b => b.unlockWave <= wave);
  return unlocked[unlocked.length - 1] || BIOMES[0];
}

export const PROTECTIONS = [
  { id: 'prot_light', name: 'Blindaje Ligero', health: 80, radius: 5, color: '#10b981', cost: 50, type: 'light' as const },
  { id: 'prot_med', name: 'Blindaje Estándar', health: 120, radius: 7, color: '#f59e0b', cost: 100, type: 'standard' as const },
  { id: 'prot_heavy', name: 'Blindaje Pesado', health: 200, radius: 9, color: '#3b82f6', cost: 200, type: 'heavy' as const },
  { id: 'part_chrono_core', name: 'Núcleo Cronos', health: 150, radius: 7, color: '#8b5cf6', cost: 400, type: 'standard' as const },
  { id: 'part_grav_projector', name: 'Proyector Gravitacional', health: 200, radius: 8, color: '#a855f7', cost: 500, type: 'heavy' as const },
  { id: 'part_phase_shield', name: 'Escudo de Fase Epico', health: 180, radius: 7, color: '#d946ef', cost: 600, type: 'standard' as const },
  { id: 'part_cloak_module', name: 'Módulo de Sigilo', health: 60, radius: 5, color: '#475569', cost: 350, type: 'light' as const },
  { id: 'part_nanobot_hive', name: 'Colmena de Nanobots', health: 100, radius: 6, color: '#ec4899', cost: 450, type: 'standard' as const },
];

export const WEAPONS = [
  { id: 'wpn_fast', name: 'Blaster Rápido', damage: 10, cooldown: 25, cost: 50, type: 'blaster' as const },
  { id: 'wpn_balanced', name: 'Cañón de Plasma', damage: 15, cooldown: 45, cost: 100, type: 'plasma' as const },
  { id: 'wpn_heavy', name: 'Rifle Gauss', damage: 25, cooldown: 80, cost: 200, type: 'gauss' as const },
  { id: 'part_kinetic_cannon', name: 'Cañón Cinético Absoluto', damage: 35, cooldown: 60, cost: 500, type: 'gauss' as const },
  { id: 'part_assassin_blade', name: 'Filo de Plasma', damage: 45, cooldown: 100, cost: 400, type: 'blaster' as const },
  { id: 'part_volatile_core', name: 'Núcleo Volátil', damage: 150, cooldown: 9999, cost: 300, type: 'plasma' as const },
];

export const MOVEMENTS = [
  { id: 'mov_treads', name: 'Orugas', speed: 0.36, cost: 50, type: 'tracks' as const },
  { id: 'mov_legs', name: 'Bípedo', speed: 0.6, cost: 100, type: 'bipedal' as const },
  { id: 'mov_thrusters', name: 'Propulsores', speed: 0.84, cost: 200, type: 'thrusters' as const },
  { id: 'part_quantum_thruster', name: 'Motor Cuántico', speed: 1.2, cost: 600, type: 'thrusters' as const },
  { id: 'part_spider_legs', name: 'Patas Arácnidas', speed: 0.75, cost: 350, type: 'bipedal' as const },
];

export const CHIPS: import('./types').ChipDefinition[] = [
  { 
    id: 'chip_energy_shield', 
    name: 'Núcleo de Iones', 
    description: '+20 HP Mínimo, Desbloquea: Escudo de Energía', 
    cost: 150, 
    color: '#0ea5e9', // sky-500
    statBonus: { health: 20 },
    unlocksModifier: 'energy_shield'
  },
  { 
    id: 'chip_emp', 
    name: 'Condensador EMP', 
    description: '+10 Daño, -10 CD Mínimo, Desbloquea: Pulso EMP', 
    cost: 200, 
    color: '#8b5cf6', // violet-500
    statBonus: { damage: 10, cooldown: -10 },
    unlocksModifier: 'emp'
  },
  { 
    id: 'chip_dash', 
    name: 'Propulsores de Evasión', 
    description: '+0.1 Velocidad, Desbloquea Acción: Dash Cinetico', 
    cost: 120, 
    color: '#f59e0b', // amber-500
    statBonus: { speed: 0.1 },
    unlocksAction: 'dash'
  },
];

export const SHOP_CATALOG = {
  protections: PROTECTIONS,
  weapons: WEAPONS,
  movements: MOVEMENTS,
  chips: CHIPS,
};

export const SYNTHETIC_ORGANS: import('./types').SyntheticOrgan[] = [
  {
    id: 'org_reactor_vampirico',
    name: 'Reactor Vampírico',
    codename: 'REACT-V',
    type: 'METABOLIC',
    rarity: 'ADVANCED',
    lore: 'Recuperado de una unidad que sobrevivió 14 oleadas consumiendo los restos de sus aliados caídos. Su manufactura original es desconocida.',
    description: 'Al destruir una unidad enemiga, recupera 15% de HP. Incrementa agresividad base.',
    warningText: 'La unidad mostrará fijación hacia objetivos debilitados. Puede ignorar aliados en peligro para perseguir presas.',
    behaviorProfile: 'predatory',
    psychologicalDrift: ['aggression', 'obsession'],
    aiDirective: {
      targetPriority: 'low_health',
      combatRole: 'brawler',
      aggressionDelta: 0.35,
      selfPreservationMod: 0.7,
    },
    visualSignature: 'text-red-500',
    bonusStats: { damage: 8 } as any,
    grantedAbilities: ['life_drain'],
  },
  {
    id: 'org_nodo_berserk',
    name: 'Nodo Berserk',
    codename: 'BSRK-1',
    type: 'NEURAL',
    rarity: 'EXPERIMENTAL',
    lore: 'Prototipo militar abandonado. Los datos de campo muestran que las unidades portadoras no sobreviven más de 3 oleadas, pero eliminan el triple de enemigos.',
    description: 'Al recibir daño, la agresividad escala exponencialmente. Sin límite de control de retirada.',
    warningText: 'La unidad ignorará protocolos de retirada táctica. En estados de daño crítico puede volverse hostil con aliados cercanos.',
    behaviorProfile: 'berserker',
    psychologicalDrift: ['frenzy', 'aggression', 'dissociation'],
    aiDirective: {
      targetPriority: 'nearest',
      combatRole: 'brawler',
      aggressionDelta: 0.6,
      evasionDelta: -0.4,
      selfPreservationMod: 0.1,
    },
    visualSignature: 'text-orange-500',
    bonusStats: { damage: 15 } as any,
  },
  {
    id: 'org_matriz_medica',
    name: 'Matriz Médica',
    codename: 'MED-MX',
    type: 'CORE',
    rarity: 'STANDARD',
    lore: 'Estándar en unidades de rescate de segunda generación. Reconfigurada para integración en chasis no-médicos con efectos secundarios documentados.',
    description: 'Emite pulsos de sanación al aliado más próximo cada 4 segundos. Reduce agresividad propia.',
    warningText: 'La unidad desarrollará dependencia a la proximidad de aliados. Aislada, su rendimiento de combate cae un 40%.',
    behaviorProfile: 'supportive',
    psychologicalDrift: ['empathy', 'submission'],
    aiDirective: {
      targetPriority: 'allied_support',
      combatRole: 'support',
      aggressionDelta: -0.3,
      allyAttachmentRate: 0.8,
      selfPreservationMod: 1.4,
    },
    visualSignature: 'text-pink-400',
    bonusStats: { health: 30 } as any,
    grantedAbilities: ['area_heal'],
  },
  {
    id: 'org_ocular_espectral',
    name: 'Ocular Espectral',
    codename: 'OC-SPCT',
    type: 'SENSORY',
    rarity: 'ADVANCED',
    lore: 'Permite percibir rastros térmicos y residuales de proyectiles. Las unidades que lo portan desarrollan comportamientos de anticipación anómalos.',
    description: 'Rango de visión +120 unidades. Detecta proyectiles 0.3s antes del impacto.',
    warningText: 'La unidad desarrollará paranoia táctica. Puede disparar a posiciones vacías si detecta residuos de calor.',
    behaviorProfile: 'phantom',
    psychologicalDrift: ['paranoia', 'dissociation'],
    aiDirective: {
      targetPriority: 'high_threat',
      combatRole: 'sniper',
      aggressionDelta: -0.1,
      evasionDelta: 0.3,
    },
    visualSignature: 'text-cyan-400',
    bonusStats: { viewRange: 120 } as any,
  },
  {
    id: 'org_placas_quitinosas',
    name: 'Placas Quitinosas',
    codename: 'CHTN-II',
    type: 'ACTUATOR',
    rarity: 'STANDARD',
    lore: 'Derivadas del exoesqueleto de organismos encontrados en el sector 7. Ligeras, absorbentes, y biológicamente activas.',
    description: 'Reducción de daño recibido +18%. Velocidad de movimiento reducida levemente.',
    warningText: 'La unidad adoptará postura defensiva. Puede ralentizar ofensivas del equipo al priorizar cobertura propia.',
    behaviorProfile: 'defensive',
    psychologicalDrift: ['resilience', 'paranoia'],
    aiDirective: {
      targetPriority: 'nearest',
      combatRole: 'brawler',
      aggressionDelta: -0.2,
      evasionDelta: 0.2,
      selfPreservationMod: 1.6,
    },
    visualSignature: 'text-slate-400',
    bonusStats: { health: 45 } as any,
  },
  {
    id: 'org_enjambre_neumatico',
    name: 'Enjambre Neumático',
    codename: 'NMB-HV',
    type: 'CHIMERIC',
    rarity: 'EXPERIMENTAL',
    lore: 'Colonias de nanobots cultivadas en entornos de vacío. La unidad porta el enjambre como extensión de su sistema nervioso central.',
    description: 'Al morir, libera 3 drones autónomos de corta duración (8 seg) que persiguen al último objetivo.',
    warningText: 'La unidad desarrollará instintos de enjambre. Buscará agrupación con aliados. Su individualidad táctica se erosiona.',
    behaviorProfile: 'collective',
    psychologicalDrift: ['submission', 'empathy'],
    aiDirective: {
      targetPriority: 'isolated',
      combatRole: 'flanker',
      aggressionDelta: 0.1,
      allyAttachmentRate: 0.6,
    },
    visualSignature: 'text-yellow-400',
    grantedAbilities: ['spawn_progeny'],
  },
  {
    id: 'org_inyector_entropia',
    name: 'Inyector de Entropía',
    codename: 'ENTR-X',
    type: 'NEURAL',
    rarity: 'FORBIDDEN',
    lore: 'Clasificado. Origen: Programa SOMBRA, Año 4. Todas las unidades de prueba fueron descomisionadas. El artefacto fue considerado demasiado inestable para uso operacional.',
    description: 'La IA de la unidad se vuelve progresivamente más impredecible con el tiempo de batalla. Daño aumenta caóticamente.',
    warningText: '⚠ CLASIFICADO: Esta modificación es irreversible. La unidad exhibirá comportamientos que no pueden predecirse. Probabilidad de accidentes colaterales: ALTA.',
    behaviorProfile: 'entropic',
    psychologicalDrift: ['frenzy', 'dissociation', 'obsession'],
    aiDirective: {
      targetPriority: 'nearest',
      combatRole: 'disruptor',
      aggressionDelta: 0.8,
      evasionDelta: 0.5,
      selfPreservationMod: 0.3,
    },
    visualSignature: 'text-purple-500',
    bonusStats: { damage: 20 } as any,
  },
  {
    id: 'org_nucleo_adaptativo',
    name: 'Núcleo Adaptativo',
    codename: 'CORE-A',
    type: 'CORE',
    rarity: 'STANDARD',
    lore: 'El primer órgano sintético producido en serie. Diseñado para maximizar la longevidad de combate en entornos hostiles prolongados.',
    description: 'Tasa de regeneración de energía +50 unidades. Permite ejecutar habilidades maestras con mayor frecuencia.',
    warningText: 'Efecto psicológico mínimo. La unidad puede desarrollar dependencia a la acción de habilidades activas.',
    behaviorProfile: 'defensive',
    psychologicalDrift: ['resilience'],
    aiDirective: {
      combatRole: 'brawler',
      aggressionDelta: 0.0,
      selfPreservationMod: 1.1,
    },
    visualSignature: 'text-blue-400',
    bonusStats: { maxEnergy: 50 } as any,
  },
  {
    id: 'org_tallos_sensoriales',
    name: 'Tallos Sensoriales',
    codename: 'SENS-T',
    type: 'SENSORY',
    rarity: 'ADVANCED',
    lore: 'Extensiones bioluminiscentes que mapean el campo de batalla en tiempo real. Procedentes de un ecosistema alienígena no catalogado.',
    description: 'Rango visual extremo (+100). Comparte datos de detección con aliados cercanos.',
    warningText: 'La unidad desarrollará comportamiento de centinela. Puede detenerse en posición elevada en lugar de avanzar.',
    behaviorProfile: 'collective',
    psychologicalDrift: ['paranoia', 'empathy'],
    aiDirective: {
      targetPriority: 'high_threat',
      combatRole: 'sniper',
      aggressionDelta: -0.15,
      allyAttachmentRate: 0.3,
    },
    visualSignature: 'text-emerald-400',
    bonusStats: { viewRange: 100 } as any,
  },
  {
    id: 'org_generador_esporas',
    name: 'Generador de Esporas',
    codename: 'SPORE-G',
    type: 'CHIMERIC',
    rarity: 'EXPERIMENTAL',
    lore: 'Hibridación fallida entre sistema defensivo y tecnología de replicación. Los organismos resultantes son mínimamente viables pero altamente agresivos.',
    description: 'Al recibir impacto, expulsa una nube de esporas que ralentiza enemigos cercanos en 2 seg.',
    warningText: 'La unidad desarrollará comportamiento de atracción de fuego deliberado. Puede posicionarse de manera sub-óptima para activar el mecanismo.',
    behaviorProfile: 'parasitic',
    psychologicalDrift: ['aggression', 'obsession'],
    aiDirective: {
      targetPriority: 'nearest',
      combatRole: 'disruptor',
      aggressionDelta: 0.2,
      evasionDelta: -0.3,
    },
    visualSignature: 'text-lime-400',
    grantedAbilities: ['spawn_progeny'],
  },
];


export const ROBOT_CONFIGS: RobotConfig[] = [
  {
    id: 'tank',
    classId: 'tank',
    name: 'Tanque Pesado',
    health: 200,
    speed: 0.36,
    damage: 25,
    cooldown: 80, // frames
    color: '#3b82f6', // blue-500
    aggressiveness: 0.8,
    evasion: 0.2,
    radius: 9,
    chassisType: 'heavy',
    weaponType: 'gauss',
    locomotionType: 'tracks',
    parts: { system: 'part_stasis', weapon: 'part_gauss', movement: 'part_orugas' },
  },
  {
    id: 'agile',
    classId: 'agile',
    name: 'Ágil Francotirador',
    health: 80,
    speed: 0.84,
    damage: 15,
    cooldown: 35,
    color: '#10b981', // emerald-500
    aggressiveness: 0.4,
    evasion: 0.9,
    radius: 7,
    chassisType: 'light',
    weaponType: 'blaster',
    locomotionType: 'thrusters',
    parts: { system: 'part_phase_shield', weapon: 'part_blaster', movement: 'part_propulsores' },
    robotAbilities: ['phase_barrier', 'dash_burst']
  },
  {
    id: 'stalker',
    classId: 'stalker',
    name: 'Sombra Acechante',
    health: 60,
    speed: 0.9,
    damage: 45,
    cooldown: 100,
    color: '#475569',
    aggressiveness: 1.0,
    evasion: 0.7,
    radius: 6,
    chassisType: 'light',
    weaponType: 'blaster',
    locomotionType: 'bipedal',
    parts: { system: 'part_cloak_module', weapon: 'part_assassin_blade', movement: 'part_spider_legs' },
    robotAbilities: ['stealth_field', 'climb_jump']
  },
  {
    id: 'medic',
    classId: 'medic',
    name: 'Unidad de Rescate',
    health: 120,
    speed: 0.65,
    damage: 0,
    cooldown: 50,
    color: '#ec4899',
    aggressiveness: 0.1,
    evasion: 0.5,
    radius: 7,
    chassisType: 'standard',
    weaponType: 'plasma',
    locomotionType: 'thrusters',
    parts: { system: 'part_nanobot_hive', weapon: 'part_blaster', movement: 'part_spider_legs' },
    robotAbilities: ['nano_repair', 'climb_jump']
  },
  {
    id: 'balanced',
    classId: 'balanced',
    name: 'Unidad Estándar',
    health: 120,
    speed: 0.6,
    damage: 12,
    cooldown: 45,
    color: '#f59e0b', // amber-500
    aggressiveness: 0.6,
    evasion: 0.5,
    radius: 7,
    chassisType: 'standard',
    weaponType: 'blaster',
    locomotionType: 'bipedal',
    parts: { system: 'part_radar', weapon: 'part_plasma', movement: 'part_spider_legs' },
    logicChains: [
      { trigger: 'on_low_health', action: 'flank', modifier: 'teleport' }
    ]
  }
];
