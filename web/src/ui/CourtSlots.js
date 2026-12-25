import { formatTime, partOfDay, PARTS_OF_DAY } from '../lib/dates';
import { formatPaise } from '../lib/money';
import { slotLength } from '../lib/slotLength';
import { SPORT_NAMES } from '../lib/sports';
import { CourtArt } from './CourtArt';

/** One court with its slots of a day. Started slots are folded away, so that tonight is not below this morning. */
export function CourtSlots({ court, renderSlot, actions, isGrouped = false }) {
  const past = court.slots.filter((slot) => slot.status === 'PAST');
  const coming = court.slots.filter((slot) => slot.status !== 'PAST');
  const open = court.slots.filter((slot) => slot.status === 'AVAILABLE').length;
  const list = (slots, labelledBy) => (
    <ul className="slots" aria-labelledby={labelledBy}>
      {slots.map((slot) => (
        <li key={slot.startAt}>{renderSlot(slot)}</li>
      ))}
    </ul>
  );
  return (
    <section className="court" aria-labelledby={`court-${court.id}`}>
      <div className="court-head">
        <CourtArt sport={court.sport} />
        <div>
          <h3 id={`court-${court.id}`}>{court.name}</h3>
          <p>
            {!court.name.includes(SPORT_NAMES[court.sport]) && `${SPORT_NAMES[court.sport]} · `}
            {slotLength(court.slotMinutes)} slots
          </p>
          {court.slots.length > 0 && (
            <p className="court-open">
              {open} of {court.slots.length} slots open
            </p>
          )}
          {actions}
        </div>
      </div>
      <div>
        {past.length > 0 && (
          <details className="earlier">
            <summary>
              {past.length === 1 ? '1 slot that has started' : `${past.length} slots that have started`}
            </summary>
            {list(past)}
          </details>
        )}
        {coming.length > 0 && !isGrouped && list(coming)}
        {isGrouped &&
          PARTS_OF_DAY.map((part) => {
            const slots = coming.filter((slot) => partOfDay(slot.startAt) === part);
            const titleId = `court-${court.id}-${part}`;
            return (
              slots.length > 0 && (
                <div key={part} className="slot-group">
                  <h4 id={titleId}>{part}</h4>
                  {list(slots, titleId)}
                </div>
              )
            );
          })}
        {court.slots.length === 0 && <p className="soft">Closed on this day. Try another date.</p>}
        {past.length > 0 && coming.length === 0 && <p className="soft">No more slots today. Try another date.</p>}
      </div>
    </section>
  );
}

const STATE_NAMES = {
  AVAILABLE: 'Available',
  BOOKED: 'Booked',
  BLOCKED: 'Closed',
  PAST: 'Started',
};

/** The time, price and state inside a slot. The same text is what a screen reader says. */
export function SlotFace({ slot, note, selected }) {
  const [clock, half] = formatTime(slot.startAt).split(/\s/);
  return (
    <>
      <span className="slot-time figure">
        {clock} <small>{half}</small>
        <span className="visually-hidden"> to {formatTime(slot.endAt)}, </span>
      </span>
      <span className="slot-foot">
        <span>
          {formatPaise(slot.pricePaise)}
          <span className="visually-hidden">, </span>
        </span>
        <span className="slot-state">{selected ? 'Selected' : STATE_NAMES[slot.status]}</span>
      </span>
      {note && <span className="slot-note">{note}</span>}
    </>
  );
}

export function slotClass(slot) {
  return `slot slot-${slot.status.toLowerCase()}`;
}
