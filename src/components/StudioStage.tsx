import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Circle,
  Crop,
  Maximize2,
  Monitor,
  Pause,
  Play,
  Square,
  Timer,
  AppWindow,
} from 'lucide-react';
import type {
  CameraOverlayConfig,
  CaptureMode,
  CropRegion,
  FrameRateOption,
  RecordingStatus,
  ResolutionPreset,
  SubtitleCue,
  SubtitleStyleConfig,
} from '../types/studio';
import { formatDurationMs } from '../utils/formatters';
import { getAspectMultiplier } from '../utils/maskGeometry';
import { buildDistributedWords } from '../utils/subtitleHelpers';
import { renderSubtitlesOnCanvas } from '../utils/subtitleRenderer';

interface StudioStageProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  canvasSize: { width: number; height: number };
  screenSize: { width: number; height: number };
  hasScreenStream: boolean;
  hasCameraStream: boolean;
  captureMode: CaptureMode;
  isEditingCrop: boolean;
  setIsEditingCrop: (editing: boolean) => void;
  cropRegion: CropRegion;
  onChangeCropRegion: (next: CropRegion) => void;
  cameraConfig: CameraOverlayConfig;
  onChangeCameraConfig: (updater: (prev: CameraOverlayConfig) => CameraOverlayConfig) => void;
  recordingStatus: RecordingStatus;
  elapsedMs: number;
  countdownValue: number;
  countdownEnabled: boolean;
  onToggleCountdown: () => void;
  fps: FrameRateOption;
  onChangeFps: (fps: FrameRateOption) => void;
  resolution: ResolutionPreset;
  onChangeResolution: (res: ResolutionPreset) => void;
  onSelectCaptureMode: (mode: CaptureMode, forceRepick?: boolean) => void;
  onStartRecording: () => void;
  onPauseResume: () => void;
  onStopRecording: () => void;
  subtitleStyle: SubtitleStyleConfig;
  onChangeSubtitleStyle: (updater: (prev: SubtitleStyleConfig) => SubtitleStyleConfig) => void;
  liveSubtitleCue: SubtitleCue | null;
}

type DragMode =
  | { kind: 'cam-move'; startX: number; startY: number; origX: number; origY: number }
  | { kind: 'cam-resize'; corner: 'nw' | 'ne' | 'sw' | 'se'; startX: number; startY: number; origWidthRatio: number }
  | { kind: 'sub-move'; startX: number; startY: number; origX: number; origY: number }
  | { kind: 'crop-move'; startX: number; startY: number; origCrop: CropRegion }
  | { kind: 'crop-resize'; handle: string; startX: number; startY: number; origCrop: CropRegion };

