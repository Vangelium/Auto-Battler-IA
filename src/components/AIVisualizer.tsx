import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { X } from 'lucide-react';

interface AIVisualizerProps {
  data: {
    time: number;
    playerAgg: number;
    playerEva: number;
    enemyAgg: number;
    enemyEva: number;
  }[];
  onClose: () => void;
  playerName: string;
  enemyName: string;
  embedded?: boolean;
}

export default function AIVisualizer({ data, onClose, playerName, enemyName, embedded = false }: AIVisualizerProps) {
  return (
    <div className={embedded ? "w-full h-full flex flex-col" : "absolute inset-0 z-50 bg-gray-950/90 backdrop-blur-md flex flex-col p-4 sm:p-8"}>
      {!embedded && (
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl sm:text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-400">
            Evolución de Parámetros IA
          </h2>
          <button 
            onClick={onClose}
            className="p-2 bg-gray-800 hover:bg-gray-700 rounded-full text-gray-300 transition-colors"
          >
            <X size={24} />
          </button>
        </div>
      )}

      <div className={`flex-1 grid grid-cols-1 lg:grid-cols-2 ${embedded ? 'gap-4' : 'gap-4 sm:gap-8'} min-h-0`}>
        {/* Aggressiveness Chart */}
        <div className="bg-gray-900/50 border border-gray-800 rounded-2xl p-4 flex flex-col">
          <h3 className="text-sm font-bold text-orange-400 uppercase tracking-widest mb-4 text-center">Agresividad</h3>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" vertical={false} />
                <XAxis 
                  dataKey="time" 
                  stroke="#9CA3AF" 
                  tickFormatter={(val) => `${(val / 1000).toFixed(1)}s`}
                  fontSize={10}
                />
                <YAxis stroke="#9CA3AF" domain={[0, 1]} fontSize={10} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '0.5rem' }}
                  labelFormatter={(val) => `Tiempo: ${(val / 1000).toFixed(1)}s`}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line 
                  type="stepAfter" 
                  dataKey="playerAgg" 
                  name={`${playerName} (Tú)`} 
                  stroke="#3B82F6" 
                  strokeWidth={2} 
                  dot={false} 
                  isAnimationActive={false}
                />
                <Line 
                  type="stepAfter" 
                  dataKey="enemyAgg" 
                  name={`${enemyName} (Enemigo)`} 
                  stroke="#EF4444" 
                  strokeWidth={2} 
                  dot={false} 
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Evasion Chart */}
        <div className="bg-gray-900/50 border border-gray-800 rounded-2xl p-4 flex flex-col">
          <h3 className="text-sm font-bold text-teal-400 uppercase tracking-widest mb-4 text-center">Evasión</h3>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" vertical={false} />
                <XAxis 
                  dataKey="time" 
                  stroke="#9CA3AF" 
                  tickFormatter={(val) => `${(val / 1000).toFixed(1)}s`}
                  fontSize={10}
                />
                <YAxis stroke="#9CA3AF" domain={[0, 1]} fontSize={10} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '0.5rem' }}
                  labelFormatter={(val) => `Tiempo: ${(val / 1000).toFixed(1)}s`}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line 
                  type="stepAfter" 
                  dataKey="playerEva" 
                  name={`${playerName} (Tú)`} 
                  stroke="#3B82F6" 
                  strokeWidth={2} 
                  dot={false} 
                  isAnimationActive={false}
                />
                <Line 
                  type="stepAfter" 
                  dataKey="enemyEva" 
                  name={`${enemyName} (Enemigo)`} 
                  stroke="#EF4444" 
                  strokeWidth={2} 
                  dot={false} 
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
