export type FloatingTextImportance = 'hidden' | 'minor' | 'standard' | 'major';

export interface FloatingTextInput {
  x: number;
  y: number;
  text: string;
}

export interface FloatingTextClassification {
  importance: FloatingTextImportance;
  cooldownMs: number;
  radius: number;
  maxLife: number;
  fontSize: number;
}

export interface FloatingTextDecision extends FloatingTextClassification {
  show: boolean;
  text: string;
}

interface RecentFloatingText {
  x: number;
  y: number;
  normalizedText: string;
  shownAt: number;
  importance: FloatingTextImportance;
}

const MINOR_TEXT_PATTERNS = [
  /^IMPACTO CUERPO A CUERPO$/,
  /^ABSORCION$/,
  /^ABSORCIÓN$/,
  /^EMBESTIDA$/,
  /^ESPORAS$/,
  /^NUBE DE ESPORAS$/,
  /^INFECTO$/,
  /^EVASION$/,
  /^EVASIÓN$/,
  /^GUARDIA$/,
  /^ACECHO$/,
  /^CAZA$/,
  /^SOBRECARGA$/,
  /^REPOSICION$/,
  /^REPOSICIÓN$/,
  /^COLAPSO$/,
  /^PREVISION$/,
  /^ECO FALSO$/,
  /^HIVE-LINK$/,
  /^PLACA -/,
  /^BARRERA -/,
  /^ESTASIS -/,
  /^\+\d+ BIO$/,
  /^-\d+ DRENADO$/,
];

const HIDDEN_TEXT_PATTERNS = [
  /^LAB:/,
  /^ROL:/,
  /^STUN$/,
  /^PULSO EMP$/,
  /^POZO GRAVITACIONAL$/,
  /^CAMPO DE RALENTIZACION$/,
  /^CAMPO DE RALENTIZACIÃ“N$/,
  /^DASH BURST$/,
  /^RAFAGA CINETICA$/,
  /^RÃFAGA CINETICA$/,
  /^NOVA DE PLASMA$/,
  /^DRENAJE FALLIDO$/,
  /^DRENAJE VAMPIRICO$/,
  /^BARRERA DE FASE$/,
  /^ESCUDO DE ESTASIS$/,
  /^CAMUFLAJE TERMICO$/,
  /^CAMPO DE SIGILO$/,
  /^IMPLOSION$/,
  /^EMBOSCADA$/,
  /^CONTRA-PULSO$/,
  /^PULSO COLMENA$/,
  /^LANZA ROJA$/,
  /^âœ¦ /,
  /^âš¡ /,
];

const MAJOR_TEXT_PATTERNS = [
  /DOCTRINA EMERGENTE/,
  /VINCULO ROTO/,
  /VÍNCULO ROTO/,
  /VINCULO ESTABLECIDO/,
  /VÍNCULO ESTABLECIDO/,
  /^BARRERA ROTA/,
  /^ESTASIS ROTO/,
  /^OVR INSUFICIENTE$/,
  /^ENFRIAMIENTO$/,
  /^ENJAMBRE LIBERADO$/,
  /^PULSO MEDICO$/,
];

function normalizeText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toUpperCase();
}

export function classifyFloatingText(text: string): FloatingTextClassification {
  const normalizedText = normalizeText(text);

  if (HIDDEN_TEXT_PATTERNS.some(pattern => pattern.test(normalizedText))) {
    return {
      importance: 'hidden',
      cooldownMs: Number.POSITIVE_INFINITY,
      radius: 0,
      maxLife: 0,
      fontSize: 0,
    };
  }

  if (MAJOR_TEXT_PATTERNS.some(pattern => pattern.test(normalizedText))) {
    return {
      importance: 'major',
      cooldownMs: 0,
      radius: 0,
      maxLife: 74,
      fontSize: 12,
    };
  }

  if (MINOR_TEXT_PATTERNS.some(pattern => pattern.test(normalizedText))) {
    return {
      importance: 'minor',
      cooldownMs: 900,
      radius: 96,
      maxLife: 34,
      fontSize: 10,
    };
  }

  return {
    importance: 'standard',
    cooldownMs: 260,
    radius: 68,
    maxLife: 52,
    fontSize: 11,
  };
}

export class FloatingTextFilter {
  private recent: RecentFloatingText[] = [];

  constructor(private readonly now: () => number = () => Date.now()) {}

  reset(): void {
    this.recent = [];
  }

  accept(input: FloatingTextInput): FloatingTextDecision {
    const now = this.now();
    const normalizedText = normalizeText(input.text);
    const classification = classifyFloatingText(input.text);

    if (classification.importance === 'hidden') {
      return {
        ...classification,
        show: false,
        text: input.text,
      };
    }

    this.recent = this.recent.filter(entry => now - entry.shownAt <= 2_000);

    if (classification.importance !== 'major') {
      const hasNearbyRepeat = this.recent.some(entry => {
        if (entry.normalizedText !== normalizedText) return false;
        if (now - entry.shownAt > classification.cooldownMs) return false;
        const distance = Math.hypot(entry.x - input.x, entry.y - input.y);
        return distance <= classification.radius;
      });

      if (hasNearbyRepeat) {
        return {
          ...classification,
          show: false,
          text: input.text,
        };
      }
    }

    this.recent.push({
      x: input.x,
      y: input.y,
      normalizedText,
      shownAt: now,
      importance: classification.importance,
    });

    return {
      ...classification,
      show: true,
      text: input.text,
    };
  }
}
