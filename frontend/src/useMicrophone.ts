import {useCallback, useEffect, useRef, useState} from 'react';

// Audio stays on-device; the mutable signal avoids React updates every frame.
export function useMicrophone() {
  const level = useRef(0);
  const resources = useRef<{stream: MediaStream; context: AudioContext; frame: number} | null>(null);
  const generation = useRef(0);
  const [state, setState] = useState<'off' | 'requesting' | 'on' | 'error'>('off');
  const [error, setError] = useState('');
  const release = useCallback(() => {
    generation.current++;
    const current = resources.current; resources.current = null;
    if (current) {
      cancelAnimationFrame(current.frame);
      current.stream.getTracks().forEach(track => track.stop());
      void current.context.close().catch(() => {});
    }
    level.current = 0;
  }, []);
  const stop = useCallback(() => {release(); setState('off');}, [release]);
  useEffect(() => {
    const hide = () => {if (document.hidden) stop();};
    document.addEventListener('visibilitychange', hide);
    return () => {document.removeEventListener('visibilitychange', hide); release();};
  }, [release, stop]);
  const start = async () => {
    release(); const request = generation.current;
    setState('requesting'); setError('');
    let stream: MediaStream | undefined;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) throw new Error('Microphone input is unavailable. You can still type or choose a phrase.');
      stream = await navigator.mediaDevices.getUserMedia({audio: true});
      if (request !== generation.current) {stream.getTracks().forEach(track => track.stop()); return;}
      const context = new AudioContext();
      resources.current = {stream, context, frame: 0};
      await context.resume();
      if (request !== generation.current) return;
      const analyser = context.createAnalyser(); analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      const tick = () => {
        if (!resources.current || request !== generation.current) return;
        analyser.getFloatTimeDomainData(samples);
        let energy = 0; for (const sample of samples) energy += sample * sample;
        level.current = Math.min(1, Math.sqrt(energy / samples.length) * 4);
        resources.current.frame = requestAnimationFrame(tick);
      };
      stream.getTracks().forEach(track => track.addEventListener('ended', stop, {once: true}));
      tick(); setState('on');
    } catch (err) {
      stream?.getTracks().forEach(track => track.stop());
      if (request !== generation.current) return;
      release(); setState('error');
      setError(err instanceof Error && err.name === 'NotAllowedError' ? 'Microphone permission was declined. Typing and phrase controls remain available.' : err instanceof Error ? err.message : 'Could not open the microphone.');
    }
  };
  return {level, state, error, start, stop};
}
