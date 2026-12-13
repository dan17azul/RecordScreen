import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Loader2,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { RecordingClip, SubtitleCue, SubtitleStyleConfig } from '../types/studio';
import { transcribeBlobWithLocalWhisper } from '../utils/localWhisperTranscriber';
import {
  buildDistributedWords,
  exportCuesToSrt,
  formatCueTimestamp,
} from '../utils/subtitleHelpers';
import { findActiveCue, renderSubtitlesOnCanvas } from '../utils/subtitleRenderer';
import { SubtitlesPanel } from './SubtitlesPanel';

interface SubtitleEditorModalProps {
  clip: RecordingClip;
  onSave: (clipId: string, subtitles: SubtitleCue[], subtitleStyle: SubtitleStyleConfig) => void;
  onClose: () => void;
}

export function SubtitleEditorModal({ clip, onSave, onClose }: SubtitleEditorModalProps) {
  const [cues, setCues] = useState<SubtitleCue[]>(() =>
    clip.subtitles.map((c) => ({ ...c, words: c.words ? [...c.words] : undefined }))
  );
  const [style, setStyle] = useState<SubtitleStyleConfig>(() => ({
    ...clip.subtitleStyle,
    enabled: true,
  }));
  const [editorTab, setEditorTab] = useState<'cues' | 'style'>('cues');
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [whisperBusy, setWhisperBusy] = useState(false);
  const [whisperProgress, setWhisperProgress] = useState<string | null>(null);
  const [whisperError, setWhisperError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const drawOverlay = useCallback(() => {
    const video = videoRef.current;
    const canvas = overlayCanvasRef.current;
    if (!video || !canvas) return;

    const targetW = video.videoWidth || clip.width || 1280;
    const targetH = video.videoHeight || clip.height || 720;
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const ms = video.currentTime * 1000;
    setCurrentTimeMs(ms);
    const active = findActiveCue(cues, ms);
    renderSubtitlesOnCanvas(ctx, canvas.width, canvas.height, style, active, ms);
  }, [clip.height, clip.width, cues, style]);

  useEffect(() => {
    let rafId = 0;
    const loop = () => {
      drawOverlay();
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [drawOverlay]);

  const handleSeek = (ms: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, ms / 1000);
    setCurrentTimeMs(ms);
  };

  const handleUpdateCueText = (id: string, nextText: string) => {
    setCues((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              text: nextText,
              words: buildDistributedWords(nextText, c.startMs, c.endMs),
            }
          : c
      )
    );
  };

  const handleUpdateCueTiming = (id: string, field: 'startMs' | 'endMs', rawSec: number) => {
    if (!Number.isFinite(rawSec)) return;
    const nextMs = Math.max(0, Math.round(rawSec * 1000));
    setCues((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const startMs = field === 'startMs' ? Math.min(nextMs, c.endMs - 200) : c.startMs;
        const endMs = field === 'endMs' ? Math.max(nextMs, c.startMs + 200) : c.endMs;
        return {
          ...c,
          startMs,
          endMs,
          words: buildDistributedWords(c.text, startMs, endMs),
        };
      })
    );
  };

  const handleSplitCue = (id: string) => {
    setCues((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx === -1) return prev;
      const target = prev[idx];
      const words = target.text.trim().split(/\s+/).filter(Boolean);
      if (words.length < 2) return prev;

      const midWordIdx = Math.ceil(words.length / 2);
      const firstText = words.slice(0, midWordIdx).join(' ');
      const secondText = words.slice(midWordIdx).join(' ');
      const midMs = Math.round((target.startMs + target.endMs) / 2);

      const firstCue: SubtitleCue = {
        id: target.id,
        startMs: target.startMs,
        endMs: midMs,
        text: firstText,
        words: buildDistributedWords(firstText, target.startMs, midMs),
      };
      const secondCue: SubtitleCue = {
        id: crypto.randomUUID(),
        startMs: midMs,
        endMs: Math.max(midMs + 300, target.endMs),
        text: secondText,
        words: buildDistributedWords(secondText, midMs, Math.max(midMs + 300, target.endMs)),
      };

      const next = [...prev];
      next.splice(idx, 1, firstCue, secondCue);
      return next;
    });
  };

  const handleAddCue = () => {
    const startMs = Math.round(currentTimeMs);
    const endMs = Math.min(Math.max(startMs + 2200, 2200), Math.max(startMs + 2200, clip.durationMs));
    const text = 'Nuevo subtítulo';
    const newCue: SubtitleCue = {
      id: crypto.randomUUID(),
      startMs,
      endMs,
      text,
      words: buildDistributedWords(text, startMs, endMs),
    };
    setCues((prev) => [...prev, newCue].sort((a, b) => a.startMs - b.startMs));
  };

  const handleDeleteCue = (id: string) => {
    setCues((prev) => prev.filter((c) => c.id !== id));
  };

  const handleTranscribeWhisper = async () => {
    setWhisperBusy(true);
    setWhisperError(null);
    setWhisperProgress('Preparando Whisper local en el navegador...');
    try {
      const generated = await transcribeBlobWithLocalWhisper(
        clip.blob,
        style.language,
        style.maxWordsPerCue,
        clip.durationMs,
        (msg) => setWhisperProgress(msg)
      );
      if (generated.length === 0) {
        setWhisperError('No se detectó voz audible en el audio de este clip.');
      } else {
        setCues(generated);
        setWhisperProgress(`Listo: se generaron ${generated.length} líneas.`);
      }
    } catch (err) {
      setWhisperError(
        err instanceof Error ? err.message : 'Error al transcribir con Whisper local.'
      );
    } finally {
      setWhisperBusy(false);
    }
  };

  const handleDownloadSrt = () => {
    const srt = exportCuesToSrt(cues);
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${clip.name}.srt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleSaveAndClose = () => {
    const cleaned = cues
      .filter((c) => c.text.trim().length > 0)
      .sort((a, b) => a.startMs - b.startMs);
    onSave(clip.id, cleaned, style);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 lg:p-6">
      <div className="w-full max-w-6xl h-[88vh] bg-[#12151C] border border-white/[0.1] rounded-xl overflow-hidden flex flex-col shadow-2xl">
        {/* Header */}
        <div className="h-14 shrink-0 px-5 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-100 truncate">
              Editor de subtítulos · {clip.name}
            </h2>
            <p className="text-[11px] text-slate-400">
              Edita el texto, ajusta tiempos o efectos y aplica para incrustarlos solo al exportar.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={cues.length === 0}
              onClick={handleDownloadSrt}
              className="px-3 py-1.5 rounded-lg border border-white/[0.1] text-xs text-slate-300 hover:bg-white/[0.06] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>.SRT</span>
            </button>

            <button
              type="button"
              onClick={handleSaveAndClose}
              className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Guardar cambios</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar editor"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Split Body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          {/* Left: Synchronized Video + Live Styled Subtitle Canvas */}
          <div className="lg:w-[55%] bg-[#07080B] p-4 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-white/[0.08]">
            <div className="flex-1 min-h-0 flex items-center justify-center">
              <div className="relative max-w-full max-h-full aspect-video bg-black rounded-lg overflow-hidden border border-white/[0.08]">
                <video
                  ref={videoRef}
                  src={clip.url}
                  controls
                  playsInline
                  className="w-full h-full object-contain block"
                />
                <canvas
                  ref={overlayCanvasRef}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                />
              </div>
            </div>

            <div className="pt-3 flex items-center justify-between gap-3 flex-wrap">
              <div className="text-xs font-mono tabular-nums text-slate-400">
                Tiempo actual: <span className="text-slate-200">{formatCueTimestamp(currentTimeMs)}</span>
                <span className="mx-2 text-slate-600">·</span>
                <span>{cues.length} líneas</span>
              </div>

              <button
                type="button"
                disabled={whisperBusy}
                onClick={handleTranscribeWhisper}
                className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-slate-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {whisperBusy ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Transcribiendo...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Transcribir con Whisper local</span>
                  </>
                )}
              </button>
            </div>

            {whisperProgress && (
              <p className="mt-2 text-xs text-slate-300 bg-[#12151C] border border-white/[0.08] rounded px-3 py-1.5">
                {whisperProgress}
              </p>
            )}
            {whisperError && (
              <p className="mt-2 text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded px-3 py-1.5">
                {whisperError}
              </p>
            )}
          </div>

          {/* Right: Cues Editor OR Style Tweaker */}
          <div className="lg:w-[45%] flex flex-col min-h-0 bg-[#12151C]">
            <div className="shrink-0 p-2 border-b border-white/[0.08] flex items-center justify-between gap-2">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0B0D11] flex-1">
                <button
                  type="button"
                  onClick={() => setEditorTab('cues')}
                  className={`py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                    editorTab === 'cues' ? 'bg-slate-800 text-white' : 'text-slate-400'
                  }`}
                >
                  Líneas ({cues.length})
                </button>
                <button
                  type="button"
                  onClick={() => setEditorTab('style')}
                  className={`py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                    editorTab === 'style' ? 'bg-slate-800 text-white' : 'text-slate-400'
                  }`}
                >
                  Estilo y efectos
                </button>
              </div>

              {editorTab === 'cues' && (
                <button
                  type="button"
                  onClick={handleAddCue}
                  className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-slate-100 inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Añadir</span>
                </button>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              {editorTab === 'cues' ? (
                cues.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm font-medium text-slate-200">
                      No hay subtítulos en esta grabación
                    </p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Puedes generarlos automáticamente con Whisper local en tu navegador o añadir líneas manualmente.
                    </p>
                    <div className="flex items-center justify-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleAddCue}
                        className="px-3 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-slate-100 cursor-pointer"
                      >
                        Añadir línea manual
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.07]">
                    {cues.map((cue, idx) => {
                      const isActive =
                        currentTimeMs >= cue.startMs && currentTimeMs <= cue.endMs;
                      return (
                        <div
                          key={cue.id}
                          onClick={() => handleSeek(cue.startMs)}
                          className={`p-3.5 space-y-2 transition-colors cursor-pointer ${
                            isActive ? 'bg-white/[0.05]' : 'hover:bg-white/[0.02]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                                #{idx + 1}
                              </span>
                              <div
                                className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <input
                                  type="number"
                                  aria-label="Tiempo inicio en segundos"
                                  step="0.1"
                                  min="0"
                                  value={(cue.startMs / 1000).toFixed(1)}
                                  onChange={(e) =>
                                    handleUpdateCueTiming(
                                      cue.id,
                                      'startMs',
                                      parseFloat(e.target.value)
                                    )
                                  }
                                  className="w-16 px-1.5 py-0.5 rounded bg-[#0B0D11] border border-white/[0.1] text-slate-200 text-right"
                                />
                                <span className="text-slate-500">→</span>
                                <input
                                  type="number"
                                  aria-label="Tiempo fin en segundos"
                                  step="0.1"
                                  min="0.2"
                                  value={(cue.endMs / 1000).toFixed(1)}
                                  onChange={(e) =>
                                    handleUpdateCueTiming(
                                      cue.id,
                                      'endMs',
                                      parseFloat(e.target.value)
                                    )
                                  }
                                  className="w-16 px-1.5 py-0.5 rounded bg-[#0B0D11] border border-white/[0.1] text-slate-200 text-right"
                                />
                                <span className="text-slate-500">s</span>
                              </div>
                            </div>

                            <div
                              className="flex items-center gap-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                title="Dividir en dos subtítulos"
                                onClick={() => handleSplitCue(cue.id)}
                                className="p-1.5 rounded text-slate-400 hover:text-slate-200 hover:bg-white/[0.06] cursor-pointer"
                              >
                                <Scissors className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Eliminar subtítulo"
                                onClick={() => handleDeleteCue(cue.id)}
                                className="p-1.5 rounded text-slate-400 hover:text-red-400 hover:bg-white/[0.06] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            value={cue.text}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => handleUpdateCueText(cue.id, e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-md bg-[#0B0D11] border border-white/[0.09] text-xs text-slate-100 resize-none focus-visible:outline-2 focus-visible:outline-red-500"
                          />
                        </div>
                      );
                    })}
                  </div>
                )
              ) : (
                <SubtitlesPanel
                  config={style}
                  onChange={setStyle}
                  isListening={false}
                  isTestingDictation={false}
                  onToggleTestDictation={() => {}}
                  isRecordingOrPaused={true}
                  liveCueCount={cues.length}
                  liveInterimText=""
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
