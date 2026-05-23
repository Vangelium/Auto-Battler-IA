// ─── DoctrineEventBus ─────────────────────────────────────────────────────────
// Telemetría interna del sistema D1 (Ability Doctrine).
//
// Propósito: observar qué decisiones toma el planner sin afectar gameplay.
// No se muestra al jugador por defecto. Solo se expone en el battle log técnico
// cuando el modo debug está activo (isDebug = true en emit).
//
// Regla de reloj: todos los timestamps usan el tiempo del motor (input.now),
// nunca Date.now(). Esto garantiza determinismo en tests y replay.
// ─────────────────────────────────────────────────────────────────────────────

export type DoctrineEventKind =
  | 'intent_created'           // Se abrió una ventana táctica (setup elegido)
  | 'intent_replaced'          // Finisher bloqueado → se replanificó a otra sinergia
  | 'setup_executed'           // La habilidad de setup fue confirmada por Arena
  | 'finisher_executed'        // La habilidad de remate fue confirmada por Arena
  | 'intent_expired'           // La ventana venció sin que se ejecutara el remate
  | 'finisher_blocked'         // Finisher en cooldown o sin OVR durante ventana activa
  | 'no_viable_synergy';       // No hay sinergia con score suficiente para abrir ventana

export interface DoctrineEvent {
  kind: DoctrineEventKind;
  robotId: string;
  robotName: string;
  /** Tiempo del motor (input.now) — nunca Date.now(). */
  now: number;
  abilityId?: string;
  synergyId?: string;
  phase?: 'prepare' | 'finish' | 'expired' | 'blocked';
  /** Razón legible para debug. */
  reason: string;
}

type DoctrineEventListener = (event: DoctrineEvent) => void;

const MAX_EVENTS = 200;
const listeners = new Set<DoctrineEventListener>();
let recentEvents: DoctrineEvent[] = [];

export class DoctrineEventBus {
  /**
   * Emite un evento doctrinal interno.
   * @param event  Datos del evento.
   * @param debug  Si true, el evento también se reenvía a los listeners de debug
   *               (p.ej. el battle log técnico de Arena). Por defecto false.
   */
  static emit(event: DoctrineEvent, debug = false): void {
    recentEvents = [...recentEvents, event].slice(-MAX_EVENTS);
    if (debug) {
      listeners.forEach(l => l(event));
    }
  }

  /** Suscribirse a eventos doctrinales (solo recibe los emitidos con debug=true). */
  static subscribe(listener: DoctrineEventListener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  /** Todos los eventos recientes (útil para tests y replay). */
  static recent(): DoctrineEvent[] {
    return [...recentEvents];
  }

  /** Limpiar buffer (llamar al inicio de cada batalla). */
  static reset(): void {
    recentEvents = [];
  }
}
