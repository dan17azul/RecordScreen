import type { SubtitleCue, SubtitleStyleConfig, SubtitleWord } from '../types/studio';

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyleConfig = {
  enabled: true,
  engine: 'web-speech',
  language: 'es-ES',
  maxWordsPerCue: 7,
  maxLines: 2,
  showLivePreviewSample: true,

  positionPreset: 'bottom-center',
  x: 0.5,
  y: 0.84,
  align: 'center',
  maxWidthRatio: 0.78,

  fontFamily: 'Plus Jakarta Sans',
  fontSize: 44,
  fontWeight: 700,
  italic: false,
  uppercase: false,
  letterSpacing: 0,
  lineHeight: 1.25,

  fillMode: 'solid',
  textColor: '#FFFFFF',
  gradientStart: '#FDE047',
  gradientEnd: '#F97316',
  gradientAngle: 90,

  outlineEnabled: true,
  outlineColor: '#090D16',
  outlineWidth: 5,

  shadowEnabled: true,
  shadowColor: 'rgba(0,0,0,0.75)',
  shadowBlur: 12,
  shadowOffsetX: 0,
  shadowOffsetY: 4,

  effect3dEnabled: false,
  effect3dColor: '#1E293B',
  effect3dDepth: 4,
  effect3dAngle: 135,

  bgColor: '#090D16',
  bgOpacity: 0,
  bgRadius: 10,

  highlightMode: 'none',
  highlightColor: '#DC2626',
  highlightOpacity: 0.92,
  highlightRadius: 10,
  activeWordColor: '#FDE047',

  animation: 'pop',
};

export const SUBTITLE_FONT_OPTIONS: Array<{ label: string; value: string }> = [
  { label: 'Plus Jakarta Sans', value: 'Plus Jakarta Sans' },
  { label: 'DM Sans', value: 'DM Sans' },
  { label: 'Bricolage Grotesque', value: 'Bricolage Grotesque' },
  { label: 'Montserrat', value: 'Montserrat' },
  { label: 'Oswald', value: 'Oswald' },
  { label: 'Bebas Neue', value: 'Bebas Neue' },
  { label: 'Playfair Display', value: 'Playfair Display' },
  { label: 'JetBrains Mono', value: 'JetBrains Mono' },
];

export const SUBTITLE_LANGUAGE_OPTIONS: Array<{ label: string; code: string; whisperCode: string }> = [
  { label: 'Español (España)', code: 'es-ES', whisperCode: 'spanish' },
  { label: 'Español (Latinoamérica)', code: 'es-MX', whisperCode: 'spanish' },
  { label: 'Español (Argentina)', code: 'es-AR', whisperCode: 'spanish' },
  { label: 'Inglés (EE. UU.)', code: 'en-US', whisperCode: 'english' },
  { label: 'Portugués (Brasil)', code: 'pt-BR', whisperCode: 'portuguese' },
  { label: 'Francés', code: 'fr-FR', whisperCode: 'french' },
  { label: 'Alemán', code: 'de-DE', whisperCode: 'german' },
  { label: 'Italiano', code: 'it-IT', whisperCode: 'italian' },
];

