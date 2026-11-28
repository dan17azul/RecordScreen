import { Circle, Square } from 'lucide-react';
import type { RecordingStatus, WorkspaceView } from '../types/studio';

interface TopBarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  clipCount: number;
  recordingStatus: RecordingStatus;
  hasAnyVideoSource: boolean;
  onPrimaryAction: () => void;
}

export function TopBar({
  activeView,
  onSelectView,
  clipCount,
  recordingStatus,
  hasAnyVideoSource,
  onPrimaryAction,
}: TopBarProps) {
  const isRecordingOrPaused = recordingStatus === 'recording' || recordingStatus === 'paused';

  const primaryLabel = isRecordingOrPaused
    ? 'Detener grabación'
    : hasAnyVideoSource
      ? 'Iniciar grabación'
      : 'Elegir pantalla';

  return (
    <header className="h-14 shrink-0 border-b border-white/[0.08] bg-[#0B0D11] px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Single text wordmark */}
      <button
        type="button"
        onClick={() => onSelectView('studio')}
        className="text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-500 cursor-pointer"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        CromaStudio
      </button>

      {/* Zone 2: Clean single-line navigation links */}
      <nav className="flex items-center gap-6 text-sm font-medium">
        <button
          type="button"
          onClick={() => onSelectView('studio')}
          className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
            activeView === 'studio'
              ? 'text-slate-50 border-red-500'
              : 'text-slate-400 border-transparent hover:text-slate-200'
          }`}
        >
          Estudio
        </button>
        <button
          type="button"
          onClick={() => onSelectView('clips')}
          className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
            activeView === 'clips'
              ? 'text-slate-50 border-red-500'
              : 'text-slate-400 border-transparent hover:text-slate-200'
          }`}
        >
          {clipCount > 0 ? `Grabaciones (${clipCount})` : 'Grabaciones'}
        </button>
        <button
          type="button"
          onClick={() => onSelectView('guide')}
          className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
            activeView === 'guide'
              ? 'text-slate-50 border-red-500'
              : 'text-slate-400 border-transparent hover:text-slate-200'
          }`}
        >
          Atajos y guía
        </button>
      </nav>

      {/* Zone 3: Single primary action */}
      <div className="shrink-0">
        <button
          type="button"
          onClick={onPrimaryAction}
          disabled={recordingStatus === 'countdown'}
          className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 disabled:opacity-50 ${
            isRecordingOrPaused
              ? 'bg-slate-100 text-slate-950 hover:bg-white'
              : 'bg-red-600 text-white hover:bg-red-500'
          }`}
        >
          {isRecordingOrPaused ? (
            <Square className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Circle className="w-3.5 h-3.5 fill-current" />
          )}
          <span>{primaryLabel}</span>
        </button>
      </div>
    </header>
  );
}
