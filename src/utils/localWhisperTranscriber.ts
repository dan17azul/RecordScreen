import type { SubtitleCue } from '../types/studio';
import { splitTranscriptIntoCues, SUBTITLE_LANGUAGE_OPTIONS } from './subtitleHelpers';

interface WhisperChunk {
  text: string;
  timestamp: [number, number | null];
}

interface WhisperOutput {
  text: string;
  chunks?: WhisperChunk[];
}

type WhisperPipelineFn = (
  audio: Float32Array,
  options?: Record<string, unknown>
) => Promise<WhisperOutput>;

let cachedPipeline: WhisperPipelineFn | null = null;
let loadingPromise: Promise<WhisperPipelineFn> | null = null;

function mapLanguageCodeToWhisper(langCode: string): string {
  const match = SUBTITLE_LANGUAGE_OPTIONS.find((opt) => opt.code === langCode);
  return match?.whisperCode ?? 'spanish';
}

async function decodeAudioBlobToMono16k(blob: Blob): Promise<Float32Array> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const tempCtx = new AudioCtx();

  try {
    const decoded = await tempCtx.decodeAudioData(arrayBuffer);
    const targetSampleRate = 16000;
    const lengthInSamples = Math.max(1, Math.ceil(decoded.duration * targetSampleRate));
    const offline = new OfflineAudioContext(1, lengthInSamples, targetSampleRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    return rendered.getChannelData(0);
  } finally {
    void tempCtx.close();
  }
}

export async function preloadLocalWhisper(
  onProgress?: (statusText: string) => void
): Promise<WhisperPipelineFn> {
  if (cachedPipeline) return cachedPipeline;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    onProgress?.('Cargando motor Whisper local en el navegador...');
    const cdnUrl = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.0/dist/transformers.min.js';
    const transformers = (await import(/* @vite-ignore */ cdnUrl)) as {
      pipeline: (
        task: string,
        model: string,
        opts?: Record<string, unknown>
      ) => Promise<WhisperPipelineFn>;
      env: { allowLocalModels: boolean };
    };

    if (transformers.env) {
      transformers.env.allowLocalModels = false;
    }

    const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;

    const loadWithDevice = async (device: 'webgpu' | 'wasm') => {
      return transformers.pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', {
        device,
        dtype: device === 'webgpu' ? 'fp32' : 'q8',
        progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
          if (info.status === 'progress' && typeof info.progress === 'number') {
            onProgress?.(`Descargando modelo local en caché (${Math.round(info.progress)}%)...`);
          } else if (info.status === 'ready') {
            onProgress?.('Modelo Whisper listo en el navegador');
          }
        },
      });
    };

    let pipe: WhisperPipelineFn;
    try {
      pipe = await loadWithDevice(hasWebGpu ? 'webgpu' : 'wasm');
    } catch {
      pipe = await loadWithDevice('wasm');
    }

    cachedPipeline = pipe;
    return pipe;
  })();

  try {
    return await loadingPromise;
  } catch (err) {
    loadingPromise = null;
    throw err;
  }
}

export async function transcribeBlobWithLocalWhisper(
  blob: Blob,
  languageCode: string,
  maxWordsPerCue: number,
  durationMs: number,
  onProgress?: (statusText: string) => void
): Promise<SubtitleCue[]> {
  const pipe = await preloadLocalWhisper(onProgress);

  onProgress?.('Extrayendo pista de audio a 16 kHz...');
  let audioData: Float32Array;
  try {
    audioData = await decodeAudioBlobToMono16k(blob);
  } catch {
    throw new Error('El clip no contiene una pista de audio decodificable para transcribir.');
  }

  onProgress?.('Transcribiendo audio localmente en tu navegador...');
  const whisperLang = mapLanguageCodeToWhisper(languageCode);

  const output = await pipe(audioData, {
    language: whisperLang,
    task: 'transcribe',
    chunk_length_s: 25,
    stride_length_s: 4,
    return_timestamps: true,
  });

  const chunks = output.chunks ?? [];
  if (chunks.length === 0) {
    const trimmed = (output.text ?? '').trim();
    if (!trimmed) return [];
    return splitTranscriptIntoCues(trimmed, 0, Math.max(1500, durationMs), maxWordsPerCue);
  }

  const allCues: SubtitleCue[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const text = (chunk.text ?? '').trim();
    if (!text) continue;

    const startSec = chunk.timestamp[0] ?? 0;
    const endSec =
      chunk.timestamp[1] ??
      chunks[i + 1]?.timestamp[0] ??
      Math.max(startSec + 1.5, durationMs / 1000);

    const cues = splitTranscriptIntoCues(
      text,
      Math.round(startSec * 1000),
      Math.round(endSec * 1000),
      maxWordsPerCue
    );
    allCues.push(...cues);
  }

  return allCues;
}
