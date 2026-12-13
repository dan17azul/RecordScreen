import type { SubtitleCue, SubtitleStyleConfig, SubtitleWord } from '../types/studio';
import { buildDistributedWords } from './subtitleHelpers';

export interface RenderedSubtitleBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface RenderWordItem {
  text: string;
  width: number;
  startMs: number;
  endMs: number;
  isActive: boolean;
  isPast: boolean;
  globalIdx: number;
}

interface RenderLine {
  words: RenderWordItem[];
  width: number;
}

function hexToRgba(hexOrColor: string, opacity: number): string {
  if (hexOrColor.startsWith('rgba') || hexOrColor.startsWith('rgb')) {
    return hexOrColor;
  }
  const clean = hexOrColor.replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }
  return hexOrColor;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, rad);
  } else {
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }
}

export function findActiveCue(
  cues: SubtitleCue[],
  currentTimeMs: number
): SubtitleCue | null {
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    if (currentTimeMs >= cue.startMs && currentTimeMs <= cue.endMs) {
      return cue;
    }
  }
  return null;
}

export function renderSubtitlesOnCanvas(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  style: SubtitleStyleConfig,
  cue: SubtitleCue | null,
  currentTimeMs: number
): RenderedSubtitleBounds | null {
  if (!style.enabled || !cue || !cue.text.trim()) {
    return null;
  }

  const s = Math.max(0.25, canvasHeight / 1080);
  const fontSizePx = Math.max(12, Math.round(style.fontSize * s));
  const lineHeightPx = fontSizePx * style.lineHeight;
  const maxWidthPx = Math.max(120, canvasWidth * style.maxWidthRatio);

  const rawText = style.uppercase ? cue.text.toUpperCase() : cue.text;
  const sourceWords: SubtitleWord[] =
    cue.words && cue.words.length > 0
      ? cue.words.map((w) => ({
          ...w,
          text: style.uppercase ? w.text.toUpperCase() : w.text,
        }))
      : buildDistributedWords(rawText, cue.startMs, cue.endMs);

  if (sourceWords.length === 0) return null;

  const fontString = `${style.italic ? 'italic ' : ''}${style.fontWeight} ${fontSizePx}px "${style.fontFamily}", "DM Sans", sans-serif`;

  ctx.save();
  ctx.font = fontString;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  if ('letterSpacing' in ctx) {
    (ctx as unknown as { letterSpacing: string }).letterSpacing = `${(style.letterSpacing * s).toFixed(2)}px`;
  }

  const spaceWidth = ctx.measureText(' ').width;
  const elapsedInCue = Math.max(0, currentTimeMs - cue.startMs);
  const cueDuration = Math.max(200, cue.endMs - cue.startMs);
  const cueProgress = Math.max(0, Math.min(1, elapsedInCue / cueDuration));

  // Animation transforms
  let animAlpha = 1;
  let animScale = 1;
  let animOffsetY = 0;

  if (style.animation === 'fade') {
    const inAlpha = Math.min(1, elapsedInCue / 180);
    const outAlpha = Math.min(1, Math.max(0, (cue.endMs - currentTimeMs) / 140));
    animAlpha = Math.min(inAlpha, outAlpha);
  } else if (style.animation === 'pop') {
    const t = Math.min(1, elapsedInCue / 200);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const easeOutBack = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    animScale = 0.82 + 0.18 * easeOutBack;
    animAlpha = Math.min(1, elapsedInCue / 90);
  } else if (style.animation === 'slide-up') {
    const t = Math.min(1, elapsedInCue / 220);
    const eased = 1 - Math.pow(1 - t, 3);
    animOffsetY = (1 - eased) * 26 * s;
    animAlpha = eased;
  } else if (style.animation === 'bounce') {
    const t = Math.min(1, elapsedInCue / 320);
    const bounce = t < 1 ? Math.sin(t * Math.PI * 1.5) * (1 - t) * 14 * s : 0;
    animOffsetY = -Math.abs(bounce);
    animScale = 0.9 + 0.1 * Math.min(1, t * 1.6);
  }

  // Filter words if typewriter animation is selected
  let visibleCount = sourceWords.length;
  if (style.animation === 'typewriter') {
    visibleCount = Math.max(1, Math.ceil(cueProgress * sourceWords.length));
  }

  // Wrap words into lines
  const lines: RenderLine[] = [];
  let currentLine: RenderWordItem[] = [];
  let currentLineWidth = 0;

  for (let i = 0; i < visibleCount; i++) {
    const w = sourceWords[i];
    const measuredW = ctx.measureText(w.text).width;
    const isActive = currentTimeMs >= w.startMs && currentTimeMs <= w.endMs;
    const isPast = currentTimeMs > w.endMs;

    const item: RenderWordItem = {
      text: w.text,
      width: measuredW,
      startMs: w.startMs,
      endMs: w.endMs,
      isActive,
      isPast,
      globalIdx: i,
    };

    const nextWidth = currentLine.length === 0 ? measuredW : currentLineWidth + spaceWidth + measuredW;
    if (currentLine.length > 0 && nextWidth > maxWidthPx) {
      lines.push({ words: currentLine, width: currentLineWidth });
      currentLine = [item];
      currentLineWidth = measuredW;
    } else {
      currentLine.push(item);
      currentLineWidth = nextWidth;
    }
  }
  if (currentLine.length > 0) {
    lines.push({ words: currentLine, width: currentLineWidth });
  }

  if (lines.length === 0) {
    ctx.restore();
    return null;
  }

  const maxLines = Math.max(1, Math.min(5, style.maxLines ?? 2));
  let visibleLines = lines;

  if (lines.length > maxLines) {
    if (cue.id === 'live-interim' || cue.id === 'test-interim') {
      visibleLines = lines.slice(-maxLines);
    } else {
      let targetLineIdx = lines.findIndex((line) => line.words.some((w) => w.isActive));
      if (targetLineIdx === -1) {
        targetLineIdx = lines.findIndex((line) => line.words.some((w) => !w.isPast));
      }
      if (targetLineIdx === -1) {
        targetLineIdx = lines.length - 1;
      }
      const pageStart = Math.floor(targetLineIdx / maxLines) * maxLines;
      visibleLines = lines.slice(pageStart, pageStart + maxLines);
    }
  }

  const blockWidth = Math.max(...visibleLines.map((l) => l.width));
  const blockHeight = visibleLines.length * lineHeightPx;

  const anchorX = canvasWidth * style.x;
  const anchorY = canvasHeight * style.y + animOffsetY;

  const padX = 22 * s;
  const padY = 14 * s;
  const boxLeft = anchorX - blockWidth / 2 - padX;
  const boxTop = anchorY - blockHeight / 2 - padY;
  const boxWidth = blockWidth + padX * 2;
  const boxHeight = blockHeight + padY * 2;

  ctx.globalAlpha = animAlpha;

  // Apply scale transform around subtitle anchor center
  if (animScale !== 1) {
    ctx.translate(anchorX, anchorY);
    ctx.scale(animScale, animScale);
    ctx.translate(-anchorX, -anchorY);
  }

  // Configurable Block Background (0 = 100% transparent by default)
  const bgOpacity = Math.max(0, Math.min(1, style.bgOpacity ?? 0));
  if (bgOpacity > 0) {
    ctx.save();
    ctx.fillStyle = hexToRgba(style.bgColor || '#090D16', bgOpacity);
    drawRoundedRectPath(ctx, boxLeft, boxTop, boxWidth, boxHeight, (style.bgRadius ?? 10) * s);
    ctx.fill();
    ctx.restore();
  }

  const startY = anchorY - blockHeight / 2 + lineHeightPx / 2;

  for (let lineIdx = 0; lineIdx < visibleLines.length; lineIdx++) {
    const line = visibleLines[lineIdx];
    const lineY = startY + lineIdx * lineHeightPx;

    let cursorX = anchorX - line.width / 2;
    if (style.align === 'left') {
      cursorX = anchorX - blockWidth / 2;
    } else if (style.align === 'right') {
      cursorX = anchorX + blockWidth / 2 - line.width;
    }

    for (let wIdx = 0; wIdx < line.words.length; wIdx++) {
      const word = line.words[wIdx];
      const wordX = cursorX;
      const wordCenterX = wordX + word.width / 2;
      const wordScale =
        (style.animation === 'karaoke' || style.highlightMode === 'word-pill') && word.isActive
          ? 1.08
          : 1;

      ctx.save();
      if (wordScale !== 1) {
        ctx.translate(wordCenterX, lineY);
        ctx.scale(wordScale, wordScale);
        ctx.translate(-wordCenterX, -lineY);
      }

      // Word Pill Highlight
      if (style.highlightMode === 'word-pill' && word.isActive && style.highlightOpacity > 0) {
        const pillPadX = 10 * s;
        const pillPadY = 6 * s;
        ctx.save();
        ctx.fillStyle = hexToRgba(style.highlightColor, style.highlightOpacity);
        drawRoundedRectPath(
          ctx,
          wordX - pillPadX,
          lineY - fontSizePx * 0.54 - pillPadY * 0.4,
          word.width + pillPadX * 2,
          fontSizePx * 1.08 + pillPadY * 0.8,
          style.highlightRadius * s
        );
        ctx.fill();
        ctx.restore();
      }

      // 3D Extrusion Effect Layers
      if (style.effect3dEnabled && style.effect3dDepth > 0) {
        const rad = (style.effect3dAngle * Math.PI) / 180;
        const dirX = Math.cos(rad);
        const dirY = Math.sin(rad);
        const layers = Math.max(1, Math.round(style.effect3dDepth * 1.5));

        ctx.save();
        ctx.fillStyle = style.effect3dColor;
        ctx.strokeStyle = style.effect3dColor;
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
        if (style.outlineEnabled && style.outlineWidth > 0) {
          ctx.lineWidth = style.outlineWidth * 2 * s;
        }

        for (let step = layers; step >= 1; step--) {
          const ox = dirX * step * s;
          const oy = dirY * step * s;
          if (style.outlineEnabled && style.outlineWidth > 0) {
            ctx.strokeText(word.text, wordX + ox, lineY + oy);
          }
          ctx.fillText(word.text, wordX + ox, lineY + oy);
        }
        ctx.restore();
      }

      // Shadow / Neon Glow Setup
      if (style.shadowEnabled) {
        ctx.shadowColor = style.shadowColor;
        ctx.shadowBlur = style.shadowBlur * s;
        ctx.shadowOffsetX = style.shadowOffsetX * s;
        ctx.shadowOffsetY = style.shadowOffsetY * s;
      }

      // Outline
      if (style.outlineEnabled && style.outlineWidth > 0) {
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
        ctx.lineWidth = style.outlineWidth * 2 * s;
        ctx.strokeStyle = style.outlineColor;
        ctx.strokeText(word.text, wordX, lineY);
      }

      // Fill (Active word color, Gradient, or Solid)
      const useActiveColor =
        (style.highlightMode === 'word-color' || style.animation === 'karaoke') &&
        word.isActive;

      if (useActiveColor) {
        ctx.fillStyle = style.activeWordColor;
      } else if (style.fillMode === 'gradient') {
        const gradRad = (style.gradientAngle * Math.PI) / 180;
        const gx = Math.cos(gradRad) * (word.width / 2);
        const gy = Math.sin(gradRad) * (fontSizePx / 2);
        const grad = ctx.createLinearGradient(
          wordCenterX - gx,
          lineY - gy,
          wordCenterX + gx,
          lineY + gy
        );
        grad.addColorStop(0, style.gradientStart);
        grad.addColorStop(1, style.gradientEnd);
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = style.textColor;
      }

      // Avoid double-blurring fill if outline already cast shadow
      if (style.outlineEnabled && style.outlineWidth > 0 && style.shadowEnabled) {
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      }

      ctx.fillText(word.text, wordX, lineY);
      ctx.restore();

      cursorX += word.width + spaceWidth;
    }
  }

  ctx.restore();

  return {
    x: boxLeft,
    y: boxTop,
    width: boxWidth,
    height: boxHeight,
  };
}
