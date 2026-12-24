import { useState, type ReactNode } from 'react';
import { formatTimeOfDay } from '../lib/dates';
import { copyDay, HALF_HOURS, newRow, WEEKDAY_NAMES, WEEKDAYS, type HoursRow } from './hours';

type HoursEditorProps = {
  rows: HoursRow[];
  problems: Map<number, string>;
  onChange: (rows: HoursRow[]) => void;
};

export function HoursEditor({ rows, problems, onChange }: HoursEditorProps) {
  const [message, setMessage] = useState('');

  function copy(from: number, targets: number[], targetName: string) {
    onChange(copyDay(rows, from, targets));
    setMessage(`Copied the hours of ${WEEKDAY_NAMES[from]} to ${targetName}.`);
  }

  return (
    <fieldset className="hours">
      <legend>Weekly hours and prices</legend>
      <p className="soft">
        Fill in one day, then copy it. For peak prices, give a day two times, each with its own price per slot.
      </p>
      <p role="status" className="hours-message">
        {message}
      </p>
      {WEEKDAYS.map((weekday) => {
        const day = WEEKDAY_NAMES[weekday]!;
        return (
          <div key={weekday} className="hours-day" role="group" aria-label={day}>
            <h4>{day}</h4>
            <WindowList rows={rows} weekday={weekday} day={day} problems={problems} onChange={onChange}>
              <button
                type="button"
                className="text-button"
                onClick={() => copy(weekday, [1, 2, 3, 4, 5], 'Monday to Friday')}
              >
                Copy<span className="visually-hidden"> {day}</span> to all weekdays
              </button>
              <button type="button" className="text-button" onClick={() => copy(weekday, WEEKDAYS, 'every day')}>
                Copy<span className="visually-hidden"> {day}</span> to every day
              </button>
            </WindowList>
          </div>
        );
      })}
    </fieldset>
  );
}

type WindowListProps = HoursEditorProps & {
  /** Shows and changes only the rows of this weekday. */
  weekday: number;
  day: string;
  /** More actions, shown when the day has hours. */
  children?: ReactNode;
};

export function WindowList({ rows, weekday, day, problems, onChange, children }: WindowListProps) {
  const windows = rows.filter((row) => row.weekday === weekday);

  function addWindow() {
    const last = windows.toSorted((a, b) => (a.closes < b.closes ? -1 : 1)).at(-1);
    const opens = last && last.closes < '24:00' ? last.closes : '06:00';
    const closes = opens < '22:00' ? '22:00' : '24:00';
    onChange([...rows, newRow({ weekday, opens, closes, price: last?.price ?? '' })]);
  }

  return (
    <div>
      {windows.length === 0 && <p className="hours-closed soft">Closed</p>}
      {windows.map((row) => (
        <WindowInputs
          key={row.key}
          row={row}
          day={day}
          problem={problems.get(row.key)}
          onChange={(change) =>
            onChange(rows.map((other) => (other.key === row.key ? { ...other, ...change } : other)))
          }
          onRemove={() => onChange(rows.filter((other) => other.key !== row.key))}
        />
      ))}
      <div className="hours-actions">
        <button type="button" className="text-button" onClick={addWindow}>
          Add hours<span className="visually-hidden"> on {day}</span>
        </button>
        {windows.length > 0 && children}
      </div>
    </div>
  );
}

type WindowInputsProps = {
  row: HoursRow;
  day: string;
  problem: string | undefined;
  onChange: (change: Partial<HoursRow>) => void;
  onRemove: () => void;
};

function WindowInputs({ row, day, problem, onChange, onRemove }: WindowInputsProps) {
  const errorId = `hours-${row.key}-error`;
  const invalid = { 'aria-invalid': problem ? true : undefined, 'aria-describedby': problem ? errorId : undefined };
  return (
    <div className="hours-window">
      <label>
        <span className="hours-label">Opens</span>
        <select className="input" value={row.opens} onChange={(e) => onChange({ opens: e.target.value })} {...invalid}>
          {HALF_HOURS.slice(0, -1).map((time) => (
            <option key={time} value={time}>
              {formatTimeOfDay(time)}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="hours-label">Closes</span>
        <select
          className="input"
          value={row.closes}
          onChange={(e) => onChange({ closes: e.target.value })}
          {...invalid}
        >
          {HALF_HOURS.slice(1).map((time) => (
            <option key={time} value={time}>
              {formatTimeOfDay(time)}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="hours-label">₹ per slot</span>
        <input
          className="input"
          inputMode="decimal"
          autoComplete="off"
          value={row.price}
          onChange={(e) => onChange({ price: e.target.value })}
          {...invalid}
        />
      </label>
      <button type="button" className="icon-button" onClick={onRemove} aria-label={`Remove these hours on ${day}`}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2 2l12 12M14 2L2 14" />
        </svg>
      </button>
      {problem && (
        <p className="field-error" id={errorId}>
          {problem}
        </p>
      )}
    </div>
  );
}
