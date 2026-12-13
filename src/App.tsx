import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { StudioStage } from './components/StudioStage';
import { SourcesPanel } from './components/SourcesPanel';
import { MaskPanel } from './components/MaskPanel';
import { SubtitlesPanel } from './components/SubtitlesPanel';
import { ExportPanel } from './components/ExportPanel';
import { ClipsLibrary } from './components/ClipsLibrary';
import { GuideView } from './components/GuideView';
import { SubtitleEditorModal } from './components/SubtitleEditorModal';
import type {
  AudioConfig,
  CameraOverlayConfig,
  CaptureMode,
  CropRegion,
  FrameRateOption,
  InspectorTab,
  RecordingClip,
  RecordingStatus,
  ResolutionPreset,
  SubtitleCue,
  SubtitleStyleConfig,
  WorkspaceView,
} from './types/studio';
import { StudioAudioMixer } from './utils/audioMixer';
import { createTickerWorker } from './utils/compositorWorker';
import { generateVideoThumbnail, selectSupportedRecorderMimeType } from './utils/formatters';
import { transcribeBlobWithLocalWhisper } from './utils/localWhisperTranscriber';
import { getAspectMultiplier, traceCameraMaskPath } from './utils/maskGeometry';
import { buildDistributedWords, DEFAULT_SUBTITLE_STYLE } from './utils/subtitleHelpers';
import { WebSpeechDictationController } from './utils/webSpeechTranscriber';

const DEFAULT_CAMERA_CONFIG: CameraOverlayConfig = {
  enabled: false,
  deviceId: '',
  maskShape: 'circle',
  aspectRatio: '1:1',
  cornerRadius: 18,
  polygonSides: 6,
  polygonRotation: 0,
  vertexSmoothness: 8,
  starInnerRatio: 0.48,
  x: 0.85,
  y: 0.78,
  widthRatio: 0.22,
  opacity: 1,
  mirror: true,
  borderWidth: 3,
  borderColor: '#F8FAFC',
};

const DEFAULT_AUDIO_CONFIG: AudioConfig = {
  micEnabled: true,
  micDeviceId: '',
  micVolume: 1,
  systemAudioEnabled: true,
  systemVolume: 1,
  monitorMic: false,
};

const DEFAULT_CROP_REGION: CropRegion = {
  x: 0.12,
  y: 0.12,
  width: 0.76,
  height: 0.76,
};

function makeEven(n: number): number {
  return Math.max(2, Math.floor(n / 2) * 2);
}

const SUBTITLE_STORAGE_KEY = 'cromastudio_subtitle_style_v2';

