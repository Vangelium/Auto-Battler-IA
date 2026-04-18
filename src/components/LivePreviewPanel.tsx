import React from 'react';
import { RobotConfig } from '../types';
import { PARTS_DB } from '../data/partsData';
import { Activity, ShieldAlert, Zap } from 'lucide-react';

interface LivePreviewPanelProps {
  baseRobot: RobotConfig | null;
  tempParts: { system?: string; weapon?: string; movement?: string } | null;
}

export default function LivePreviewPanel({ baseRobot, tempParts }: LivePreviewPanelProps) {
  if (!baseRobot || !tempParts) {
    return (
      <div className="w-80 bg-gray-900/80 border-l border-gray-800 p-6 flex flex-col items-center justify-center text-center">
         <Activity size={48} className="text-gray-700 mb-4" />
         <p className="text-gray-500 text-sm">Panel de telemetría inactivo.</p>
      </div>
    );
  }

  // Calculate live stats
  let totalHp = baseRobot.health;
  let totalSpd = baseRobot.speed;
  let totalDmg = baseRobot.damage;
  const abilities: any[] = [];
  
  let hasUnsavedChanges = false;
  if (
    tempParts.system !== baseRobot.parts?.system ||
    tempParts.weapon !== baseRobot.parts?.weapon ||
    tempParts.movement !== baseRobot.parts?.movement
  ) {
    hasUnsavedChanges = true;
  }

  const partIds = [tempParts.system, tempParts.weapon, tempParts.movement].filter(Boolean) as string[];
  
  partIds.forEach(id => {
    const part = PARTS_DB[id];
    if (part) {
      if (part.stats.hp) totalHp += part.stats.hp;
      if (part.stats.spd) totalSpd += part.stats.spd; // Example: assuming it overrides or adds. We'll add for now.
      if (part.stats.dmg) totalDmg += part.stats.dmg;
      
      abilities.push(part.activeAbility);
    }
  });

  return (
    <div className="w-80 bg-gray-900/80 border-l border-gray-800 flex flex-col h-full overflow-y-auto custom-scrollbar">
      <div className="p-5 border-b border-gray-800 sticky top-0 bg-gray-900/95 backdrop-blur-sm z-10">
        <h2 className="text-lg font-bold flex items-center gap-2 text-white">
          <Activity className="text-emerald-400" size={20} />
          Telemetría en Vivo
        </h2>
        {hasUnsavedChanges && (
          <div className="mt-2 bg-amber-900/40 border border-amber-500/50 text-amber-300 text-xs font-bold py-1 px-2 rounded flex items-center gap-1">
            <ShieldAlert size={14} />
            Cambios no guardados
          </div>
        )}
      </div>

      <div className="p-5 space-y-6 flex-1">
        
        {/* STATS */}
        <div>
          <h3 className="text-xs uppercase tracking-widest text-gray-500 font-bold mb-3">Estadísticas Finales</h3>
          <div className="space-y-3">
            <div className="bg-gray-800 p-3 rounded-lg border border-gray-700">
              <div className="flex justify-between items-center mb-1">
                <span className="text-sm font-bold text-gray-300">Integridad (HP)</span>
                <span className="font-mono text-emerald-400 font-bold">{totalHp}</span>
              </div>
              <div className="w-full bg-gray-900 rounded-full h-1.5"><div className="bg-emerald-500 h-1.5 rounded-full" style={{width: `${Math.min(100, (totalHp/500)*100)}%`}}></div></div>
            </div>
            
            <div className="bg-gray-800 p-3 rounded-lg border border-gray-700">
              <div className="flex justify-between items-center mb-1">
                <span className="text-sm font-bold text-gray-300">Movilidad (SPD)</span>
                <span className="font-mono text-blue-400 font-bold">{totalSpd.toFixed(2)}</span>
              </div>
              <div className="w-full bg-gray-900 rounded-full h-1.5"><div className="bg-blue-500 h-1.5 rounded-full" style={{width: `${Math.min(100, (totalSpd/5)*100)}%`}}></div></div>
            </div>
            
            <div className="bg-gray-800 p-3 rounded-lg border border-gray-700">
              <div className="flex justify-between items-center mb-1">
                <span className="text-sm font-bold text-gray-300">Daño (DMG)</span>
                <span className="font-mono text-red-400 font-bold">{totalDmg.toFixed(1)}</span>
              </div>
              <div className="w-full bg-gray-900 rounded-full h-1.5"><div className="bg-red-500 h-1.5 rounded-full" style={{width: `${Math.min(100, (totalDmg/50)*100)}%`}}></div></div>
            </div>
          </div>
        </div>

        {/* ABILITIES */}
        <div>
          <h3 className="text-xs uppercase tracking-widest text-gray-500 font-bold mb-3 flex items-center justify-between">
            <span>Habilidades Extraídas</span>
            <span className="bg-gray-800 text-gray-400 px-1.5 py-0.5 rounded text-[10px]">{abilities.length}/3</span>
          </h3>
          <div className="space-y-2">
            {abilities.map((ab, i) => (
              <div key={i} className="bg-gray-800/60 p-3 rounded-lg border border-gray-700/50">
                <div className="flex justify-between items-start mb-1">
                   <div className="font-bold text-sm text-white">{ab.name}</div>
                   <div className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded ${ab.type === 'ACTIVE' ? 'bg-purple-900/50 text-purple-300' : 'bg-teal-900/50 text-teal-300'}`}>
                     {ab.type}
                   </div>
                </div>
                <div className="text-xs text-gray-400 leading-tight">
                  {ab.effect}
                </div>
                {ab.ovrCost && (
                  <div className="mt-2 text-[10px] font-mono flex items-center gap-1 text-purple-400 bg-purple-900/20 inline-block px-1.5 py-0.5 rounded">
                    <Zap size={10} /> Coste: {ab.ovrCost} OVR
                  </div>
                )}
              </div>
            ))}
            
            {abilities.length === 0 && (
              <div className="text-center text-sm text-gray-600 py-4 bg-gray-800/30 rounded-lg border border-gray-700/30 border-dashed">
                Sin hardware instalado.
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
