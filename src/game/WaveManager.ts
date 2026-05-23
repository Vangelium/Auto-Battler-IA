import { getBiomeForWave } from '../constants';
import { WaveConfig, EnemyInstance, RobotState } from '../types';
import { buildCompactWaveTuning, scaleEnemyForCompactWave } from './EnemyWaveTuning';

const NEXT_WAVE_DELAY_MS = 7000;

export class WaveManager {
  private currentWave: number = 1;
  public isWaveActive: boolean = false;
  private enemiesAlive: number = 0;
  private totalSpawned: number = 0;
  private spawnIntervalId: NodeJS.Timeout | null = null;
  private nextWaveTimeoutId: NodeJS.Timeout | null = null;
  private allRespawnCheckId: NodeJS.Timeout | null = null;
  private currentConfig: WaveConfig | null = null;
  private arenaWidth: number = 1000;
  private arenaHeight: number = 600;
  private onWaveReadyToStart: ((waveNumber: number) => void) | null = null;
  public downtimeStartTime: number = 0;

  setDimensions(w: number, h: number) {
    this.arenaWidth = w;
    this.arenaHeight = h;
  }
  
  // Callbacks for integration
  public onEnemySpawn: (enemy: EnemyInstance) => void = () => {};
  public onWaveStart: (wave: number) => void = () => {};
  public onWaveComplete: (wave: number, reward: number) => void = () => {};
  public onWaveFail: (wave: number) => void = () => {};
  public onWaveStateChange: (state: 'downtime' | 'active', wave?: number) => void = () => {};
  public getRobots: () => RobotState[] = () => [];
  public getEnemyCount: () => number = () => 0;
  public setEnemiesState: (state: 'PATROL' | 'HUNT') => void = () => {};

  /** Inicia la oleada N manual u automáticamente */
  startWave(waveNumber: number) {
    this.cleanupIntervals();
    this.currentWave = waveNumber;
    this.isWaveActive = true;
    this.onWaveStateChange('active', waveNumber);
    this.onWaveStart(waveNumber);
    this.enemiesAlive = 0;
    this.totalSpawned = 0;
    
    // Si ha pasado mucho tiempo en downtime, el enemigo se vuelve más fuerte
    const downtimeS = this.downtimeStartTime > 0 ? (Date.now() - this.downtimeStartTime) / 1000 : 0;
    this.currentConfig = this.generateWaveConfig(waveNumber, downtimeS);
    this.downtimeStartTime = 0;

    // Spawn inicial
    const initialBatch = Math.min(this.currentConfig.spawnBatchSize ?? 2, this.currentConfig.enemyCount);
    this.spawnEnemyBatch(initialBatch);

    // Loop de spawns continuos
    this.startSpawnLoop();
    // Verificación de estado de robots
    this.startAllRespawnCheck();
  }

  retryWave() {
    this.isWaveActive = false;
    this.cleanupIntervals();
    this.onWaveFail(this.currentWave);
    
    // Reiniciar después de un breve delay
    setTimeout(() => {
      this.startWave(this.currentWave);
    }, 3000);
  }

  /** Genera configuración procedural segura */
  private generateWaveConfig(wave: number, downtimeS: number = 0): WaveConfig {
    const biome = getBiomeForWave(wave);
    // Mutación enemiga por tomarse mucho tiempo
    const timePenaltyMult = Math.min(2.0, 1.0 + (downtimeS / 60) * 0.5);
    const tuning = buildCompactWaveTuning(wave, downtimeS);
    const isBossWave = wave % 5 === 0;

    return {
      waveNumber: wave,
      enemyCount: tuning.enemyCount,
      spawnInterval: tuning.spawnInterval,
      bossChance: isBossWave ? 1.0 : 0.08,
      biomeId: biome.id,
      hpMultiplier: timePenaltyMult,
      spawnBatchSize: tuning.spawnBatchSize,
      threatMultiplier: tuning.threatMultiplier,
      damageMultiplier: tuning.damageMultiplier,
      cooldownMultiplier: tuning.cooldownMultiplier,
      speedMultiplier: tuning.speedMultiplier,
    };
  }

