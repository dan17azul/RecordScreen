import { useEffect, useRef, useState } from 'react';
import { Captions, Download, Film, Loader2, Pencil } from 'lucide-react';
import type { ExportFormat, ExportQuality, RecordingClip } from '../types/studio';
import { transcodeInBrowser } from '../utils/clientTranscode';
import { formatBytes, formatDurationMs } from '../utils/formatters';
import { burnSubtitlesIntoVideo } from '../utils/subtitleBurner';
import { exportCuesToSrt } from '../utils/subtitleHelpers';
import { findActiveCue, renderSubtitlesOnCanvas } from '../utils/subtitleRenderer';

interface ExportPanelProps {
  clip: RecordingClip | null;
  onGoToStudio: () => void;
  onOpenSubtitleEditor: () => void;
}

const FORMAT_OPTIONS: Array<{
  id: ExportFormat;
  title: string;
  desc: string;
}> = [
  { id: 'mp4', title: 'MP4 (H.264 + AAC)', desc: 'Compatibilidad universal en web, móvil y editores' },
  { id: 'webm', title: 'WebM (VP9 + Opus)', desc: 'Formato web ligero de alta eficiencia' },
  { id: 'mov', title: 'MOV (QuickTime)', desc: 'Ideal para Final Cut, Premiere y macOS' },
  { id: 'mkv', title: 'MKV (Matroska)', desc: 'Contenedor flexible de alta fidelidad' },
  { id: 'gif', title: 'GIF animado', desc: 'Para documentación, guías y mensajería' },
];

