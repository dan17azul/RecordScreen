import type { CameraAspectRatio, CameraMaskShape, CameraOverlayConfig } from '../types/studio';
import { buildMaskSvgPath } from '../utils/maskGeometry';

interface MaskPanelProps {
  config: CameraOverlayConfig;
  onChange: (updater: (prev: CameraOverlayConfig) => CameraOverlayConfig) => void;
}

const SHAPE_OPTIONS: Array<{ id: CameraMaskShape; label: string }> = [
  { id: 'circle', label: 'Circular' },
  { id: 'rounded-rect', label: 'Cuadrada' },
  { id: 'hexagon', label: 'Hexágono' },
  { id: 'octagon', label: 'Octágono' },
  { id: 'diamond', label: 'Rombo' },
  { id: 'triangle', label: 'Triángulo' },
  { id: 'star', label: 'Estrella' },
  { id: 'polygon', label: 'Polígono' },
];

const BORDER_COLORS = [
  { label: 'Blanco', value: '#F8FAFC' },
  { label: 'Carbón', value: '#0F172A' },
  { label: 'Rojo', value: '#EF4444' },
  { label: 'Azul', value: '#3B82F6' },
  { label: 'Ámbar', value: '#F59E0B' },
];

export function MaskPanel({ config, onChange }: MaskPanelProps) {
  const isPolygonLike =
    config.maskShape === 'polygon' ||
    config.maskShape === 'star' ||
    config.maskShape === 'hexagon' ||
    config.maskShape === 'octagon' ||
    config.maskShape === 'diamond' ||
    config.maskShape === 'triangle';

  return (
    <div className="divide-y divide-white/[0.07]">
      {/* Shape Selector Grid */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-200">Máscara de cámara</h2>
          {!config.enabled && (
            <button
              type="button"
              onClick={() => onChange((prev) => ({ ...prev, enabled: true }))}
              className="text-xs text-red-400 hover:text-red-300 cursor-pointer"
            >
              Activar cámara
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-2">
          {SHAPE_OPTIONS.map((shape) => {
            const active = config.maskShape === shape.id;
            const pathD = buildMaskSvgPath(shape.id, 32);
            return (
              <button
                key={shape.id}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, maskShape: shape.id }))}
                className={`flex flex-col items-center gap-1.5 py-2 px-1 rounded-lg border text-[11px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-white/[0.11] border-white/30 text-white font-medium'
                    : 'bg-[#0B0D11] border-white/[0.07] text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
                }`}
              >
                <svg width="24" height="24" viewBox="0 0 32 32" className="shrink-0">
                  <path
                    d={pathD}
                    fill={active ? 'rgba(248,250,252,0.22)' : 'rgba(148,163,184,0.12)'}
                    stroke={active ? '#F8FAFC' : '#94A3B8'}
                    strokeWidth="1.75"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="truncate max-w-full">{shape.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Shape Geometry Sliders */}
      <div className="p-4 space-y-3.5">
        <h3 className="text-xs font-semibold text-slate-200">Geometría de máscara</h3>

        {config.maskShape === 'rounded-rect' && (
          <>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Proporción</span>
                <div className="flex items-center gap-1 p-0.5 bg-[#0B0D11] rounded border border-white/[0.08]">
                  {(['1:1', '4:3', '16:9'] as CameraAspectRatio[]).map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => onChange((prev) => ({ ...prev, aspectRatio: ratio }))}
                      className={`px-2 py-0.5 text-[11px] font-mono rounded cursor-pointer ${
                        config.aspectRatio === ratio
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Redondez de esquinas</span>
                <span className="font-mono tabular-nums text-slate-200">{config.cornerRadius}%</span>
              </div>
              <input
                type="range"
                aria-label="Redondez de esquinas"
                min={0}
                max={50}
                step={1}
                value={config.cornerRadius}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, cornerRadius: Number(e.target.value) }))
                }
                className="w-full studio-slider"
              />
            </div>
          </>
        )}

        {(config.maskShape === 'polygon' || config.maskShape === 'star') && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">
                {config.maskShape === 'star' ? 'Puntas de estrella' : 'Número de lados'}
              </span>
              <span className="font-mono tabular-nums text-slate-200">{config.polygonSides}</span>
            </div>
            <input
              type="range"
              aria-label="Número de lados"
              min={config.maskShape === 'star' ? 4 : 3}
              max={config.maskShape === 'star' ? 10 : 12}
              step={1}
              value={config.polygonSides}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, polygonSides: Number(e.target.value) }))
              }
              className="w-full studio-slider"
            />
          </div>
        )}

        {config.maskShape === 'star' && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Profundidad de puntas</span>
              <span className="font-mono tabular-nums text-slate-200">
                {Math.round(config.starInnerRatio * 100)}%
              </span>
            </div>
            <input
              type="range"
              aria-label="Profundidad de puntas"
              min={0.25}
              max={0.75}
              step={0.01}
              value={config.starInnerRatio}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, starInnerRatio: Number(e.target.value) }))
              }
              className="w-full studio-slider"
            />
          </div>
        )}

        {isPolygonLike && (
          <>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Rotación</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {config.polygonRotation}°
                </span>
              </div>
              <input
                type="range"
                aria-label="Rotación del polígono"
                min={0}
                max={360}
                step={1}
                value={config.polygonRotation}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, polygonRotation: Number(e.target.value) }))
                }
                className="w-full studio-slider"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Suavizado de vértices</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {config.vertexSmoothness}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Suavizado de vértices"
                min={0}
                max={35}
                step={1}
                value={config.vertexSmoothness}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, vertexSmoothness: Number(e.target.value) }))
                }
                className="w-full studio-slider"
              />
            </div>
          </>
        )}

        {config.maskShape === 'circle' && (
          <p className="text-xs text-slate-500">
            Máscara circular perfecta. Arrastra las esquinas sobre el lienzo para redimensionar.
          </p>
        )}
      </div>

      {/* Opacity, Size & Border */}
      <div className="p-4 space-y-3.5">
        <h3 className="text-xs font-semibold text-slate-200">Opacidad, tamaño y borde</h3>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Opacidad</span>
            <span className="font-mono tabular-nums text-slate-200">
              {Math.round(config.opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            aria-label="Opacidad de la cámara"
            min={0.1}
            max={1}
            step={0.02}
            value={config.opacity}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, opacity: Number(e.target.value) }))
            }
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Tamaño en pantalla</span>
            <span className="font-mono tabular-nums text-slate-200">
              {Math.round(config.widthRatio * 100)}%
            </span>
          </div>
          <input
            type="range"
            aria-label="Tamaño de cámara"
            min={0.1}
            max={0.75}
            step={0.01}
            value={config.widthRatio}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, widthRatio: Number(e.target.value) }))
            }
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Grosor del borde</span>
            <span className="font-mono tabular-nums text-slate-200">{config.borderWidth} px</span>
          </div>
          <input
            type="range"
            aria-label="Grosor del borde"
            min={0}
            max={10}
            step={1}
            value={config.borderWidth}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, borderWidth: Number(e.target.value) }))
            }
            className="w-full studio-slider"
          />
        </div>

        {config.borderWidth > 0 && (
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-slate-400">Color del borde</span>
            <div className="flex items-center gap-1.5">
              {BORDER_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  onClick={() => onChange((prev) => ({ ...prev, borderColor: c.value }))}
                  className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                    config.borderColor === c.value
                      ? 'scale-110 ring-2 ring-white/70 border-transparent'
                      : 'border-white/25'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Quick Position Snap */}
      <div className="p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-200">Posición rápida</span>
          <span className="text-[11px] text-slate-500">o arrastra libremente</span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {[
            { label: 'Sup. Izq', x: 0.14, y: 0.18 },
            { label: 'Sup. Centro', x: 0.5, y: 0.18 },
            { label: 'Sup. Der', x: 0.86, y: 0.18 },
            { label: 'Inf. Izq', x: 0.14, y: 0.8 },
            { label: 'Centro', x: 0.5, y: 0.5 },
            { label: 'Inf. Der', x: 0.86, y: 0.8 },
          ].map((pos) => (
            <button
              key={pos.label}
              type="button"
              onClick={() => onChange((prev) => ({ ...prev, x: pos.x, y: pos.y }))}
              className="px-2 py-1.5 rounded bg-[#0B0D11] border border-white/[0.08] hover:bg-white/[0.06] text-[11px] text-slate-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              {pos.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
