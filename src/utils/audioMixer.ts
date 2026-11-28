export class StudioAudioMixer {
  private ctx: AudioContext | null = null;
  private destination: MediaStreamAudioDestinationNode | null = null;
  private keepAliveGain: GainNode | null = null;

  private micSource: MediaStreamAudioSourceNode | null = null;
  private micGain: GainNode | null = null;
  private micAnalyser: AnalyserNode | null = null;

  private sysSource: MediaStreamAudioSourceNode | null = null;
  private sysGain: GainNode | null = null;
  private sysAnalyser: AnalyserNode | null = null;

  private monitorConnected = false;
  private micBuffer = new Uint8Array(256);
  private sysBuffer = new Uint8Array(256);

  ensureInitialized(): MediaStream {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ sampleRate: 48000 });
      this.destination = this.ctx.createMediaStreamDestination();

      // Silent keepalive oscillator keeps MediaRecorder audio clock ticking cleanly even when muted
      const osc = this.ctx.createOscillator();
      this.keepAliveGain = this.ctx.createGain();
      this.keepAliveGain.gain.value = 0;
      osc.connect(this.keepAliveGain);
      this.keepAliveGain.connect(this.destination);
      osc.start();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    return this.destination!.stream;
  }

  getMixedStream(): MediaStream {
    return this.ensureInitialized();
  }

  setMicStream(stream: MediaStream | null, enabled: boolean, volume: number, monitor: boolean): void {
    this.ensureInitialized();
    if (!this.ctx || !this.destination) return;

    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore
      }
      this.micSource = null;
    }

    if (!this.micGain) {
      this.micGain = this.ctx.createGain();
      this.micAnalyser = this.ctx.createAnalyser();
      this.micAnalyser.fftSize = 256;
      this.micGain.connect(this.micAnalyser);
      this.micGain.connect(this.destination);
    }

    this.micGain.gain.setTargetAtTime(enabled ? volume : 0, this.ctx.currentTime, 0.015);
    this.setMicMonitor(monitor && enabled);

    if (stream && stream.getAudioTracks().length > 0) {
      this.micSource = this.ctx.createMediaStreamSource(stream);
      this.micSource.connect(this.micGain);
    }
  }

  updateMicGain(enabled: boolean, volume: number, monitor: boolean): void {
    if (!this.ctx || !this.micGain) return;
    this.micGain.gain.setTargetAtTime(enabled ? volume : 0, this.ctx.currentTime, 0.015);
    this.setMicMonitor(monitor && enabled);
  }

  private setMicMonitor(monitor: boolean): void {
    if (!this.ctx || !this.micGain) return;
    if (monitor && !this.monitorConnected) {
      this.micGain.connect(this.ctx.destination);
      this.monitorConnected = true;
    } else if (!monitor && this.monitorConnected) {
      try {
        this.micGain.disconnect(this.ctx.destination);
      } catch {
        // ignore
      }
      this.monitorConnected = false;
    }
  }

  setSystemStream(stream: MediaStream | null, enabled: boolean, volume: number): void {
    this.ensureInitialized();
    if (!this.ctx || !this.destination) return;

    if (this.sysSource) {
      try {
        this.sysSource.disconnect();
      } catch {
        // ignore
      }
      this.sysSource = null;
    }

    if (!this.sysGain) {
      this.sysGain = this.ctx.createGain();
      this.sysAnalyser = this.ctx.createAnalyser();
      this.sysAnalyser.fftSize = 256;
      this.sysGain.connect(this.sysAnalyser);
      this.sysGain.connect(this.destination);
    }

    this.sysGain.gain.setTargetAtTime(enabled ? volume : 0, this.ctx.currentTime, 0.015);

    if (stream && stream.getAudioTracks().length > 0) {
      const audioOnlyStream = new MediaStream(stream.getAudioTracks());
      this.sysSource = this.ctx.createMediaStreamSource(audioOnlyStream);
      this.sysSource.connect(this.sysGain);
    }
  }

  updateSystemGain(enabled: boolean, volume: number): void {
    if (!this.ctx || !this.sysGain) return;
    this.sysGain.gain.setTargetAtTime(enabled ? volume : 0, this.ctx.currentTime, 0.015);
  }

  getLevels(): { mic: number; system: number } {
    return {
      mic: this.readLevel(this.micAnalyser, this.micBuffer),
      system: this.readLevel(this.sysAnalyser, this.sysBuffer),
    };
  }

  private readLevel(analyser: AnalyserNode | null, buffer: Uint8Array<ArrayBuffer>): number {
    if (!analyser) return 0;
    analyser.getByteTimeDomainData(buffer);
    let sumSquares = 0;
    for (let i = 0; i < buffer.length; i++) {
      const normalized = (buffer[i] - 128) / 128;
      sumSquares += normalized * normalized;
    }
    const rms = Math.sqrt(sumSquares / buffer.length);
    return Math.min(1, rms * 2.8);
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.destination = null;
    this.micSource = null;
    this.sysSource = null;
  }
}
