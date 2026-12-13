export type CaptureMode = 'screen' | 'window' | 'custom-area' | 'camera-only';

export type RecordingStatus = 'idle' | 'countdown' | 'recording' | 'paused';

export type CameraMaskShape =
  | 'circle'
  | 'rounded-rect'
  | 'hexagon'
  | 'octagon'
  | 'diamond'
  | 'triangle'
  | 'star'
  | 'polygon';

export type CameraAspectRatio = '1:1' | '4:3' | '16:9';

export interface CameraOverlayConfig {
  enabled: boolean;
  deviceId: string;
  maskShape: CameraMaskShape;
  aspectRatio: CameraAspectRatio;
  cornerRadius: number; // 0 to 50 (% of half min dimension)
  polygonSides: number; // 3 to 12
  polygonRotation: number; // 0 to 360 degrees
  vertexSmoothness: number; // 0 to 30 (% vertex rounding)
  starInnerRatio: number; // 0.3 to 0.75
  x: number; // normalized center X (0..1)
  y: number; // normalized center Y (0..1)
  widthRatio: number; // normalized width relative to output canvas width (0.10..0.75)
  opacity: number; // 0.1..1
  mirror: boolean;
  borderWidth: number; // 0..10 px at 1080p scale
  borderColor: string;
}

export interface CropRegion {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0.05..1
  height: number; // normalized 0.05..1
}

export interface AudioConfig {
  micEnabled: boolean;
  micDeviceId: string;
  micVolume: number; // 0..1.5
  systemAudioEnabled: boolean;
  systemVolume: number; // 0..1.5
  monitorMic: boolean;
}

export type ResolutionPreset = 'native' | '1080p' | '720p';
export type FrameRateOption = 30 | 60;

export type ExportFormat = 'mp4' | 'webm' | 'mov' | 'mkv' | 'gif';
export type ExportQuality = 'high' | 'balanced' | 'compact';

export type TranscriptionEngine = 'web-speech' | 'whisper-local';

export type SubtitlePositionPreset =
  | 'bottom-center'
  | 'middle-center'
  | 'top-center'
  | 'bottom-left'
  | 'bottom-right'
  | 'custom';

export type SubtitleHighlightMode = 'none' | 'word-pill' | 'word-color';

export type SubtitleAnimation =
  | 'none'
  | 'fade'
  | 'pop'
  | 'slide-up'
  | 'typewriter'
  | 'karaoke'
  | 'bounce';

export type SubtitleFillMode = 'solid' | 'gradient';

export interface SubtitleWord {
  text: string;
  startMs: number;
  endMs: number;
}

export interface SubtitleCue {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
  words?: SubtitleWord[];
}

export interface SubtitleStyleConfig {
  enabled: boolean;
  engine: TranscriptionEngine;
  language: string;
  maxWordsPerCue: number;
  maxLines: number; // 1..5, default 2
  showLivePreviewSample: boolean;

  // Position & Layout
  positionPreset: SubtitlePositionPreset;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  align: 'left' | 'center' | 'right';
  maxWidthRatio: number; // 0.35..0.95

  // Typography
  fontFamily: string;
  fontSize: number; // px at 1080p height reference (20..96)
  fontWeight: 400 | 600 | 700 | 800;
  italic: boolean;
  uppercase: boolean;
  letterSpacing: number; // px (-2..12)
  lineHeight: number; // multiplier (1.0..1.7)

  // Color & Gradient
  fillMode: SubtitleFillMode;
  textColor: string;
  gradientStart: string;
  gradientEnd: string;
  gradientAngle: number; // 0..360 deg

  // Outline
  outlineEnabled: boolean;
  outlineColor: string;
  outlineWidth: number; // 0..12

  // Shadow & Glow
  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlur: number; // 0..32
  shadowOffsetX: number; // -16..16
  shadowOffsetY: number; // -16..16

  // 3D Extrusion Effect
  effect3dEnabled: boolean;
  effect3dColor: string;
  effect3dDepth: number; // 1..12
  effect3dAngle: number; // 0..360 deg

  // Block Background (default 0 = 100% transparent)
  bgColor: string;
  bgOpacity: number; // 0..1 (0 = transparent)
  bgRadius: number; // 0..24

  // Active Word Highlight
  highlightMode: SubtitleHighlightMode;
  highlightColor: string;
  highlightOpacity: number; // 0..1
  highlightRadius: number; // 0..24
  activeWordColor: string;

  // Animation
  animation: SubtitleAnimation;
}

export interface RecordingClip {
  id: string;
  name: string;
  blob: Blob;
  url: string;
  mimeType: string;
  sourceExt: 'webm' | 'mp4';
  durationMs: number;
  width: number;
  height: number;
  createdAt: number;
  thumbnailUrl: string | null;
  subtitles: SubtitleCue[];
  subtitleStyle: SubtitleStyleConfig;
}

export type InspectorTab = 'sources' | 'mask' | 'subtitles' | 'export';
export type WorkspaceView = 'studio' | 'clips' | 'guide';
