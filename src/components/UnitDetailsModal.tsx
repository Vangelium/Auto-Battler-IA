import { RobotConfig, RobotState, StatBreakdown, SocialBond } from '../types';
import { X, ShieldAlert, Cpu, Activity, Zap, Layers, BarChart2, Brain, Microscope, TrendingUp, TrendingDown, Info, Link as LinkIcon, Heart } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { getHealthBreakdown, getSpeedBreakdown, getDamageBreakdown } from '../utils/robotStats';

interface UnitDetailsModalProps {
  unitConfig: RobotConfig;
  unitState: RobotState;
  allRobots?: RobotState[];
  onClose: () => void;
}

const StatBreakdownView = ({ breakdown, label, unit }: { breakdown: StatBreakdown, label: string, unit: RobotState }) => {
  return (
    <div className="bg-gray-950 p-4 rounded-2xl border border-gray-800 space-y-3">
      <div className="flex justify-between items-end border-b border-gray-800 pb-2">
        <span className="text-[10px] text-gray-500 font-bold uppercase tracking-[0.2em]">{label} Efectivo</span>
        <span className="text-xl font-mono font-bold text-white leading-none">
          {breakdown.total.toFixed(1)}
        </span>
      </div>
      <div className="space-y-1.5">
        {breakdown.factors.map((f) => (
          <div key={`${f.name}-${f.type}`} className="flex justify-between items-center text-[10px] font-mono">
            <span className="text-gray-500 flex items-center gap-1.5">
              {f.type === 'bonus' ? <TrendingUp size={10} className="text-green-500" /> : 
               f.type === 'penalty' ? <TrendingDown size={10} className="text-red-500" /> : 
               <Info size={10} className="text-blue-500" />}
              {f.name}
            </span>
            <span className={`font-bold ${f.type === 'bonus' ? 'text-green-400' : f.type === 'penalty' ? 'text-red-400' : 'text-blue-300'}`}>
              {f.value > 0 && f.type !== 'base' ? '+' : ''}{f.value.toFixed(1)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default function UnitDetailsModal({ unitConfig, unitState, allRobots = [], onClose }: UnitDetailsModalProps) {
  const hpBreakdown = getHealthBreakdown(unitState);
  const spdBreakdown = getSpeedBreakdown(unitState);
  const dmgBreakdown = getDamageBreakdown(unitState);
  
  const hpMax = hpBreakdown.total;
  const hpPercent = Math.max(0, (unitState.currentHealth / hpMax) * 100);
  const overloadPercent = Math.max(0, Math.min(100, unitState.overload || 0));

  // Determine Dominant Doctrine
  const doctrine = unitState.dominantDoctrine || (unitState.aggressiveness > 0.6 ? 'Ofensiva Pura' : unitState.evasion > 0.6 ? 'Evasión Táctica' : 'Equilibrado');

  // Process Bonds
  const bonds = Object.values(unitState.socialMemory || {});

  return (
    <div 
      className="fixed inset-y-0 right-0 z-[120] flex justify-end p-4 pointer-events-none sm:w-[500px] w-full"
    >
      <motion.div 
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, x: '100%' }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: '100%' }}
        className={`pointer-events-auto bg-gray-900 border-l-4 shadow-2xl rounded-2xl w-full h-full overflow-hidden flex flex-col ${unitConfig.team === 'enemy' ? 'border-red-500 shadow-red-500/20' : 'border-blue-500 shadow-blue-500/20'}`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800 bg-gray-900/50">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-xl ${unitConfig.team === 'enemy' ? 'bg-red-500/20 text-red-400' : 'bg-blue-500/20 text-blue-400'}`}>
               <Cpu size={24} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">{unitConfig.name}</h2>
              <p className="text-[10px] text-gray-500 font-mono tracking-widest uppercase">
                BIOMAID: {unitConfig.id.slice(0, 8)} • GEN: {unitConfig.configVersion || 1}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-gray-500 bg-gray-800 rounded-full hover:bg-gray-700 hover:text-white transition-colors flex-shrink-0">
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-8 custom-scrollbar">
          
          {/* Telemetry section */}
          <div className="space-y-6">
            <h3 className="text-[10px] font-black text-blue-500 uppercase tracking-[0.3em] flex items-center gap-2">
              <Microscope size={14} /> Telemetría Biomecánica
            </h3>

            <div className="bg-black/40 p-4 rounded-2xl border border-gray-800/50 space-y-5">
              {/* HP Bar */}
              <div>
                <div className="flex justify-between text-[10px] mb-1.5 font-mono">
                  <span className="text-gray-400 uppercase tracking-wider">Integridad Estructural</span>
                  <span className="font-bold text-white">{Math.ceil(unitState.currentHealth)} / {Math.ceil(hpMax)}</span>
                </div>
                <div className="w-full bg-gray-800/50 rounded-full h-1.5 p-0.5 border border-gray-700">
                  <div 
                    className={`h-full rounded-full ${unitConfig.team === 'enemy' ? 'bg-red-500' : 'bg-emerald-500'} transition-all duration-500`} 
                    style={{ width: `${hpPercent}%` }}
                  />
                </div>
              </div>

              {/* Grid of living causes */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                   <div className="text-[9px] text-gray-500 uppercase font-mono mb-1">Moral</div>
                   <div className="flex items-center gap-2">
                      <div className="flex-1 h-1 bg-gray-800 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-400" style={{ width: `${(unitState.morale || 0.5) * 100}%` }} />
                      </div>
                      <span className="text-[10px] font-mono text-blue-300">{(unitState.morale || 0.5).toFixed(1)}</span>
                   </div>
                </div>
                <div>
                   <div className="text-[9px] text-gray-500 uppercase font-mono mb-1">Sobrecarga</div>
                   <div className="flex items-center gap-2">
                      <div className="flex-1 h-1 bg-gray-800 rounded-full overflow-hidden">
                        <div className="h-full bg-cyan-400" style={{ width: `${Math.min(100, (unitState.trauma || 0) * 10)}%` }} />
                      </div>
                      <span className="text-[10px] font-mono text-cyan-300">{(unitState.trauma || 0)}</span>
                   </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-gray-800 pt-4">
                <div>
                   <div className="text-[9px] text-gray-500 uppercase font-mono mb-0.5">Firma Cognitiva</div>
                   <div className={`text-xs font-bold font-mono ${
                     unitState.cognitiveSignature === 'BERSERK' ? 'text-red-500 animate-pulse' :
                     unitState.cognitiveSignature === 'GLITCHED' ? 'text-purple-400 skew-x-12' :
                     unitState.cognitiveSignature === 'COLLECTIVE' ? 'text-teal-400' :
                     unitState.cognitiveSignature === 'ORBITAL' ? 'text-blue-400' :
                     'text-amber-400'
                   }`}>
                     {unitState.cognitiveSignature || 'PROCESANDO...'}
                   </div>
                </div>
                <div>
                   <div className="text-[9px] text-gray-500 uppercase font-mono mb-0.5">Módulos de Conducta</div>
                   <div className="flex flex-wrap gap-1 mt-1">
                      {unitState.behaviors?.map(b => (
                        <span key={b.type} className={`px-1.5 py-0.5 text-[8px] font-bold rounded uppercase border ${
                          b.type === 'MELEE' ? 'bg-red-500/20 text-red-400 border-red-500/30' :
                          b.type === 'SUPPORT' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' :
                          b.type === 'SUMMONER' ? 'bg-blue-500/20 text-blue-400 border-blue-500/30' :
                          b.type === 'PARASITE' ? 'bg-purple-500/20 text-purple-400 border-purple-500/30' :
                          'bg-gray-500/20 text-gray-400 border-gray-500/30'
                        }`}>
                          {b.type}
                        </span>
                      ))}
                      {(!unitState.behaviors || unitState.behaviors.length === 0) && (
                        <span className="text-[9px] text-gray-600 font-mono italic">Base Logic</span>
                      )}
                    </div>
                </div>
              </div>
            </div>

            {/* Social Spectrum (Vínculos) */}
            <div className="space-y-3">
               <h3 className="text-[10px] font-black text-emerald-500 uppercase tracking-[0.3em] flex items-center gap-2">
                 <Heart size={14} /> Espectro Social
               </h3>
               <div className="grid grid-cols-1 gap-2">
                 {bonds.length === 0 ? (
                    <div className="bg-gray-950 p-4 rounded-xl border border-gray-800 text-[10px] text-gray-600 italic font-mono text-center">
                      Unidad aislada socialmente. No hay resonancia detectada.
                    </div>
                 ) : (
                    bonds.sort((a, b) => b.trust - a.trust).map((bond) => {
                      const target = allRobots.find(r => r.id === bond.targetId);
                      return (
                        <div key={bond.targetId} className="bg-gray-950 p-3 rounded-xl border border-gray-800 flex items-center justify-between">
                           <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-emerald-900/20 flex items-center justify-center border border-emerald-500/20">
                                 <LinkIcon size={14} className="text-emerald-400" />
                              </div>
                              <div>
                                 <div className="text-xs font-bold text-white font-mono">{target?.name || 'Sujeto Desconocido'}</div>
                                 <div className="text-[8px] text-gray-500 uppercase font-mono">Confianza: {(bond.trust * 100).toFixed(0)}%</div>
                              </div>
                           </div>
                           <div className="text-right">
                              <div className="text-[8px] text-gray-600 uppercase font-mono">Resonancia</div>
                              <div className="flex gap-1 mt-1">
                                 {[1,2,3,4,5].map(i => (
                                    <div key={i} className={`w-3 h-1 rounded-full ${i <= bond.trust * 5 ? 'bg-emerald-400' : 'bg-gray-800'}`} />
                                 ))}
                              </div>
                           </div>
                        </div>
                      )
                    })
                 )}
               </div>
            </div>

            {/* Stat breakdowns (The "Living Causes") */}
            <div className="space-y-4">
              <StatBreakdownView label="Daño" breakdown={dmgBreakdown} unit={unitState} />
              <StatBreakdownView label="Velocidad" breakdown={spdBreakdown} unit={unitState} />
              <StatBreakdownView label="Salud Máx" breakdown={hpBreakdown} unit={unitState} />
            </div>

            {/* Psychological State Detail */}
            <div className="bg-gray-950 p-4 rounded-2xl border border-gray-800 space-y-4">
               <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                 <Brain size={14} /> Perfil Psicotáctico
               </h3>
               
               <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex justify-between text-[10px] font-mono">
                      <span className="text-gray-500">Frustración</span>
                      <span className="text-orange-400">{((unitState.frustration || 0) * 100).toFixed(0)}%</span>
                    </div>
                    <div className="h-1 bg-gray-800 rounded-full overflow-hidden">
                       <div className="h-full bg-orange-500" style={{ width: `${(unitState.frustration || 0) * 100}%` }} />
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between text-[10px] font-mono">
                      <span className="text-gray-500">Entropía Táctica</span>
                      <span className="text-yellow-400">{((unitState.tacticalEntropy || unitState.currentEntropy || 0) * 100).toFixed(0)}%</span>
                    </div>
                    <div className="h-1 bg-gray-800 rounded-full overflow-hidden">
                       <div className="h-full bg-yellow-500" style={{ width: `${(unitState.tacticalEntropy || unitState.currentEntropy || 0) * 100}%` }} />
                    </div>
                  </div>
               </div>
            </div>

            {/* Existing components / part detail... simplified */}
            <div className="grid grid-cols-2 gap-3">
                <div className="bg-gray-800/30 p-3 rounded-xl border border-gray-800">
                  <div className="text-[8px] text-gray-500 uppercase tracking-widest mb-1">Motricidad</div>
                  <div className="text-xs font-mono text-white capitalize">{unitConfig.locomotionType || 'Bipedal'}</div>
                </div>
                <div className="bg-gray-800/30 p-3 rounded-xl border border-gray-800">
                  <div className="text-[8px] text-gray-500 uppercase tracking-widest mb-1">Balística</div>
                  <div className="text-xs font-mono text-white capitalize">{unitConfig.weaponType || 'Flash Cannon'}</div>
                </div>
            </div>
          </div>
          
        </div>
      </motion.div>
    </div>
  );
}