function loadInitialSubtitleStyle(): SubtitleStyleConfig {
  try {
    const raw = localStorage.getItem(SUBTITLE_STORAGE_KEY);
    if (!raw) return DEFAULT_SUBTITLE_STYLE;
    const parsed = JSON.parse(raw) as Partial<SubtitleStyleConfig> & { highlightMode?: string };
    return {
      ...DEFAULT_SUBTITLE_STYLE,
      ...parsed,
      highlightMode:
        parsed.highlightMode === 'word-pill' || parsed.highlightMode === 'word-color'
          ? parsed.highlightMode
          : 'none',
      maxLines:
        typeof parsed.maxLines === 'number'
          ? Math.max(1, Math.min(5, parsed.maxLines))
          : DEFAULT_SUBTITLE_STYLE.maxLines,
      bgOpacity:
        typeof parsed.bgOpacity === 'number'
          ? Math.max(0, Math.min(1, parsed.bgOpacity))
          : DEFAULT_SUBTITLE_STYLE.bgOpacity,
    };
  } catch {
    return DEFAULT_SUBTITLE_STYLE;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>('studio');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('sources');

  const [captureMode, setCaptureMode] = useState<CaptureMode>('screen');
  const [isEditingCrop, setIsEditingCrop] = useState(false);
  const [cropRegion, setCropRegion] = useState<CropRegion>(DEFAULT_CROP_REGION);

  const [cameraConfig, setCameraConfig] = useState<CameraOverlayConfig>(DEFAULT_CAMERA_CONFIG);
  const [audioConfig, setAudioConfig] = useState<AudioConfig>(DEFAULT_AUDIO_CONFIG);
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyleConfig>(loadInitialSubtitleStyle);

  const [fps, setFps] = useState<FrameRateOption>(30);
  const [resolution, setResolution] = useState<ResolutionPreset>('1080p');
  const [countdownEnabled, setCountdownEnabled] = useState(true);
  const [countdownValue, setCountdownValue] = useState(3);

  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [displayCaptureBlocked, setDisplayCaptureBlocked] = useState(false);
  const [whisperNotice, setWhisperNotice] = useState<string | null>(null);

  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [hasMediaPermission, setHasMediaPermission] = useState(false);

  const [hasScreenStream, setHasScreenStream] = useState(false);
  const [hasScreenAudio, setHasScreenAudio] = useState(false);
  const [hasCameraStream, setHasCameraStream] = useState(false);
  const [screenSize, setScreenSize] = useState({ width: 1920, height: 1080 });

  const [micLevel, setMicLevel] = useState(0);
  const [systemLevel, setSystemLevel] = useState(0);

  const [isDictationListening, setIsDictationListening] = useState(false);
  const [isTestingDictation, setIsTestingDictation] = useState(false);
  const [liveCueCount, setLiveCueCount] = useState(0);
  const [liveInterimText, setLiveInterimText] = useState('');
  const [liveSubtitleCue, setLiveSubtitleCue] = useState<SubtitleCue | null>(null);

  const [clips, setClips] = useState<RecordingClip[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [editingSubtitlesClipId, setEditingSubtitlesClipId] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);

  const screenStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

  const audioMixerRef = useRef<StudioAudioMixer | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const dictationRef = useRef<WebSpeechDictationController | null>(null);
  const recordingSubtitlesRef = useRef<SubtitleCue[]>([]);
  const liveCueHideTimerRef = useRef<number | null>(null);
  const subtitleStyleRef = useRef(subtitleStyle);
  subtitleStyleRef.current = subtitleStyle;

  const accumulatedActiveMsRef = useRef(0);
  const segmentStartTimeRef = useRef(0);
  const countdownTimerRef = useRef<number | null>(null);

  // Calculate exact output canvas dimensions
  const canvasSize = useMemo(() => {
    let baseW = 1920;
    let baseH = 1080;

    if (hasScreenStream && screenSize.width > 0 && screenSize.height > 0) {
      if (captureMode === 'custom-area' && !isEditingCrop) {
        baseW = Math.max(64, Math.round(screenSize.width * cropRegion.width));
        baseH = Math.max(64, Math.round(screenSize.height * cropRegion.height));
      } else {
        baseW = screenSize.width;
        baseH = screenSize.height;
      }
    }

    let maxTargetH = baseH;
    if (resolution === '1080p') maxTargetH = 1080;
    else if (resolution === '720p') maxTargetH = 720;

    if (resolution !== 'native' && baseH > maxTargetH) {
      const scale = maxTargetH / baseH;
      return {
        width: makeEven(baseW * scale),
        height: makeEven(maxTargetH),
      };
    }

    return {
      width: makeEven(baseW),
      height: makeEven(baseH),
    };
  }, [hasScreenStream, screenSize, captureMode, isEditingCrop, cropRegion, resolution]);

  // Keep latest render parameters in a ref for the worker ticker
  const renderStateRef = useRef({
    canvasSize,
    captureMode,
    isEditingCrop,
    cropRegion,
    cameraConfig,
    hasScreenStream,
    hasCameraStream,
  });

  renderStateRef.current = {
    canvasSize,
    captureMode,
    isEditingCrop,
    cropRegion,
    cameraConfig,
    hasScreenStream,
    hasCameraStream,
  };

  // Enumerate hardware cameras & microphones
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const vids = all.filter((d) => d.kind === 'videoinput');
      const auds = all.filter((d) => d.kind === 'audioinput');
      setVideoDevices(vids);
      setAudioDevices(auds);
      const anyLabeled = [...vids, ...auds].some((d) => Boolean(d.label));
      setHasMediaPermission(anyLabeled);
    } catch {
      // ignore enumeration errors
    }
  }, []);

  useEffect(() => {
    void refreshDevices();
    const handler = () => void refreshDevices();
    navigator.mediaDevices?.addEventListener('devicechange', handler);
    return () => {
      navigator.mediaDevices?.removeEventListener('devicechange', handler);
    };
  }, [refreshDevices]);

  // Cleanup all streams & worker on unmount
  useEffect(() => {
    return () => {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      audioMixerRef.current?.dispose();
    };
  }, []);

  // Ensure AudioMixer instance
  const getMixer = useCallback(() => {
    if (!audioMixerRef.current) {
      audioMixerRef.current = new StudioAudioMixer();
    }
    return audioMixerRef.current;
  }, []);

  // Acquire / switch Microphone stream
  const startMicStream = useCallback(
    async (deviceId: string, configOverride?: AudioConfig) => {
      const cfg = configOverride ?? audioConfig;
      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        micStreamRef.current?.getTracks().forEach((t) => t.stop());
        const constraints: MediaStreamConstraints = {
          audio: deviceId
            ? {
                deviceId: { exact: deviceId },
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              }
            : {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        micStreamRef.current = stream;
        getMixer().setMicStream(stream, cfg.micEnabled, cfg.micVolume, cfg.monitorMic);
        await refreshDevices();
      } catch {
        setStudioError('No se pudo acceder al micrófono seleccionado. Verifica los permisos del navegador.');
      }
    },
    [audioConfig, getMixer, refreshDevices]
  );

  // Update mic volume/mute live without recreating stream
  useEffect(() => {
    audioMixerRef.current?.updateMicGain(
      audioConfig.micEnabled,
      audioConfig.micVolume,
      audioConfig.monitorMic
    );
  }, [audioConfig.micEnabled, audioConfig.micVolume, audioConfig.monitorMic]);

  // Update system audio volume/mute live
  useEffect(() => {
    audioMixerRef.current?.updateSystemGain(
      audioConfig.systemAudioEnabled,
      audioConfig.systemVolume
    );
  }, [audioConfig.systemAudioEnabled, audioConfig.systemVolume]);

  // Live VU meter polling loop
  useEffect(() => {
    let rafId = 0;
    const poll = () => {
      if (audioMixerRef.current) {
        const { mic, system } = audioMixerRef.current.getLevels();
        setMicLevel(mic);
        setSystemLevel(system);
      }
      rafId = requestAnimationFrame(poll);
    };
    rafId = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Acquire / switch Camera stream
  const startCameraStream = useCallback(
    async (deviceId: string) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStudioError('Tu navegador no soporta captura de cámara.');
        return false;
      }
      try {
        cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
        const constraints: MediaStreamConstraints = {
          video: {
            ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }),
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30 },
          },
          audio: false,
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        cameraStreamRef.current = stream;
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          await cameraVideoRef.current.play().catch(() => {});
        }
        setHasCameraStream(true);
        setStudioError(null);
        await refreshDevices();
        return true;
      } catch {
        setHasCameraStream(false);
        setStudioError('No se pudo iniciar la cámara web. Verifica los permisos del navegador.');
        return false;
      }
    },
    [refreshDevices]
  );

  const stopCameraStream = useCallback(() => {
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    cameraStreamRef.current = null;
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
    setHasCameraStream(false);
  }, []);

  const handleToggleCamera = useCallback(
    async (enabled: boolean) => {
      if (enabled) {
        const ok = await startCameraStream(cameraConfig.deviceId);
        if (ok) {
          setCameraConfig((prev) => ({ ...prev, enabled: true }));
          if (!micStreamRef.current && audioConfig.micEnabled) {
            void startMicStream(audioConfig.micDeviceId);
          }
        }
      } else {
        stopCameraStream();
        setCameraConfig((prev) => ({ ...prev, enabled: false }));
      }
    },
    [audioConfig.micDeviceId, audioConfig.micEnabled, cameraConfig.deviceId, startCameraStream, startMicStream, stopCameraStream]
  );

  const handleSelectCameraDevice = useCallback(
    async (deviceId: string) => {
      setCameraConfig((prev) => ({ ...prev, deviceId, enabled: true }));
      await startCameraStream(deviceId);
    },
    [startCameraStream]
  );

  const handleSelectMicDevice = useCallback(
    async (deviceId: string) => {
      setAudioConfig((prev) => ({ ...prev, micDeviceId: deviceId, micEnabled: true }));
      await startMicStream(deviceId);
    },
    [startMicStream]
  );

  const handleRequestPermissionsAndRefresh = useCallback(async () => {
    setStudioError(null);
    try {
      const tempStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      tempStream.getTracks().forEach((t) => t.stop());
      await refreshDevices();
      if (audioConfig.micEnabled && !micStreamRef.current) {
        await startMicStream(audioConfig.micDeviceId);
      }
    } catch {
      setStudioError('Permite el acceso a cámara y micrófono en el navegador para listar tus dispositivos.');
    }
  }, [audioConfig.micDeviceId, audioConfig.micEnabled, refreshDevices, startMicStream]);

  const stopScreenShare = useCallback(() => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    audioMixerRef.current?.setSystemStream(null, audioConfig.systemAudioEnabled, audioConfig.systemVolume);
    setHasScreenStream(false);
    setHasScreenAudio(false);
    setIsEditingCrop(false);
  }, [audioConfig.systemAudioEnabled, audioConfig.systemVolume]);

  // Select Screen / Window / Custom Area / Camera-Only
  const handleSelectCaptureMode = useCallback(
    async (mode: CaptureMode, forceRepick = false) => {
      setStudioError(null);
      setDisplayCaptureBlocked(false);

      if (mode === 'camera-only') {
        stopScreenShare();
        setCaptureMode('camera-only');
        if (!cameraConfig.enabled || !hasCameraStream) {
          await handleToggleCamera(true);
        }
        return;
      }

      // If screen stream is already active and user switches to custom-area, activate crop editor immediately
      if (mode === 'custom-area' && hasScreenStream && !forceRepick) {
        setCaptureMode('custom-area');
        setIsEditingCrop(true);
        return;
      }

      if (!navigator.mediaDevices?.getDisplayMedia) {
        setStudioError('Tu navegador no soporta captura de pantalla (getDisplayMedia).');
        return;
      }

      const startTime = performance.now();
      const displaySurface =
        mode === 'screen' ? 'monitor' : mode === 'window' ? 'window' : undefined;

      const tryGetDisplayMedia = async (options: DisplayMediaStreamOptions) => {
        return navigator.mediaDevices.getDisplayMedia(options);
      };

      try {
        let stream: MediaStream;
        const primaryOptions: DisplayMediaStreamOptions = {
          video: displaySurface
            ? ({ displaySurface, frameRate: { ideal: 60 } } as MediaTrackConstraints)
            : { frameRate: { ideal: 60 } },
          audio: true,
        };

        try {
          stream = await tryGetDisplayMedia(primaryOptions);
        } catch (firstErr) {
          const isConstraintErr =
            firstErr instanceof TypeError ||
            (firstErr instanceof DOMException &&
              (firstErr.name === 'OverconstrainedError' ||
                firstErr.name === 'NotSupportedError' ||
                firstErr.name === 'AbortError'));

          if (!isConstraintErr) {
            throw firstErr;
          }

          try {
            stream = await tryGetDisplayMedia({ video: true, audio: true });
          } catch (secondErr) {
            const secondIsAudioOrConstraint =
              secondErr instanceof TypeError ||
              (secondErr instanceof DOMException &&
                (secondErr.name === 'OverconstrainedError' ||
                  secondErr.name === 'NotSupportedError'));
            if (!secondIsAudioOrConstraint) {
              throw secondErr;
            }
            stream = await tryGetDisplayMedia({ video: true, audio: false });
          }
        }

        // Stop previous screen stream if replacing
        screenStreamRef.current?.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = stream;

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.onended = () => {
            stopScreenShare();
          };
        }

        if (screenVideoRef.current) {
          screenVideoRef.current.srcObject = stream;
          await screenVideoRef.current.play().catch(() => {});
          const waitMeta = () => {
            if (!screenVideoRef.current) return;
            const vw = screenVideoRef.current.videoWidth;
            const vh = screenVideoRef.current.videoHeight;
            if (vw > 0 && vh > 0) {
              setScreenSize({ width: vw, height: vh });
            }
          };
          waitMeta();
          screenVideoRef.current.onloadedmetadata = waitMeta;
        }

        const hasAudio = stream.getAudioTracks().length > 0;
        setHasScreenAudio(hasAudio);
        getMixer().setSystemStream(
          stream,
          audioConfig.systemAudioEnabled,
          audioConfig.systemVolume
        );

        if (audioConfig.micEnabled && !micStreamRef.current) {
          void startMicStream(audioConfig.micDeviceId);
        }

        setCaptureMode(mode);
        setHasScreenStream(true);
        setIsEditingCrop(mode === 'custom-area');
      } catch (err) {
        const elapsed = performance.now() - startTime;
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        const blockedByPolicy =
          msg.includes('policy') ||
          msg.includes('disallowed') ||
          msg.includes('permission') ||
          (err instanceof DOMException && err.name === 'NotAllowedError' && elapsed < 250);

        if (blockedByPolicy) {
          setDisplayCaptureBlocked(true);
          setStudioError(
            'El entorno embebido o el navegador bloqueó el selector de pantalla (display-capture). Ábrelo en una pestaña independiente para compartir pantalla, ventana o área.'
          );
          return;
        }

        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          return; // User genuinely cancelled the native picker
        }

        setStudioError(
          'No se pudo abrir el selector de pantalla. Verifica los permisos del sistema operativo y del navegador.'
        );
      }
    },
    [
      audioConfig.micDeviceId,
      audioConfig.micEnabled,
      audioConfig.systemAudioEnabled,
      audioConfig.systemVolume,
      cameraConfig.enabled,
      getMixer,
      handleToggleCamera,
      hasCameraStream,
      hasScreenStream,
      startMicStream,
      stopScreenShare,
    ]
  );

  // Canvas Compositor Frame Draw
  const drawCompositorFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const {
      canvasSize: targetSize,
      captureMode: mode,
      isEditingCrop: editingCrop,
      cropRegion: crop,
      cameraConfig: camCfg,
      hasScreenStream: screenActive,
      hasCameraStream: camActive,
    } = renderStateRef.current;

    if (canvas.width !== targetSize.width || canvas.height !== targetSize.height) {
      canvas.width = targetSize.width;
      canvas.height = targetSize.height;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const outW = canvas.width;
    const outH = canvas.height;

    // Clear / Studio backdrop
    ctx.fillStyle = '#0B0D11';
    ctx.fillRect(0, 0, outW, outH);

    const screenVideo = screenVideoRef.current;
    if (screenActive && screenVideo && screenVideo.readyState >= 2 && screenVideo.videoWidth > 0) {
      const svW = screenVideo.videoWidth;
      const svH = screenVideo.videoHeight;

      if (mode === 'custom-area' && !editingCrop) {
        const sx = Math.max(0, Math.round(crop.x * svW));
        const sy = Math.max(0, Math.round(crop.y * svH));
        const sw = Math.max(1, Math.min(svW - sx, Math.round(crop.width * svW)));
        const sh = Math.max(1, Math.min(svH - sy, Math.round(crop.height * svH)));
        ctx.drawImage(screenVideo, sx, sy, sw, sh, 0, 0, outW, outH);
      } else {
        ctx.drawImage(screenVideo, 0, 0, svW, svH, 0, 0, outW, outH);
      }
    } else if (camCfg.enabled && camActive) {
      const grad = ctx.createLinearGradient(0, 0, outW, outH);
      grad.addColorStop(0, '#121722');
      grad.addColorStop(1, '#080A0F');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, outW, outH);
    }

    // Draw Camera Overlay with Mask, Cover Crop, Mirror, Opacity & Border
    const camVideo = cameraVideoRef.current;
    if (
      camCfg.enabled &&
      camActive &&
      camVideo &&
      camVideo.readyState >= 2 &&
      camVideo.videoWidth > 0 &&
      !(mode === 'custom-area' && editingCrop)
    ) {
      const camW = outW * camCfg.widthRatio;
      const camH = camW * getAspectMultiplier(camCfg.aspectRatio, camCfg.maskShape);
      const camX = outW * camCfg.x - camW / 2;
      const camY = outH * camCfg.y - camH / 2;

      // Object-fit: cover source rect calculation
      const vidW = camVideo.videoWidth;
      const vidH = camVideo.videoHeight;
      const vidAspect = vidW / vidH;
      const boxAspect = camW / camH;

      let sx = 0;
      let sy = 0;
      let sw = vidW;
      let sh = vidH;

      if (vidAspect > boxAspect) {
        sw = vidH * boxAspect;
        sx = (vidW - sw) / 2;
      } else if (vidAspect < boxAspect) {
        sh = vidW / boxAspect;
        sy = (vidH - sh) / 2;
      }

      ctx.save();
      ctx.globalAlpha = camCfg.opacity;
      traceCameraMaskPath(ctx, camX, camY, camW, camH, camCfg);
      ctx.clip();

      if (camCfg.mirror) {
        ctx.translate(camX + camW, camY);
        ctx.scale(-1, 1);
        ctx.drawImage(camVideo, sx, sy, sw, sh, 0, 0, camW, camH);
      } else {
        ctx.drawImage(camVideo, sx, sy, sw, sh, camX, camY, camW, camH);
      }
      ctx.restore();

      if (camCfg.borderWidth > 0) {
        ctx.save();
        ctx.globalAlpha = camCfg.opacity;
        traceCameraMaskPath(ctx, camX, camY, camW, camH, camCfg);
        ctx.lineWidth = camCfg.borderWidth * (outH / 1080);
        ctx.strokeStyle = camCfg.borderColor;
        ctx.stroke();
        ctx.restore();
      }
    }
  }, []);

  // Run Web Worker ticker + rAF for consistent frame composition in foreground & background tabs
  useEffect(() => {
    const worker = createTickerWorker(fps, () => {
      if (document.hidden) {
        drawCompositorFrame();
      }
    });

    let rafId = 0;
    const loop = () => {
      if (!document.hidden) {
        drawCompositorFrame();
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      worker.stop();
    };
  }, [fps, drawCompositorFrame]);

  // Active recording elapsed timer
  useEffect(() => {
    if (recordingStatus !== 'recording') return;
    const id = window.setInterval(() => {
      setElapsedMs(accumulatedActiveMsRef.current + (Date.now() - segmentStartTimeRef.current));
    }, 100);
    return () => window.clearInterval(id);
  }, [recordingStatus]);

  // Persist subtitle style preferences locally
  useEffect(() => {
    try {
      localStorage.setItem(SUBTITLE_STORAGE_KEY, JSON.stringify(subtitleStyle));
    } catch {
      // ignore storage quota errors
    }
    dictationRef.current?.updateConfig(subtitleStyle.language, subtitleStyle.maxWordsPerCue);
  }, [subtitleStyle]);

  // Cleanup dictation on unmount
  useEffect(() => {
    return () => {
      dictationRef.current?.stop();
      if (liveCueHideTimerRef.current) {
        window.clearTimeout(liveCueHideTimerRef.current);
      }
    };
  }, []);

  const showTemporaryStageCue = useCallback((cue: SubtitleCue, durationMs = 2600) => {
    setLiveSubtitleCue(cue);
    if (liveCueHideTimerRef.current) {
      window.clearTimeout(liveCueHideTimerRef.current);
    }
    liveCueHideTimerRef.current = window.setTimeout(() => {
      setLiveSubtitleCue((curr) => (curr?.id === cue.id ? null : curr));
    }, durationMs);
  }, []);

  const stopTestDictation = useCallback(() => {
    dictationRef.current?.stop();
    dictationRef.current = null;
    setIsTestingDictation(false);
    setIsDictationListening(false);
    setLiveInterimText('');
    setLiveSubtitleCue(null);
  }, []);

  const handleToggleTestDictation = useCallback(() => {
    if (isTestingDictation) {
      stopTestDictation();
      return;
    }

    const testStart = performance.now();
    const controller = new WebSpeechDictationController({
      language: subtitleStyle.language,
      maxWordsPerCue: subtitleStyle.maxWordsPerCue,
      getElapsedMs: () => Math.max(0, performance.now() - testStart),
      onInterim: (text) => {
        setLiveInterimText(text);
        if (text) {
          const now = Math.max(0, performance.now() - testStart);
          const spanMs = Math.min(4500, Math.max(400, text.split(/\s+/).length * 280));
          setLiveSubtitleCue({
            id: 'test-interim',
            startMs: Math.max(0, now - spanMs),
            endMs: now + 3500,
            text,
            words: buildDistributedWords(text, Math.max(0, now - spanMs), now + 260),
          });
        }
      },
      onCues: (cues) => {
        const last = cues[cues.length - 1];
        if (last) {
          showTemporaryStageCue(last, 2400);
        }
      },
      onStatusChange: setIsDictationListening,
      onError: (msg) => {
        setStudioError(msg);
        setIsTestingDictation(false);
      },
    });

    const started = controller.start();
    if (started) {
      dictationRef.current = controller;
      setIsTestingDictation(true);
    }
  }, [
    isTestingDictation,
    showTemporaryStageCue,
    stopTestDictation,
    subtitleStyle.language,
    subtitleStyle.maxWordsPerCue,
  ]);

  const beginActualRecording = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (isTestingDictation) {
      stopTestDictation();
    }

    if (captureMode === 'custom-area' && isEditingCrop) {
      setIsEditingCrop(false);
      await new Promise((r) => setTimeout(r, 80));
    }

    drawCompositorFrame();

    const mixer = getMixer();
    if (audioConfig.micEnabled && !micStreamRef.current) {
      await startMicStream(audioConfig.micDeviceId);
    }

    const canvasStream = canvas.captureStream(fps);
    const mixedAudioStream = mixer.getMixedStream();

    const tracks = [...canvasStream.getVideoTracks(), ...mixedAudioStream.getAudioTracks()];
    const combinedStream = new MediaStream(tracks);

    const { mimeType, ext } = selectSupportedRecorderMimeType();
    const videoBitsPerSecond =
      resolution === '720p' ? 3_500_000 : fps === 60 ? 8_000_000 : 5_500_000;

    try {
      const recorder = mimeType
        ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond })
        : new MediaRecorder(combinedStream, { videoBitsPerSecond });

      recordedChunksRef.current = [];
      recordingSubtitlesRef.current = [];
      setLiveCueCount(0);
      setLiveInterimText('');
      setLiveSubtitleCue(null);

      accumulatedActiveMsRef.current = 0;
      segmentStartTimeRef.current = Date.now();
      setElapsedMs(0);

      const finalWidth = canvas.width;
      const finalHeight = canvas.height;
      const styleSnapshot: SubtitleStyleConfig = { ...subtitleStyleRef.current };

      if (styleSnapshot.enabled && styleSnapshot.engine === 'web-speech') {
        const controller = new WebSpeechDictationController({
          language: styleSnapshot.language,
          maxWordsPerCue: styleSnapshot.maxWordsPerCue,
          getElapsedMs: () => {
            if (recorder.state === 'paused') {
              return accumulatedActiveMsRef.current;
            }
            return accumulatedActiveMsRef.current + (Date.now() - segmentStartTimeRef.current);
          },
          onInterim: (text) => {
            setLiveInterimText(text);
            if (text) {
              const nowMs =
                accumulatedActiveMsRef.current + (Date.now() - segmentStartTimeRef.current);
              const spanMs = Math.min(4500, Math.max(400, text.split(/\s+/).length * 280));
              setLiveSubtitleCue({
                id: 'live-interim',
                startMs: Math.max(0, nowMs - spanMs),
                endMs: nowMs + 3500,
                text,
                words: buildDistributedWords(text, Math.max(0, nowMs - spanMs), nowMs + 260),
              });
            }
          },
          onCues: (newCues) => {
            recordingSubtitlesRef.current = [...recordingSubtitlesRef.current, ...newCues];
            setLiveCueCount(recordingSubtitlesRef.current.length);
            const latest = newCues[newCues.length - 1];
            if (latest) {
              showTemporaryStageCue(latest, 2200);
            }
          },
          onStatusChange: setIsDictationListening,
          onError: (msg) => setStudioError(msg),
        });
        dictationRef.current = controller;
        controller.start();
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        dictationRef.current?.stop();
        dictationRef.current = null;
        setIsDictationListening(false);
        setLiveInterimText('');
        setLiveSubtitleCue(null);

        const finalDurationMs = accumulatedActiveMsRef.current;
        const blobType = recorder.mimeType || mimeType || 'video/webm';
        const blob = new Blob(recordedChunksRef.current, { type: blobType });
        const url = URL.createObjectURL(blob);
        const thumbnailUrl = await generateVideoThumbnail(url);

        const now = new Date();
        const stamp = `${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}-${String(now.getSeconds()).padStart(2, '0')}`;
        const clipId = crypto.randomUUID();
        const capturedSubtitles = [...recordingSubtitlesRef.current];

        const newClip: RecordingClip = {
          id: clipId,
          name: `grabacion-${stamp}`,
          blob,
          url,
          mimeType: blobType,
          sourceExt: ext,
          durationMs: finalDurationMs,
          width: finalWidth,
          height: finalHeight,
          createdAt: Date.now(),
          thumbnailUrl,
          subtitles: capturedSubtitles,
          subtitleStyle: styleSnapshot,
        };

        setClips((prev) => [newClip, ...prev]);
        setSelectedClipId(clipId);
        setRecordingStatus('idle');
        setInspectorTab('export');

        if (styleSnapshot.enabled && styleSnapshot.engine === 'whisper-local') {
          setWhisperNotice('Transcribiendo audio localmente con Whisper en el navegador...');
          void transcribeBlobWithLocalWhisper(
            blob,
            styleSnapshot.language,
            styleSnapshot.maxWordsPerCue,
            finalDurationMs,
            (msg) => setWhisperNotice(msg)
          )
            .then((cues) => {
              setClips((prev) =>
                prev.map((c) => (c.id === clipId ? { ...c, subtitles: cues } : c))
              );
              setWhisperNotice(
                cues.length > 0
                  ? `Whisper local generó ${cues.length} líneas de subtítulos para ${newClip.name}.`
                  : 'Whisper local finalizó sin detectar voz en el audio.'
              );
            })
            .catch((err) => {
              setWhisperNotice(
                err instanceof Error ? err.message : 'No se pudo transcribir con Whisper local.'
              );
            });
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecordingStatus('recording');
      setStudioError(null);
    } catch {
      dictationRef.current?.stop();
      dictationRef.current = null;
      setRecordingStatus('idle');
      setStudioError('No se pudo iniciar la grabación con el códec del navegador.');
    }
  }, [
    audioConfig.micDeviceId,
    audioConfig.micEnabled,
    captureMode,
    drawCompositorFrame,
    fps,
    getMixer,
    isEditingCrop,
    isTestingDictation,
    resolution,
    showTemporaryStageCue,
    startMicStream,
    stopTestDictation,
  ]);

  const handleStartRecording = useCallback(() => {
    setStudioError(null);
    if (!hasScreenStream && !(cameraConfig.enabled && hasCameraStream)) {
      setStudioError('Selecciona una pantalla, ventana, área o activa la cámara antes de grabar.');
      return;
    }

    if (isTestingDictation) {
      stopTestDictation();
    }

    if (!countdownEnabled) {
      void beginActualRecording();
      return;
    }

    setRecordingStatus('countdown');
    setCountdownValue(3);
    let current = 3;
    countdownTimerRef.current = window.setInterval(() => {
      current -= 1;
      if (current <= 0) {
        if (countdownTimerRef.current) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        void beginActualRecording();
      } else {
        setCountdownValue(current);
      }
    }, 1000);
  }, [
    beginActualRecording,
    cameraConfig.enabled,
    countdownEnabled,
    hasCameraStream,
    hasScreenStream,
    isTestingDictation,
    stopTestDictation,
  ]);

  const handlePauseResume = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;

    if (rec.state === 'recording') {
      rec.pause();
      accumulatedActiveMsRef.current += Date.now() - segmentStartTimeRef.current;
      setElapsedMs(accumulatedActiveMsRef.current);
      setRecordingStatus('paused');
      dictationRef.current?.pause();
    } else if (rec.state === 'paused') {
      rec.resume();
      segmentStartTimeRef.current = Date.now();
      setRecordingStatus('recording');
      dictationRef.current?.resume();
    }
  }, []);

  const handleStopRecording = useCallback(() => {
    if (countdownTimerRef.current) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
      setRecordingStatus('idle');
      return;
    }

    const rec = mediaRecorderRef.current;
    if (!rec) return;

    if (rec.state === 'recording') {
      accumulatedActiveMsRef.current += Date.now() - segmentStartTimeRef.current;
    }
    dictationRef.current?.stop();
    if (rec.state !== 'inactive') {
      rec.stop();
    }
  }, []);

  const hasAnyVideoSource = hasScreenStream || (cameraConfig.enabled && hasCameraStream);
  const isRecordingOrPaused = recordingStatus === 'recording' || recordingStatus === 'paused';

  const handleTopPrimaryAction = useCallback(() => {
    if (isRecordingOrPaused) {
      handleStopRecording();
    } else if (hasAnyVideoSource) {
      setActiveView('studio');
      handleStartRecording();
    } else {
      setActiveView('studio');
      void handleSelectCaptureMode('screen');
    }
  }, [
    handleSelectCaptureMode,
    handleStartRecording,
    handleStopRecording,
    hasAnyVideoSource,
    isRecordingOrPaused,
  ]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'r') {
        if (isRecordingOrPaused) handleStopRecording();
        else if (hasAnyVideoSource && recordingStatus === 'idle') handleStartRecording();
      } else if (key === 'p' && isRecordingOrPaused) {
        handlePauseResume();
      } else if (key === 'c') {
        void handleToggleCamera(!cameraConfig.enabled);
      } else if (key === 'm') {
        setAudioConfig((prev) => ({ ...prev, micEnabled: !prev.micEnabled }));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    cameraConfig.enabled,
    handlePauseResume,
    handleStartRecording,
    handleStopRecording,
    handleToggleCamera,
    hasAnyVideoSource,
    isRecordingOrPaused,
    recordingStatus,
  ]);

  const selectedClip = useMemo(
    () => clips.find((c) => c.id === selectedClipId) ?? clips[0] ?? null,
    [clips, selectedClipId]
  );

  const editingSubtitlesClip = useMemo(
    () => clips.find((c) => c.id === editingSubtitlesClipId) ?? null,
    [clips, editingSubtitlesClipId]
  );

  const handleUpdateClipSubtitles = useCallback(
    (clipId: string, subtitles: SubtitleCue[], nextStyle: SubtitleStyleConfig) => {
      setClips((prev) =>
        prev.map((c) => (c.id === clipId ? { ...c, subtitles, subtitleStyle: nextStyle } : c))
      );
    },
    []
  );

  const handleDeleteClip = useCallback((clipId: string) => {
    setClips((prev) => {
      const found = prev.find((c) => c.id === clipId);
      if (found) URL.revokeObjectURL(found.url);
      return prev.filter((c) => c.id !== clipId);
    });
    setSelectedClipId((curr) => (curr === clipId ? null : curr));
    setEditingSubtitlesClipId((curr) => (curr === clipId ? null : curr));
  }, []);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0B0D11] text-slate-100">
      {/* Hidden source video elements used by compositor */}
      <video ref={screenVideoRef} muted playsInline className="hidden" />
      <video ref={cameraVideoRef} muted playsInline className="hidden" />

      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        clipCount={clips.length}
        recordingStatus={recordingStatus}
        hasAnyVideoSource={hasAnyVideoSource}
        onPrimaryAction={handleTopPrimaryAction}
      />

      {studioError && (
        <div className="shrink-0 bg-red-500/10 border-b border-red-500/25 px-6 py-2.5 flex items-center justify-between gap-4 text-xs text-red-200">
          <div className="flex items-center gap-3 flex-wrap">
            <span>{studioError}</span>
            {displayCaptureBlocked && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-semibold whitespace-nowrap transition-colors"
              >
                Abrir en nueva pestaña
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setStudioError(null);
              setDisplayCaptureBlocked(false);
            }}
            className="text-red-200 hover:text-white cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>
      )}

      {whisperNotice && (
        <div className="shrink-0 bg-blue-500/10 border-b border-blue-500/25 px-6 py-2 flex items-center justify-between gap-4 text-xs text-blue-200">
          <span>{whisperNotice}</span>
          <button
            type="button"
            onClick={() => setWhisperNotice(null)}
            className="text-blue-200 hover:text-white cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>
      )}

      {activeView === 'studio' && (
        <main className="flex-1 min-h-0 flex flex-col lg:flex-row">
          <StudioStage
            canvasRef={canvasRef}
            canvasSize={canvasSize}
            screenSize={screenSize}
            hasScreenStream={hasScreenStream}
            hasCameraStream={hasCameraStream}
            captureMode={captureMode}
            isEditingCrop={isEditingCrop}
            setIsEditingCrop={setIsEditingCrop}
            cropRegion={cropRegion}
            onChangeCropRegion={setCropRegion}
            cameraConfig={cameraConfig}
            onChangeCameraConfig={setCameraConfig}
            recordingStatus={recordingStatus}
            elapsedMs={elapsedMs}
            countdownValue={countdownValue}
            countdownEnabled={countdownEnabled}
            onToggleCountdown={() => setCountdownEnabled((v) => !v)}
            fps={fps}
            onChangeFps={setFps}
            resolution={resolution}
            onChangeResolution={setResolution}
            onSelectCaptureMode={handleSelectCaptureMode}
            onStartRecording={handleStartRecording}
            onPauseResume={handlePauseResume}
            onStopRecording={handleStopRecording}
            subtitleStyle={subtitleStyle}
            onChangeSubtitleStyle={setSubtitleStyle}
            liveSubtitleCue={liveSubtitleCue}
          />

          {/* Precision Studio Inspector Sidebar */}
          <aside className="w-full lg:w-[375px] shrink-0 border-t lg:border-t-0 lg:border-l border-white/[0.08] bg-[#12151C] flex flex-col min-h-0">
            <div className="shrink-0 p-2 border-b border-white/[0.08]">
              <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0B0D11]">
                {[
                  { id: 'sources' as const, label: 'Fuentes' },
                  { id: 'mask' as const, label: 'Máscara' },
                  { id: 'subtitles' as const, label: 'Subtítulos' },
                  { id: 'export' as const, label: 'Exportar' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setInspectorTab(tab.id)}
                    className={`py-1.5 px-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      inspectorTab === tab.id
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              {inspectorTab === 'sources' && (
                <SourcesPanel
                  captureMode={captureMode}
                  hasScreenStream={hasScreenStream}
                  hasScreenAudio={hasScreenAudio}
                  screenSize={screenSize}
                  onSelectCaptureMode={handleSelectCaptureMode}
                  onStopScreenShare={stopScreenShare}
                  videoDevices={videoDevices}
                  audioDevices={audioDevices}
                  hasMediaPermission={hasMediaPermission}
                  onRequestPermissionsAndRefresh={handleRequestPermissionsAndRefresh}
                  cameraConfig={cameraConfig}
                  onToggleCamera={handleToggleCamera}
                  onSelectCameraDevice={handleSelectCameraDevice}
                  onToggleMirror={() =>
                    setCameraConfig((prev) => ({ ...prev, mirror: !prev.mirror }))
                  }
                  audioConfig={audioConfig}
                  onChangeAudioConfig={setAudioConfig}
                  onSelectMicDevice={handleSelectMicDevice}
                  micLevel={micLevel}
                  systemLevel={systemLevel}
                  isRecordingOrPaused={isRecordingOrPaused}
                />
              )}

              {inspectorTab === 'mask' && (
                <MaskPanel config={cameraConfig} onChange={setCameraConfig} />
              )}

              {inspectorTab === 'subtitles' && (
                <SubtitlesPanel
                  config={subtitleStyle}
                  onChange={setSubtitleStyle}
                  isListening={isDictationListening}
                  isTestingDictation={isTestingDictation}
                  onToggleTestDictation={handleToggleTestDictation}
                  isRecordingOrPaused={isRecordingOrPaused}
                  liveCueCount={liveCueCount}
                  liveInterimText={liveInterimText}
                />
              )}

              {inspectorTab === 'export' && (
                <ExportPanel
                  clip={selectedClip}
                  onGoToStudio={() => setInspectorTab('sources')}
                  onOpenSubtitleEditor={() => {
                    if (selectedClip) setEditingSubtitlesClipId(selectedClip.id);
                  }}
                />
              )}
            </div>
          </aside>
        </main>
      )}

      {activeView === 'clips' && (
        <ClipsLibrary
          clips={clips}
          onExportClip={(clipId) => {
            setSelectedClipId(clipId);
            setActiveView('studio');
            setInspectorTab('export');
          }}
          onEditSubtitles={(clipId) => {
            setSelectedClipId(clipId);
            setEditingSubtitlesClipId(clipId);
          }}
          onDeleteClip={handleDeleteClip}
          onBackToStudio={() => setActiveView('studio')}
        />
      )}

      {activeView === 'guide' && <GuideView onBackToStudio={() => setActiveView('studio')} />}

      {editingSubtitlesClip && (
        <SubtitleEditorModal
          clip={editingSubtitlesClip}
          onSave={handleUpdateClipSubtitles}
          onClose={() => setEditingSubtitlesClipId(null)}
        />
      )}
    </div>
  );
}
