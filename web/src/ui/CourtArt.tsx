import type { ReactNode } from 'react';
import type { Sport } from '../api/types';
import './court-art.css';

/**
 * Courts drawn to scale. One unit is one metre, the origin is the centre of the court and x runs along its length,
 * so each number below is a distance from the rule book of that sport.
 */
type Drawing = { length: number; width: number; margin: number; lines: ReactNode };

/** Draws the half on the positive side of x, and its mirror image. */
function BothEnds({ children }: { children: ReactNode }) {
  return (
    <>
      <g>{children}</g>
      <g transform="scale(-1 1)">{children}</g>
    </>
  );
}

function Surface({
  length,
  width,
  className = 'court-surface',
}: {
  length: number;
  width: number;
  className?: string;
}) {
  return <rect className={className} x={-length / 2} y={-width / 2} width={length} height={width} />;
}

const DRAWINGS: Record<Sport, Drawing> = {
  BADMINTON: {
    length: 13.4,
    width: 6.1,
    margin: 1.1,
    lines: (
      <>
        <Surface length={13.4} width={6.1} />
        <path d="M-6.7-2.59h13.4M-6.7 2.59h13.4" />
        <BothEnds>
          <path d="M1.98-3.05v6.1M5.94-3.05v6.1M1.98 0h4.72" />
        </BothEnds>
        <path className="court-net" d="M0-3.35v6.7" />
      </>
    ),
  },
  TENNIS: {
    length: 23.77,
    width: 10.97,
    margin: 2.2,
    lines: (
      <>
        <Surface length={23.77} width={10.97} />
        <path d="M-11.885-4.115h23.77M-11.885 4.115h23.77M-6.4 0h12.8" />
        <BothEnds>
          <path d="M6.4-4.115v8.23M11.885 0h-.4" />
        </BothEnds>
        <path className="court-net" d="M0-6.4v12.8" />
      </>
    ),
  },
  PICKLEBALL: {
    length: 13.41,
    width: 6.1,
    margin: 1.1,
    lines: (
      <>
        <Surface length={13.41} width={6.1} />
        <Surface className="court-zone" length={4.26} width={6.1} />
        <BothEnds>
          <path d="M2.13 0h4.575" />
        </BothEnds>
        <path className="court-net" d="M0-3.4v6.8" />
      </>
    ),
  },
  PADEL: {
    length: 20,
    width: 10,
    margin: 1.6,
    lines: (
      <>
        <Surface length={20} width={10} />
        <path d="M-7.15 0h14.3" />
        <BothEnds>
          <path d="M6.95-5v10" />
          <path className="court-wall" d="M6-5.35h4.35v10.7H6" />
        </BothEnds>
        <path className="court-net" d="M0-5v10" />
      </>
    ),
  },
  FOOTBALL: {
    length: 105,
    width: 68,
    margin: 7,
    lines: (
      <>
        <Surface length={105} width={68} />
        <path className="court-zone" d="M-37.5-34h15v68h-15zM-7.5-34h15v68h-15zM22.5-34h15v68h-15z" />
        <path d="M-52.5-34h105v68h-105zM0-34v68" />
        <circle r="9.15" />
        <circle className="court-spot" r=".8" />
        <BothEnds>
          <path d="M52.5-20.16H36v40.32h16.5M52.5-9.16H47v18.32h5.5M52.5-3.66h2.4v7.32h-2.4" />
          <path d="M36-7.31a9.15 9.15 0 0 0 0 14.62M52.5-33a1 1 0 0 1-1-1M52.5 33a1 1 0 0 0-1 1" />
          <circle className="court-spot" cx="41.5" r=".8" />
        </BothEnds>
      </>
    ),
  },
  CRICKET: {
    length: 22.56,
    width: 8.4,
    margin: 1,
    lines: (
      <>
        <path className="court-zone" d="M-9-20h6v40h-6zM3-20h6v40H3z" />
        <Surface length={22.56} width={3.05} />
        <BothEnds>
          <path d="M10.06-1.32v2.64M8.84-1.83v3.66M8.84-1.32h2.44M8.84 1.32h2.44" />
          <path className="court-stumps" d="M10.06-.3v.01M10.06 0v.01M10.06.3v.01" />
        </BothEnds>
      </>
    ),
  },
  BASKETBALL: {
    length: 28,
    width: 15,
    margin: 2,
    lines: (
      <>
        <Surface length={28} width={15} />
        <path d="M0-7.5v15" />
        <circle className="court-zone" r="1.8" />
        <BothEnds>
          <path className="court-zone" d="M14-2.45H8.2v4.9H14z" />
          <path d="M8.2-1.8a1.8 1.8 0 0 0 0 3.6M14-6.6h-2.99a6.75 6.75 0 0 0 0 13.2H14" />
          <path d="M12.8-1.25h-.375a1.25 1.25 0 0 0 0 2.5h.375M12.8-.9v1.8" />
          <circle cx="12.425" r=".225" />
        </BothEnds>
      </>
    ),
  },
  TABLE_TENNIS: {
    length: 2.74,
    width: 1.525,
    margin: 0.45,
    lines: (
      <>
        <Surface length={2.74} width={1.525} />
        <path d="M-1.37 0h2.74" />
        <path className="court-net" d="M0-.915v1.83" />
      </>
    ),
  },
};

export function CourtArt({ sport, portrait = false }: { sport: Sport; portrait?: boolean }) {
  const { length, width, margin, lines } = DRAWINGS[sport];
  const long = length + margin * 2;
  const short = width + margin * 2;
  const viewBox = portrait
    ? `${-short / 2} ${-long / 2} ${short} ${long}`
    : `${-long / 2} ${-short / 2} ${long} ${short}`;
  return (
    <svg className={`court-art court-${sport.toLowerCase()}`} viewBox={viewBox} aria-hidden="true" focusable="false">
      <g transform={portrait ? 'rotate(90)' : undefined}>{lines}</g>
    </svg>
  );
}

/** Several courts side by side, like the plan of a venue seen from above. One court alone lies on its side. */
export function SitePlan({ sports }: { sports: Sport[] }) {
  return (
    <div className="site-plan">
      {sports.map((sport, i) => (
        <CourtArt key={i} sport={sport} portrait={sports.length > 1} />
      ))}
    </div>
  );
}
