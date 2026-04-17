/**
 * PostBattleStats - Panel de estadísticas post-batalla con gráficos
 * 
 * Muestra:
 * - Resumen general de la batalla
 * - Gráfico de barras: uso de habilidades
 * - Gráfico de líneas: evolución HP/OVR
 * - Gráfico de pastel: distribución de decisiones
 * - Log exportable en JSON
 */

import React, { useEffect, useRef, useState } from 'react';
import { BattleSummary } from '../types';

interface PostBattleStatsProps {
  summary: BattleSummary;
  onClose: () => void;
}

// Colores para los gráficos
const COLORS = {
  primary: '#22d3ee',    // Cyan
  secondary: '#a855f7',  // Púrpura
  success: '#22c55e',    // Verde
  warning: '#f59e0b',    // Ámbar
  danger: '#ef4444',     // Rojo
  muted: '#6b7280',      // Gris
  background: '#1f2937', // Gris oscuro
  border: '#374151'      // Gris medio
};

export const PostBattleStats: React.FC<PostBattleStatsProps> = ({ summary, onClose }) => {
  const barChartRef = useRef<HTMLCanvasElement>(null);
  const lineChartRef = useRef<HTMLCanvasElement>(null);
  const pieChartRef = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'resumen' | 'graficos' | 'log'>('resumen');

  // Formatear duración
  const formatDuration = (ms: number): string => {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  // Renderizar gráfico de barras (Uso de Habilidades)
  useEffect(() => {
    if (!barChartRef.current || activeTab !== 'graficos') return;
    
    const canvas = barChartRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { abilityMetrics } = summary;
    if (abilityMetrics.length === 0) return;

    // Limpiar canvas
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const padding = 40;
    const barWidth = Math.min(40, (canvas.width - padding * 2) / abilityMetrics.length - 10);
    const maxUsage = Math.max(...abilityMetrics.map(m => m.usageCount), 1);
    const chartHeight = canvas.height - padding * 2;

    // Dibujar ejes
    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padding, padding);
    ctx.lineTo(padding, canvas.height - padding);
    ctx.lineTo(canvas.width - padding, canvas.height - padding);
    ctx.stroke();

    // Dibujar barras
    abilityMetrics.forEach((metric, i) => {
      const x = padding + 20 + i * (barWidth + 10);
      const barHeight = (metric.usageCount / maxUsage) * chartHeight;
      const y = canvas.height - padding - barHeight;

      // Barra
      const gradient = ctx.createLinearGradient(x, y, x, canvas.height - padding);
      gradient.addColorStop(0, COLORS.primary);
      gradient.addColorStop(1, COLORS.secondary);
      ctx.fillStyle = gradient;
      ctx.fillRect(x, y, barWidth, barHeight);

      // Valor encima de la barra
      ctx.fillStyle = '#fff';
      ctx.font = '12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(metric.usageCount.toString(), x + barWidth / 2, y - 5);

      // Nombre abreviado debajo
      ctx.fillStyle = COLORS.muted;
      ctx.font = '10px monospace';
      const name = metric.abilityName.split(' ')[0].substring(0, 6);
      ctx.fillText(name, x + barWidth / 2, canvas.height - padding + 15);
    });

    // Título
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Uso de Habilidades', canvas.width / 2, 20);

  }, [summary, activeTab]);

  // Renderizar gráfico de líneas (Evolución HP/OVR)
  useEffect(() => {
    if (!lineChartRef.current || activeTab !== 'graficos') return;
    
    const canvas = lineChartRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { stateTimeline } = summary;
    if (stateTimeline.length < 2) return;

    // Limpiar canvas
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const padding = 40;
    const chartWidth = canvas.width - padding * 2;
    const chartHeight = canvas.height - padding * 2;

    // Dibujar ejes
    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padding, padding);
    ctx.lineTo(padding, canvas.height - padding);
    ctx.lineTo(canvas.width - padding, canvas.height - padding);
    ctx.stroke();

    // Obtener IDs de robots
    const robotIds = Object.keys(summary.robotStats);
    const robotColors = [COLORS.primary, COLORS.warning];

    // Dibujar líneas para cada robot
    robotIds.forEach((robotId, robotIndex) => {
      const color = robotColors[robotIndex % robotColors.length];
      
      // Línea de HP
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      
      stateTimeline.forEach((point, i) => {
        const robotData = point.robots[robotId];
        if (!robotData) return;

        const x = padding + (i / (stateTimeline.length - 1)) * chartWidth;
        const y = canvas.height - padding - (robotData.hp / 100) * chartHeight;
        
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Línea de OVR (punteada)
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      
      stateTimeline.forEach((point, i) => {
        const robotData = point.robots[robotId];
        if (!robotData) return;

        const x = padding + (i / (stateTimeline.length - 1)) * chartWidth;
        const y = canvas.height - padding - (robotData.ovr / 100) * chartHeight;
        
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    });

    // Leyenda
    ctx.font = '10px monospace';
    robotIds.forEach((robotId, i) => {
      const name = summary.robotStats[robotId]?.name || robotId;
      const color = robotColors[i % robotColors.length];
      
      ctx.fillStyle = color;
      ctx.fillRect(padding + i * 100, 10, 20, 10);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'left';
      ctx.fillText(`${name} (HP/OVR)`, padding + i * 100 + 25, 18);
    });

    // Título
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Evolucion HP/OVR', canvas.width / 2, canvas.height - 10);

  }, [summary, activeTab]);

  // Renderizar gráfico de pastel (Distribución de Decisiones)
  useEffect(() => {
    if (!pieChartRef.current || activeTab !== 'graficos') return;
    
    const canvas = pieChartRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { decisionDistribution } = summary;
    const total = decisionDistribution.autoAttack + decisionDistribution.abilities + decisionDistribution.combos;
    if (total === 0) return;

    // Limpiar canvas
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2 + 10;
    const radius = Math.min(centerX, centerY) - 40;

    const data = [
      { label: 'Auto-Attack', value: decisionDistribution.autoAttack, color: COLORS.muted },
      { label: 'Habilidades', value: decisionDistribution.abilities, color: COLORS.primary },
      { label: 'Combos', value: decisionDistribution.combos, color: COLORS.secondary }
    ];

    let startAngle = -Math.PI / 2;

    data.forEach(segment => {
      if (segment.value === 0) return;
      
      const sliceAngle = (segment.value / total) * Math.PI * 2;
      
      ctx.beginPath();
      ctx.moveTo(centerX, centerY);
      ctx.arc(centerX, centerY, radius, startAngle, startAngle + sliceAngle);
      ctx.closePath();
      ctx.fillStyle = segment.color;
      ctx.fill();
      
      // Etiqueta
      const midAngle = startAngle + sliceAngle / 2;
      const labelX = centerX + Math.cos(midAngle) * (radius * 0.65);
      const labelY = centerY + Math.sin(midAngle) * (radius * 0.65);
      
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round((segment.value / total) * 100)}%`, labelX, labelY);

      startAngle += sliceAngle;
    });

    // Leyenda
    ctx.font = '10px monospace';
    data.forEach((segment, i) => {
      const y = 15 + i * 15;
      ctx.fillStyle = segment.color;
      ctx.fillRect(10, y - 8, 12, 12);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'left';
      ctx.fillText(`${segment.label}: ${segment.value}`, 28, y);
    });

    // Título
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Tipos de Decisiones', canvas.width / 2, canvas.height - 10);

  }, [summary, activeTab]);

  // Copiar log al portapapeles
  const handleCopyLog = async () => {
    const logText = JSON.stringify(summary, null, 2);
    await navigator.clipboard.writeText(logText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Descargar JSON
  const handleDownloadJSON = () => {
    const logText = JSON.stringify(summary, null, 2);
    const blob = new Blob([logText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `battle_${summary.battleId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Calcular estadísticas derivadas
  const totalDamage = Object.values(summary.robotStats).reduce((sum, r) => sum + r.damageDealt, 0);
  const totalAbilityUses = summary.abilityMetrics.reduce((sum, m) => sum + m.usageCount, 0);
  const avgSuccessRate = summary.abilityMetrics.length > 0
    ? summary.abilityMetrics.reduce((sum, m) => sum + (m.usageCount > 0 ? m.successCount / m.usageCount : 0), 0) / summary.abilityMetrics.length * 100
    : 0;

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-gray-900 border border-cyan-500/50 rounded-xl w-full max-w-4xl max-h-[90vh] overflow-hidden shadow-[0_0_40px_rgba(34,211,238,0.3)]">
        {/* Encabezado */}
        <div className="bg-gray-800 border-b border-cyan-500/30 p-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-cyan-400 font-mono">Analisis Post-Batalla</h2>
            <p className="text-sm text-gray-400 font-mono">ID: {summary.battleId}</p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors text-2xl px-2"
          >
            x
          </button>
        </div>

        {/* Pestañas */}
        <div className="flex border-b border-gray-700">
          {(['resumen', 'graficos', 'log'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-6 py-3 font-mono text-sm transition-colors ${
                activeTab === tab
                  ? 'text-cyan-400 border-b-2 border-cyan-400 bg-gray-800/50'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {tab === 'resumen' ? 'Resumen' : tab === 'graficos' ? 'Graficos' : 'Log'}
            </button>
          ))}
        </div>

        {/* Contenido */}
        <div className="p-6 overflow-y-auto max-h-[calc(90vh-140px)]">
          {activeTab === 'resumen' && (
            <div className="space-y-6">
              {/* Métricas principales */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <MetricCard label="Duracion" value={formatDuration(summary.durationMs)} />
                <MetricCard label="Ganador" value={summary.winner || 'Empate'} color="text-yellow-400" />
                <MetricCard label="Dano Total" value={totalDamage.toString()} />
                <MetricCard label="Habilidades" value={totalAbilityUses.toString()} />
              </div>

              {/* Eficiencia */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <MetricCard 
                  label="Eficiencia OVR" 
                  value={summary.ovrEfficiency.toFixed(2)} 
                  subtitle="dano/ovr"
                />
                <MetricCard 
                  label="Tasa Exito" 
                  value={`${avgSuccessRate.toFixed(1)}%`}
                  color={avgSuccessRate > 50 ? 'text-green-400' : 'text-red-400'}
                />
                <MetricCard 
                  label="Eventos Pared" 
                  value={`${summary.wallInteraction.destructibleBreached}/${summary.wallInteraction.stuckCount}`}
                  subtitle="rotas/atascos"
                />
              </div>

              {/* Estadísticas por robot */}
              <div>
                <h3 className="text-lg font-bold text-cyan-400 mb-3 font-mono">Estadisticas por Robot</h3>
                <div className="grid gap-3">
                  {Object.entries(summary.robotStats).map(([id, stats]) => (
                    <div key={id} className="bg-gray-800/50 border border-gray-700 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-bold text-white">{stats.name}</span>
                        <span className={`text-sm ${stats.team === 'player' ? 'text-cyan-400' : 'text-red-400'}`}>
                          {stats.team}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-2 text-sm font-mono">
                        <div>
                          <span className="text-gray-500">Dano:</span>{' '}
                          <span className="text-green-400">{stats.damageDealt}</span>
                        </div>
                        <div>
                          <span className="text-gray-500">Recibido:</span>{' '}
                          <span className="text-red-400">{stats.damageReceived}</span>
                        </div>
                        <div>
                          <span className="text-gray-500">Kills:</span>{' '}
                          <span className="text-yellow-400">{stats.killCount}</span>
                        </div>
                        <div>
                          <span className="text-gray-500">OVR:</span>{' '}
                          <span className="text-purple-400">{stats.ovrSpent}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Confianza de decisiones */}
              <div>
                <h3 className="text-lg font-bold text-cyan-400 mb-3 font-mono">Confianza de Decisiones</h3>
                <div className="flex gap-4">
                  <ConfidenceBar label="Alta (85%+)" value={summary.confidenceDistribution.high} color="bg-green-500" />
                  <ConfidenceBar label="Media (65-85%)" value={summary.confidenceDistribution.medium} color="bg-yellow-500" />
                  <ConfidenceBar label="Baja (&lt;65%)" value={summary.confidenceDistribution.low} color="bg-red-500" />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'graficos' && (
            <div className="grid gap-6">
              <div className="grid md:grid-cols-2 gap-6">
                <div className="bg-gray-800/50 border border-gray-700 rounded-lg p-4">
                  <canvas ref={barChartRef} width={350} height={250} />
                </div>
                <div className="bg-gray-800/50 border border-gray-700 rounded-lg p-4">
                  <canvas ref={pieChartRef} width={350} height={250} />
                </div>
              </div>
              <div className="bg-gray-800/50 border border-gray-700 rounded-lg p-4">
                <canvas ref={lineChartRef} width={750} height={200} />
              </div>
            </div>
          )}

          {activeTab === 'log' && (
            <div className="space-y-4">
              <div className="flex gap-3">
                <button
                  onClick={handleCopyLog}
                  className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg font-mono text-sm transition-colors"
                >
                  {copied ? 'Copiado!' : 'Copiar Log'}
                </button>
                <button
                  onClick={handleDownloadJSON}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-lg font-mono text-sm transition-colors"
                >
                  Descargar JSON
                </button>
              </div>
              <div className="bg-gray-800 border border-gray-700 rounded-lg p-4 max-h-96 overflow-auto">
                <pre className="text-xs text-gray-300 font-mono whitespace-pre-wrap">
                  {JSON.stringify(summary, null, 2)}
                </pre>
              </div>
              <p className="text-sm text-gray-500 font-mono">
                Total eventos: {summary.rawEvents.length}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// Componentes auxiliares
const MetricCard: React.FC<{
  label: string;
  value: string;
  subtitle?: string;
  color?: string;
}> = ({ label, value, subtitle, color = 'text-white' }) => (
  <div className="bg-gray-800/50 border border-gray-700 rounded-lg p-4">
    <div className="text-sm text-gray-400 font-mono">{label}</div>
    <div className={`text-2xl font-bold font-mono ${color}`}>{value}</div>
    {subtitle && <div className="text-xs text-gray-500">{subtitle}</div>}
  </div>
);

const ConfidenceBar: React.FC<{
  label: string;
  value: number;
  color: string;
}> = ({ label, value, color }) => (
  <div className="flex-1">
    <div className="text-sm text-gray-400 mb-1 font-mono">{label}</div>
    <div className="h-8 bg-gray-700 rounded-lg overflow-hidden flex items-center">
      <div
        className={`h-full ${color} transition-all duration-500`}
        style={{ width: `${Math.min(100, value * 5)}%` }}
      />
      <span className="ml-2 text-white font-mono text-sm">{value}</span>
    </div>
  </div>
);

export default PostBattleStats;
