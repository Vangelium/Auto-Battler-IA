import { getBiomeForWave } from '../constants';
import { WaveConfig, EnemyInstance, RobotState } from '../types';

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
    const initialBatch = Math.min(3, this.currentConfig.enemyCount);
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
    const baseEnemies = 5;
    const isBossWave = wave % 5 === 0;
    const enemyCount = isBossWave ? 1 : Math.min(35, Math.floor(baseEnemies * Math.pow(1.12, wave - 1) * (1 + downtimeS / 120)));
    const spawnInterval = Math.max(0.2, (2.2 - wave * 0.08) / timePenaltyMult);

    return {
      waveNumber: wave,
      enemyCount,
      spawnInterval,
      bossChance: isBossWave ? 1.0 : 0.1,
      biomeId: biome.id,
      hpMultiplier: timePenaltyMult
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

        const batch = Math.min(2, remaining);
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
    
    // Ecological Caste Determination
    const roll = Math.random();
    let family = 'soldier';
    if (roll < 0.2) family = 'scavenger'; 
    else if (roll < 0.35 && wave > 10) family = 'replicator';
    else if (roll < 0.45 && wave > 20) family = 'colossus';
    
    if (isBoss) family = 'apex';

    const baseHP = family === 'scavenger' ? 20 : 
                   family === 'replicator' ? 80 : 
                   family === 'colossus' ? 250 : 50;

    return {
      id: Math.random().toString(36).substr(2, 9),
      type: family,
      hp: baseHP * biome.enemyModifiers.hpMultiplier * timePenalty,
      maxHp: baseHP * biome.enemyModifiers.hpMultiplier * timePenalty,
      position: { 
        x: Math.random() * this.arenaWidth, 
        y: Math.random() * this.arenaHeight 
      },
      speed: 1.5 * biome.enemyModifiers.speedMultiplier * (family === 'scavenger' ? 1.8 : family === 'colossus' ? 0.6 : 1),
      isBoss,
    };
  }

  onEnemyDefeated() {
    if (!this.isWaveActive || !this.currentConfig) return;

    this.enemiesAlive = Math.max(0, this.enemiesAlive - 1);
    
    // Log para depuración interna (aunque no lo veamos, ayuda a la consistencia)
    if (this.totalSpawned >= this.currentConfig.enemyCount && (this.enemiesAlive === 0 || this.getEnemyCount() === 0)) {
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
    
    // Automatic start: 30s
    this.nextWaveTimeoutId = setTimeout(() => {
        this.startWave(this.currentWave + 1);
    }, 30000);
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
