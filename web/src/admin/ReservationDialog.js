import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../api/client';
import { formatTimeRange } from '../lib/dates';
import { ConfirmDialog, Dialog } from '../ui/Dialog';

/** Who booked a slot or why it is blocked, with the way to free it. */
export function ReservationDialog({ court, reservation, onClose, onFreed }) {
  const queryClient = useQueryClient();
  const [openedAt] = useState(() => Date.now());
  const isBlock = reservation.kind === 'BLOCK';
  const time = formatTimeRange(reservation.startAt, reservation.endAt);
  const free = useMutation({
    mutationFn: async () => {
      if (isBlock) await api.admin.unblock(reservation.id);
      else await api.admin.cancelBooking(reservation.id);
    },
    onSuccess: () => onFreed(`${court.name}, ${time}: ${isBlock ? 'unblocked' : 'booking cancelled'}.`),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['admin'] }),
  });

  const title = isBlock ? 'Blocked time' : 'Booking';
  const details = (
    <dl className="details">
      <dt>Court</dt>
      <dd>{court.name}</dd>
      <dt>Time</dt>
      <dd>{time}</dd>
      {isBlock ? (
        <>
          <dt>Reason</dt>
          <dd>{reservation.reason || 'None given'}</dd>
        </>
      ) : (
        <>
          <dt>Booked by</dt>
          <dd>{reservation.contactName}</dd>
          <dt>Phone</dt>
          <dd>
            <a href={`tel:${reservation.contactPhone}`}>{reservation.contactPhone}</a>
          </dd>
          <dt>Code</dt>
          <dd>{reservation.code}</dd>
        </>
      )}
    </dl>
  );

  // A booking can be cancelled until it starts, a block can be lifted until it ends.
  const isOver = Date.parse(isBlock ? reservation.endAt : reservation.startAt) <= openedAt;
  if (isOver) {
    return (
      <Dialog title={title} onClose={onClose}>
        {details}
        {!isBlock && <p className="soft">It has started, so it can no longer be cancelled.</p>}
      </Dialog>
    );
  }
  return (
    <ConfirmDialog
      title={title}
      action={isBlock ? 'Unblock' : 'Cancel booking'}
      pendingAction={isBlock ? 'Unblocking…' : 'Cancelling…'}
      keep={isBlock ? 'Keep blocked' : 'Keep booking'}
      isPending={free.isPending}
      error={free.error}
      onConfirm={() => free.mutate()}
      onClose={onClose}
    >
      {details}
      <p>
        {isBlock
          ? `Unblocking opens the whole time, ${time}, to players.`
          : 'Cancelling opens the slot to other players. Call the player first: the app does not send messages.'}
      </p>
    </ConfirmDialog>
  );
}
