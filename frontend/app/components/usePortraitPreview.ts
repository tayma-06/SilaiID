import { useEffect, useState } from 'react';
import type { Point } from '../lib/makeup';
import sampleCoordinates from '../lib/samplePortrait.json';

const samplePoints = sampleCoordinates.map(([x, y]) => ({ x, y }));

// Sample data stays in the preview layer. Uploads and saves only use the studio's photo state.
export default function usePortraitPreview(source: HTMLImageElement | null, landmarks: Point[]) {
  const [sample, setSample] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    const image = new Image();
    image.onload = () => setSample(image);
    image.src = '/atelier/portrait.webp';
    return () => { image.onload = null; };
  }, []);

  return source
    ? { image: source, points: landmarks, label: 'Your photo' }
    : { image: sample, points: samplePoints, label: 'Sample portrait' };
}
