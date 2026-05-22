import type { CombatEvent } from '../types';

export type CombatEventInput =
  Omit<CombatEvent, 'id' | 'timestamp'> &
  Partial<Pick<CombatEvent, 'id' | 'timestamp'>>;

type CombatEventListener = (event: CombatEvent) => void;

const MAX_RECENT_EVENTS = 400;
const listeners = new Set<CombatEventListener>();
let recentEvents: CombatEvent[] = [];
let nextEventId = 0;

export class CombatEventBus {
  static emit(input: CombatEventInput): CombatEvent {
    const event: CombatEvent = {
      ...input,
      id: input.id ?? `combat_evt_${Date.now()}_${nextEventId++}`,
      timestamp: input.timestamp ?? Date.now(),
    };

    recentEvents = [...recentEvents, event].slice(-MAX_RECENT_EVENTS);
    listeners.forEach(listener => listener(event));
    return event;
  }

  static subscribe(listener: CombatEventListener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  static recent(): CombatEvent[] {
    return [...recentEvents];
  }

  static resetRecent() {
    recentEvents = [];
  }
}
