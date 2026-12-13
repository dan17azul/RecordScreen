import { useState } from 'react';
import { Captions, Loader2, Mic, MicOff, Sparkles } from 'lucide-react';
import type {
  SubtitleAnimation,
  SubtitleHighlightMode,
  SubtitlePositionPreset,
  SubtitleStyleConfig,
} from '../types/studio';
import { preloadLocalWhisper } from '../utils/localWhisperTranscriber';
import {
  SUBTITLE_FONT_OPTIONS,
  SUBTITLE_LANGUAGE_OPTIONS,
  SUBTITLE_STYLE_PRESETS,
} from '../utils/subtitleHelpers';
import { isWebSpeechSupported } from '../utils/webSpeechTranscriber';

interface SubtitlesPanelProps {
  config: SubtitleStyleConfig;
  onChange: (updater: (prev: SubtitleStyleConfig) => SubtitleStyleConfig) => void;
  isListening: boolean;
  isTestingDictation: boolean;
  onToggleTestDictation: () => void;
  isRecordingOrPaused: boolean;
  liveCueCount: number;
  liveInterimText: string;
}

const POSITION_PRESETS: Array<{
  id: SubtitlePositionPreset;
  label: string;
  x: number;
  y: number;
  align: 'left' | 'center' | 'right';
}> = [
  { id: 'bottom-center', label: 'Inferior', x: 0.5, y: 0.84, align: 'center' },
  { id: 'middle-center', label: 'Centro', x: 0.5, y: 0.5, align: 'center' },
  { id: 'top-center', label: 'Superior', x: 0.5, y: 0.14, align: 'center' },
  { id: 'bottom-left', label: 'Inf. Izq', x: 0.28, y: 0.84, align: 'left' },
  { id: 'bottom-right', label: 'Inf. Der', x: 0.72, y: 0.84, align: 'right' },
];

const ANIMATION_OPTIONS: Array<{ id: SubtitleAnimation; label: string }> = [
  { id: 'none', label: 'Estática' },
  { id: 'fade', label: 'Desvanecer' },
  { id: 'pop', label: 'Pop' },
  { id: 'slide-up', label: 'Subir' },
  { id: 'bounce', label: 'Rebote' },
  { id: 'karaoke', label: 'Karaoke' },
  { id: 'typewriter', label: 'Máquina escribir' },
];

const HIGHLIGHT_OPTIONS: Array<{ id: SubtitleHighlightMode; label: string }> = [
  { id: 'none', label: 'Ninguno' },
  { id: 'word-pill', label: 'Píldora palabra' },
  { id: 'word-color', label: 'Color palabra' },
];

