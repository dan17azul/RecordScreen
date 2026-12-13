import type { SubtitleCue } from '../types/studio';
import { splitTranscriptIntoCues } from './subtitleHelpers';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isWebSpeechSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export interface LiveDictationOptions {
  language: string;
  maxWordsPerCue: number;
  getElapsedMs: () => number;
  onInterim: (text: string) => void;
  onCues: (cues: SubtitleCue[]) => void;
  onStatusChange?: (listening: boolean) => void;
  onError?: (message: string) => void;
}

export class WebSpeechDictationController {
  private recognition: SpeechRecognitionInstanceLike | null = null;
  private shouldRun = false;
  private isPaused = false;
  private utteranceStartMs: number | null = null;
  private lastFinalEndMs = 0;
  private options: LiveDictationOptions;

  constructor(options: LiveDictationOptions) {
    this.options = options;
  }

  updateConfig(language: string, maxWordsPerCue: number): void {
    const langChanged = this.options.language !== language;
    this.options.language = language;
    this.options.maxWordsPerCue = maxWordsPerCue;
    if (langChanged && this.shouldRun && !this.isPaused) {
      this.restartRecognition();
    }
  }

  start(): boolean {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      this.options.onError?.(
        'El dictado directo del navegador requiere Google Chrome, Edge o Chromium. Puedes usar Whisper local en el navegador como alternativa.'
      );
      return false;
    }

    this.shouldRun = true;
    this.isPaused = false;
    this.utteranceStartMs = null;
    this.lastFinalEndMs = Math.max(0, this.options.getElapsedMs());
    this.spawnRecognition(Ctor);
    return true;
  }

  pause(): void {
    this.isPaused = true;
    this.utteranceStartMs = null;
    this.options.onInterim('');
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
    }
    this.options.onStatusChange?.(false);
  }

  resume(): void {
    if (!this.shouldRun) return;
    this.isPaused = false;
    this.utteranceStartMs = null;
    this.lastFinalEndMs = Math.max(this.lastFinalEndMs, this.options.getElapsedMs());
    this.restartRecognition();
  }

  stop(): void {
    this.shouldRun = false;
    this.isPaused = false;
    this.utteranceStartMs = null;
    this.options.onInterim('');
    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
    this.options.onStatusChange?.(false);
  }

  private restartRecognition(): void {
    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (Ctor && this.shouldRun && !this.isPaused) {
      this.spawnRecognition(Ctor);
    }
  }

  private spawnRecognition(Ctor: SpeechRecognitionCtor): void {
    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.lang = this.options.language || 'es-ES';

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        if (!this.shouldRun || this.isPaused) return;

        const nowMs = Math.max(0, this.options.getElapsedMs());
        let interimBuffer = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = result[0]?.transcript?.trim() ?? '';
          if (!transcript) continue;

          if (result.isFinal) {
            const estimatedDuration = Math.max(850, Math.min(8000, transcript.split(/\s+/).length * 420));
            const startMs =
              this.utteranceStartMs !== null
                ? Math.max(this.lastFinalEndMs, this.utteranceStartMs)
                : Math.max(this.lastFinalEndMs, nowMs - estimatedDuration);
            const endMs = Math.max(startMs + 450, nowMs);

            const cues = splitTranscriptIntoCues(
              transcript,
              startMs,
              endMs,
              this.options.maxWordsPerCue
            );
            if (cues.length > 0) {
              this.lastFinalEndMs = cues[cues.length - 1].endMs;
              this.options.onCues(cues);
            }
            this.utteranceStartMs = null;
            this.options.onInterim('');
          } else {
            if (this.utteranceStartMs === null) {
              this.utteranceStartMs = Math.max(this.lastFinalEndMs, nowMs - 250);
            }
            interimBuffer = interimBuffer ? `${interimBuffer} ${transcript}` : transcript;
          }
        }

        if (interimBuffer) {
          this.options.onInterim(interimBuffer);
        }
      };

      rec.onerror = (ev: SpeechRecognitionErrorEventLike) => {
        if (ev.error === 'no-speech' || ev.error === 'aborted') {
          return; // Normal silence timeout in Chrome; onend will restart cleanly
        }
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          this.shouldRun = false;
          this.options.onStatusChange?.(false);
          this.options.onError?.(
            'El navegador bloqueó el reconocimiento de voz. Verifica permisos de micrófono o usa Whisper local.'
          );
          return;
        }
        if (ev.error === 'network') {
          this.options.onError?.(
            'El dictado nativo de Chrome requiere conexión para su servicio de voz; también puedes usar Whisper local sin internet.'
          );
        }
      };

      rec.onend = () => {
        this.options.onStatusChange?.(false);
        if (this.shouldRun && !this.isPaused) {
          window.setTimeout(() => {
            if (this.shouldRun && !this.isPaused) {
              this.spawnRecognition(Ctor);
            }
          }, 180);
        }
      };

      this.recognition = rec;
      rec.start();
      this.options.onStatusChange?.(true);
    } catch {
      this.options.onStatusChange?.(false);
      this.options.onError?.('No se pudo iniciar el dictado de voz en este navegador.');
    }
  }
}