export function StudioStage({
  canvasRef,
  canvasSize,
  screenSize,
  hasScreenStream,
  hasCameraStream,
  captureMode,
  isEditingCrop,
  setIsEditingCrop,
  cropRegion,
  onChangeCropRegion,
  cameraConfig,
  onChangeCameraConfig,
  recordingStatus,
  elapsedMs,
  countdownValue,
  countdownEnabled,
  onToggleCountdown,
  fps,
  onChangeFps,
  resolution,
  onChangeResolution,
  onSelectCaptureMode,
  onStartRecording,
  onPauseResume,
  onStopRecording,
  subtitleStyle,
  onChangeSubtitleStyle,
  liveSubtitleCue,
}: StudioStageProps) {
  const stageOuterRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const subtitleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stageBox, setStageBox] = useState({ width: 960, height: 540 });
  const [dragState, setDragState] = useState<DragMode | null>(null);
  const [camHovered, setCamHovered] = useState(false);
  const [subHovered, setSubHovered] = useState(false);
  const [snapGuide, setSnapGuide] = useState<{ x: boolean; y: boolean }>({ x: false, y: false });
  const [cropAspectLock, setCropAspectLock] = useState<number | null>(null);

  const hasAnyVideo = hasScreenStream || (cameraConfig.enabled && hasCameraStream);
  const isRecordingOrPaused = recordingStatus === 'recording' || recordingStatus === 'paused';

  const aspectW = isEditingCrop && hasScreenStream ? screenSize.width : canvasSize.width;
  const aspectH = isEditingCrop && hasScreenStream ? screenSize.height : canvasSize.height;
  const stageAspect = aspectW > 0 && aspectH > 0 ? aspectW / aspectH : 16 / 9;

  useEffect(() => {
    const el = stageOuterRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const availW = Math.max(320, rect.width - 24);
      const availH = Math.max(220, rect.height - 24);
      let fitW = availW;
      let fitH = fitW / stageAspect;
      if (fitH > availH) {
        fitH = availH;
        fitW = fitH * stageAspect;
      }
      setStageBox({ width: Math.round(fitW), height: Math.round(fitH) });
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [stageAspect]);

  const camAspectMult = getAspectMultiplier(cameraConfig.aspectRatio, cameraConfig.maskShape);
  const camHeightRatio = (cameraConfig.widthRatio * camAspectMult * canvasSize.width) / Math.max(1, canvasSize.height);

  const handlePointerMove = useCallback(
    (e: PointerEvent) => {
      if (!dragState || !overlayRef.current) return;
      const rect = overlayRef.current.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dx = (e.clientX - dragState.startX) / rect.width;
      const dy = (e.clientY - dragState.startY) / rect.height;

      if (dragState.kind === 'cam-move') {
        let nextX = Math.max(0.03, Math.min(0.97, dragState.origX + dx));
        let nextY = Math.max(0.03, Math.min(0.97, dragState.origY + dy));
        const snapX = Math.abs(nextX - 0.5) < 0.014;
        const snapY = Math.abs(nextY - 0.5) < 0.014;
        if (snapX) nextX = 0.5;
        if (snapY) nextY = 0.5;
        setSnapGuide({ x: snapX, y: snapY });
        onChangeCameraConfig((prev) => ({ ...prev, x: nextX, y: nextY }));
      } else if (dragState.kind === 'cam-resize') {
        const signX = dragState.corner === 'ne' || dragState.corner === 'se' ? 1 : -1;
        const signY = dragState.corner === 'se' || dragState.corner === 'sw' ? 1 : -1;
        const delta = Math.abs(dx) > Math.abs(dy) ? dx * signX * 2 : dy * signY * 2;
        const nextWidth = Math.max(0.1, Math.min(0.75, dragState.origWidthRatio + delta));
        onChangeCameraConfig((prev) => ({ ...prev, widthRatio: Number(nextWidth.toFixed(3)) }));
      } else if (dragState.kind === 'sub-move') {
        let nextX = Math.max(0.1, Math.min(0.9, dragState.origX + dx));
        let nextY = Math.max(0.08, Math.min(0.92, dragState.origY + dy));
        const snapX = Math.abs(nextX - 0.5) < 0.015;
        if (snapX) nextX = 0.5;
        setSnapGuide({ x: snapX, y: false });
        onChangeSubtitleStyle((prev) => ({
          ...prev,
          positionPreset: 'custom',
          x: Number(nextX.toFixed(3)),
          y: Number(nextY.toFixed(3)),
        }));
      } else if (dragState.kind === 'crop-move') {
        const c = dragState.origCrop;
        const nextX = Math.max(0, Math.min(1 - c.width, c.x + dx));
        const nextY = Math.max(0, Math.min(1 - c.height, c.y + dy));
        onChangeCropRegion({ ...c, x: nextX, y: nextY });
      } else if (dragState.kind === 'crop-resize') {
        const c = dragState.origCrop;
        let left = c.x;
        let top = c.y;
        let right = c.x + c.width;
        let bottom = c.y + c.height;
        const h = dragState.handle;
        const minSize = 0.08;

        if (h.includes('w')) left = Math.max(0, Math.min(right - minSize, c.x + dx));
        if (h.includes('e')) right = Math.min(1, Math.max(left + minSize, c.x + c.width + dx));
        if (h.includes('n')) top = Math.max(0, Math.min(bottom - minSize, c.y + dy));
        if (h.includes('s')) bottom = Math.min(1, Math.max(top + minSize, c.y + c.height + dy));

        let width = right - left;
        let height = bottom - top;

        if (cropAspectLock && screenSize.width > 0 && screenSize.height > 0) {
          const screenRatio = screenSize.width / screenSize.height;
          const normRatio = cropAspectLock / screenRatio;
          if (h === 'n' || h === 's') {
            width = Math.min(1 - left, height * normRatio);
            height = width / normRatio;
          } else {
            height = width / normRatio;
            if (top + height > 1) {
              height = 1 - top;
              width = height * normRatio;
            }
          }
        }

        onChangeCropRegion({ x: left, y: top, width, height });
      }
    },
    [dragState, cropAspectLock, screenSize, onChangeCameraConfig, onChangeCropRegion, onChangeSubtitleStyle]
  );

  useEffect(() => {
    if (!dragState) return;
    const handleUp = () => {
      setDragState(null);
      setSnapGuide({ x: false, y: false });
    };
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [dragState, handlePointerMove]);

  // Live non-recorded Subtitle Preview Canvas (renders dictation or sample phrase without burning into stream)
  useEffect(() => {
    let rafId = 0;

    const renderPreview = () => {
      const subCanvas = subtitleCanvasRef.current;
      if (subCanvas) {
        if (subCanvas.width !== canvasSize.width || subCanvas.height !== canvasSize.height) {
          subCanvas.width = canvasSize.width;
          subCanvas.height = canvasSize.height;
        }
        const ctx = subCanvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, subCanvas.width, subCanvas.height);

          if (subtitleStyle.enabled && !isEditingCrop && (hasAnyVideo || liveSubtitleCue)) {
            if (liveSubtitleCue) {
              const nowRef =
                recordingStatus === 'recording' ? elapsedMs : performance.now();
              renderSubtitlesOnCanvas(
                ctx,
                subCanvas.width,
                subCanvas.height,
                subtitleStyle,
                liveSubtitleCue,
                nowRef
              );
            } else if (!isRecordingOrPaused && subtitleStyle.showLivePreviewSample && hasAnyVideo) {
              const loopCycleMs = 2800;
              const phaseMs = performance.now() % loopCycleMs;
              const sampleText = 'Vista previa de subtítulos en vivo';
              const sampleCue: SubtitleCue = {
                id: 'sample-preview',
                startMs: 0,
                endMs: loopCycleMs,
                text: sampleText,
                words: buildDistributedWords(sampleText, 0, loopCycleMs - 300),
              };
              renderSubtitlesOnCanvas(
                ctx,
                subCanvas.width,
                subCanvas.height,
                subtitleStyle,
                sampleCue,
                phaseMs
              );
            }
          }
        }
      }
      rafId = requestAnimationFrame(renderPreview);
    };

    rafId = requestAnimationFrame(renderPreview);
    return () => cancelAnimationFrame(rafId);
  }, [
    canvasSize.width,
    canvasSize.height,
    subtitleStyle,
    isEditingCrop,
    hasAnyVideo,
    liveSubtitleCue,
    recordingStatus,
    elapsedMs,
    isRecordingOrPaused,
  ]);

  const applyCropPreset = (ratio: number | null) => {
    setCropAspectLock(ratio);
    if (!ratio || screenSize.width === 0 || screenSize.height === 0) return;

    const screenRatio = screenSize.width / screenSize.height;
    const normRatio = ratio / screenRatio;
    let width = 0.72;
    let height = width / normRatio;
    if (height > 0.84) {
      height = 0.84;
      width = height * normRatio;
    }
    onChangeCropRegion({
      x: (1 - width) / 2,
      y: (1 - height) / 2,
      width,
      height,
    });
  };

  const cropPixelW = Math.round(cropRegion.width * screenSize.width);
  const cropPixelH = Math.round(cropRegion.height * screenSize.height);

  return (
    <section className="flex-1 min-w-0 flex flex-col bg-[#0B0D11]">
      {/* Crop toolbar bar when custom-area mode is active */}
      {captureMode === 'custom-area' && hasScreenStream && (
        <div className="h-11 shrink-0 border-b border-white/[0.08] bg-[#12151C] px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-xs text-slate-300">
            <span className="font-medium text-slate-100 whitespace-nowrap">Área personalizada</span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-400 whitespace-nowrap">
              {cropPixelW} × {cropPixelH} px
            </span>
          </div>

          {isEditingCrop && (
            <div className="flex items-center gap-1 p-0.5 bg-[#0B0D11] rounded-md border border-white/[0.08]">
              {[
                { label: 'Libre', val: null },
                { label: '16:9', val: 16 / 9 },
                { label: '9:16', val: 9 / 16 },
                { label: '4:3', val: 4 / 3 },
                { label: '1:1', val: 1 },
              ].map((preset) => {
                const active = cropAspectLock === preset.val;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyCropPreset(preset.val)}
                    className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-slate-800 text-white font-medium'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            disabled={isRecordingOrPaused}
            onClick={() => setIsEditingCrop(!isEditingCrop)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 ${
              isEditingCrop
                ? 'bg-blue-600 text-white hover:bg-blue-500'
                : 'bg-white/[0.07] text-slate-200 hover:bg-white/[0.12]'
            }`}
          >
            {isEditingCrop ? <Check className="w-3.5 h-3.5" /> : <Crop className="w-3.5 h-3.5" />}
            <span>{isEditingCrop ? 'Aplicar área' : 'Ajustar recorte'}</span>
          </button>
        </div>
      )}

      {/* Main Preview Viewport */}
      <div
        ref={stageOuterRef}
        className="flex-1 min-h-0 relative flex items-center justify-center p-3 overflow-hidden select-none"
      >
        <div
          className="relative bg-[#07080B] border border-white/[0.09] rounded-lg overflow-hidden shadow-2xl"
          style={{ width: `${stageBox.width}px`, height: `${stageBox.height}px` }}
        >
          {/* Real Compositor Canvas */}
          <canvas
            ref={canvasRef}
            className="w-full h-full block"
          />

          {/* Non-Recorded Live Subtitle Preview Canvas */}
          <canvas
            ref={subtitleCanvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />

          {/* Interactive Overlay Layer (handles never appear in recorded output) */}
          <div ref={overlayRef} className="absolute inset-0">
            {/* Center snap guides while dragging camera */}
            {snapGuide.x && (
              <div className="absolute top-0 bottom-0 left-1/2 w-px bg-blue-400/70 pointer-events-none" />
            )}
            {snapGuide.y && (
              <div className="absolute left-0 right-0 top-1/2 h-px bg-blue-400/70 pointer-events-none" />
            )}

            {/* Empty State when no video source active */}
            {!hasAnyVideo && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center bg-[#0D1016]">
                <h1 className="text-xl font-semibold text-slate-100 tracking-tight mb-2" style={{ textWrap: 'balance' }}>
                  Selecciona una fuente para comenzar
                </h1>
                <p className="text-sm text-slate-400 max-w-md mb-6 leading-relaxed">
                  Captura pantalla completa, una ventana o un área personalizada, combina tu cámara con máscara poligonal y exporta al formato que necesites.
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full max-w-xl">
                  <button
                    type="button"
                    onClick={() => onSelectCaptureMode('screen')}
                    className="flex flex-col items-center justify-center gap-2.5 px-4 py-4 rounded-lg border border-white/[0.1] bg-[#141821] hover:bg-[#1A202C] hover:border-white/[0.2] text-slate-200 transition-colors cursor-pointer"
                  >
                    <Monitor className="w-5 h-5 text-slate-300" />
                    <span className="text-xs font-medium whitespace-nowrap">Pantalla completa</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectCaptureMode('window')}
                    className="flex flex-col items-center justify-center gap-2.5 px-4 py-4 rounded-lg border border-white/[0.1] bg-[#141821] hover:bg-[#1A202C] hover:border-white/[0.2] text-slate-200 transition-colors cursor-pointer"
                  >
                    <AppWindow className="w-5 h-5 text-slate-300" />
                    <span className="text-xs font-medium whitespace-nowrap">Ventana</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectCaptureMode('custom-area')}
                    className="flex flex-col items-center justify-center gap-2.5 px-4 py-4 rounded-lg border border-white/[0.1] bg-[#141821] hover:bg-[#1A202C] hover:border-white/[0.2] text-slate-200 transition-colors cursor-pointer"
                  >
                    <Crop className="w-5 h-5 text-slate-300" />
                    <span className="text-xs font-medium whitespace-nowrap">Área personalizada</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectCaptureMode('camera-only')}
                    className="flex flex-col items-center justify-center gap-2.5 px-4 py-4 rounded-lg border border-white/[0.1] bg-[#141821] hover:bg-[#1A202C] hover:border-white/[0.2] text-slate-200 transition-colors cursor-pointer"
                  >
                    <Camera className="w-5 h-5 text-slate-300" />
                    <span className="text-xs font-medium whitespace-nowrap">Solo cámara</span>
                  </button>
                </div>
              </div>
            )}

            {/* Draggable & Resizable Camera Bounding Box */}
            {cameraConfig.enabled && hasCameraStream && !isEditingCrop && (
              <div
                onPointerEnter={() => setCamHovered(true)}
                onPointerLeave={() => setCamHovered(false)}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDragState({
                    kind: 'cam-move',
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: cameraConfig.x,
                    origY: cameraConfig.y,
                  });
                }}
                className={`absolute cursor-move touch-none transition-colors ${
                  camHovered || dragState?.kind.startsWith('cam')
                    ? 'ring-1 ring-blue-400/90 bg-blue-500/[0.04]'
                    : 'ring-1 ring-transparent'
                }`}
                style={{
                  left: `${(cameraConfig.x - cameraConfig.widthRatio / 2) * 100}%`,
                  top: `${(cameraConfig.y - camHeightRatio / 2) * 100}%`,
                  width: `${cameraConfig.widthRatio * 100}%`,
                  height: `${camHeightRatio * 100}%`,
                }}
              >
                {(camHovered || dragState?.kind.startsWith('cam')) && (
                  <>
                    <div className="absolute -top-6 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-[#0B0D11]/90 border border-white/15 text-[11px] font-mono tabular-nums text-slate-200 whitespace-nowrap pointer-events-none">
                      {Math.round(cameraConfig.widthRatio * 100)}% · {Math.round(cameraConfig.opacity * 100)}%
                    </div>
                    {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => {
                      const posClass =
                        corner === 'nw'
                          ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                          : corner === 'ne'
                            ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                            : corner === 'sw'
                              ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                              : '-bottom-1.5 -right-1.5 cursor-nwse-resize';
                      return (
                        <div
                          key={corner}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setDragState({
                              kind: 'cam-resize',
                              corner,
                              startX: e.clientX,
                              startY: e.clientY,
                              origWidthRatio: cameraConfig.widthRatio,
                            });
                          }}
                          className={`absolute w-3 h-3 rounded-sm bg-white border border-blue-600 shadow ${posClass}`}
                        />
                      );
                    })}
                  </>
                )}
              </div>
            )}

            {/* Draggable Subtitle Position Box */}
            {subtitleStyle.enabled &&
              !isEditingCrop &&
              (hasAnyVideo || liveSubtitleCue) &&
              (liveSubtitleCue || (!isRecordingOrPaused && subtitleStyle.showLivePreviewSample)) && (
                <div
                  onPointerEnter={() => setSubHovered(true)}
                  onPointerLeave={() => setSubHovered(false)}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDragState({
                      kind: 'sub-move',
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: subtitleStyle.x,
                      origY: subtitleStyle.y,
                    });
                  }}
                  title="Arrastra para mover la posición de los subtítulos"
                  className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-move touch-none rounded-md transition-colors ${
                    subHovered || dragState?.kind === 'sub-move'
                      ? 'ring-1 ring-amber-400/90 bg-amber-400/[0.06]'
                      : 'ring-1 ring-transparent'
                  }`}
                  style={{
                    left: `${subtitleStyle.x * 100}%`,
                    top: `${subtitleStyle.y * 100}%`,
                    width: `${Math.min(92, subtitleStyle.maxWidthRatio * 100)}%`,
                    height: `${Math.max(
                      8,
                      ((subtitleStyle.fontSize *
                        subtitleStyle.lineHeight *
                        Math.max(1, Math.min(5, subtitleStyle.maxLines ?? 2))) /
                        1080) *
                        100 +
                        3
                    )}%`,
                  }}
                >
                  {(subHovered || dragState?.kind === 'sub-move') && (
                    <div className="absolute -top-6 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-[#0B0D11]/90 border border-white/15 text-[11px] font-mono tabular-nums text-amber-200 whitespace-nowrap pointer-events-none">
                      Subtítulo · X {Math.round(subtitleStyle.x * 100)}% · Y {Math.round(subtitleStyle.y * 100)}%
                    </div>
                  )}
                </div>
              )}

            {/* Custom Area Crop Overlay */}
            {captureMode === 'custom-area' && isEditingCrop && hasScreenStream && (
              <div className="absolute inset-0 pointer-events-auto">
                {/* Dimmed outer regions */}
                <div
                  className="absolute left-0 right-0 top-0 bg-black/60 pointer-events-none"
                  style={{ height: `${cropRegion.y * 100}%` }}
                />
                <div
                  className="absolute left-0 right-0 bottom-0 bg-black/60 pointer-events-none"
                  style={{ height: `${(1 - cropRegion.y - cropRegion.height) * 100}%` }}
                />
                <div
                  className="absolute left-0 bg-black/60 pointer-events-none"
                  style={{
                    top: `${cropRegion.y * 100}%`,
                    height: `${cropRegion.height * 100}%`,
                    width: `${cropRegion.x * 100}%`,
                  }}
                />
                <div
                  className="absolute right-0 bg-black/60 pointer-events-none"
                  style={{
                    top: `${cropRegion.y * 100}%`,
                    height: `${cropRegion.height * 100}%`,
                    width: `${(1 - cropRegion.x - cropRegion.width) * 100}%`,
                  }}
                />

                {/* Active crop rectangle */}
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDragState({
                      kind: 'crop-move',
                      startX: e.clientX,
                      startY: e.clientY,
                      origCrop: cropRegion,
                    });
                  }}
                  className="absolute border-2 border-blue-400 cursor-move touch-none"
                  style={{
                    left: `${cropRegion.x * 100}%`,
                    top: `${cropRegion.y * 100}%`,
                    width: `${cropRegion.width * 100}%`,
                    height: `${cropRegion.height * 100}%`,
                  }}
                >
                  {/* Rule of thirds subtle grid */}
                  <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
                    <div className="border-r border-b border-white/15" />
                    <div className="border-r border-b border-white/15" />
                    <div className="border-b border-white/15" />
                    <div className="border-r border-b border-white/15" />
                    <div className="border-r border-b border-white/15" />
                    <div className="border-b border-white/15" />
                    <div className="border-r border-white/15" />
                    <div className="border-r border-white/15" />
                    <div />
                  </div>

                  {/* 8 Resize Handles */}
                  {[
                    { id: 'nw', cls: '-top-1.5 -left-1.5 cursor-nwse-resize' },
                    { id: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                    { id: 'ne', cls: '-top-1.5 -right-1.5 cursor-nesw-resize' },
                    { id: 'e', cls: 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize' },
                    { id: 'se', cls: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
                    { id: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                    { id: 'sw', cls: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
                    { id: 'w', cls: 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize' },
                  ].map((h) => (
                    <div
                      key={h.id}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setDragState({
                          kind: 'crop-resize',
                          handle: h.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          origCrop: cropRegion,
                        });
                      }}
                      className={`absolute w-3 h-3 bg-blue-500 border border-white rounded-xs shadow ${h.cls}`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* 3-Second Countdown Overlay */}
            {recordingStatus === 'countdown' && (
              <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center z-20">
                <span className="text-7xl font-bold font-mono tabular-nums text-white">
                  {countdownValue}
                </span>
                <span className="mt-2 text-sm text-slate-300">Preparando grabación</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Studio Transport Dock */}
      <div className="h-16 shrink-0 border-t border-white/[0.08] bg-[#12151C] px-5 flex items-center justify-between gap-4">
        {/* Left: Status & Timer */}
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-2.5">
            {recordingStatus === 'recording' && (
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0" aria-hidden="true" />
            )}
            {recordingStatus === 'paused' && (
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
            )}
            <span className="text-xl font-mono font-semibold tabular-nums text-slate-100 tracking-tight">
              {formatDurationMs(elapsedMs)}
            </span>
          </div>

          <span className="text-xs text-slate-400 whitespace-nowrap">
            {recordingStatus === 'recording'
              ? 'Grabando'
              : recordingStatus === 'paused'
                ? 'En pausa'
                : recordingStatus === 'countdown'
                  ? 'Iniciando'
                  : hasAnyVideo
                    ? 'Listo para grabar'
                    : 'Sin fuente activa'}
          </span>

          <span className="hidden lg:inline text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
            {canvasSize.width} × {canvasSize.height} · {fps} fps
          </span>
        </div>

        {/* Center: Primary Transport Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          {!isRecordingOrPaused ? (
            <button
              type="button"
              disabled={!hasAnyVideo || recordingStatus === 'countdown'}
              onClick={onStartRecording}
              className="px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Circle className="w-3.5 h-3.5 fill-current" />
              <span>Grabar</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onPauseResume}
                className="px-4 py-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-slate-100 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                {recordingStatus === 'paused' ? (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>Reanudar</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-4 h-4 fill-current" />
                    <span>Pausar</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onStopRecording}
                className="px-5 py-2.5 rounded-lg bg-slate-100 hover:bg-white text-slate-950 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Detener</span>
              </button>
            </>
          )}
        </div>

        {/* Right: Quick Studio Settings */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isRecordingOrPaused}
            onClick={onToggleCountdown}
            title="Cuenta regresiva de 3 segundos antes de grabar"
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 ${
              countdownEnabled
                ? 'border-white/20 bg-white/[0.08] text-slate-100'
                : 'border-white/[0.06] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Timer className="w-3.5 h-3.5" />
            <span>3s</span>
          </button>

          <div className="flex items-center p-0.5 rounded-md bg-[#0B0D11] border border-white/[0.08]">
            {([30, 60] as const).map((rate) => (
              <button
                key={rate}
                type="button"
                disabled={isRecordingOrPaused}
                onClick={() => onChangeFps(rate)}
                className={`px-2 py-1 text-xs font-mono tabular-nums rounded transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 ${
                  fps === rate ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {rate}p
              </button>
            ))}
          </div>

          <select
            aria-label="Resolución de salida"
            disabled={isRecordingOrPaused}
            value={resolution}
            onChange={(e) => onChangeResolution(e.target.value as ResolutionPreset)}
            className="px-2.5 py-1.5 rounded-md bg-[#0B0D11] border border-white/[0.08] text-xs text-slate-200 focus-visible:outline-2 focus-visible:outline-red-500 cursor-pointer disabled:opacity-40"
          >
            <option value="native">Nativa</option>
            <option value="1080p">1080p</option>
            <option value="720p">720p</option>
          </select>

          {hasScreenStream && !isRecordingOrPaused && (
            <button
              type="button"
              onClick={() => onSelectCaptureMode(captureMode === 'camera-only' ? 'screen' : captureMode, true)}
              title="Cambiar ventana o pantalla compartida"
              className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-white/[0.08] text-xs text-slate-300 hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Cambiar fuente</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
