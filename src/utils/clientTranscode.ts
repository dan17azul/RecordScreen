import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import type { ExportFormat, ExportQuality } from '../types/studio';

let ffmpegInstance: FFmpeg | null = null;
let loadPromise: Promise<FFmpeg> | null = null;

const CORE_BASE_URL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';

const MIME_BY_FORMAT: Record<ExportFormat, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  gif: 'image/gif',
};

async function getLoadedFfmpeg(onProgress?: (pct: number) => void): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegInstance.loaded) {
    return ffmpegInstance;
  }
  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = (async () => {
    const ffmpeg = new FFmpeg();
    ffmpeg.on('progress', ({ progress }) => {
      if (onProgress && Number.isFinite(progress)) {
        onProgress(Math.max(0, Math.min(99, Math.round(progress * 100))));
      }
    });

    await ffmpeg.load({
      coreURL: await toBlobURL(`${CORE_BASE_URL}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${CORE_BASE_URL}/ffmpeg-core.wasm`, 'application/wasm'),
    });

    ffmpegInstance = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await loadPromise;
  } catch (err) {
    loadPromise = null;
    throw err;
  }
}

export async function transcodeInBrowser(
  blob: Blob,
  sourceExt: 'webm' | 'mp4',
  format: ExportFormat,
  quality: ExportQuality,
  onProgress?: (pct: number) => void
): Promise<Blob> {
  const ffmpeg = await getLoadedFfmpeg(onProgress);

  const inputName = `input.${sourceExt}`;
  const outputName = `output.${format}`;

  await ffmpeg.writeFile(inputName, await fetchFile(blob));

  const crfX264 = quality === 'high' ? '20' : quality === 'balanced' ? '24' : '29';
  const preset = quality === 'high' ? 'fast' : 'ultrafast';

  let args: string[] = [];

  if (format === 'gif') {
    const fps = quality === 'high' ? '14' : quality === 'balanced' ? '11' : '8';
    const scaleW = quality === 'high' ? '800' : quality === 'balanced' ? '640' : '480';
    args = [
      '-i',
      inputName,
      '-vf',
      `fps=${fps},scale='min(${scaleW},iw)':-1:flags=lanczos`,
      '-loop',
      '0',
      outputName,
    ];
  } else if (format === 'webm') {
    const crfVp8 = quality === 'high' ? '10' : quality === 'balanced' ? '18' : '26';
    args = [
      '-i',
      inputName,
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v',
      'libvpx',
      '-crf',
      crfVp8,
      '-b:v',
      quality === 'high' ? '3M' : quality === 'balanced' ? '1.8M' : '900k',
      '-deadline',
      'realtime',
      '-cpu-used',
      '5',
      '-c:a',
      'libvorbis',
      outputName,
    ];
  } else if (format === 'mkv') {
    args = [
      '-i',
      inputName,
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v',
      'libx264',
      '-preset',
      preset,
      '-crf',
      crfX264,
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      outputName,
    ];
  } else {
    // mp4 & mov
    args = [
      '-i',
      inputName,
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v',
      'libx264',
      '-preset',
      preset,
      '-crf',
      crfX264,
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      ...(format === 'mp4' ? ['-movflags', '+faststart'] : []),
      outputName,
    ];
  }

  try {
    const exitCode = await ffmpeg.exec(args);
    if (exitCode !== 0) {
      throw new Error(`FFmpeg WebAssembly finalizó con código ${exitCode}`);
    }
    const data = await ffmpeg.readFile(outputName);
    const bytes = data instanceof Uint8Array ? new Uint8Array(data) : new TextEncoder().encode(String(data));
    return new Blob([bytes], { type: MIME_BY_FORMAT[format] });
  } finally {
    try {
      await ffmpeg.deleteFile(inputName);
    } catch {
      // ignore
    }
    try {
      await ffmpeg.deleteFile(outputName);
    } catch {
      // ignore
    }
  }
}
