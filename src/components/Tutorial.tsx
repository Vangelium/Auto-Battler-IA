import React from 'react';
import { BookOpen, Swords, Zap, Brain, Shield, ChevronLeft, ChevronRight, Activity, Wrench } from 'lucide-react';

interface TutorialProps {
  onClose: () => void;
}

export default function Tutorial({ onClose }: TutorialProps) {
  const [page, setPage] = React.useState(0);

  const pages = [
    {
      title: "Bienvenido a Auto-Battler IA",
      icon: <BookOpen className="text-blue-400 w-12 h-12 mb-4" />,
      content: (
        <div className="space-y-4 text-gray-300">
          <p>
            Auto-Battler IA es un juego de combate estratégico donde no controlas a tus unidades directamente, sino que <strong>configuras su inteligencia artificial y armamento</strong> antes de la batalla.
          </p>
          <p>
            Tu objetivo es observar cómo tus creaciones combaten, aprender de sus errores, y mejorar su configuración para vencer a enemigos cada vez más difíciles.
          </p>
          <div className="bg-gray-900/50 p-4 rounded-xl border border-blue-900/30">
            <h4 className="text-blue-400 font-bold mb-2 flex items-center gap-2">
              <Activity size={16} /> El Bucle de Juego
            </h4>
            <ol className="list-decimal pl-5 space-y-2 text-sm">
              <li>Elige o ensambla un robot en el Garaje.</li>
              <li>Configura su "Cerebro" (nivel de agresividad, evasión, lógica).</li>
              <li>Despliega a tu unidad en la Arena.</li>
              <li>Gana Fragmentos de Datos (FD) para comprar mejoras.</li>
            </ol>
          </div>
        </div>
      )
    },
    {
      title: "El Cerebro IA",
      icon: <Brain className="text-purple-400 w-12 h-12 mb-4" />,
      content: (
        <div className="space-y-4 text-gray-300">
          <p>
            El corazón de cada unidad es su Cerebro IA. En la pantalla principal puedes ajustar sus parámetros básicos:
          </p>
          <ul className="space-y-3">
            <li className="flex items-start gap-3">
              <span className="bg-orange-900/30 text-orange-400 p-1.5 rounded border border-orange-500/20 font-bold text-xs mt-0.5">AGRESH</span>
              <span><strong>Agresividad:</strong> Determina qué tan probable es que la unidad persiga y ataque activamente al enemigo en lugar de tomar distancia.</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="bg-teal-900/30 text-teal-400 p-1.5 rounded border border-teal-500/20 font-bold text-xs mt-0.5">EVASIÓN</span>
              <span><strong>Evasión:</strong> A mayor evasión, la unidad intentará mantener más distancia y esquivar proyectiles de manera más eficiente.</span>
            </li>
          </ul>
          <p className="text-sm bg-gray-900/50 p-3 rounded-lg border border-gray-800">
            <em>Nota: Cada vez que la unidad pelea, su cerebro <strong>aprende y ajusta ligeramente</strong> estos valores según si gana o pierde.</em>
          </p>
        </div>
      )
    },
    {
      title: "Cadenas Lógicas (Combos)",
      icon: <Zap className="text-yellow-400 w-12 h-12 mb-4" />,
      content: (
        <div className="space-y-4 text-gray-300">
          <p>
            En la sección de <strong>Lógica de Combate</strong>, puedes programar reacciones específicas.
          </p>
          <div className="grid grid-cols-1 gap-3">
            <div className="bg-gray-900/40 p-3 rounded-lg border border-gray-800">
              <div className="text-xs text-gray-500 uppercase font-bold mb-1">Triggers (Condiciones)</div>
              <ul className="list-disc pl-4 text-sm">
                <li><strong>Proyectil Entrante:</strong> Se activa cuando un ataque enemigo está cerca.</li>
                <li><strong>Salud Crítica:</strong> Se activa cuando el robot tiene menos del 30% de HP.</li>
              </ul>
            </div>
            <div className="bg-gray-900/40 p-3 rounded-lg border border-gray-800">
              <div className="text-xs text-gray-500 uppercase font-bold mb-1">Acciones y Modificadores</div>
              <ul className="list-disc pl-4 text-sm">
                <li><strong>Esquivar / Defender / Flanquear</strong></li>
                <li><strong>Modificadores:</strong> Teletransporte, Escudo de Roca, etc.</li>
              </ul>
            </div>
          </div>
        </div>
      )
    },
    {
      title: "El Garaje (Ensamblaje)",
      icon: <Wrench className="text-gray-400 w-12 h-12 mb-4" />,
      content: (
        <div className="space-y-4 text-gray-300">
          <p>
            Al hacer clic en "Ensamblar Variante", entras al Taller donde puedes gastar <strong>Fragmentos de Datos (FD)</strong> para equipar mejores piezas:
          </p>
          <ul className="space-y-3">
            <li className="flex items-center gap-2">
              <Shield className="text-blue-400 w-5 h-5 flex-shrink-0" />
              <span><strong>Protección (Chasis):</strong> Define HP, radio de colisión y regeneración.</span>
            </li>
            <li className="flex items-center gap-2">
              <Swords className="text-red-400 w-5 h-5 flex-shrink-0" />
              <span><strong>Arma principal:</strong> Define daño, velocidad de proyectil y tiempo de recarga.</span>
            </li>
            <li className="flex items-center gap-2">
              <Zap className="text-yellow-400 w-5 h-5 flex-shrink-0" />
              <span><strong>Locomoción:</strong> Define la velocidad base y opciones de movilidad.</span>
            </li>
          </ul>
        </div>
      )
    }
  ];

  return (
    <div className="absolute inset-0 z-50 bg-gray-950/95 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-8">
      <div className="max-w-2xl w-full max-h-full bg-gray-900 border border-gray-800 rounded-3xl shadow-2xl p-6 sm:p-10 flex flex-col relative overflow-hidden">
        
        {/* Progress Bar */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gray-800">
          <div 
            className="h-full bg-gradient-to-r from-blue-500 to-purple-500 transition-all duration-300"
            style={{ width: `${((page + 1) / pages.length) * 100}%` }}
          />
        </div>

        <button 
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-500 hover:text-white bg-gray-800/50 hover:bg-gray-800 w-8 h-8 rounded-full flex items-center justify-center transition-colors"
        >
          &times;
        </button>

        <div className="flex flex-col items-center text-center mt-4 mb-6 flex-shrink-0">
          {pages[page].icon}
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">{pages[page].title}</h2>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto mb-6 pr-2">
          {pages[page].content}
        </div>

        <div className="flex items-center justify-between mt-auto pt-6 border-t border-gray-800 flex-shrink-0">
          <button
            onClick={() => setPage(Math.max(0, page - 1))}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold transition-colors ${page === 0 ? 'text-gray-600 cursor-not-allowed' : 'text-gray-300 hover:bg-gray-800'}`}
            disabled={page === 0}
          >
            <ChevronLeft size={20} /> Anterior
          </button>
          
          <div className="flex gap-2">
            {pages.map((_, i) => (
              <div key={i} className={`w-2 h-2 rounded-full ${i === page ? 'bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.8)]' : 'bg-gray-700'}`} />
            ))}
          </div>

          <button
            onClick={() => {
              if (page === pages.length - 1) onClose();
              else setPage(Math.min(pages.length - 1, page + 1));
            }}
            className="flex items-center gap-2 px-6 py-2 rounded-lg font-bold bg-blue-600 hover:bg-blue-500 text-white transition-colors"
          >
            {page === pages.length - 1 ? '¡Empezar!' : 'Siguiente'} {page !== pages.length - 1 && <ChevronRight size={20} />}
          </button>
        </div>

      </div>
    </div>
  );
}