export function ExportPanel({ clip, onGoToStudio, onOpenSubtitleEditor }: ExportPanelProps) {
  const [format, setFormat] = useState<ExportFormat>('mp4');
  const [quality, setQuality] = useState<ExportQuality>('balanced');
  const [filename, setFilename] = useState('grabacion-cromastudio');
  const [burnSubtitles, setBurnSubtitles] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewOverlayRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (clip) {
      setFilename(clip.name);
      setBurnSubtitles(clip.subtitles.length > 0);
      setErrorMsg(null);
      setStatusMsg(null);
    }
  }, [clip]);

  // Synchronized live subtitle preview over the Export video player
  useEffect(() => {
    if (!clip) return;
    let rafId = 0;

    const renderLoop = () => {
      const video = previewVideoRef.current;
      const canvas = previewOverlayRef.current;
      if (video && canvas) {
        const w = video.videoWidth || clip.width || 1280;
        const h = video.videoHeight || clip.height || 720;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          if (burnSubtitles && clip.subtitles.length > 0) {
            const ms = video.currentTime * 1000;
            const activeCue = findActiveCue(clip.subtitles, ms);
            renderSubtitlesOnCanvas(
              ctx,
              canvas.width,
              canvas.height,
              { ...clip.subtitleStyle, enabled: true },
              activeCue,
              ms
            );
          }
        }
      }
      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [clip, burnSubtitles]);

  if (!clip) {
    return (
      <div className="p-6 flex flex-col items-center justify-center text-center h-full">
        <Film className="w-8 h-8 text-slate-600 mb-3" />
        <h3 className="text-sm font-semibold text-slate-200 mb-1">Sin grabación seleccionada</h3>
        <p className="text-xs text-slate-400 leading-relaxed mb-4">
          Graba un clip en el estudio o elige uno de tu biblioteca para previsualizarlo y exportarlo al formato que prefieras.
        </p>
        <button
          type="button"
          onClick={onGoToStudio}
          className="px-4 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-slate-100 cursor-pointer"
        >
          Volver al estudio
        </button>
      </div>
    );
  }

  const triggerDownload = (blob: Blob, ext: string) => {
    const cleanBase = filename.trim().replace(/[^a-zA-Z0-9_\-\s.]/g, '') || 'grabacion-cromastudio';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cleanBase}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleDownloadSrt = () => {
    const srt = exportCuesToSrt(clip.subtitles);
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    triggerDownload(blob, 'srt');
  };

  const handleExport = async () => {
    setErrorMsg(null);
    setStatusMsg(null);

    const shouldBurn = burnSubtitles && clip.subtitles.length > 0;

    // Direct instant download when no subtitles need burning and container matches
    if (!shouldBurn && format === clip.sourceExt && quality === 'balanced') {
      triggerDownload(clip.blob, format);
      setStatusMsg(`Descargado directamente como .${format.toUpperCase()}`);
      return;
    }

    setIsExporting(true);
    setStatusMsg(
      shouldBurn
        ? 'Preparando video para incrustar subtítulos...'
        : `Preparando conversión a ${format.toUpperCase()}...`
    );

    try {
      let sourceBlob = clip.blob;
      let sourceExt = clip.sourceExt;

      if (shouldBurn) {
        const burned = await burnSubtitlesIntoVideo(
          clip,
          { ...clip.subtitleStyle, enabled: true },
          (pct) => setStatusMsg(`Incrustando subtítulos en el video (${pct}%)...`),
          format === 'mp4' ? 'mp4' : 'webm'
        );
        sourceBlob = burned.blob;
        sourceExt = burned.ext;

        if (format === sourceExt && quality === 'balanced') {
          triggerDownload(sourceBlob, format);
          setStatusMsg(
            `Exportado con subtítulos en .${format.toUpperCase()} (${formatBytes(sourceBlob.size)})`
          );
          return;
        }
      }

      let useServerTranscode = false;
      try {
        const capRes = await fetch('./api/capabilities');
        if (capRes.ok) {
          const cap = (await capRes.json()) as { transcoderAvailable?: boolean };
          useServerTranscode = Boolean(cap.transcoderAvailable);
        }
      } catch {
        useServerTranscode = false;
      }

      let convertedBlob: Blob;

      if (useServerTranscode) {
        setStatusMsg(`Convirtiendo a ${format.toUpperCase()} en el servidor...`);
        const params = new URLSearchParams({
          format,
          quality,
          sourceExt,
          filename: filename.trim() || clip.name,
        });

        const response = await fetch(`./api/transcode?${params.toString()}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
          },
          body: sourceBlob,
        });

        if (!response.ok) {
          let serverError = 'No se pudo convertir el video.';
          try {
            const data = (await response.json()) as { error?: string };
            if (data.error) serverError = data.error;
          } catch {
            // ignore parse error
          }
          throw new Error(serverError);
        }

        convertedBlob = await response.blob();
      } else {
        setStatusMsg(`Cargando motor de video en el navegador...`);
        convertedBlob = await transcodeInBrowser(
          sourceBlob,
          sourceExt,
          format,
          quality,
          (pct) => setStatusMsg(`Convirtiendo a ${format.toUpperCase()} (${pct}%)...`)
        );
      }

      triggerDownload(convertedBlob, format);
      setStatusMsg(
        `Exportado${shouldBurn ? ' con subtítulos' : ''} como .${format.toUpperCase()} (${formatBytes(convertedBlob.size)})`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error inesperado al exportar.');
      setStatusMsg(null);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="divide-y divide-white/[0.07]">
      {/* Video Preview with Synchronized Subtitle Overlay */}
      <div className="p-4 space-y-2.5">
        <div className="relative rounded-lg overflow-hidden bg-black border border-white/[0.08] aspect-video">
          <video
            ref={previewVideoRef}
            key={clip.url}
            src={clip.url}
            controls
            playsInline
            className="w-full h-full object-contain block"
          />
          <canvas
            ref={previewOverlayRef}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="font-mono tabular-nums">{formatDurationMs(clip.durationMs)}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {clip.width} × {clip.height}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{formatBytes(clip.blob.size)}</span>
        </div>
      </div>

      {/* Subtitles Post-Recording Controls */}
      <div className="p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Captions className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-semibold text-slate-200">
              Subtítulos ({clip.subtitles.length} líneas)
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenSubtitleEditor}
            className="px-2.5 py-1 rounded-md bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            <span>Editar / transcribir</span>
          </button>
        </div>

        {clip.subtitles.length > 0 ? (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={burnSubtitles}
                  onChange={(e) => setBurnSubtitles(e.target.checked)}
                  className="rounded border-white/20 bg-[#0B0D11]"
                />
                <span>Incrustar en el video al exportar</span>
              </label>

              <button
                type="button"
                onClick={handleDownloadSrt}
                className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                Descargar .SRT
              </button>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {burnSubtitles
                ? 'Incrustar subtítulos animados en el video tarda aproximadamente la duración real del clip. Si buscas descarga inmediata, desmarca esta casilla y descarga el archivo .SRT.'
                : `Sin incrustación: exporta como .${clip.sourceExt.toUpperCase()} (Nativo) al instante y adjunta el .SRT aparte.`}
            </p>
          </div>
        ) : (
          <p className="text-[11px] text-slate-400 leading-relaxed">
            No se capturaron subtítulos durante la grabación. Puedes generarlos con Whisper local o añadir líneas manualmente en «Editar / transcribir».
          </p>
        )}
      </div>

      {/* Format & Quality */}
      <div className="p-4 space-y-3">
        <div className="space-y-1.5">
          <label htmlFor="export-filename" className="block text-xs font-medium text-slate-300">
            Nombre del archivo
          </label>
          <input
            id="export-filename"
            type="text"
            value={filename}
            onChange={(e) => setFilename(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/[0.09] text-xs text-slate-100 focus-visible:outline-2 focus-visible:outline-red-500"
          />
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-300">Formato de exportación</span>
          <div className="space-y-1.5">
            {FORMAT_OPTIONS.map((opt) => {
              const active = format === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormat(opt.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-white/[0.09] border-white/25 text-white'
                      : 'bg-[#0B0D11] border-white/[0.07] text-slate-300 hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">{opt.title}</span>
                    {opt.id === clip.sourceExt && !(burnSubtitles && clip.subtitles.length > 0) && (
                      <span className="text-[11px] text-emerald-400">Nativo · Instantáneo</span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-300">Calidad</span>
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#0B0D11] border border-white/[0.08]">
            {[
              { id: 'high' as const, label: 'Alta' },
              { id: 'balanced' as const, label: 'Equilibrada' },
              { id: 'compact' as const, label: 'Ligera' },
            ].map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setQuality(q.id)}
                className={`py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  quality === q.id
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>

        {errorMsg && (
          <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
            {errorMsg}
          </p>
        )}

        {statusMsg && !errorMsg && (
          <p className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">
            {statusMsg}
          </p>
        )}

        <button
          type="button"
          disabled={isExporting}
          onClick={handleExport}
          className="w-full py-2.5 px-4 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {isExporting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Exportando {format.toUpperCase()}...</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              <span>
                {burnSubtitles && clip.subtitles.length > 0
                  ? `Exportar .${format.toUpperCase()} con subtítulos`
                  : `Exportar .${format.toUpperCase()}`}
              </span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
