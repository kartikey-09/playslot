import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { api, hasCode } from '../api/client';
import type { AdminSlot, CourtSlots } from '../api/types';
import { formatTimeRange } from '../lib/dates';
import { Dialog } from '../ui/Dialog';
import { Field, FormError, Notice, readForm } from '../ui/form';
import { toRanges, type Range } from './slotRanges';

type BlockDialogProps = {
  court: CourtSlots<AdminSlot>;
  slots: AdminSlot[];
  /** Booked slots inside the selection, which stay as they are. */
  skipped: number;
  onClose: () => void;
  onBlocked: (message: string) => void;
};

type Failure = { range: Range; reason: string };

export function BlockDialog({ court, slots, skipped, onClose, onBlocked }: BlockDialogProps) {
  const queryClient = useQueryClient();
  // Fixed when the dialog opens, so a refresh behind it cannot change what the admin confirms.
  const [ranges] = useState(() => toRanges(slots));

  /** A block may not cover a booking, so each free stretch is its own block and one can fail without the others. */
  async function blockAll(reason: string): Promise<Failure[]> {
    const failures: Failure[] = [];
    for (const range of ranges) {
      try {
        await api.admin.block({ courtId: court.id, ...range, reason });
      } catch (error) {
        if (hasCode(error, 'VALIDATION') || hasCode(error, 'UNAUTHENTICATED')) throw error;
        const why = hasCode(error, 'SLOT_TAKEN') ? 'Just booked or blocked by someone else.' : (error as Error).message;
        failures.push({ range, reason: why });
      }
    }
    return failures;
  }

  const block = useMutation({
    mutationFn: blockAll,
    onSuccess: (failures) => {
      if (failures.length === 0) onBlocked(`${court.name} is blocked: ${ranges.map(rangeText).join(', ')}.`);
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['admin', 'availability'] }),
  });

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    block.mutate(readForm(event.currentTarget).text('reason'));
  }

  if (block.data && block.data.length > 0) {
    return (
      <Dialog title="Some times are not blocked" onClose={onClose}>
        <div role="alert">
          <Notice kind="error">
            <ul>
              {block.data.map(({ range, reason }) => (
                <li key={range.startAt}>
                  {rangeText(range)}: {reason}
                </li>
              ))}
            </ul>
          </Notice>
        </div>
        <p className="dialog-text">
          {block.data.length < ranges.length && 'The other times are blocked. '}
          The page shows what is free now.
        </p>
        <div className="dialog-actions">
          <button className="button" onClick={onClose}>
            Back to slots
          </button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={`Block ${court.name}`} onClose={onClose} isBusy={block.isPending}>
      <p>Players cannot book these times:</p>
      <ul className="range-list">
        {ranges.map((range) => (
          <li key={range.startAt} className="figure">
            {rangeText(range)}
          </li>
        ))}
      </ul>
      {skipped > 0 && (
        <p className="dialog-text soft">
          {skipped === 1 ? 'One booked slot stays' : `${skipped} booked slots stay`} as booked. To block those too,
          cancel the bookings first.
        </p>
      )}
      <form className="form" onSubmit={submit}>
        <Field
          label="Reason"
          name="reason"
          required
          maxLength={200}
          hint="Only admins see it. For example: maintenance, or the name of a walk-in player."
          error={block.error}
        />
        <FormError error={block.error} shown={['reason']} />
        <button className="button" disabled={block.isPending || ranges.length === 0}>
          {block.isPending ? 'Blocking…' : 'Block slots'}
        </button>
      </form>
    </Dialog>
  );
}

function rangeText({ startAt, endAt }: Range): string {
  return formatTimeRange(startAt, endAt);
}
