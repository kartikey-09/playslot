import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { api } from '../api/client';
import type { AdminCourtDay, DateHoursInput } from '../api/types';
import { bookingDates, formatLongDate } from '../lib/dates';
import { Dialog } from '../ui/Dialog';
import { Field, FormError, Notice, readForm } from '../ui/form';
import { ErrorState, Loading } from '../ui/states';
import { dateHoursToRows, findProblems, newRow, ONE_DAY, serverProblems, toDateHours, windowFields } from './hours';
import { WindowList } from './HoursEditor';
import { useFreshDay } from './useFresh';

type SpecialHoursDialogProps = {
  venueId: string;
  courtId: string;
  courtName: string;
  date: string;
  onClose: () => void;
  onSaved: (message: string) => void;
};

export function SpecialHoursDialog({ venueId, courtId, courtName, date, onClose, onSaved }: SpecialHoursDialogProps) {
  const day = useFreshDay(venueId, date);
  const court = day.data?.courts.find((item) => item.id === courtId);
  if (court) return <SpecialHoursForm court={court} date={date} onClose={onClose} onSaved={onSaved} />;
  return (
    <Dialog title={`Special hours of ${courtName}`} onClose={onClose}>
      {day.isPending && <Loading label="Loading hours" />}
      {day.isError && <ErrorState error={day.error} onRetry={() => day.refetch()} />}
      {day.data && <p>This court is no longer active, so it has no hours to change.</p>}
    </Dialog>
  );
}

type FormProps = { court: AdminCourtDay; date: string; onClose: () => void; onSaved: (message: string) => void };

function SpecialHoursForm({ court, date, onClose, onSaved }: FormProps) {
  const [rows, setRows] = useState(() =>
    court.hours.length > 0
      ? dateHoursToRows(court.hours)
      : [newRow({ weekday: ONE_DAY, opens: '06:00', closes: '22:00', price: '' })],
  );
  const [showProblems, setShowProblems] = useState(false);
  const [sentKeys, setSentKeys] = useState<number[]>([]);
  const problems = findProblems(rows, court.slotMinutes);
  const hasProblems = showProblems && problems.size > 0;
  const saving = useSaveDateHours(court.id);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setShowProblems(true);
    if (problems.size > 0 || rows.length === 0) return;
    setSentKeys(rows.map((row) => row.key));
    const range = readRange(event.currentTarget);
    saving.mutate(
      { ...range, hours: toDateHours(rows) },
      { onSuccess: () => onSaved(`${court.name} has special hours ${rangeText(range)}.`) },
    );
  }

  return (
    <Dialog title={`Special hours of ${court.name}`} onClose={onClose} isBusy={saving.isPending}>
      <form onSubmit={submit}>
        <fieldset className="form" disabled={saving.isPending}>
          <p>These replace the weekly hours on the dates you choose. Bookings that are already made stay.</p>
          <DateRange date={date} error={saving.error} />
          <div role="group" aria-label="Hours and prices">
            <WindowList
              rows={rows}
              weekday={ONE_DAY}
              day="these dates"
              problems={hasProblems ? problems : serverProblems(saving.error, sentKeys)}
              onChange={setRows}
            />
          </div>
          <div role="alert">
            {hasProblems && <Notice kind="error">Check the marked hours, then save again.</Notice>}
            {showProblems && rows.length === 0 && (
              <Notice kind="error">Add hours first. To close the court for a day, use "Block whole day".</Notice>
            )}
          </div>
          <FormError error={saving.error} shown={['fromDate', 'toDate', ...windowFields(saving.error)]} />
          <button className="button">{saving.isPending ? 'Saving…' : 'Save special hours'}</button>
        </fieldset>
      </form>
    </Dialog>
  );
}

export function WeeklyHoursDialog({ court, date, onClose, onSaved }: FormProps) {
  const saving = useSaveDateHours(court.id);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const range = readRange(event.currentTarget);
    saving.mutate(
      { ...range, hours: [] },
      { onSuccess: () => onSaved(`${court.name} uses its weekly hours again ${rangeText(range)}.`) },
    );
  }

  return (
    <Dialog title={`Weekly hours of ${court.name}`} onClose={onClose} isBusy={saving.isPending}>
      <form onSubmit={submit}>
        <fieldset className="form" disabled={saving.isPending}>
          <p>This removes the special hours on the dates you choose. Bookings that are already made stay.</p>
          <DateRange date={date} error={saving.error} />
          <FormError error={saving.error} shown={['fromDate', 'toDate']} />
          <button className="button">{saving.isPending ? 'Saving…' : 'Use weekly hours again'}</button>
        </fieldset>
      </form>
    </Dialog>
  );
}

function useSaveDateHours(courtId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: DateHoursInput) => api.admin.saveDateHours(courtId, input),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

function DateRange({ date, error }: { date: string; error: unknown }) {
  const dates = bookingDates();
  const last = dates.at(-1);
  const [from, setFrom] = useState(date);
  const [to, setTo] = useState(date);
  return (
    <div className="form-dates">
      <Field
        label="From"
        name="fromDate"
        type="date"
        required
        min={dates[0]}
        max={last}
        value={from}
        onChange={(event) => {
          setFrom(event.target.value);
          if (event.target.value > to) setTo(event.target.value);
        }}
        error={error}
      />
      <Field
        label="To"
        name="toDate"
        type="date"
        required
        min={from}
        max={last}
        value={to}
        onChange={(event) => setTo(event.target.value)}
        error={error}
      />
    </div>
  );
}

type Range = { fromDate: string; toDate: string };

function readRange(element: HTMLFormElement): Range {
  const form = readForm(element);
  return { fromDate: form.text('fromDate'), toDate: form.text('toDate') };
}

function rangeText({ fromDate, toDate }: Range): string {
  if (fromDate === toDate) return `on ${formatLongDate(fromDate)}`;
  return `from ${formatLongDate(fromDate)} to ${formatLongDate(toDate)}`;
}
