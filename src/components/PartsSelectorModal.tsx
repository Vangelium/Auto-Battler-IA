import React from 'react';
import { X, Shield, Crosshair, Zap, Cpu, Sparkles } from 'lucide-react';
import { PARTS_DB, GamePart } from '../data/partsData';

interface PartsSelectorModalProps {
  isOpen: boolean;
  activeSlot: 'SISTEMA' | 'ARMA' | 'MOVIMIENTO' | null;
  currentPartId?: string;
  onSelectPart: (partId: string) => void;
  onClose: () => void;
}

// Mapeo de slot → tipo de pieza en PARTS_DB
const SLOT_MAP: Record<'SISTEMA' | 'ARMA' | 'MOVIMIENTO', GamePart['slot']> = {
  SISTEMA:    'SISTEMA',
  ARMA:       'ARMA',
  MOVIMIENTO: 'MOVIMIENTO',
};

// Piezas épicas (tier 3) para mostrar badge especial
const EPIC_IDS = new Set([
  'part_chrono_core',
  'part_grav_projector',
  'part_phase_shield',
  'part_kinetic_cannon',
  'part_quantum_thruster',
]);

// Color de acento por slot
const SLOT_COLOR: Record<'SISTEMA' | 'ARMA' | 'MOVIMIENTO', string> = {
  SISTEMA:    'text-purple-400',
  ARMA:       'text-red-400',
  MOVIMIENTO: 'text-blue-400',
};

const SLOT_BORDER_SELECTED: Record<'SISTEMA' | 'ARMA' | 'MOVIMIENTO', string> = {
  SISTEMA:    'border-purple-500 bg-purple-600/20 shadow-[0_0_20px_rgba(168,85,247,0.2)]',
  ARMA:       'border-red-500 bg-red-600/20 shadow-[0_0_20px_rgba(239,68,68,0.2)]',
  MOVIMIENTO: 'border-blue-500 bg-blue-600/20 shadow-[0_0_20px_rgba(59,130,246,0.2)]',
};

export default function PartsSelectorModal({
  isOpen,
  activeSlot,
  currentPartId,
  onSelectPart,
  onClose,
}: PartsSelectorModalProps) {
  if (!isOpen || !activeSlot) return null;

  // Filtrar PARTS_DB por el slot activo
  const parts = Object.values(PARTS_DB).filter(
    (p) => p.slot === SLOT_MAP[activeSlot]
  );

  const getSlotIcon = () => {
    switch (activeSlot) {
      case 'SISTEMA':    return <Cpu className={SLOT_COLOR[activeSlot]} size={24} />;
      case 'ARMA':       return <Crosshair className={SLOT_COLOR[activeSlot]} size={24} />;
      case 'MOVIMIENTO': return <Zap className={SLOT_COLOR[activeSlot]} size={24} />;
    }
  };

  // Mostrar stats relevantes de la pieza
  const renderStats = (part: GamePart) => {
    const s = part.stats;
    const badges: { label: string; color: string }[] = [];
    if (s.hp)  badges.push({ label: `+${s.hp} HP`,          color: 'text-emerald-400 border-emerald-500/20' });
    if (s.dmg) badges.push({ label: `${s.dmg} DMG`,         color: 'text-red-400 border-red-500/20' });
    if (s.cd)  badges.push({ label: `${s.cd}f CD`,          color: 'text-orange-400 border-orange-500/20' });
    if (s.spd) badges.push({ label: `${s.spd} SPD`,         color: 'text-blue-400 border-blue-500/20' });
    if (s.eva) badges.push({ label: `+${s.eva} EVA`,        color: 'text-cyan-400 border-cyan-500/20' });
    if (s.agr) badges.push({ label: `+${s.agr} AGR`,        color: 'text-amber-400 border-amber-500/20' });
    return badges;
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="bg-gray-900 border border-gray-700 w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[80vh]">

        {/* Header */}
        <div className="p-6 border-b border-gray-800 flex items-center justify-between bg-gray-900/50">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-gray-800 rounded-2xl border border-gray-700">
              {getSlotIcon()}
            </div>
            <div>
              <h2 className="text-xl font-bold text-white uppercase tracking-tight">
                Seleccionar {activeSlot}
              </h2>
              <p className="text-xs text-gray-500 font-mono uppercase">
                {parts.length} componentes disponibles
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white rounded-full transition-all"
          >
            <X size={20} />
          </button>
        </div>

        {/* Grid de piezas */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 custom-scrollbar">
          {parts.map((part) => {
            const isSelected = part.id === currentPartId;
            const isEpic = EPIC_IDS.has(part.id);
            const stats = renderStats(part);

            return (
              <button
                key={part.id}
                onClick={() => onSelectPart(part.id)}
                className={`flex flex-col p-4 rounded-2xl border transition-all text-left group relative overflow-hidden ${
                  isSelected
                    ? SLOT_BORDER_SELECTED[activeSlot]
                    : 'bg-gray-800/40 border-gray-700 hover:border-gray-500 hover:bg-gray-800'
                }`}
              >
                {/* Badge épica */}
                {isEpic && (
                  <div className="absolute top-2 right-2 flex items-center gap-1 px-2 py-0.5 bg-amber-500/20 border border-amber-500/40 rounded-full">
                    <Sparkles size={10} className="text-amber-400" />
                    <span className="text-[8px] font-black text-amber-400 uppercase">Épica</span>
                  </div>
                )}

                {/* Seleccionado */}
                {isSelected && (
                  <div className="absolute top-2 left-2">
                    <Shield size={14} className={SLOT_COLOR[activeSlot]} />
                  </div>
                )}

                {/* Nombre */}
                <div className="mb-3 mt-1">
                  <div className={`text-sm font-bold uppercase tracking-tight transition-colors ${
                    isSelected ? 'text-white' : 'text-gray-200 group-hover:text-white'
                  }`}>
                    {part.name}
                  </div>
                  <div className="text-[9px] text-gray-500 font-mono uppercase mt-0.5">
                    {part.activeAbility.type === 'ACTIVE' ? '⚡ ACTIVA' : '◆ PASIVA'} · {part.activeAbility.name}
                  </div>
                </div>

                {/* Descripción de la habilidad */}
                <p className="text-[10px] text-gray-400 leading-relaxed mb-3 line-clamp-2">
                  {part.activeAbility.effect}
                </p>

                {/* Stats */}
                {stats.length > 0 && (
                  <div className="mt-auto flex flex-wrap gap-1.5">
                    {stats.map((b, i) => (
                      <span
                        key={i}
                        className={`px-2 py-0.5 bg-gray-950/50 rounded-lg text-[9px] font-mono border ${b.color}`}
                      >
                        {b.label}
                      </span>
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
