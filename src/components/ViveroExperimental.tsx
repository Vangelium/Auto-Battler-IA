import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Crosshair, Shield, Zap, Plus, RotateCcw, Activity } from 'lucide-react';
import Arena from './Arena';
import { ROBOT_CONFIGS } from '../constants';
import { EnemyInstance, RobotConfig, RobotState } from '../types';

const STORAGE_KEY = 'vivero_experimental_robot_v1';

function loadCreature(): RobotConfig {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved) as RobotConfig;
  } catch (error) {
    console.warn('[VIVERO] No se pudo recuperar la criatura persistente.', error);
  }
  const base = ROBOT_CONFIGS.find((robot) => robot.id === 'balanced') || ROBOT_CONFIGS[0];
  return {
    ...base,
    id: 'vivero_ax01',
    classId: 'vivero_ax01',
    name: 'AX-01 MANTIS',
    team: 'player',
    configVersion: 1,
  };
}

export default function ViveroExperimental({ onExit }: { onExit: () => void }) {
  const [creature, setCreature] = useState<RobotConfig>(loadCreature);
  const [enemies, setEnemies] = useState<EnemyInstance[]>([]);
  const [stats, setStats] = useState<RobotState[]>([]);
  const [logs, setLogs] = useState<string[]>(['Identidad AX-01 recuperada.', 'Motor de combate real conectado.', 'Esperando estímulos.']);
  const [enemySequence, setEnemySequence] = useState(0);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(creature));
  }, [creature]);

  const log = useCallback((message: string) => {
    setLogs((previous) => [...previous.slice(-7), message]);
  }, []);

  const updateEquipment = (patch: Partial<RobotConfig>, label: string) => {
    setCreature((current) => ({
      ...current,
      ...patch,
      configVersion: (current.configVersion || 0) + 1,
    }));
    log('Equipo actualizado: ' + label);
  };

  const addEnemy = () => {
    const id = 'vivero_enemy_' + (enemySequence + 1);
    const enemy: EnemyInstance = {
      id,
      type: 'standard',
      hp: 70,
      maxHp: 70,
      position: {
        x: Math.max(80, window.innerWidth * 0.76),
        y: Math.max(100, window.innerHeight * (0.42 + ((enemySequence % 3) - 1) * 0.12)),
      },
      speed: 1.5,
      isBoss: false,
    };
    setEnemies((previous) => [...previous, enemy]);
    setEnemySequence((value) => value + 1);
    log('Objetivo ' + id + ' insertado en el motor de combate.');
  };

  const resetCreature = () => {
    const base = ROBOT_CONFIGS.find((robot) => robot.id === 'balanced') || ROBOT_CONFIGS[0];
    setCreature({
      ...base,
      id: 'vivero_ax01',
      classId: 'vivero_ax01',
      name: 'AX-01 MANTIS',
      team: 'player',
      configVersion: (creature.configVersion || 0) + 1,
    });
    log('Configuración base restaurada; identidad y cerebro conservados.');
  };

  const live = stats.find((unit) => unit.id === creature.id);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#050912] text-slate-100">
      <div className="absolute inset-0">
        <Arena
          activeUnitsConfig={[creature]}
          onLog={(message) => log(message)}
          onStatsUpdate={setStats}
          onReward={() => undefined}
          onGameOver={(winner) => log('Fin de combate: ' + winner)}
          selectedRobotId={creature.id}
          onSelectRobot={() => undefined}
          manualEnemyRequests={enemies}
          disableWaveAutostart
        />
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-3 p-3 sm:p-5">
        <div className="pointer-events-auto rounded-2xl border border-cyan-400/20 bg-slate-950/90 p-3 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.22em] text-cyan-300">
            <Activity size={14} /> Vivero experimental
          </div>
          <div className="mt-1 text-lg font-black tracking-tight">AX-01 / MANTIS</div>
          <div className="mt-1 text-[10px] font-mono text-slate-400">ID + EQUIPO PERSISTENTES · MOTOR REAL</div>
        </div>
        <button onClick={onExit} className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/90 px-3 py-2 text-xs font-bold text-slate-300 backdrop-blur-xl hover:text-white">
          <ArrowLeft size={15} /> Salir
        </button>
      </div>

      <div className="absolute bottom-3 left-3 right-3 z-30 grid grid-cols-1 gap-3 sm:bottom-5 sm:left-5 sm:right-5 sm:grid-cols-[minmax(0,1fr)_minmax(260px,340px)]">
        <section className="rounded-2xl border border-white/10 bg-slate-950/90 p-3 shadow-2xl backdrop-blur-xl">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Equipamiento en vivo</div>
            <div className="text-[10px] font-mono text-cyan-300">REV {creature.configVersion || 1}</div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <label className="text-[10px] text-slate-400">
              <span className="mb-1 flex items-center gap-1"><Crosshair size={12}/> Arma</span>
              <select value={creature.weaponType || 'blaster'} onChange={(event) => {
                const weapon = event.target.value as NonNullable<RobotConfig['weaponType']>;
                const stats = weapon === 'gauss' ? { damage: 28, cooldown: 88 } : weapon === 'plasma' ? { damage: 18, cooldown: 58 } : { damage: 12, cooldown: 45 };
                updateEquipment({ weaponType: weapon, ...stats }, weapon + ' · ' + stats.damage + ' daño');
              }} className="w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-2 text-xs text-white">
                <option value="blaster">Bláster · rápido</option>
                <option value="plasma">Plasma · medio</option>
                <option value="gauss">Gauss · pesado</option>
              </select>
            </label>
            <label className="text-[10px] text-slate-400">
              <span className="mb-1 flex items-center gap-1"><Shield size={12}/> Chasis</span>
              <select value={creature.chassisType || 'standard'} onChange={(event) => {
                const chassis = event.target.value as NonNullable<RobotConfig['chassisType']>;
                const stats = chassis === 'heavy' ? { health: 200, radius: 9 } : chassis === 'light' ? { health: 80, radius: 6 } : { health: 120, radius: 7 };
                updateEquipment({ chassisType: chassis, ...stats }, chassis + ' · ' + stats.health + ' HP');
              }} className="w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-2 text-xs text-white">
                <option value="light">Ligero · 80 HP</option>
                <option value="standard">Estándar · 120 HP</option>
                <option value="heavy">Pesado · 200 HP</option>
              </select>
            </label>
            <label className="col-span-2 text-[10px] text-slate-400 sm:col-span-1">
              <span className="mb-1 flex items-center gap-1"><Zap size={12}/> Locomoción</span>
              <select value={creature.locomotionType || 'bipedal'} onChange={(event) => {
                const locomotion = event.target.value as NonNullable<RobotConfig['locomotionType']>;
                const speed = locomotion === 'thrusters' ? 0.84 : locomotion === 'tracks' ? 0.36 : 0.6;
                updateEquipment({ locomotionType: locomotion, speed }, locomotion + ' · velocidad ' + speed);
              }} className="w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-2 text-xs text-white">
                <option value="tracks">Orugas · 0.36</option>
                <option value="bipedal">Bípedo · 0.60</option>
                <option value="thrusters">Propulsores · 0.84</option>
              </select>
            </label>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={addEnemy} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-3 text-xs font-black uppercase tracking-wider text-slate-950 hover:bg-cyan-300">
              <Plus size={16}/> Añadir enemigo
            </button>
            <button onClick={resetCreature} className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-slate-900 px-3 py-3 text-xs font-bold text-slate-300 hover:bg-slate-800">
              <RotateCcw size={14}/> Base
            </button>
          </div>
        </section>

        <aside className="rounded-2xl border border-white/10 bg-slate-950/90 p-3 shadow-2xl backdrop-blur-xl">
          <div className="mb-2 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Telemetría del motor</div>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg bg-slate-900 p-2"><div className="text-[9px] text-slate-500">HP</div><div className="font-mono text-sm font-bold">{live ? Math.ceil(live.currentHealth) + '/' + live.health : '—'}</div></div>
            <div className="rounded-lg bg-slate-900 p-2"><div className="text-[9px] text-slate-500">DAÑO</div><div className="font-mono text-sm font-bold">{live?.damage ?? creature.damage}</div></div>
            <div className="rounded-lg bg-slate-900 p-2"><div className="text-[9px] text-slate-500">OBJETIVOS</div><div className="font-mono text-sm font-bold">{stats.filter((unit) => unit.team === 'enemy' && unit.currentHealth > 0).length}</div></div>
          </div>
          <div className="mt-3 max-h-20 space-y-1 overflow-hidden">
            {logs.slice(-4).map((entry, index) => <div key={index} className="truncate font-mono text-[9px] text-slate-400">{entry}</div>)}
          </div>
          <div className="mt-2 text-[9px] leading-relaxed text-slate-500">ID, configuración y memoria del cerebro se guardan localmente. HP, posición y estado de combate duran durante la sesión; el equipo se sincroniza en la instancia activa mediante configVersion.</div>
        </aside>
      </div>
    </div>
  );
}
