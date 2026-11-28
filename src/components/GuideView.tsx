interface GuideViewProps {
  onBackToStudio: () => void;
}

const SHORTCUTS = [
  { key: 'R', action: 'Iniciar o detener la grabación actual' },
  { key: 'P', action: 'Pausar o reanudar la grabación en curso' },
  { key: 'C', action: 'Activar o desactivar la cámara web sobre el lienzo' },
  { key: 'M', action: 'Silenciar o activar el micrófono' },
];

export function GuideView({ onBackToStudio }: GuideViewProps) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#0B0D11] p-6 lg:p-10">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div>
            <h1 className="text-xl font-semibold text-slate-100">Atajos y guía rápida</h1>
            <p className="text-sm text-slate-400 mt-1">
              Referencia práctica para capturar audio del sistema, recortar áreas y exportar videos.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToStudio}
            className="px-4 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-slate-100 whitespace-nowrap cursor-pointer"
          >
            Volver al estudio
          </button>
        </div>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-200">Atajos de teclado</h2>
          <div className="border border-white/[0.08] bg-[#12151C] rounded-lg divide-y divide-white/[0.07]">
            {SHORTCUTS.map((row) => (
              <div key={row.key} className="px-4 py-3 flex items-center justify-between gap-4">
                <span className="text-sm text-slate-300">{row.action}</span>
                <kbd className="px-2.5 py-1 rounded bg-[#0B0D11] border border-white/[0.12] font-mono text-xs text-slate-200">
                  {row.key}
                </kbd>
              </div>
            ))}
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="border border-white/[0.08] bg-[#12151C] rounded-lg p-5 space-y-2">
            <h3 className="text-sm font-semibold text-slate-100">01. Audio del equipo y micrófono</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Al compartir pantalla o pestaña en Chrome o Edge, activa la casilla «Compartir también el audio» en la ventana del navegador. Ambos canales se mezclan en tiempo real con controles de volumen independientes.
            </p>
          </div>

          <div className="border border-white/[0.08] bg-[#12151C] rounded-lg p-5 space-y-2">
            <h3 className="text-sm font-semibold text-slate-100">02. Máscaras y cámara flotante</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Arrastra la cámara directamente sobre el lienzo para ubicarla en cualquier posición, tira de sus esquinas para redimensionarla y personaliza su forma, redondez, lados del polígono y opacidad desde la pestaña Máscara cámara.
            </p>
          </div>

          <div className="border border-white/[0.08] bg-[#12151C] rounded-lg p-5 space-y-2">
            <h3 className="text-sm font-semibold text-slate-100">03. Área personalizada</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Elige «Área» para seleccionar una región exacta de tu pantalla o ventana. Puedes usar proporciones predefinidas (16:9, 9:16, 4:3, 1:1) o ajuste libre antes de pulsar «Aplicar área».
            </p>
          </div>

          <div className="border border-white/[0.08] bg-[#12151C] rounded-lg p-5 space-y-2">
            <h3 className="text-sm font-semibold text-slate-100">04. Exportación multiformato</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Convierte tus grabaciones directamente a MP4 (H.264), WebM (VP9), MOV (QuickTime), MKV o GIF animado eligiendo la calidad final desde la pestaña Exportar.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
