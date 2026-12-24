import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import type { AdminCourt, CourtInput, Sport } from '../api/types';
import { SLOT_LENGTHS, slotLength } from '../lib/slotLength';
import { ALL_SPORTS, SPORT_NAMES } from '../lib/sports';
import { Field, FormError, Notice, readForm } from '../ui/form';
import { findProblems, newRow, serverProblems, toHours, toRows, windowFields } from './hours';
import { HoursEditor } from './HoursEditor';

type CourtFormProps = {
  court?: AdminCourt;
  save: (court: CourtInput) => Promise<AdminCourt>;
  onSaved: (court: AdminCourt) => void;
  onCancel: () => void;
};

export function CourtForm({ court, save, onSaved, onCancel }: CourtFormProps) {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState(() =>
    court ? toRows(court.hours) : [newRow({ weekday: 1, opens: '06:00', closes: '22:00', price: '' })],
  );
  const [slotMinutes, setSlotMinutes] = useState(court?.slotMinutes ?? 60);
  const [showProblems, setShowProblems] = useState(false);
  const [sentKeys, setSentKeys] = useState<number[]>([]);
  const problems = findProblems(rows, slotMinutes);
  const saving = useMutation({
    mutationFn: save,
    onSuccess: () => queryClient.invalidateQueries(),
  });

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setShowProblems(true);
    if (problems.size > 0) return;
    setSentKeys(rows.map((row) => row.key));
    const form = readForm(event.currentTarget);
    const input: CourtInput = {
      name: form.text('name'),
      sport: form.raw('sport') as Sport,
      slotMinutes,
      active: form.raw('active') === 'on',
      hours: toHours(rows),
    };
    saving.mutate(input, { onSuccess: onSaved });
  }

  return (
    <form className="court-form" onSubmit={submit}>
      <fieldset className="form" disabled={saving.isPending}>
        <h3>{court ? `Edit ${court.name}` : 'Add a court'}</h3>
        <div className="form-triple">
          <Field label="Court name" name="name" required defaultValue={court?.name} error={saving.error} />
          <label>
            <span className="field-label">Sport</span>
            <select className="input" name="sport" defaultValue={court?.sport}>
              {ALL_SPORTS.map((sport) => (
                <option key={sport} value={sport}>
                  {SPORT_NAMES[sport]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="field-label">Slot length</span>
            <select
              className="input"
              value={slotMinutes}
              onChange={(event) => setSlotMinutes(Number(event.target.value))}
            >
              {SLOT_LENGTHS.map((length) => (
                <option key={length} value={length}>
                  {slotLength(length)}s
                </option>
              ))}
            </select>
          </label>
        </div>

        <HoursEditor
          rows={rows}
          problems={showProblems && problems.size > 0 ? problems : serverProblems(saving.error, sentKeys)}
          onChange={setRows}
        />

        <label className="check">
          <input type="checkbox" name="active" defaultChecked={court?.active ?? true} />
          Active: players can book it
        </label>
        {court && <p className="soft">New hours and prices do not change bookings that are already made.</p>}
        <div role="alert">
          {showProblems && problems.size > 0 && <Notice kind="error">Check the marked hours, then save again.</Notice>}
        </div>
        <FormError error={saving.error} shown={['name', ...windowFields(saving.error)]} />
        <div className="form-actions">
          <button className="button">{saving.isPending ? 'Saving…' : 'Save court'}</button>
          <button type="button" className="button button-plain" onClick={onCancel}>
            Close without saving
          </button>
        </div>
      </fieldset>
    </form>
  );
}
