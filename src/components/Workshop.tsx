import React, { useState } from 'react';
import { RobotConfig, RobotState, StatBreakdown, SyntheticOrgan, OrganRarity } from '../types';
import { AlertTriangle, Cpu, Plus, Activity, BrainCircuit, Microscope, Trash2, Zap, Lock, Shield } from 'lucide-react';
import { getDamageBreakdown, getSpeedBreakdown, getHealthBreakdown } from '../utils/robotStats';
import { SYNTHETIC_ORGANS } from '../constants';

interface WorkshopProps {
  baseConfig: RobotConfig;
  liveInstance?: RobotState;
  dataShards: number;
  onSave: (newConfig: RobotConfig & { organs: SyntheticOrgan[] }, cost: number) => void;
  onCancel: () => void;
  isRespawning?: boolean;
  prestige?: { count: number, bonusSlots: number };
}

// ── Rarity visual config ───────────────────────────────────────────────────
const RARITY_CONFIG: Record<OrganRarity, { label: string, border: string, bg: string, text: string, glow: string }> = {
  STANDARD:     { label: 'ESTÁNDAR',     border: 'border-slate-600',   bg: 'bg-slate-900/60',   text: 'text-slate-400',   glow: '' },
  ADVANCED:     { label: 'AVANZADO',     border: 'border-cyan-700',    bg: 'bg-cyan-950/40',    text: 'text-cyan-400',    glow: 'shadow-[0_0_12px_rgba(34,211,238,0.15)]' },
  EXPERIMENTAL: { label: 'EXPERIMENTAL', border: 'border-amber-700',   bg: 'bg-amber-950/40',   text: 'text-amber-400',   glow: 'shadow-[0_0_12px_rgba(251,191,36,0.15)]' },
  FORBIDDEN:    { label: 'PROHIBIDO',    border: 'border-red-800',     bg: 'bg-red-950/50',     text: 'text-red-500',     glow: 'shadow-[0_0_18px_rgba(239,68,68,0.2)] animate-pulse' },
};

const BEHAVIOR_ICON: Record<string, string> = {
  predatory: '🩸',
  defensive: '🛡',
  supportive: '💉',
  berserker: '⚡',
  parasitic: '🕷',
  phantom: '👁',
  collective: '🧿',
  entropic: '☢',
};

const BEHAVIOR_LABEL: Record<string, string> = {
  predatory: 'DEPREDADOR',
  defensive: 'DEFENSIVO',
  supportive: 'SOPORTE',
  berserker: 'BERSERK',
  parasitic: 'PARÁSITO',
  phantom: 'FANTASMA',
  collective: 'COLECTIVO',
  entropic: 'ENTRÓPICO',
};

const TelemetryValue = ({ breakdown, label }: { breakdown: StatBreakdown, label: string }) => (
  <div className="bg-black/40 p-3 border border-white/5">
    <div className="flex justify-between items-center mb-1">
      <span className="text-[9px] text-slate-500 uppercase font-black tracking-wider font-mono">{label}</span>
      <span className="text-xs font-mono font-bold text-white">{breakdown.total.toFixed(1)}</span>
    </div>
    <div className="space-y-0.5 max-h-10 overflow-y-auto custom-scrollbar">
      {breakdown.factors.filter(f => f.type !== 'base').map((f, i) => (
        <div key={i} className="flex justify-between text-[8px] font-mono">
          <span className="text-slate-600 truncate mr-2">{f.name}</span>
          <span className={f.type === 'bonus' ? 'text-cyan-500' : 'text-red-500'}>
            {f.value > 0 ? '+' : ''}{f.value.toFixed(1)}
          </span>
        </div>
      ))}
    </div>
  </div>
);

