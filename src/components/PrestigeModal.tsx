import React from 'react';
import { Sparkles, ArrowRight, Zap, Database } from 'lucide-react';

interface PrestigeModalProps {
    onConfirm: () => void;
    onCancel: () => void;
    prestigeCount: number;
}

export default function PrestigeModal({ onConfirm, onCancel, prestigeCount }: PrestigeModalProps) {
    return (
        <div className="fixed inset-0 z-[110] bg-gray-950/90 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-gray-900 border border-indigo-500/30 p-8 rounded-[2.5rem] max-w-lg w-full shadow-[0_0_50px_rgba(79,70,229,0.3)] relative overflow-hidden flex flex-col items-center text-center">
                {/* Visual Flair */}
                <div className="absolute -top-24 -left-24 w-48 h-48 bg-indigo-600/20 rounded-full blur-3xl"></div>
                <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-emerald-600/20 rounded-full blur-3xl"></div>
                
                <div className="w-20 h-20 bg-indigo-500/20 text-indigo-400 rounded-2xl flex items-center justify-center mb-6 border border-indigo-500/20 animate-pulse">
                    <Sparkles size={40} />
                </div>
                
                <h2 className="text-3xl font-bold text-white mb-2 tracking-tight">Prestigio Galáctico</h2>
                <p className="text-indigo-300/80 font-mono text-sm uppercase tracking-widest mb-6">Nivel {prestigeCount + 1} • El Reinicio de la Génesis</p>
                
                <div className="bg-gray-950/50 rounded-3xl p-6 border border-gray-800 w-full mb-8 space-y-4">
                    <p className="text-gray-400 text-sm leading-relaxed">
                        Has alcanzado el límite de esta realidad. El prestigio reiniciará tu progreso de oleadas, pero imbuirá a tus robots con tecnología ancestral.
                    </p>
                    
                    <div className="grid grid-cols-2 gap-4">
                        <div className="bg-indigo-900/20 p-3 rounded-2xl border border-indigo-500/20">
                            <Zap className="text-indigo-400 mx-auto mb-1" size={20} />
                            <span className="block text-xs font-bold text-white">+1 Slot Chip</span>
                            <span className="text-[10px] text-indigo-300/60 font-mono">Permanente</span>
                        </div>
                        <div className="bg-emerald-900/20 p-3 rounded-2xl border border-emerald-500/20">
                            <Database className="text-emerald-400 mx-auto mb-1" size={20} />
                            <span className="block text-xs font-bold text-white">x1.5 FD</span>
                            <span className="text-[10px] text-emerald-300/60 font-mono">Multiplicador</span>
                        </div>
                    </div>
                </div>

                <div className="flex gap-4 w-full">
                    <button 
                        onClick={onCancel}
                        className="flex-1 px-4 py-4 rounded-2xl font-bold text-gray-400 hover:text-white bg-gray-850 hover:bg-gray-800 transition-all border border-gray-700"
                    >
                        Continuar
                    </button>
                    <button 
                        onClick={onConfirm}
                        className="flex-1 px-4 py-4 rounded-2xl font-bold text-white bg-gradient-to-r from-indigo-600 to-indigo-500 hover:scale-105 transition-all shadow-[0_0_20px_rgba(79,70,229,0.5)] flex items-center justify-center gap-2 group"
                    >
                        Trascender
                        <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                    </button>
                </div>
            </div>
        </div>
    );
}
