import { BattleEvent, BattleSummary, RobotState } from '../types';

export class BattleLogger {
  private matchId: string;
  private events: BattleEvent[] = [];
  private lastEventTime: Record<string, number> = {};
  private startTime: number;

  constructor(matchId: string) {
    this.matchId = matchId;
    this.startTime = Date.now();
  }

  public logEvent(event: Omit<BattleEvent, 'time'>) {
    // Throttling: max 10 events per second per category per robot = 100ms minimum interval
    const key = `${event.robotId}_${event.type}`;
    const now = Date.now();
    const last = this.lastEventTime[key] || 0;
    
    // Always log kill and death regardless of throttle
    if (event.type !== 'kill' && event.type !== 'death') {
        if (now - last < 100) {
        return; // Throttled
        }
    }

    this.lastEventTime[key] = now;
    
    this.events.push({
      ...event,
      time: (now - this.startTime) / 1000 // seconds from start
    });
  }

  public getSummary(winner: string, winningTeam: string, finalUnits: RobotState[]): BattleSummary {
    const robotStats: Record<string, any> = {};

    // Initialize stats
    finalUnits.forEach(u => {
      robotStats[u.id] = {
        damageDealt: 0,
        damageTaken: 0,
        abilitiesUsed: {},
        kills: 0,
        deaths: 0
      };
    });

    // Compute from events
    this.events.forEach(e => {
      // In case we have events for a robot that isn't in finalUnits somehow, just skip or initialize
      if (!robotStats[e.robotId]) {
          robotStats[e.robotId] = { damageDealt: 0, damageTaken: 0, abilitiesUsed: {}, kills: 0, deaths: 0 };
      }
      
      const stats = robotStats[e.robotId];
      if (e.type === 'damage_dealt') {
        stats.damageDealt += e.value || 0;
      } else if (e.type === 'damage_taken') {
        stats.damageTaken += e.value || 0;
      } else if (e.type === 'ability_use' && e.detail) {
        stats.abilitiesUsed[e.detail] = (stats.abilitiesUsed[e.detail] || 0) + 1;
      } else if (e.type === 'kill') {
        stats.kills += 1;
      } else if (e.type === 'death') {
        stats.deaths += 1;
      }
    });

    return {
      id: this.matchId,
      timestamp: this.startTime,
      durationSeconds: (Date.now() - this.startTime) / 1000,
      winner,
      winningTeam,
      robotStats,
      events: this.events
    };
  }
}