export default function Workshop({ baseConfig, liveInstance, dataShards, onSave, onCancel, isRespawning, prestige }: WorkshopProps) {
  const [addedHealth, setAddedHealth] = useState(0);
  const [addedSpeed, setAddedSpeed] = useState(0);
  const [addedDamage, setAddedDamage] = useState(0);
  const [targetAgg, setTargetAgg] = useState(baseConfig.aggressiveness || 0.5);
  const [targetEva, setTargetEva] = useState(baseConfig.evasion || 0.5);
  const [organs, setOrgans] = useState<SyntheticOrgan[]>(liveInstance?.organs || []);
  const [selectedOrgan, setSelectedOrgan] = useState<SyntheticOrgan | null>(null);

  React.useEffect(() => {
    setAddedHealth(0); setAddedSpeed(0); setAddedDamage(0);
    setTargetAgg(baseConfig.aggressiveness || 0.5);
    setTargetEva(baseConfig.evasion || 0.5);
    setOrgans(liveInstance?.organs || []);
    setSelectedOrgan(null);
  }, [baseConfig, liveInstance]);

  const organBonuses = organs.reduce((acc, o) => {
    if (o.bonusStats) {
      Object.entries(o.bonusStats).forEach(([key, val]) => {
        acc[key] = (acc[key] || 0) + (val as number);
      });
    }
    return acc;
  }, {} as any);

  const cost = (addedHealth * 2) + (Math.round(addedSpeed * 10) * 20) + (addedDamage * 10) +
    (Math.abs(targetAgg - (baseConfig.aggressiveness || 0.5)) * 100) +
    (Math.abs(targetEva - (baseConfig.evasion || 0.5)) * 100) +
    (organs.length * 50);
  const canAfford = dataShards >= cost;

  const syntheticState: RobotState = liveInstance ? {
    ...liveInstance,
    health: baseConfig.health + addedHealth + (organBonuses.health || 0),
    speed: baseConfig.speed + addedSpeed + (organBonuses.speed || 0),
    damage: baseConfig.damage + addedDamage + (organBonuses.damage || 0),
    organs,
  } : {
    ...baseConfig,
    health: baseConfig.health + addedHealth + (organBonuses.health || 0),
    speed: baseConfig.speed + addedSpeed + (organBonuses.speed || 0),
    damage: baseConfig.damage + addedDamage + (organBonuses.damage || 0),
    x: 0, y: 0, angle: 0,
    currentHealth: baseConfig.health + addedHealth + (organBonuses.health || 0),
    currentCooldown: (baseConfig.cooldown || 0) + (organBonuses.cooldown || 0),
    state: 'ACTIVE',
    organs,
    energy: 100 + (organBonuses.maxEnergy || 0),
    maxEnergy: 100 + (organBonuses.maxEnergy || 0),
    resonanceLevel: 1,
    recentActions: [],
    currentActionWindow: 0,
    lastKillsInWindow: 0,
    lastDamageDealtInWindow: 0,
    lastDamageTakenInWindow: 0,
    lastKnockbackDealtInWindow: 0,
  } as RobotState;

  const dmgBreakdown = getDamageBreakdown(syntheticState);
  const spdBreakdown = getSpeedBreakdown(syntheticState);
  const hpBreakdown = getHealthBreakdown(syntheticState);

  const handleSave = () => {
    if (!canAfford) return;
    const newConfig: RobotConfig & { organs: SyntheticOrgan[] } = {
      ...baseConfig,
      health: baseConfig.health + addedHealth + (organBonuses.health || 0),
      speed: baseConfig.speed + addedSpeed + (organBonuses.speed || 0),
      damage: baseConfig.damage + addedDamage + (organBonuses.damage || 0),
      aggressiveness: targetAgg,
      evasion: targetEva,
      color: '#a855f7',
      cost,
      organs,
    };
    onSave(newConfig, cost);
  };

  // Aggregate psychological consequences from all installed organs
  const allPsychDrift = [...new Set(organs.flatMap(o => o.psychologicalDrift))];
  const dominantBehavior = organs.length > 0 ? organs[organs.length - 1].behaviorProfile : null;

  return (
    <div className="min-h-screen bg-[#050505] text-slate-100 flex flex-col items-center justify-center p-4 font-mono relative overflow-hidden">
      {/* Scan line overlay */}
      <div className="absolute inset-0 pointer-events-none z-0"
        style={{
          background: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.012) 2px, rgba(255,255,255,0.012) 4px)',
        }}
      />

      <div className="max-w-5xl w-[98vw] h-[92vh] z-10 flex flex-col border border-slate-800 bg-black/90 backdrop-blur-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-4">
            <button onClick={onCancel}
              className="text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-white border border-slate-800 hover:border-slate-600 px-4 py-2 transition-all"
            >
              ← ABORT
            </button>
            <div>
              <div className="text-[9px] text-slate-600 uppercase tracking-widest">Terminal de Modificación Cognitiva</div>
              <div className="text-sm font-black text-white uppercase tracking-wider">{baseConfig.name}</div>
            </div>
          </div>

          <div className="flex items-center gap-6">
            {/* Installed organs indicator */}
            <div className="flex items-center gap-2">
              {Array.from({ length: 4 }).map((_, i) => {
                const org = organs[i];
                return (
                  <div key={i}
                    className={`w-8 h-8 border flex items-center justify-center text-[10px] transition-all ${org ? `border-slate-500 ${org.visualSignature}` : 'border-slate-800 text-slate-800'}`}
                  >
                    {org ? (BEHAVIOR_ICON[org.behaviorProfile] || '◈') : '◻'}
                  </div>
                );
              })}
              <span className="text-[9px] text-slate-600 uppercase ml-1">{organs.length}/4 SLOTS</span>
            </div>

            {/* Cost indicator */}
            <div className={`flex items-center gap-2 px-4 py-2 border text-sm font-black ${canAfford ? 'border-cyan-800 text-cyan-400' : 'border-red-900 text-red-500'}`}>
              <Cpu size={14} />
              <span>{dataShards}</span>
              {cost > 0 && <span className="text-[10px] opacity-60">— {cost} FD</span>}
            </div>
          </div>
        </div>

        {/* Main grid */}
        <div className="flex-1 grid grid-cols-12 overflow-hidden">

          {/* Left — Organ Catalog */}
          <div className="col-span-5 border-r border-slate-800 flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center gap-2">
              <Microscope size={12} className="text-slate-500" />
              <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Catálogo de Implantes</span>
            </div>
            <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-2">
              {SYNTHETIC_ORGANS.map(o => {
                const isInstalled = organs.some(i => i.id === o.id);
                const isSelected = selectedOrgan?.id === o.id;
                const rc = RARITY_CONFIG[o.rarity];
                return (
                  <button
                    key={o.id}
                    onClick={() => setSelectedOrgan(isSelected ? null : o)}
                    className={`w-full text-left p-3 border transition-all ${rc.bg} ${rc.border} ${rc.glow} ${isInstalled ? 'opacity-60' : ''} ${isSelected ? 'ring-1 ring-white/20' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-lg shrink-0">{BEHAVIOR_ICON[o.behaviorProfile]}</span>
                        <div className="min-w-0">
                          <div className={`text-[10px] font-black uppercase ${rc.text}`}>{o.name}</div>
                          <div className="text-[8px] text-slate-600 font-mono">{o.codename} · {BEHAVIOR_LABEL[o.behaviorProfile]}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`text-[7px] font-black uppercase px-1.5 py-0.5 border ${rc.text} ${rc.border}`}>
                          {rc.label}
                        </span>
                        {isInstalled ? (
                          <button
                            onClick={(e) => { e.stopPropagation(); setOrgans(organs.filter(i => i.id !== o.id)); }}
                            className="text-red-600 hover:text-red-400 transition-colors"
                          >
                            <Trash2 size={12} />
                          </button>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (organs.length < 4) setOrgans([...organs, o]);
                            }}
                            disabled={organs.length >= 4}
                            className="text-slate-600 hover:text-white disabled:opacity-30 transition-colors"
                          >
                            <Plus size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center — Organ Detail / Warning */}
          <div className="col-span-4 border-r border-slate-800 flex flex-col overflow-hidden">
            {selectedOrgan ? (
              <>
                <div className="px-4 py-3 border-b border-slate-800 flex items-center gap-2">
                  <span className="text-base">{BEHAVIOR_ICON[selectedOrgan.behaviorProfile]}</span>
                  <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Análisis de Implante</span>
                </div>
                <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
                  {/* Name & codename */}
                  <div>
                    <div className={`text-sm font-black uppercase ${RARITY_CONFIG[selectedOrgan.rarity].text}`}>{selectedOrgan.name}</div>
                    <div className="text-[9px] text-slate-600 font-mono mt-0.5">
                      {selectedOrgan.codename} · {selectedOrgan.type} · {RARITY_CONFIG[selectedOrgan.rarity].label}
                    </div>
                  </div>

                  {/* Lore */}
                  <div className="border-l-2 border-slate-700 pl-3">
                    <p className="text-[10px] text-slate-400 italic leading-relaxed">{selectedOrgan.lore}</p>
                  </div>

                  {/* Mechanical effect */}
                  <div>
                    <div className="text-[8px] text-slate-600 uppercase font-black mb-1 flex items-center gap-1"><Activity size={9} /> Efecto Mecánico</div>
                    <p className="text-[10px] text-slate-300 leading-relaxed">{selectedOrgan.description}</p>
                  </div>

                  {/* AI Directive */}
                  <div>
                    <div className="text-[8px] text-slate-600 uppercase font-black mb-2 flex items-center gap-1"><BrainCircuit size={9} /> Directiva IA</div>
                    <div className="space-y-1">
                      {selectedOrgan.aiDirective.targetPriority && (
                        <div className="flex justify-between text-[9px] font-mono">
                          <span className="text-slate-600">Prioridad objetivo</span>
                          <span className="text-cyan-400 uppercase">{selectedOrgan.aiDirective.targetPriority.replace('_', ' ')}</span>
                        </div>
                      )}
                      {selectedOrgan.aiDirective.combatRole && (
                        <div className="flex justify-between text-[9px] font-mono">
                          <span className="text-slate-600">Rol de combate</span>
                          <span className="text-cyan-400 uppercase">{selectedOrgan.aiDirective.combatRole}</span>
                        </div>
                      )}
                      {(selectedOrgan.aiDirective.aggressionDelta ?? 0) !== 0 && (
                        <div className="flex justify-between text-[9px] font-mono">
                          <span className="text-slate-600">Δ Agresividad</span>
                          <span className={selectedOrgan.aiDirective.aggressionDelta! > 0 ? 'text-red-400' : 'text-blue-400'}>
                            {selectedOrgan.aiDirective.aggressionDelta! > 0 ? '+' : ''}{selectedOrgan.aiDirective.aggressionDelta}
                          </span>
                        </div>
                      )}
                      {(selectedOrgan.aiDirective.evasionDelta ?? 0) !== 0 && (
                        <div className="flex justify-between text-[9px] font-mono">
                          <span className="text-slate-600">Δ Evasión</span>
                          <span className={selectedOrgan.aiDirective.evasionDelta! > 0 ? 'text-emerald-400' : 'text-orange-400'}>
                            {selectedOrgan.aiDirective.evasionDelta! > 0 ? '+' : ''}{selectedOrgan.aiDirective.evasionDelta}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Psychological drift */}
                  <div>
                    <div className="text-[8px] text-slate-600 uppercase font-black mb-2">Deriva Psicológica</div>
                    <div className="flex flex-wrap gap-1">
                      {selectedOrgan.psychologicalDrift.map(trait => (
                        <span key={trait} className="text-[8px] font-black uppercase px-2 py-0.5 bg-purple-950/40 border border-purple-900/60 text-purple-400">
                          {trait}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Warning */}
                  <div className={`p-3 border ${
                    selectedOrgan.rarity === 'FORBIDDEN'
                      ? 'border-red-800 bg-red-950/30'
                      : 'border-amber-900/50 bg-amber-950/20'
                  }`}>
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={10} className={selectedOrgan.rarity === 'FORBIDDEN' ? 'text-red-500 mt-0.5 shrink-0 animate-pulse' : 'text-amber-500 mt-0.5 shrink-0'} />
                      <p className={`text-[9px] leading-relaxed ${selectedOrgan.rarity === 'FORBIDDEN' ? 'text-red-400' : 'text-amber-400/80'}`}>
                        {selectedOrgan.warningText}
                      </p>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-700 p-6">
                <Microscope size={32} />
                <p className="text-[9px] uppercase tracking-widest text-center">
                  Selecciona un implante del catálogo para ver su análisis completo
                </p>
              </div>
            )}
          </div>

          {/* Right — Behavioral Consequence + Stats */}
          <div className="col-span-3 flex flex-col overflow-hidden">
            {/* Active profile summary */}
            <div className="px-4 py-3 border-b border-slate-800 flex items-center gap-2">
              <BrainCircuit size={12} className="text-slate-500" />
              <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Perfil Conductual</span>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
              {organs.length === 0 ? (
                <p className="text-[9px] text-slate-700 uppercase leading-relaxed">
                  Sin modificaciones activas. La unidad operará con su comportamiento base.
                </p>
              ) : (
                <>
                  {/* Dominant behavior */}
                  {dominantBehavior && (
                    <div className="text-center p-3 border border-slate-700 bg-slate-900/40">
                      <div className="text-2xl mb-1">{BEHAVIOR_ICON[dominantBehavior]}</div>
                      <div className="text-[8px] text-slate-500 uppercase">Perfil dominante</div>
                      <div className="text-[11px] font-black text-white uppercase">{BEHAVIOR_LABEL[dominantBehavior]}</div>
                    </div>
                  )}

                  {/* Psychological consequences */}
                  {allPsychDrift.length > 0 && (
                    <div>
                      <div className="text-[8px] text-slate-600 uppercase font-black mb-2">Consecuencias Psicológicas</div>
                      <div className="space-y-1">
                        {allPsychDrift.map(trait => (
                          <div key={trait} className="flex items-center gap-2 text-[9px] font-mono">
                            <span className="w-1 h-1 rounded-full bg-purple-500 shrink-0" />
                            <span className="text-purple-400 uppercase">{trait}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Behavior flags */}
                  <div>
                    <div className="text-[8px] text-slate-600 uppercase font-black mb-2">Silueta de Comportamiento</div>
                    <div className="space-y-1">
                      {organs.some(o => o.behaviorProfile === 'predatory') && (
                        <div className="text-[9px] text-red-400 font-mono flex items-center gap-1"><span>→</span> Perseguirá objetivos heridos</div>
                      )}
                      {organs.some(o => o.behaviorProfile === 'berserker') && (
                        <div className="text-[9px] text-orange-400 font-mono flex items-center gap-1"><span>→</span> Ignorará señales de retirada</div>
                      )}
                      {organs.some(o => o.behaviorProfile === 'supportive') && (
                        <div className="text-[9px] text-pink-400 font-mono flex items-center gap-1"><span>→</span> Gravitará hacia aliados</div>
                      )}
                      {organs.some(o => o.behaviorProfile === 'phantom') && (
                        <div className="text-[9px] text-cyan-400 font-mono flex items-center gap-1"><span>→</span> Movimiento errático e impredecible</div>
                      )}
                      {organs.some(o => o.behaviorProfile === 'entropic') && (
                        <div className="text-[9px] text-purple-400 font-mono flex items-center gap-1"><span>→</span> Conducta se vuelve caótica en el tiempo</div>
                      )}
                      {organs.some(o => o.behaviorProfile === 'collective') && (
                        <div className="text-[9px] text-yellow-400 font-mono flex items-center gap-1"><span>→</span> Formará núcleo colectivo con aliados</div>
                      )}
                      {organs.some(o => o.behaviorProfile === 'defensive') && (
                        <div className="text-[9px] text-slate-400 font-mono flex items-center gap-1"><span>→</span> Priorizará cobertura sobre avance</div>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* Telemetry readout */}
              <div>
                <div className="text-[8px] text-slate-600 uppercase font-black mb-2">Telemetría Proyectada</div>
                <div className="space-y-2">
                  <TelemetryValue breakdown={hpBreakdown} label="HP" />
                  <TelemetryValue breakdown={spdBreakdown} label="VEL" />
                  <TelemetryValue breakdown={dmgBreakdown} label="DAÑ" />
                </div>
              </div>

              {/* Neural sliders */}
              <div>
                <div className="text-[8px] text-slate-600 uppercase font-black mb-3">Calibración Neural</div>
                <div className="space-y-4">
                  {[
                    { label: 'AGRESIVIDAD', val: targetAgg, setter: setTargetAgg, color: 'accent-red-500' },
                    { label: 'EVASIÓN', val: targetEva, setter: setTargetEva, color: 'accent-cyan-500' },
                  ].map(s => (
                    <div key={s.label}>
                      <div className="flex justify-between text-[8px] font-mono mb-1">
                        <span className="text-slate-600">{s.label}</span>
                        <span className="text-white">{s.val.toFixed(2)}</span>
                      </div>
                      <input type="range" min="0" max="2" step="0.05" value={s.val}
                        onChange={e => s.setter(parseFloat(e.target.value))}
                        className={`w-full h-1 bg-slate-800 appearance-none cursor-pointer ${s.color}`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Confirm surgery */}
            <div className="p-4 border-t border-slate-800 shrink-0">
              <button
                onClick={handleSave}
                disabled={!canAfford || cost === 0}
                className={`w-full py-4 text-[10px] font-black uppercase tracking-[0.2em] transition-all border ${
                  canAfford && cost > 0
                    ? 'bg-slate-900 border-slate-500 hover:border-white text-white hover:bg-slate-800'
                    : 'bg-black border-slate-900 text-slate-700 cursor-not-allowed'
                }`}
              >
                {canAfford && cost > 0
                  ? `CONFIRMAR MODIFICACIÓN — ${cost} FD`
                  : cost === 0 ? 'SIN CAMBIOS' : 'FONDOS INSUFICIENTES'
                }
              </button>
              {organs.some(o => o.rarity === 'FORBIDDEN') && (
                <p className="text-[8px] text-red-600 text-center mt-2 font-mono animate-pulse">
                  ⚠ IMPLANTE PROHIBIDO DETECTADO — PROCEDER CON AUTORIZACIÓN
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
