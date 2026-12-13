import type { RecordingClip, SubtitleStyleConfig } from '../types/studio';
import { createTickerWorker } from './compositorWorker';
import { selectSupportedRecorderMimeType } from './formatters';
import { findActiveCue, renderSubtitlesOnCanvas } from './subtitleRenderer';

export async function burnSubtitlesIntoVideo(
  clip: RecordingClip,
  styleOverride?: SubtitleStyleConfig,
  onProgress?: (pct: number) => void,
  preferredExt: 'webm' | 'mp4' = 'webm'
): Promise<{ blob: Blob; ext: 'webm' | 'mp4'; mimeType: string }> {
  const style = styleOverride ?? clip.subtitleStyle;
  const cues = clip.subtitles;

  const video = document.createElement('video');
  video.src = clip.url;
  video.playsInline = true;
  video.preload = 'auto';

  await new Promise<void>((resolve, reject) => {
    video.onloadeddata = () => resolve();
    video.onerror = () => reject(new Error('No se pudo cargar el video para incrustar subtítulos.'));
  });

  const width = video.videoWidth || clip.width || 1280;
  const height = video.videoHeight || clip.height || 720;
  const durationSec =
    Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : Math.max(0.5, clip.durationMs / 1000);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo de exportación.');
  }

  // Ensure Google fonts are loaded before rendering frames
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx({ sampleRate: 48000 });
  const audioDest = audioCtx.createMediaStreamDestination();

  // Keepalive silent clock ensures MediaRecorder finishes cleanly even on silent clips
  const keepAliveOsc = audioCtx.createOscillator();
  const keepAliveGain = audioCtx.createGain();
  keepAliveGain.gain.value = 0;
  keepAliveOsc.connect(keepAliveGain);
  keepAliveGain.connect(audioDest);
  keepAliveOsc.start();

  // Route video audio into MediaStreamDestination (muted from user speakers)
  try {
    const mediaSource = audioCtx.createMediaElementSource(video);
    mediaSource.connect(audioDest);
  } catch {
    // Ignore if video has no audio track
  }

  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...audioDest.stream.getAudioTracks(),
  ]);

  const { mimeType, ext } = selectSupportedRecorderMimeType(preferredExt);
  const videoBitsPerSecond = height >= 1080 ? 6_000_000 : 4_000_000;

  const recorder = mimeType
    ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond })
    : new MediaRecorder(combinedStream, { videoBitsPerSecond });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  let finished = false;
  let rafId = 0;
  let lastDrawTs = 0;

  const drawFrame = () => {
    ctx.drawImage(video, 0, 0, width, height);
    const currentMs = video.currentTime * 1000;
    const activeCue = findActiveCue(cues, currentMs);
    renderSubtitlesOnCanvas(ctx, width, height, style, activeCue, currentMs);

    if (onProgress && durationSec > 0) {
      const pct = Math.min(99, Math.max(0, Math.round((video.currentTime / durationSec) * 100)));
      onProgress(pct);
    }
  };

  const worker = createTickerWorker(30, () => {
    if (!finished && document.hidden) {
      drawFrame();
    }
  });

  const renderLoop = (now: number) => {
    if (finished) return;
    if (!document.hidden && now - lastDrawTs >= 31) {
      lastDrawTs = now;
      drawFrame();
    }
    rafId = requestAnimationFrame(renderLoop);
  };

  const stopPromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      const outType = recorder.mimeType || mimeType || 'video/webm';
      resolve(new Blob(chunks, { type: outType }));
    };
  });

  try {
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }
    video.currentTime = 0;
    drawFrame();
    recorder.start(250);
    rafId = requestAnimationFrame(renderLoop);

    await video.play();

    await new Promise<void>((resolve) => {
      video.onended = () => resolve();
    });

    // Draw final frame cleanly
    drawFrame();
    finished = true;
    cancelAnimationFrame(rafId);
    worker.stop();

    if (recorder.state !== 'inactive') {
      recorder.stop();
    }

    const bakedBlob = await stopPromise;
    onProgress?.(100);

    return {
      blob: bakedBlob,
      ext,
      mimeType: bakedBlob.type,
    };
  } finally {
    finished = true;
    cancelAnimationFrame(rafId);
    worker.stop();
    video.pause();
    video.src = '';
    keepAliveOsc.stop();
    void audioCtx.close();
  }
}
