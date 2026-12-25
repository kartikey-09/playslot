import { useEffect, useRef, useState } from 'react';
import { SitePlan } from '../ui/CourtArt';

/** The venue's photo, or a drawing of its courts when there is none or it does not load. */
export function VenuePicture({ imageUrl, sports }) {
  const [brokenUrl, setBrokenUrl] = useState(null);
  const photo = useRef(null);

  // The photo is in the page before the scripts, so it may have failed when nobody listened. Then load it once more.
  useEffect(() => {
    if (photo.current?.complete && photo.current.naturalWidth === 0) photo.current.src = imageUrl;
  }, [imageUrl]);

  if (!imageUrl || imageUrl === brokenUrl) return <SitePlan sports={sports} />;
  return <img ref={photo} src={imageUrl} alt="" loading="lazy" onError={() => setBrokenUrl(imageUrl)} />;
}
