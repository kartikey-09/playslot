import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { chosenDate, dateParts, formatLongDate } from '../lib/dates';
import { useBookingDates } from '../lib/today';
import { addressWith, setFilter } from './address';
import { QueryLink } from './Link';

const STRIP_DAYS = 30;

/** The date in the address when it can be booked, otherwise today. */
export function useDateParam() {
  return chosenDate(useSearchParams().get('date'), useBookingDates());
}

export function DateStrip({ selected }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const strip = useRef(null);
  const dates = useBookingDates();
  const inStrip = dates.slice(0, STRIP_DAYS);

  // Not scrollIntoView, which would also move the page.
  useLayoutEffect(() => {
    const day = strip.current?.querySelector('[aria-current]');
    if (strip.current && day) {
      strip.current.scrollLeft = day.offsetLeft - (strip.current.clientWidth - day.offsetWidth) / 2;
    }
  }, [selected]);

  const toDate = (date) => {
    const next = new URLSearchParams(params);
    next.set('date', date);
    return addressWith(pathname, next);
  };
  return (
    <>
      <nav className="date-strip" aria-label="Choose a date" ref={strip}>
        {inStrip.map((date, i) => (
          <QueryLink
            key={date}
            className="date-tile"
            href={toDate(date)}
            replace
            scroll={false}
            aria-current={date === selected ? 'date' : undefined}
          >
            <DateFace date={date} isToday={i === 0} />
          </QueryLink>
        ))}
      </nav>
      <OtherDate dates={dates} chosen={inStrip.includes(selected) ? null : selected} />
    </>
  );
}

function DateFace({ date, isToday = false }) {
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
function OtherDate({ dates, chosen }) {
  const input = useRef(null);
  // Which choice was on the screen when a date outside the range was typed. A new choice makes it old.
  const [outside, setOutside] = useState(null);
  const isOutside = outside?.chosen === chosen;
  const last = dates.at(-1);

  // Not a controlled input: typing a year passes through dates like 0002-01-20, which must not be reset.
  useEffect(() => {
    if (input.current && input.current.value !== (chosen ?? '')) input.current.value = chosen ?? '';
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
            setOutside(date > '1000' && !dates.includes(date) ? { chosen } : null);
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