export const SUBTITLE_STYLE_PRESETS: Array<{
  id: string;
  name: string;
  patch: Partial<SubtitleStyleConfig>;
}> = [
  {
    id: 'reels-pop',
    name: 'Reels / Dinámico',
    patch: {
      fontFamily: 'Montserrat',
      fontWeight: 800,
      fontSize: 48,
      uppercase: true,
      fillMode: 'solid',
      textColor: '#FFFFFF',
      outlineEnabled: true,
      outlineColor: '#000000',
      outlineWidth: 6,
      shadowEnabled: true,
      shadowBlur: 12,
      shadowOffsetX: 0,
      shadowOffsetY: 4,
      effect3dEnabled: false,
      bgOpacity: 0,
      highlightMode: 'word-pill',
      highlightColor: '#DC2626',
      highlightOpacity: 0.92,
      highlightRadius: 10,
      activeWordColor: '#FFFFFF',
      animation: 'pop',
    },
  },
  {
    id: 'cinema',
    name: 'Cine clásico',
    patch: {
      fontFamily: 'DM Sans',
      fontWeight: 600,
      fontSize: 38,
      uppercase: false,
      fillMode: 'solid',
      textColor: '#F8FAFC',
      outlineEnabled: true,
      outlineColor: '#090D16',
      outlineWidth: 4,
      shadowEnabled: true,
      shadowBlur: 10,
      shadowOffsetX: 0,
      shadowOffsetY: 2,
      effect3dEnabled: false,
      bgColor: '#090D16',
      bgOpacity: 0.72,
      bgRadius: 8,
      highlightMode: 'none',
      animation: 'fade',
    },
  },
  {
    id: 'gradient-3d',
    name: 'Degradado 3D',
    patch: {
      fontFamily: 'Bebas Neue',
      fontWeight: 700,
      fontSize: 60,
      uppercase: true,
      fillMode: 'gradient',
      gradientStart: '#FDE047',
      gradientEnd: '#F97316',
      gradientAngle: 90,
      outlineEnabled: true,
      outlineColor: '#0F172A',
      outlineWidth: 5,
      shadowEnabled: true,
      shadowBlur: 16,
      shadowOffsetX: 0,
      shadowOffsetY: 6,
      effect3dEnabled: true,
      effect3dColor: '#7C2D12',
      effect3dDepth: 6,
      effect3dAngle: 135,
      bgOpacity: 0,
      highlightMode: 'none',
      animation: 'bounce',
    },
  },
  {
    id: 'neon',
    name: 'Resplandor neón',
    patch: {
      fontFamily: 'Bricolage Grotesque',
      fontWeight: 800,
      fontSize: 46,
      uppercase: false,
      fillMode: 'gradient',
      gradientStart: '#38BDF8',
      gradientEnd: '#A855F7',
      gradientAngle: 45,
      outlineEnabled: true,
      outlineColor: '#020617',
      outlineWidth: 3,
      shadowEnabled: true,
      shadowColor: '#38BDF8',
      shadowBlur: 24,
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      effect3dEnabled: false,
      bgOpacity: 0,
      highlightMode: 'word-color',
      activeWordColor: '#FDE047',
      animation: 'karaoke',
    },
  },
  {
    id: 'editorial',
    name: 'Editorial limpio',
    patch: {
      fontFamily: 'Playfair Display',
      fontWeight: 700,
      italic: true,
      fontSize: 44,
      uppercase: false,
      fillMode: 'solid',
      textColor: '#FEF9C3',
      outlineEnabled: false,
      shadowEnabled: true,
      shadowColor: 'rgba(0,0,0,0.85)',
      shadowBlur: 14,
      shadowOffsetX: 2,
      shadowOffsetY: 3,
      effect3dEnabled: false,
      bgOpacity: 0,
      highlightMode: 'none',
      animation: 'slide-up',
    },
  },
];

export function buildDistributedWords(text: string, startMs: number, endMs: number): SubtitleWord[] {
  const tokens = text
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return [];

  const safeStart = Math.max(0, startMs);
  const safeEnd = Math.max(safeStart + 250, endMs);
  const totalDur = safeEnd - safeStart;

  const weights = tokens.map((w) => Math.max(2, w.length));
  const totalWeight = weights.reduce((acc, v) => acc + v, 0);

  let cursor = safeStart;
  return tokens.map((token, idx) => {
    const share = (weights[idx] / totalWeight) * totalDur;
    const wStart = Math.round(cursor);
    const wEnd = idx === tokens.length - 1 ? Math.round(safeEnd) : Math.round(cursor + share);
    cursor += share;
    return {
      text: token,
      startMs: wStart,
      endMs: Math.max(wStart + 40, wEnd),
    };
  });
}

export function splitTranscriptIntoCues(
  text: string,
  startMs: number,
  endMs: number,
  maxWordsPerCue: number
): SubtitleCue[] {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return [];

  const limit = Math.max(2, Math.min(16, maxWordsPerCue));
  const groups: string[][] = [];
  let current: string[] = [];

  for (const word of words) {
    current.push(word);
    const endsSentence = /[.!?]$/.test(word);
    if (current.length >= limit || (endsSentence && current.length >= 3)) {
      groups.push(current);
      current = [];
    }
  }
  if (current.length > 0) {
    groups.push(current);
  }

  const safeStart = Math.max(0, startMs);
  const safeEnd = Math.max(safeStart + 450, endMs);
  const totalDur = safeEnd - safeStart;
  const totalWordCount = words.length;

  let cursor = safeStart;
  return groups.map((group) => {
    const groupText = group.join(' ');
    const share = (group.length / totalWordCount) * totalDur;
    const cueStart = Math.round(cursor);
    const cueEnd = Math.round(Math.max(cueStart + 400, cursor + share));
    cursor += share;

    return {
      id: crypto.randomUUID(),
      startMs: cueStart,
      endMs: cueEnd,
      text: groupText,
      words: buildDistributedWords(groupText, cueStart, cueEnd),
    };
  });
}

export function formatCueTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const centis = Math.floor((safe % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function formatSrtTime(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const hrs = Math.floor(safe / 3600000);
  const mins = Math.floor((safe % 3600000) / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const millis = safe % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

export function exportCuesToSrt(cues: SubtitleCue[]): string {
  return cues
    .map((cue, idx) => {
      return `${idx + 1}\n${formatSrtTime(cue.startMs)} --> ${formatSrtTime(cue.endMs)}\n${cue.text}`;
    })
    .join('\n\n');
}