  private startSpawnLoop() {
    if (!this.currentConfig) return;

    this.spawnIntervalId = setInterval(() => {
      if (!this.isWaveActive || !this.currentConfig) return;

      const remaining = this.currentConfig.enemyCount - this.totalSpawned;
      if (remaining > 0) {
        // Si todos los robots están en RESPAWN, pausamos spawns temporalmente
        const activeRobots = this.getRobots().filter(r => r.state === 'ACTIVE');
        if (activeRobots.length === 0) return; 

        const batch = Math.min(this.currentConfig.spawnBatchSize ?? 2, remaining);
        this.spawnEnemyBatch(batch);
      }
    }, this.currentConfig.spawnInterval * 1000);
  }

  private spawnEnemyBatch(count: number) {
    for (let i = 0; i < count; i++) {
      if (!this.currentConfig || this.totalSpawned >= this.currentConfig.enemyCount) break;

      const enemy = this.createEnemyInstance();
      this.totalSpawned++;
      this.enemiesAlive++;
      this.onEnemySpawn(enemy);
    }
  }

  private createEnemyInstance(): EnemyInstance {
    const wave = this.currentWave;
    const isBoss = Math.random() < (this.currentConfig?.bossChance ?? 0);
    const biome = getBiomeForWave(wave);
    const timePenalty = (this.currentConfig as any)?.hpMultiplier || 1.0;
    const spawnRadius = Math.min(this.arenaWidth, this.arenaHeight) * 0.42;
    const spawnAngle = Math.random() * Math.PI * 2;
    const spawnDistance = Math.sqrt(Math.random()) * spawnRadius;
    const spawnX = (this.arenaWidth / 2) + Math.cos(spawnAngle) * spawnDistance;
    const spawnY = (this.arenaHeight / 2) + Math.sin(spawnAngle) * spawnDistance;
    
    // Ecological Caste Determination
    const roll = Math.random();
    let family = 'soldier';
    if (roll < 0.18) family = 'scavenger';
    else if (roll < 0.30 && wave >= 2) family = 'brawler';
    else if (roll < 0.40 && wave >= 3) family = 'parasite';
    else if (roll < 0.48 && wave >= 4) family = 'summoner';
    else if (roll < 0.54 && wave >= 6) family = 'necromancer';
    else if (roll < 0.64 && wave > 8) family = 'replicator';
    else if (roll < 0.72 && wave > 14) family = 'colossus';
    
    if (isBoss) family = 'apex';

    const baseHP = family === 'scavenger' ? 14 :
                   family === 'brawler' ? 46 :
                   family === 'parasite' ? 38 :
                   family === 'summoner' ? 52 :
                   family === 'necromancer' ? 70 :
                   family === 'replicator' ? 60 :
                   family === 'colossus' ? 180 : 34;
    const baseSpeed = 1.5 * biome.enemyModifiers.speedMultiplier * (
      family === 'scavenger' ? 1.8 :
      family === 'brawler' ? 1.35 :
      family === 'parasite' ? 1.15 :
      family === 'summoner' ? 0.82 :
      family === 'necromancer' ? 0.72 :
      family === 'colossus' ? 0.6 : 1
    );
    const compactScale = scaleEnemyForCompactWave({
      baseHp: baseHP * biome.enemyModifiers.hpMultiplier * timePenalty,
      baseSpeed,
      baseDamage: 1,
      baseCooldown: 60,
      tuning: {
        threatMultiplier: this.currentConfig?.threatMultiplier ?? 1,
        damageMultiplier: this.currentConfig?.damageMultiplier ?? 1,
        cooldownMultiplier: this.currentConfig?.cooldownMultiplier ?? 1,
        speedMultiplier: this.currentConfig?.speedMultiplier ?? 1,
      },
    });

    return {
      id: Math.random().toString(36).substr(2, 9),
      type: family,
      hp: compactScale.hp,
      maxHp: compactScale.hp,
      position: { 
        x: spawnX,
        y: spawnY,
      },
      speed: compactScale.speed,
      isBoss,
      damageMultiplier: this.currentConfig?.damageMultiplier ?? 1,
      cooldownMultiplier: this.currentConfig?.cooldownMultiplier ?? 1,
      threatMultiplier: this.currentConfig?.threatMultiplier ?? 1,
    };
  }

