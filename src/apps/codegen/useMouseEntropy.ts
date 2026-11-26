import { useCallback, useEffect, useRef, useState } from 'react';
import {
  TARGET_ENTROPY_SAMPLES,
  createEntropyCollector,
  deriveEntropySeed,
  recordEntropyPoint,
} from './entropy';

export type EntropyStatus = 'collecting' | 'ready' | 'manual';

export interface UseMouseEntropyOptions {
  onSeedReady: (seed: string) => void;
  targetSamples?: number;
}

export function useMouseEntropy({
  onSeedReady,
  targetSamples = TARGET_ENTROPY_SAMPLES,
}: UseMouseEntropyOptions) {
  const [progress, setProgress] = useState(0);
  const [sampleCount, setSampleCount] = useState(0);
  const [status, setStatus] = useState<EntropyStatus>('collecting');

  const collectorRef = useRef(createEntropyCollector());
  const onSeedReadyRef = useRef(onSeedReady);
  const finalizingRef = useRef(false);
  const generationIdRef = useRef(0);

  onSeedReadyRef.current = onSeedReady;

  useEffect(() => {
    if (status !== 'collecting') return;

    const handlePoint = (x: number, y: number) => {
      const res = recordEntropyPoint(
        collectorRef.current,
        x,
        y,
        performance.now(),
        targetSamples,
      );

      if (!res.accepted) return;

      setSampleCount(res.sampleCount);
      setProgress(res.progress);

      if (res.completed && !finalizingRef.current) {
        finalizingRef.current = true;
        const genId = generationIdRef.current;

        void deriveEntropySeed(collectorRef.current.samples)
          .then((hexSeed) => {
            if (generationIdRef.current !== genId) return;
            setProgress(100);
            setStatus('ready');
            onSeedReadyRef.current(hexSeed);
          })
          .catch(() => {
            if (generationIdRef.current !== genId) return;
            finalizingRef.current = false;
          });
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      handlePoint(event.clientX, event.clientY);
    };

    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (touch) {
        handlePoint(touch.clientX, touch.clientY);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchmove', onTouchMove);
    };
  }, [status, targetSamples]);

  const markManual = useCallback(() => {
    generationIdRef.current += 1;
    finalizingRef.current = false;
    setStatus('manual');
  }, []);

  const reset = useCallback(() => {
    generationIdRef.current += 1;
    collectorRef.current = createEntropyCollector();
    finalizingRef.current = false;
    setSampleCount(0);
    setProgress(0);
    setStatus('collecting');
  }, []);

  return {
    progress,
    sampleCount,
    targetSamples,
    status,
    markManual,
    reset,
  };
}
