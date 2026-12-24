import type { Sport } from '../api/types';
import { formatLongDate, formatTime, indiaDate } from '../lib/dates';
import { formatPaise } from '../lib/money';
import { CourtArt } from '../ui/CourtArt';
import './booking.css';

type SlotSummaryProps = {
  startAt: string;
  endAt: string;
  pricePaise: number;
  sport: Sport | undefined;
  place: string;
};

export function SlotSummary({ startAt, endAt, pricePaise, sport, place }: SlotSummaryProps) {
  return (
    <div className="summary">
      {sport && <CourtArt sport={sport} />}
      <div className="summary-text">
        <p className="summary-time figure">
          {formatTime(startAt)} <span>to</span> {formatTime(endAt)}
        </p>
        <p className="summary-price figure">{formatPaise(pricePaise)}</p>
        <p className="summary-place">
          {formatLongDate(indiaDate(startAt))}
          <br />
          {place}
        </p>
      </div>
    </div>
  );
}
