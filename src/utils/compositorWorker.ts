export function createTickerWorker(fps: number, onTick: () => void): { stop: () => void; setFps: (nextFps: number) => void } {
  const workerCode = `
    let intervalId = null;
    self.onmessage = function(e) {
      if (e.data && e.data.type === 'start') {
        if (intervalId) clearInterval(intervalId);
        const ms = Math.max(10, Math.round(1000 / (e.data.fps || 30)));
        intervalId = setInterval(() => {
          self.postMessage('tick');
        }, ms);
      } else if (e.data && e.data.type === 'stop') {
        if (intervalId) {
          clearInterval(intervalId);
          intervalId = null;
        }
      }
    };
  `;

  const blob = new Blob([workerCode], { type: 'application/javascript' });
  const workerUrl = URL.createObjectURL(blob);
  const worker = new Worker(workerUrl);

  worker.onmessage = () => {
    onTick();
  };

  worker.postMessage({ type: 'start', fps });

  return {
    setFps(nextFps: number) {
      worker.postMessage({ type: 'start', fps: nextFps });
    },
    stop() {
      worker.postMessage({ type: 'stop' });
      worker.terminate();
      URL.revokeObjectURL(workerUrl);
    },
  };
}
