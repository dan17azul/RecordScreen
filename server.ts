import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';

const PORT = Number(process.env.PORT) || 3000;
const MAX_UPLOAD_BYTES = 1024 * 1024 * 1024; // 1 GB

type TargetFormat = 'mp4' | 'webm' | 'mov' | 'mkv' | 'gif';
type ExportQuality = 'high' | 'balanced' | 'compact';

const ALLOWED_FORMATS = new Set<TargetFormat>(['mp4', 'webm', 'mov', 'mkv', 'gif']);
const ALLOWED_QUALITIES = new Set<ExportQuality>(['high', 'balanced', 'compact']);
const ALLOWED_SOURCE_EXTS = new Set(['webm', 'mp4', 'mkv']);

const MIME_BY_FORMAT: Record<TargetFormat, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  gif: 'image/gif',
};

function sanitizeFilenameBase(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9_\-\s.]/g, '')
    .trim()
    .replace(/\s+/g, '-');
  return cleaned.length > 0 ? cleaned.slice(0, 80) : 'grabacion-cromastudio';
}

function buildFfmpegArgs(
  inputPath: string,
  outputPath: string,
  format: TargetFormat,
  quality: ExportQuality
): string[] {
  const crfMap: Record<ExportQuality, { x264: string; vp9: string; gifFps: string; gifScale: string }> = {
    high: { x264: '18', vp9: '24', gifFps: '15', gifScale: '960' },
    balanced: { x264: '23', vp9: '31', gifFps: '12', gifScale: '720' },
    compact: { x264: '28', vp9: '38', gifFps: '10', gifScale: '540' },
  };

  const preset = quality === 'high' ? 'fast' : quality === 'balanced' ? 'veryfast' : 'ultrafast';
  const q = crfMap[quality];

  if (format === 'gif') {
    return [
      '-y',
      '-threads',
      '0',
      '-i',
      inputPath,
      '-vf',
      `fps=${q.gifFps},scale='min(${q.gifScale},iw)':-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3`,
      '-loop',
      '0',
      outputPath,
    ];
  }

  if (format === 'webm') {
    return [
      '-y',
      '-threads',
      '0',
      '-i',
      inputPath,
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v',
      'libvpx-vp9',
      '-crf',
      q.vp9,
      '-b:v',
      '0',
      '-deadline',
      'realtime',
      '-row-mt',
      '1',
      '-cpu-used',
      quality === 'high' ? '4' : '6',
      '-c:a',
      'libopus',
      '-b:a',
      quality === 'compact' ? '96k' : '128k',
      outputPath,
    ];
  }

  if (format === 'mkv') {
    return [
      '-y',
      '-threads',
      '0',
      '-i',
      inputPath,
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v',
      'libx264',
      '-preset',
      preset,
      '-crf',
      q.x264,
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'libopus',
      '-b:a',
      quality === 'compact' ? '96k' : '160k',
      outputPath,
    ];
  }

  // mp4 & mov
  const extraFlags = format === 'mp4' ? ['-movflags', '+faststart'] : [];
  return [
    '-y',
    '-threads',
    '0',
    '-i',
    inputPath,
    '-vf',
    'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-c:v',
    'libx264',
    '-preset',
    preset,
    '-crf',
    q.x264,
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    quality === 'compact' ? '128k' : '192k',
    ...extraFlags,
    outputPath,
  ];
}

async function safeUnlink(filePath: string): Promise<void> {
  try {
    await fs.promises.unlink(filePath);
  } catch {
    // ignore missing file
  }
}

async function startServer() {
  const app = express();

  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=*, microphone=*, display-capture=*');
    next();
  });

  app.get('/api/capabilities', (_req: Request, res: Response) => {
    res.json({
      transcoderAvailable: true,
      formats: ['mp4', 'webm', 'mov', 'mkv', 'gif'],
    });
  });

  app.post('/api/transcode', async (req: Request, res: Response) => {
    const rawFormat = String(req.query.format ?? 'mp4').toLowerCase() as TargetFormat;
    const rawQuality = String(req.query.quality ?? 'balanced').toLowerCase() as ExportQuality;
    const rawSourceExt = String(req.query.sourceExt ?? 'webm').toLowerCase();
    const rawFilename = String(req.query.filename ?? 'grabacion-cromastudio');

    if (!ALLOWED_FORMATS.has(rawFormat)) {
      res.status(400).json({ error: 'Formato de exportación no soportado.' });
      return;
    }
    if (!ALLOWED_QUALITIES.has(rawQuality)) {
      res.status(400).json({ error: 'Nivel de calidad no válido.' });
      return;
    }
    const sourceExt = ALLOWED_SOURCE_EXTS.has(rawSourceExt) ? rawSourceExt : 'webm';
    const baseName = sanitizeFilenameBase(rawFilename);

    const jobId = randomUUID();
    const tmpDir = os.tmpdir();
    const inputPath = path.join(tmpDir, `croma-in-${jobId}.${sourceExt}`);
    const outputPath = path.join(tmpDir, `croma-out-${jobId}.${rawFormat}`);

    let bytesReceived = 0;
    let aborted = false;

    const writeStream = fs.createWriteStream(inputPath);

    const cleanup = () => {
      void safeUnlink(inputPath);
      void safeUnlink(outputPath);
    };

    req.on('aborted', () => {
      aborted = true;
      writeStream.destroy();
      cleanup();
    });

    try {
      await new Promise<void>((resolve, reject) => {
        req.on('data', (chunk: Buffer) => {
          bytesReceived += chunk.length;
          if (bytesReceived > MAX_UPLOAD_BYTES) {
            aborted = true;
            req.destroy(new Error('El archivo excede el límite permitido de 1 GB.'));
          }
        });
        req.on('error', reject);
        writeStream.on('error', reject);
        writeStream.on('finish', resolve);
        req.pipe(writeStream);
      });

      if (aborted || bytesReceived === 0) {
        cleanup();
        if (!res.headersSent) {
          res.status(400).json({ error: 'No se recibieron datos de video válidos.' });
        }
        return;
      }

      const ffmpegArgs = buildFfmpegArgs(inputPath, outputPath, rawFormat, rawQuality);

      await new Promise<void>((resolve, reject) => {
        const proc = spawn('ffmpeg', ffmpegArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
        let stderr = '';

        proc.stderr.on('data', (chunk: Buffer) => {
          stderr += chunk.toString();
          if (stderr.length > 8000) {
            stderr = stderr.slice(-8000);
          }
        });

        proc.on('error', (err) => {
          reject(new Error(`No se pudo iniciar FFmpeg: ${err.message}`));
        });

        proc.on('close', (code) => {
          if (code === 0) {
            resolve();
          } else {
            reject(new Error(`Error de FFmpeg (código ${code}): ${stderr.slice(-400)}`));
          }
        });
      });

      const stat = await fs.promises.stat(outputPath);
      res.setHeader('Content-Type', MIME_BY_FORMAT[rawFormat]);
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.${rawFormat}"`);

      const readStream = fs.createReadStream(outputPath);
      readStream.on('close', cleanup);
      readStream.on('error', () => {
        cleanup();
        if (!res.headersSent) {
          res.status(500).json({ error: 'Error al leer el archivo convertido.' });
        }
      });
      readStream.pipe(res);
    } catch (err) {
      cleanup();
      if (!res.headersSent) {
        const message = err instanceof Error ? err.message : 'Error interno durante la conversión.';
        res.status(500).json({ error: message });
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CromaStudio listo en http://localhost:${PORT}`);
  });
}

startServer();