export function SubtitlesPanel({
  config,
  onChange,
  isListening,
  isTestingDictation,
  onToggleTestDictation,
  isRecordingOrPaused,
  liveCueCount,
  liveInterimText,
}: SubtitlesPanelProps) {
  const [whisperStatus, setWhisperStatus] = useState<string | null>(null);
  const [isPreloadingWhisper, setIsPreloadingWhisper] = useState(false);

  const webSpeechAvailable = isWebSpeechSupported();

  const handlePreloadWhisper = async () => {
    setIsPreloadingWhisper(true);
    setWhisperStatus('Iniciando descarga del modelo en el navegador...');
    try {
      await preloadLocalWhisper((msg) => setWhisperStatus(msg));
    } catch {
      setWhisperStatus('No se pudo descargar el modelo local. Verifica tu conexión.');
    } finally {
      setIsPreloadingWhisper(false);
    }
  };

  return (
    <div className="divide-y divide-white/[0.07]">
      {/* Section 1: Activation & Transcription Engine */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Captions className="w-4 h-4 text-slate-400" />
            <h2 className="text-xs font-semibold text-slate-200">Subtítulos automáticos</h2>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.enabled}
            onClick={() => onChange((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={`w-9 h-5 rounded-full transition-colors p-0.5 cursor-pointer ${
              config.enabled ? 'bg-red-600' : 'bg-white/[0.14]'
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                config.enabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed">
          Se transcriben durante la grabación sin incrustarse aún, para que puedas editarlos antes de exportar el video final.
        </p>

        {/* Engine Selection */}
        <div className="space-y-1.5">
          <span className="block text-xs text-slate-400">Motor de transcripción (sin API)</span>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={isRecordingOrPaused}
              onClick={() => onChange((prev) => ({ ...prev, engine: 'web-speech' }))}
              className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                config.engine === 'web-speech'
                  ? 'bg-white/[0.1] border-white/25 text-white'
                  : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="text-xs font-semibold">Dictado Chrome</div>
              <div className="text-[10px] text-slate-400 mt-0.5">En vivo · Cero descarga</div>
            </button>

            <button
              type="button"
              disabled={isRecordingOrPaused}
              onClick={() => onChange((prev) => ({ ...prev, engine: 'whisper-local' }))}
              className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                config.engine === 'whisper-local'
                  ? 'bg-white/[0.1] border-white/25 text-white'
                  : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="text-xs font-semibold">Whisper Local</div>
              <div className="text-[10px] text-slate-400 mt-0.5">IA en navegador · Offline</div>
            </button>
          </div>

          {config.engine === 'web-speech' && !webSpeechAvailable && (
            <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-md px-2.5 py-1.5">
              Este navegador no expone dictado directo Web Speech. Selecciona Whisper Local para transcribir directamente en el navegador.
            </p>
          )}
        </div>

        {/* Language & Words per cue */}
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label htmlFor="sub-lang" className="block text-[11px] text-slate-400">
              Idioma hablado
            </label>
            <select
              id="sub-lang"
              value={config.language}
              onChange={(e) => onChange((prev) => ({ ...prev, language: e.target.value }))}
              className="w-full px-2 py-1.5 rounded-md bg-[#0B0D11] border border-white/[0.09] text-xs text-slate-200 cursor-pointer"
            >
              {SUBTITLE_LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Palabras / línea</span>
              <span className="font-mono tabular-nums text-slate-200">{config.maxWordsPerCue}</span>
            </div>
            <input
              type="range"
              aria-label="Palabras por subtítulo"
              min={3}
              max={14}
              step={1}
              value={config.maxWordsPerCue}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, maxWordsPerCue: Number(e.target.value) }))
              }
              className="w-full studio-slider mt-2"
            />
          </div>
        </div>

        {/* Live Dictation Test / Status */}
        {config.engine === 'web-speech' && webSpeechAvailable && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2">
              {!isRecordingOrPaused ? (
                <button
                  type="button"
                  onClick={onToggleTestDictation}
                  className={`flex-1 py-2 px-3 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    isTestingDictation
                      ? 'bg-red-600/20 border-red-500/40 text-red-200'
                      : 'bg-[#0B0D11] border-white/[0.1] text-slate-200 hover:bg-white/[0.05]'
                  }`}
                >
                  {isTestingDictation ? (
                    <>
                      <MicOff className="w-3.5 h-3.5" />
                      <span>Detener prueba de voz</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5" />
                      <span>Probar dictado en vivo</span>
                    </>
                  )}
                </button>
              ) : (
                <div className="flex-1 py-1.5 px-3 rounded-lg bg-[#0B0D11] border border-white/[0.08] flex items-center justify-between text-xs">
                  <span className="text-slate-300">
                    {isListening ? 'Escuchando dictado...' : 'Dictado en pausa'}
                  </span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {liveCueCount} líneas
                  </span>
                </div>
              )}
            </div>

            {liveInterimText && (
              <p className="text-[11px] text-slate-300 bg-[#0B0D11] border border-white/[0.06] rounded px-2.5 py-1.5 italic truncate">
                “{liveInterimText}”
              </p>
            )}
          </div>
        )}

        {/* Whisper Local Preload */}
        {config.engine === 'whisper-local' && (
          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={isPreloadingWhisper}
              onClick={handlePreloadWhisper}
              className="w-full py-2 px-3 rounded-lg bg-[#0B0D11] border border-white/[0.1] hover:bg-white/[0.05] text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isPreloadingWhisper ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Cargando modelo...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Precargar Whisper local en navegador</span>
                </>
              )}
            </button>
            {whisperStatus && (
              <p className="text-[11px] text-slate-400 leading-relaxed">{whisperStatus}</p>
            )}
          </div>
        )}
      </div>

      {/* Section 2: Quick Style Presets */}
      <div className="p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-200">Estilos rápidos</h3>
          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({ ...prev, showLivePreviewSample: !prev.showLivePreviewSample }))
            }
            className="text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            {config.showLivePreviewSample ? 'Ocultar ejemplo' : 'Mostrar ejemplo'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SUBTITLE_STYLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange((prev) => ({ ...prev, ...preset.patch }))}
              className="px-2.5 py-1.5 rounded-md bg-[#0B0D11] border border-white/[0.09] hover:bg-white/[0.07] text-[11px] font-medium text-slate-200 transition-colors cursor-pointer"
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* Section 3: Position & Layout */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-200">Posición y tamaño</h3>
          <span className="text-[11px] text-slate-500">o arrastra en pantalla</span>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {POSITION_PRESETS.map((pos) => (
            <button
              key={pos.id}
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  positionPreset: pos.id,
                  x: pos.x,
                  y: pos.y,
                  align: pos.align,
                }))
              }
              className={`py-1.5 rounded border text-[11px] transition-colors cursor-pointer ${
                config.positionPreset === pos.id
                  ? 'bg-white/[0.11] border-white/25 text-white font-medium'
                  : 'bg-[#0B0D11] border-white/[0.07] text-slate-400 hover:text-slate-200'
              }`}
            >
              {pos.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Vertical (Y)</span>
              <span className="font-mono tabular-nums text-slate-200">
                {Math.round(config.y * 100)}%
              </span>
            </div>
            <input
              type="range"
              aria-label="Posición vertical del subtítulo"
              min={0.08}
              max={0.92}
              step={0.01}
              value={config.y}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  positionPreset: 'custom',
                  y: Number(e.target.value),
                }))
              }
              className="w-full studio-slider"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Tamaño texto</span>
              <span className="font-mono tabular-nums text-slate-200">{config.fontSize} px</span>
            </div>
            <input
              type="range"
              aria-label="Tamaño del subtítulo"
              min={20}
              max={96}
              step={1}
              value={config.fontSize}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, fontSize: Number(e.target.value) }))
              }
              className="w-full studio-slider"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Ancho máximo</span>
              <span className="font-mono tabular-nums text-slate-200">
                {Math.round(config.maxWidthRatio * 100)}%
              </span>
            </div>
            <input
              type="range"
              aria-label="Ancho máximo del bloque"
              min={0.35}
              max={0.95}
              step={0.02}
              value={config.maxWidthRatio}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, maxWidthRatio: Number(e.target.value) }))
              }
              className="w-full studio-slider"
            />
          </div>

          <div className="space-y-1">
            <span className="block text-[11px] text-slate-400">Alineación</span>
            <div className="grid grid-cols-3 gap-1 p-0.5 rounded bg-[#0B0D11] border border-white/[0.08]">
              {(
                [
                  { id: 'left', label: 'Izq' },
                  { id: 'center', label: 'Centro' },
                  { id: 'right', label: 'Der' },
                ] as const
              ).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onChange((prev) => ({ ...prev, align: a.id }))}
                  className={`py-1 text-[11px] rounded cursor-pointer ${
                    config.align === a.id ? 'bg-slate-800 text-white' : 'text-slate-400'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Max visible lines (rows) */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Máximo de filas visibles</span>
            <span className="font-mono tabular-nums text-slate-200">
              {config.maxLines ?? 2} {(config.maxLines ?? 2) === 1 ? 'fila' : 'filas'}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1 p-0.5 rounded-md bg-[#0B0D11] border border-white/[0.08]">
            {[1, 2, 3, 4, 5].map((rows) => {
              const active = (config.maxLines ?? 2) === rows;
              return (
                <button
                  key={rows}
                  type="button"
                  onClick={() => onChange((prev) => ({ ...prev, maxLines: rows }))}
                  className={`py-1 text-xs font-mono tabular-nums rounded transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-800 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {rows}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Section 4: Font & Color / Gradient */}
      <div className="p-4 space-y-3">
        <h3 className="text-xs font-semibold text-slate-200">Fuente, color y degradado</h3>

        <div className="grid grid-cols-2 gap-2">
          <select
            aria-label="Fuente del subtítulo"
            value={config.fontFamily}
            onChange={(e) => onChange((prev) => ({ ...prev, fontFamily: e.target.value }))}
            className="px-2.5 py-1.5 rounded-md bg-[#0B0D11] border border-white/[0.09] text-xs text-slate-200 cursor-pointer"
          >
            {SUBTITLE_FONT_OPTIONS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Peso tipográfico"
            value={config.fontWeight}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                fontWeight: Number(e.target.value) as 400 | 600 | 700 | 800,
              }))
            }
            className="px-2.5 py-1.5 rounded-md bg-[#0B0D11] border border-white/[0.09] text-xs text-slate-200 cursor-pointer"
          >
            <option value={400}>Regular (400)</option>
            <option value={600}>SemiBold (600)</option>
            <option value={700}>Bold (700)</option>
            <option value={800}>ExtraBold (800)</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, italic: !prev.italic }))}
            className={`px-2.5 py-1 rounded border text-xs italic cursor-pointer ${
              config.italic
                ? 'bg-white/[0.12] border-white/25 text-white'
                : 'bg-[#0B0D11] border-white/[0.08] text-slate-400'
            }`}
          >
            Cursiva
          </button>
          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, uppercase: !prev.uppercase }))}
            className={`px-2.5 py-1 rounded border text-xs cursor-pointer ${
              config.uppercase
                ? 'bg-white/[0.12] border-white/25 text-white'
                : 'bg-[#0B0D11] border-white/[0.08] text-slate-400'
            }`}
          >
            Mayúsculas
          </button>

          <div className="flex-1 flex items-center gap-2 pl-1">
            <span className="text-[11px] text-slate-400 whitespace-nowrap">Espaciado</span>
            <input
              type="range"
              aria-label="Espaciado entre letras"
              min={-2}
              max={10}
              step={0.5}
              value={config.letterSpacing}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, letterSpacing: Number(e.target.value) }))
              }
              className="w-full studio-slider"
            />
          </div>
        </div>

        {/* Fill Mode: Solid vs Gradient */}
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[#0B0D11] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => onChange((prev) => ({ ...prev, fillMode: 'solid' }))}
              className={`py-1 text-xs rounded cursor-pointer ${
                config.fillMode === 'solid' ? 'bg-slate-800 text-white' : 'text-slate-400'
              }`}
            >
              Color sólido
            </button>
            <button
              type="button"
              onClick={() => onChange((prev) => ({ ...prev, fillMode: 'gradient' }))}
              className={`py-1 text-xs rounded cursor-pointer ${
                config.fillMode === 'gradient' ? 'bg-slate-800 text-white' : 'text-slate-400'
              }`}
            >
              Degradado
            </button>
          </div>

          {config.fillMode === 'solid' ? (
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Color principal</span>
              <input
                type="color"
                aria-label="Color de texto"
                value={config.textColor}
                onChange={(e) => onChange((prev) => ({ ...prev, textColor: e.target.value }))}
                className="w-8 h-7 rounded bg-transparent border border-white/15 cursor-pointer"
              />
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-400">Inicio</span>
                  <input
                    type="color"
                    aria-label="Color inicial del degradado"
                    value={config.gradientStart}
                    onChange={(e) =>
                      onChange((prev) => ({ ...prev, gradientStart: e.target.value }))
                    }
                    className="w-7 h-6 rounded bg-transparent border border-white/15 cursor-pointer"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-400">Fin</span>
                  <input
                    type="color"
                    aria-label="Color final del degradado"
                    value={config.gradientEnd}
                    onChange={(e) =>
                      onChange((prev) => ({ ...prev, gradientEnd: e.target.value }))
                    }
                    className="w-7 h-6 rounded bg-transparent border border-white/15 cursor-pointer"
                  />
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-300">
                  {config.gradientAngle}°
                </span>
              </div>
              <input
                type="range"
                aria-label="Ángulo del degradado"
                min={0}
                max={360}
                step={5}
                value={config.gradientAngle}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, gradientAngle: Number(e.target.value) }))
                }
                className="w-full studio-slider"
              />
            </div>
          )}
        </div>
      </div>

      {/* Section 5: Text Effects (Outline, Shadow/Glow, 3D, Highlight, Animation) */}
      <div className="p-4 space-y-4">
        <h3 className="text-xs font-semibold text-slate-200">Efectos y animaciones</h3>

        {/* Outline */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={config.outlineEnabled}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, outlineEnabled: e.target.checked }))
                }
                className="rounded border-white/20 bg-[#0B0D11]"
              />
              <span>Contorno (Outline)</span>
            </label>
            {config.outlineEnabled && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {config.outlineWidth}px
                </span>
                <input
                  type="color"
                  aria-label="Color del contorno"
                  value={config.outlineColor}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, outlineColor: e.target.value }))
                  }
                  className="w-6 h-6 rounded bg-transparent border border-white/15 cursor-pointer"
                />
              </div>
            )}
          </div>
          {config.outlineEnabled && (
            <input
              type="range"
              aria-label="Grosor del contorno"
              min={1}
              max={12}
              step={1}
              value={config.outlineWidth}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, outlineWidth: Number(e.target.value) }))
              }
              className="w-full studio-slider"
            />
          )}
        </div>

        {/* Shadow / Glow */}
        <div className="space-y-2 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={config.shadowEnabled}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, shadowEnabled: e.target.checked }))
                }
                className="rounded border-white/20 bg-[#0B0D11]"
              />
              <span>Sombra / Resplandor</span>
            </label>
            {config.shadowEnabled && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {config.shadowBlur}px
                </span>
                <input
                  type="color"
                  aria-label="Color de sombra"
                  value={config.shadowColor.startsWith('#') ? config.shadowColor : '#000000'}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, shadowColor: e.target.value }))
                  }
                  className="w-6 h-6 rounded bg-transparent border border-white/15 cursor-pointer"
                />
              </div>
            )}
          </div>
          {config.shadowEnabled && (
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <span className="block text-[10px] text-slate-400">Difuminado</span>
                <input
                  type="range"
                  aria-label="Difuminado de sombra"
                  min={0}
                  max={32}
                  step={1}
                  value={config.shadowBlur}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, shadowBlur: Number(e.target.value) }))
                  }
                  className="w-full studio-slider"
                />
              </div>
              <div className="space-y-1">
                <span className="block text-[10px] text-slate-400">Despl. X</span>
                <input
                  type="range"
                  aria-label="Desplazamiento horizontal de sombra"
                  min={-14}
                  max={14}
                  step={1}
                  value={config.shadowOffsetX}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, shadowOffsetX: Number(e.target.value) }))
                  }
                  className="w-full studio-slider"
                />
              </div>
              <div className="space-y-1">
                <span className="block text-[10px] text-slate-400">Despl. Y</span>
                <input
                  type="range"
                  aria-label="Desplazamiento vertical de sombra"
                  min={-14}
                  max={14}
                  step={1}
                  value={config.shadowOffsetY}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, shadowOffsetY: Number(e.target.value) }))
                  }
                  className="w-full studio-slider"
                />
              </div>
            </div>
          )}
        </div>

        {/* 3D Extrusion */}
        <div className="space-y-2 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={config.effect3dEnabled}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, effect3dEnabled: e.target.checked }))
                }
                className="rounded border-white/20 bg-[#0B0D11]"
              />
              <span>Efecto 3D (Extrusión)</span>
            </label>
            {config.effect3dEnabled && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {config.effect3dDepth}px
                </span>
                <input
                  type="color"
                  aria-label="Color 3D"
                  value={config.effect3dColor}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, effect3dColor: e.target.value }))
                  }
                  className="w-6 h-6 rounded bg-transparent border border-white/15 cursor-pointer"
                />
              </div>
            )}
          </div>
          {config.effect3dEnabled && (
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <span className="block text-[10px] text-slate-400">Profundidad</span>
                <input
                  type="range"
                  aria-label="Profundidad 3D"
                  min={1}
                  max={12}
                  step={1}
                  value={config.effect3dDepth}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, effect3dDepth: Number(e.target.value) }))
                  }
                  className="w-full studio-slider"
                />
              </div>
              <div className="space-y-1">
                <span className="block text-[10px] text-slate-400">Ángulo 3D</span>
                <input
                  type="range"
                  aria-label="Ángulo de extrusión 3D"
                  min={0}
                  max={360}
                  step={15}
                  value={config.effect3dAngle}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, effect3dAngle: Number(e.target.value) }))
                  }
                  className="w-full studio-slider"
                />
              </div>
            </div>
          )}
        </div>

        {/* Block Background (Transparent by default) */}
        <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-300">Fondo del subtítulo</span>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                {Math.round((config.bgOpacity ?? 0) * 100) === 0
                  ? 'Sin fondo (0%)'
                  : `${Math.round((config.bgOpacity ?? 0) * 100)}%`}
              </span>
              {(config.bgOpacity ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => onChange((prev) => ({ ...prev, bgOpacity: 0 }))}
                  className="text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
                >
                  Quitar
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <input
              type="range"
              aria-label="Opacidad del fondo del subtítulo"
              min={0}
              max={1}
              step={0.05}
              value={config.bgOpacity ?? 0}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, bgOpacity: Number(e.target.value) }))
              }
              className="flex-1 studio-slider"
            />
            {(config.bgOpacity ?? 0) > 0 && (
              <input
                type="color"
                aria-label="Color de fondo del subtítulo"
                value={config.bgColor || '#090D16'}
                onChange={(e) => onChange((prev) => ({ ...prev, bgColor: e.target.value }))}
                className="w-6 h-6 rounded bg-transparent border border-white/15 cursor-pointer shrink-0"
              />
            )}
          </div>

          {(config.bgOpacity ?? 0) > 0 && (
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] text-slate-400 whitespace-nowrap">Redondez</span>
              <input
                type="range"
                aria-label="Redondez del fondo del subtítulo"
                min={0}
                max={24}
                step={1}
                value={config.bgRadius ?? 10}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, bgRadius: Number(e.target.value) }))
                }
                className="flex-1 studio-slider"
              />
              <span className="text-[11px] font-mono tabular-nums text-slate-400 w-9 text-right">
                {config.bgRadius ?? 10}px
              </span>
            </div>
          )}
        </div>

        {/* Active Word Highlight Mode */}
        <div className="space-y-2 pt-2 border-t border-white/[0.06]">
          <span className="block text-xs text-slate-300">Resaltado de palabra</span>
          <div className="grid grid-cols-3 gap-1.5">
            {HIGHLIGHT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, highlightMode: opt.id }))}
                className={`py-1.5 px-2 rounded border text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                  config.highlightMode === opt.id
                    ? 'bg-white/[0.11] border-white/25 text-white font-medium'
                    : 'bg-[#0B0D11] border-white/[0.07] text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {(config.highlightMode !== 'none' || config.animation === 'karaoke') && (
            <div className="flex items-center justify-between gap-2 pt-1">
              {config.highlightMode === 'word-pill' && (
                <>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">Píldora</span>
                    <input
                      type="color"
                      aria-label="Color de píldora"
                      value={config.highlightColor}
                      onChange={(e) =>
                        onChange((prev) => ({ ...prev, highlightColor: e.target.value }))
                      }
                      className="w-6 h-6 rounded bg-transparent border border-white/15 cursor-pointer"
                    />
                  </div>
                  <div className="flex-1 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">Opac.</span>
                    <input
                      type="range"
                      aria-label="Opacidad de píldora"
                      min={0.15}
                      max={1}
                      step={0.05}
                      value={config.highlightOpacity}
                      onChange={(e) =>
                        onChange((prev) => ({ ...prev, highlightOpacity: Number(e.target.value) }))
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                </>
              )}

              {(config.highlightMode === 'word-color' ||
                config.highlightMode === 'word-pill' ||
                config.animation === 'karaoke') && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Palabra</span>
                  <input
                    type="color"
                    aria-label="Color de palabra activa"
                    value={config.activeWordColor}
                    onChange={(e) =>
                      onChange((prev) => ({ ...prev, activeWordColor: e.target.value }))
                    }
                    className="w-6 h-6 rounded bg-transparent border border-white/15 cursor-pointer"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Animations */}
        <div className="space-y-2 pt-2 border-t border-white/[0.06]">
          <span className="block text-xs text-slate-300">Animación de entrada / palabras</span>
          <div className="flex flex-wrap gap-1.5">
            {ANIMATION_OPTIONS.map((anim) => (
              <button
                key={anim.id}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, animation: anim.id }))}
                className={`px-2.5 py-1 rounded border text-[11px] transition-colors cursor-pointer ${
                  config.animation === anim.id
                    ? 'bg-white/[0.11] border-white/25 text-white font-medium'
                    : 'bg-[#0B0D11] border-white/[0.07] text-slate-400 hover:text-slate-200'
                }`}
              >
                {anim.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
