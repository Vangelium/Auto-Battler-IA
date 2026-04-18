import React from 'react';
import { RobotConfig } from '../types';
import { Copy, Trash2, Edit2, ShieldAlert } from 'lucide-react';

interface RobotCarouselProps {
  robots: RobotConfig[];
  selectedRobotId: string | null;
  onSelectRobot: (id: string) => void;
  onCloneRobot: (id: string) => void;
  onDeleteRobot: (id: string) => void;
  hasUnsavedChanges: boolean;
}

export default function RobotCarousel({ 
  robots, 
  selectedRobotId, 
  onSelectRobot, 
  onCloneRobot, 
  onDeleteRobot,
  hasUnsavedChanges
}: RobotCarouselProps) {
  
  return (
    <div className="w-full bg-gray-900/80 border-b border-gray-800 p-4 overflow-x-auto custom-scrollbar flex items-center gap-4">
      {robots.map(robot => {
        const isSelected = robot.id === selectedRobotId;
        const isBaseConfig = !robot.id.startsWith('custom_');

        return (
          <div 
            key={robot.id}
            onClick={() => onSelectRobot(robot.id)}
            className={`relative flex-shrink-0 w-48 p-3 rounded-xl border-2 transition-all cursor-pointer group ${
              isSelected 
                ? 'bg-gray-800 border-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.3)]' 
                : 'bg-gray-800/50 border-gray-700 hover:border-gray-500 hover:bg-gray-700/50'
            }`}
          >
            {/* Unsaved Changes Badge */}
            {isSelected && hasUnsavedChanges && (
              <div className="absolute -top-2 -right-2 bg-amber-500 text-amber-950 p-1 rounded-full shadow-lg z-10" title="Cambios no guardados">
                <Edit2 size={12} strokeWidth={3} />
              </div>
            )}
            
            {/* Robot Avatar / Placeholder */}
            <div className="flex items-center gap-3 mb-2">
              <div 
                className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg shadow-inner"
                style={{ backgroundColor: robot.color }}
              >
                {robot.name.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 overflow-hidden">
                <div className="text-white font-bold text-sm truncate" title={robot.name}>
                  {robot.name}
                </div>
                <div className="text-xs text-gray-400">
                  {isBaseConfig ? 'Base' : 'Personalizado'}
                </div>
              </div>
            </div>

            {/* Quick Stats */}
            <div className="flex justify-between text-xs font-mono mb-2">
              <span className="text-emerald-400">HP: {robot.health}</span>
              <span className="text-blue-400">SPD: {robot.speed.toFixed(1)}</span>
            </div>

            {/* Action Buttons (visible on hover for selected) */}
            {isSelected && (
              <div className="flex justify-end gap-2 mt-2 pt-2 border-t border-gray-700/50">
                <button 
                  onClick={(e) => { e.stopPropagation(); onCloneRobot(robot.id); }}
                  className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-600 rounded bg-gray-700"
                  title="Clonar Robot"
                >
                  <Copy size={14} />
                </button>
                {!isBaseConfig && (
                  <button 
                    onClick={(e) => { e.stopPropagation(); onDeleteRobot(robot.id); }}
                    className="p-1.5 text-red-400 hover:text-white hover:bg-red-600 rounded bg-red-900/30"
                    title="Eliminar Permanente"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
