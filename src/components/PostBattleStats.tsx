import React from 'react';
import { BattleSummary } from '../types';
import { ShieldAlert, Crosshair, Zap, Activity } from 'lucide-react';

interface Props {
  summary: BattleSummary;
}

export default function PostBattleStats({ summary }: Props) {
  return (
    <div className="w-full max-w-4xl bg-gray-900 border border-gray-700/50 rounded-xl p-4 sm:p-6 mx-auto overflow-y-auto max-h-[70vh] shadow-[0_0_30px_rgba(37,99,235,0.1)] custom-scrollbar text-left mb-6 relative">
      <h3 className="text-xl sm:text-2xl font-bold text-gray-200 mb-4 flex items-center gap-2 border-b border-gray-800 pb-3">
        <Activity size={24} className="text-blue-400" />
        Reporte Post-Batalla
      </h3>
      
      <div className="grid grid-cols-2 gap-4 mb-6 text-sm text-gray-400 font-mono bg-gray-950 p-4 rounded-lg border border-gray-800">
        <div className="flex flex-col">
          <span className="text-[10px] text-gray-500 uppercase tracking-widest mb-1">Tiempo de Combate</span> 
          <span className="text-gray-200">{summary.durationSeconds.toFixed(1)}s</span>
        </div>
        <div className="flex flex-col">
          <span className="text-[10px] text-gray-500 uppercase tracking-widest mb-1">Resultado de la Simulación</span> 
          <span className="text-blue-400 font-bold">{summary.winner} ({summary.winningTeam.replace('team_', '')})</span>
        </div>
      </div>

      <div className="space-y-4">
        {Object.entries(summary.robotStats).map(([robotId, stats]) => {
           const totalDamageDealt = stats.damageDealt;
           const totalDamageTaken = stats.damageTaken;
           const abilitiesEntries = Object.entries(stats.abilitiesUsed);
           abilitiesEntries.sort((a,b) => b[1] - a[1]);
           const topAbility = abilitiesEntries.length > 0 ? abilitiesEntries[0] : null;

           return (
             <div key={robotId} className="bg-gray-800/40 rounded-lg p-4 border border-gray-700/30 hover:border-gray-600 transition-colors">
                <h4 className="font-bold text-gray-200 mb-4 flex items-center gap-2 capitalize">
                   <Crosshair size={16} className={robotId.includes('enemy') ? 'text-rose-400' : 'text-blue-400'} />
                   <span className="tracking-wide">Unidad: {robotId.replace('_', ' ')}</span>
                </h4>

                <div className="grid grid-cols-2 gap-x-8 gap-y-4 mb-5">
                   <div>
                      <div className="flex justify-between text-xs text-gray-400 mb-1.5">
                         <span>Daño Infligido</span>
                         <span className="text-rose-400 font-mono">{Math.round(totalDamageDealt)}</span>
                      </div>
                      <div className="h-1.5 w-full bg-gray-900 rounded-full overflow-hidden">
                         <div className="h-full bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.5)]" style={{ width: `${Math.min(100, (totalDamageDealt / 2000) * 100)}%` }}></div>
                      </div>
                   </div>
                   <div>
                      <div className="flex justify-between text-xs text-gray-400 mb-1.5">
                         <span>Daño Recibido</span>
                         <span className="text-teal-400 font-mono">{Math.round(totalDamageTaken)}</span>
                      </div>
                      <div className="h-1.5 w-full bg-gray-900 rounded-full overflow-hidden">
                         <div className="h-full bg-teal-500 shadow-[0_0_10px_rgba(20,184,166,0.5)]" style={{ width: `${Math.min(100, (totalDamageTaken / 2000) * 100)}%` }}></div>
                      </div>
                   </div>
                   <div className="flex flex-col bg-gray-900/50 p-2 rounded border border-gray-800/50">
                      <span className="text-[10px] text-gray-500 uppercase tracking-widest block mb-1">Kills</span>
                      <span className="font-mono text-xl text-gray-200">{stats.kills}</span>
                   </div>
                   <div className="flex flex-col bg-gray-900/50 p-2 rounded border border-gray-800/50">
                      <span className="text-[10px] text-gray-500 uppercase tracking-widest block mb-1">Muertes</span>
                      <span className="font-mono text-xl text-gray-200">{stats.deaths}</span>
                   </div>
                </div>

                {topAbility && (
                  <div className="bg-gray-950/80 rounded-lg p-3 flex justify-between items-center border border-purple-500/20">
                     <div className="flex items-center gap-2 text-xs text-gray-400 uppercase tracking-widest">
                        <Zap size={14} className="text-purple-400" />
                        <span>Habilidad Favorita</span>
                     </div>
                     <span className="font-mono text-purple-300">
                        {topAbility[0].replace('combo_','')} <span className="text-gray-500 ml-2">x{topAbility[1]}</span>
                     </span>
                  </div>
                )}
             </div>
           );
        })}
      </div>
    </div>
  );
}
