import { useState } from 'react';
import type { Sport } from '../api/types';
import { SitePlan } from '../ui/CourtArt';

/** The venue's photo, or a drawing of its courts when there is none or it does not load. */
export function VenuePicture({ imageUrl, sports }: { imageUrl: string | null; sports: Sport[] }) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  if (!imageUrl || imageUrl === brokenUrl) return <SitePlan sports={sports} />;
  return <img src={imageUrl} alt="" loading="lazy" onError={() => setBrokenUrl(imageUrl)} />;
}