  onEnemyDefeated() {
    if (!this.isWaveActive || !this.currentConfig) return;

    this.enemiesAlive = Math.max(0, this.enemiesAlive - 1);
    
    // Log para depuración interna (aunque no lo veamos, ayuda a la consistencia)
    if (this.totalSpawned >= this.currentConfig.enemyCount && this.getEnemyCount() === 0) {
      this.completeWave();
    }
  }

  private completeWave() {
    if (!this.isWaveActive) return;
    this.isWaveActive = false;
    this.cleanupIntervals();
    this.downtimeStartTime = Date.now();
    this.onWaveStateChange('downtime', this.currentWave + 1);

    const reward = Math.floor(10 + this.currentWave * 2);
    this.onWaveComplete(this.currentWave, reward);

    console.log(`[WaveManager] Oleada ${this.currentWave} Completada. Entrando en Sueño de Máquina.`);
    
    // Automatic start: short downtime so the arena does not look frozen.
    this.nextWaveTimeoutId = setTimeout(() => {
        this.startWave(this.currentWave + 1);
    }, NEXT_WAVE_DELAY_MS);
  }

  handlePlayerFailure() {
    const nextWave = Math.max(1, this.currentWave - 10);
    this.currentWave = nextWave;
    this.retryWave();
  }

  private startAllRespawnCheck() {
    // Registramos el tiempo de inicio de la oleada para evitar reintentos instantáneos
    const waveStartTime = Date.now();
    
    this.allRespawnCheckId = setInterval(() => {
      if (!this.isWaveActive || !this.currentConfig) return;
      
      const robots = this.getRobots();
      const activeCount = robots.filter(r => r.state === 'ACTIVE').length;
      const respawningCount = robots.filter(r => r.state === 'RESPAWNING').length;
      
      // Safety check: si spawneamos todo y no hay enemigos en la arena, completar
      if (this.totalSpawned >= this.currentConfig.enemyCount && this.getEnemyCount() === 0) {
        this.completeWave();
        return;
      }

      // Si no hay sobrevivientes y no están todos respawning, Y ha pasado un tiempo prudencial (2s)
      // Evitamos el loop infinito si la aplicación tarda un poco en cargar los robots
      if (activeCount === 0 && respawningCount === 0 && this.enemiesAlive > 0 && (Date.now() - waveStartTime > 2000)) {
        // Si no hay sobrevivientes, reintentar la oleada
        this.retryWave();
      } else {
        this.setEnemiesState(activeCount === 0 ? 'PATROL' : 'HUNT');
      }
    }, 1500);
  }

  private cleanupIntervals() {
    if (this.spawnIntervalId) clearInterval(this.spawnIntervalId);
    if (this.allRespawnCheckId) clearInterval(this.allRespawnCheckId);
    if (this.nextWaveTimeoutId) clearTimeout(this.nextWaveTimeoutId);
    this.spawnIntervalId = null;
    this.allRespawnCheckId = null;
    this.nextWaveTimeoutId = null;
  }

  destroy() {
    this.cleanupIntervals();
    this.isWaveActive = false;
  }

  getWave(): number { return this.currentWave; }
  setWave(wave: number) { this.currentWave = wave; }
}
