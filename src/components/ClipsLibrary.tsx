import { useState } from 'react';
import { Captions, Download, Film, Play, Trash2 } from 'lucide-react';
import type { RecordingClip } from '../types/studio';
import { formatBytes, formatDurationMs } from '../utils/formatters';

interface ClipsLibraryProps {
  clips: RecordingClip[];
  onExportClip: (clipId: string) => void;
  onEditSubtitles: (clipId: string) => void;
  onDeleteClip: (clipId: string) => void;
  onBackToStudio: () => void;
}

export function ClipsLibrary({
  clips,
  onExportClip,
  onEditSubtitles,
  onDeleteClip,
  onBackToStudio,
}: ClipsLibraryProps) {
  const [previewClip, setPreviewClip] = useState<RecordingClip | null>(null);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#0B0D11] p-6 lg:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div>
            <h1 className="text-xl font-semibold text-slate-100">Grabaciones de esta sesión</h1>
            <p className="text-sm text-slate-400 mt-1">
              Previsualiza tus capturas o expórtalas directamente en MP4, WebM, MOV, MKV o GIF.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToStudio}
            className="px-4 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-slate-100 whitespace-nowrap cursor-pointer"
          >
            Volver al estudio
          </button>
        </div>

        {clips.length === 0 ? (
          <div className="border border-white/[0.08] bg-[#12151C] rounded-lg p-12 text-center">
            <Film className="w-10 h-10 text-slate-600 mx-auto mb-3" />
            <h2 className="text-base font-semibold text-slate-200">Aún no hay grabaciones</h2>
            <p className="text-sm text-slate-400 max-w-md mx-auto mt-1 mb-5">
              Cuando detengas una grabación en el estudio, aparecerá aquí lista para reproducirse y exportarse en múltiples formatos.
            </p>
            <button
              type="button"
              onClick={onBackToStudio}
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white cursor-pointer"
            >
              Ir a grabar
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {clips.map((clip) => (
              <div
                key={clip.id}
                className="border border-white/[0.08] bg-[#12151C] rounded-lg overflow-hidden flex flex-col"
              >
                <div className="relative aspect-video bg-black group">
                  {clip.thumbnailUrl ? (
                    <img
                      src={clip.thumbnailUrl}
                      alt={clip.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <video
                      src={clip.url}
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewClip(clip)}
                    aria-label={`Reproducir ${clip.name}`}
                    className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-white text-slate-950 flex items-center justify-center shadow-lg">
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </span>
                  </button>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100 truncate">{clip.name}</h3>
                    <div className="flex items-center gap-2 text-xs text-slate-400 mt-1 font-mono tabular-nums flex-wrap">
                      <span>{formatDurationMs(clip.durationMs)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {clip.width}×{clip.height}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(clip.blob.size)}</span>
                      {clip.subtitles.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-sans text-slate-300">
                            {clip.subtitles.length} subtítulos
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => onEditSubtitles(clip.id)}
                      title="Editar o generar subtítulos"
                      className="py-2 px-2.5 rounded-md border border-white/[0.08] hover:bg-white/[0.06] text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Captions className="w-3.5 h-3.5" />
                      <span>Subtítulos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onExportClip(clip.id)}
                      className="flex-1 py-2 px-3 rounded-md bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Exportar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteClip(clip.id)}
                      title="Eliminar clip"
                      className="p-2 rounded-md border border-white/[0.08] text-slate-400 hover:text-red-400 hover:border-red-500/30 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Inline Video Player Modal */}
      {previewClip && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6"
          onClick={() => setPreviewClip(null)}
        >
          <div
            className="w-full max-w-4xl bg-[#12151C] border border-white/[0.1] rounded-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-100 truncate">
                {previewClip.name}
              </span>
              <button
                type="button"
                onClick={() => setPreviewClip(null)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cerrar
              </button>
            </div>
            <video
              src={previewClip.url}
              controls
              autoPlay
              playsInline
              className="w-full max-h-[70vh] bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}
