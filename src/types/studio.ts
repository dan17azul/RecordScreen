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
}

export type InspectorTab = 'sources' | 'mask' | 'export';
export type WorkspaceView = 'studio' | 'clips' | 'guide';
