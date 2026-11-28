import {
  AppWindow,
  Camera,
  Crop,
  FlipHorizontal2,
  Headphones,
  Mic,
  MicOff,
  Monitor,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AudioConfig, CameraOverlayConfig, CaptureMode } from '../types/studio';

interface SourcesPanelProps {
  captureMode: CaptureMode;
  hasScreenStream: boolean;
  hasScreenAudio: boolean;
  screenSize: { width: number; height: number };
  onSelectCaptureMode: (mode: CaptureMode, forceRepick?: boolean) => void;
  onStopScreenShare: () => void;
  videoDevices: MediaDeviceInfo[];
  audioDevices: MediaDeviceInfo[];
  hasMediaPermission: boolean;
  onRequestPermissionsAndRefresh: () => void;
  cameraConfig: CameraOverlayConfig;
  onToggleCamera: (enabled: boolean) => void;
  onSelectCameraDevice: (deviceId: string) => void;
  onToggleMirror: () => void;
  audioConfig: AudioConfig;
  onChangeAudioConfig: (updater: (prev: AudioConfig) => AudioConfig) => void;
  onSelectMicDevice: (deviceId: string) => void;
  micLevel: number;
  systemLevel: number;
  isRecordingOrPaused: boolean;
}

export function SourcesPanel({
  captureMode,
  hasScreenStream,
  hasScreenAudio,
  screenSize,
  onSelectCaptureMode,
  onStopScreenShare,
  videoDevices,
  audioDevices,
  hasMediaPermission,
  onRequestPermissionsAndRefresh,
  cameraConfig,
  onToggleCamera,
  onSelectCameraDevice,
  onToggleMirror,
  audioConfig,
  onChangeAudioConfig,
  onSelectMicDevice,
  micLevel,
  systemLevel,
  isRecordingOrPaused,
}: SourcesPanelProps) {
  return (
    <div className="divide-y divide-white/[0.07]">
      {/* Section 1: Screen / Window / Custom Area */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-200 tracking-tight">Origen de pantalla</h2>
          {hasScreenStream && !isRecordingOrPaused && (
            <button
              type="button"
              onClick={onStopScreenShare}
              className="text-xs text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
            >
              Detener captura
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {[
            { id: 'screen' as const, label: 'Pantalla', icon: Monitor },
            { id: 'window' as const, label: 'Ventana', icon: AppWindow },
            { id: 'custom-area' as const, label: 'Área', icon: Crop },
            { id: 'camera-only' as const, label: 'Solo cámara', icon: Camera },
          ].map((item) => {
            const Icon = item.icon;
            const active =
              captureMode === item.id &&
              (item.id === 'camera-only' ? !hasScreenStream : hasScreenStream);
            return (
              <button
                key={item.id}
                type="button"
                disabled={isRecordingOrPaused}
                onClick={() => onSelectCaptureMode(item.id, item.id === 'screen' || item.id === 'window')}
                className={`px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 ${
                  active
                    ? 'bg-white/[0.1] border-white/25 text-white'
                    : 'bg-[#0B0D11] border-white/[0.08] text-slate-300 hover:bg-white/[0.05]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {hasScreenStream && (
          <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
            <span className="font-mono tabular-nums text-slate-300">
              {screenSize.width} × {screenSize.height} px
            </span>
            {!isRecordingOrPaused && (
              <button
                type="button"
                onClick={() =>
                  onSelectCaptureMode(
                    captureMode === 'camera-only' ? 'screen' : captureMode,
                    true
                  )
                }
                className="text-xs text-blue-400 hover:text-blue-300 transition-colors cursor-pointer"
              >
                Cambiar pantalla / ventana
              </button>
            )}
          </div>
        )}
      </div>

      {/* Section 2: Camera Device */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-slate-400" />
            <h2 className="text-xs font-semibold text-slate-200">Cámara web</h2>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={cameraConfig.enabled}
            onClick={() => onToggleCamera(!cameraConfig.enabled)}
            className={`w-9 h-5 rounded-full transition-colors p-0.5 cursor-pointer ${
              cameraConfig.enabled ? 'bg-red-600' : 'bg-white/[0.14]'
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                cameraConfig.enabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <select
              aria-label="Seleccionar cámara"
              value={cameraConfig.deviceId}
              onChange={(e) => onSelectCameraDevice(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-2 rounded-lg bg-[#0B0D11] border border-white/[0.09] text-xs text-slate-200 truncate focus-visible:outline-2 focus-visible:outline-red-500 cursor-pointer"
            >
              {videoDevices.length === 0 ? (
                <option value="">Cámara predeterminada</option>
              ) : (
                videoDevices.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Cámara ${idx + 1}`}
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              onClick={onToggleMirror}
              title="Voltear imagen en espejo"
              className={`p-2 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                cameraConfig.mirror
                  ? 'bg-white/[0.12] border-white/25 text-white'
                  : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200'
              }`}
            >
              <FlipHorizontal2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Section 3: Audio Mixer (System Audio + Microphone) */}
      <div className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-200">Mezcla de audio</h2>
          <button
            type="button"
            onClick={onRequestPermissionsAndRefresh}
            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>{hasMediaPermission ? 'Actualizar' : 'Detectar dispositivos'}</span>
          </button>
        </div>

        {/* Microphone Control */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() =>
                onChangeAudioConfig((prev) => ({ ...prev, micEnabled: !prev.micEnabled }))
              }
              className="inline-flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer"
            >
              {audioConfig.micEnabled ? (
                <Mic className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <MicOff className="w-3.5 h-3.5 text-slate-500" />
              )}
              <span>Micrófono</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                title="Monitorizar micrófono en auriculares"
                onClick={() =>
                  onChangeAudioConfig((prev) => ({ ...prev, monitorMic: !prev.monitorMic }))
                }
                className={`p-1 rounded text-xs transition-colors cursor-pointer ${
                  audioConfig.monitorMic
                    ? 'text-blue-400 bg-blue-500/10'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                <Headphones className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-mono tabular-nums text-slate-400 w-9 text-right">
                {Math.round(audioConfig.micVolume * 100)}%
              </span>
            </div>
          </div>

          <select
            aria-label="Seleccionar micrófono"
            value={audioConfig.micDeviceId}
            onChange={(e) => onSelectMicDevice(e.target.value)}
            className="w-full px-2.5 py-2 rounded-lg bg-[#0B0D11] border border-white/[0.09] text-xs text-slate-200 truncate focus-visible:outline-2 focus-visible:outline-red-500 cursor-pointer"
          >
            {audioDevices.length === 0 ? (
              <option value="">Micrófono predeterminado</option>
            ) : (
              audioDevices.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Micrófono ${idx + 1}`}
                </option>
              ))
            )}
          </select>

          <input
            type="range"
            aria-label="Ganancia del micrófono"
            min={0}
            max={1.5}
            step={0.05}
            value={audioConfig.micVolume}
            onChange={(e) =>
              onChangeAudioConfig((prev) => ({ ...prev, micVolume: Number(e.target.value) }))
            }
            className="w-full studio-slider"
          />

          {/* Live Mic VU Meter */}
          <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
            <div
              className={`h-full transition-[width] duration-75 rounded-full ${
                micLevel > 0.85 ? 'bg-red-500' : micLevel > 0.6 ? 'bg-amber-400' : 'bg-emerald-500'
              }`}
              style={{ width: `${audioConfig.micEnabled ? Math.round(micLevel * 100) : 0}%` }}
            />
          </div>
        </div>

        {/* System Audio Control */}
        <div className="space-y-2 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() =>
                onChangeAudioConfig((prev) => ({
                  ...prev,
                  systemAudioEnabled: !prev.systemAudioEnabled,
                }))
              }
              className="inline-flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer"
            >
              {audioConfig.systemAudioEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-blue-400" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-slate-500" />
              )}
              <span>Audio del equipo</span>
            </button>

            <span className="text-xs font-mono tabular-nums text-slate-400">
              {Math.round(audioConfig.systemVolume * 100)}%
            </span>
          </div>

          <input
            type="range"
            aria-label="Volumen de audio del equipo"
            min={0}
            max={1.5}
            step={0.05}
            value={audioConfig.systemVolume}
            onChange={(e) =>
              onChangeAudioConfig((prev) => ({ ...prev, systemVolume: Number(e.target.value) }))
            }
            className="w-full studio-slider"
          />

          {/* Live System Audio VU Meter */}
          <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-[width] duration-75 rounded-full"
              style={{
                width: `${
                  audioConfig.systemAudioEnabled && hasScreenAudio
                    ? Math.round(systemLevel * 100)
                    : 0
                }%`,
              }}
            />
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            {hasScreenStream && !hasScreenAudio
              ? 'La fuente compartida no incluye pista de audio. Activa "Compartir audio del sistema" en el selector del navegador.'
              : 'Al elegir pantalla o pestaña, marca la casilla de audio del sistema para capturarlo junto al micrófono.'}
          </p>
        </div>
      </div>
    </div>
  );
}
