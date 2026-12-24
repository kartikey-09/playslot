import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { bookingDates, dateParts, formatLongDate } from '../lib/dates';
import './slots.css';
import { useSetFilter } from './useSetFilter';

const STRIP_DAYS = 30;

/** The date in the address when it can be booked, otherwise today. */
export function useDateParam(): string {
  const [params] = useSearchParams();
  const dates = bookingDates();
  const date = params.get('date');
  return date && dates.includes(date) ? date : dates[0]!;
}

export function DateStrip({ selected }: { selected: string }) {
  const [params] = useSearchParams();
  const strip = useRef<HTMLElement>(null);
  const dates = bookingDates();
  const inStrip = dates.slice(0, STRIP_DAYS);

  // Not scrollIntoView, which would also move the page.
  useLayoutEffect(() => {
    const day = strip.current?.querySelector<HTMLElement>('[aria-current]');
    if (strip.current && day) {
      strip.current.scrollLeft = day.offsetLeft - (strip.current.clientWidth - day.offsetWidth) / 2;
    }
  }, [selected]);

  const toDate = (date: string) => {
    const next = new URLSearchParams(params);
    next.set('date', date);
    return { search: next.toString() };
  };
  return (
    <>
      <nav className="date-strip" aria-label="Choose a date" ref={strip}>
        {inStrip.map((date, i) => (
          <Link
            key={date}
            className="date-tile"
            to={toDate(date)}
            replace
            preventScrollReset
            aria-current={date === selected ? 'date' : undefined}
          >
            <DateFace date={date} isToday={i === 0} />
          </Link>
        ))}
      </nav>
      <OtherDate dates={dates} chosen={inStrip.includes(selected) ? null : selected} />
    </>
  );
}

function DateFace({ date, isToday = false }: { date: string; isToday?: boolean }) {
  const { weekday, day, month } = dateParts(date);
  return (
    <>
      <span>{isToday ? 'Today' : weekday}</span>
      <span className="figure">{day}</span>
      <span>{month}</span>
    </>
  );
}

/** The calendar for dates after the strip. `chosen` is the selected date when the strip does not show it. */
function OtherDate({ dates, chosen }: { dates: string[]; chosen: string | null }) {
  const setFilter = useSetFilter();
  const input = useRef<HTMLInputElement>(null);
  const [isOutside, setIsOutside] = useState(false);
  const last = dates.at(-1)!;

  // Not a controlled input: typing a year passes through dates like 0002-01-20, which must not be reset.
  useEffect(() => {
    if (input.current && input.current.value !== (chosen ?? '')) input.current.value = chosen ?? '';
    setIsOutside(false);
  }, [chosen]);

  return (
    <div className="other-date">
      {chosen && (
        <div className="date-tile" aria-current="date">
          <DateFace date={chosen} />
        </div>
      )}
      <label>
        <span className="field-label">Another date</span>
        <input
          ref={input}
          type="date"
          className="input"
          min={dates[0]}
          max={last}
          defaultValue={chosen ?? ''}
          aria-invalid={isOutside ? true : undefined}
          aria-describedby={isOutside ? 'other-date-error' : undefined}
          onChange={(event) => {
            const date = event.target.value;
            if (dates.includes(date)) setFilter('date', date);
            else setIsOutside(date > '1000');
          }}
        />
      </label>
      {isOutside && (
        <p className="field-error" id="other-date-error">
          Choose a date from today to {formatLongDate(last)}.
        </p>
      )}
    </div>
  );
}
