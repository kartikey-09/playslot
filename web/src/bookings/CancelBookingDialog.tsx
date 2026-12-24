import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Booking } from '../api/types';
import { SlotSummary } from '../booking/SlotSummary';
import { ConfirmDialog } from '../ui/Dialog';

type Props = {
  booking: Booking;
  cancelBooking: (id: string) => Promise<Booking>;
  onClose: () => void;
  onCancelled: () => void;
};

export function CancelBookingDialog({ booking, cancelBooking, onClose, onCancelled }: Props) {
  const queryClient = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => cancelBooking(booking.id),
    onSuccess: onCancelled,
    onSettled: () => void queryClient.invalidateQueries(),
  });
  return (
    <ConfirmDialog
      title="Cancel this booking?"
      action="Cancel booking"
      pendingAction="Cancelling…"
      keep="Keep booking"
      isPending={cancel.isPending}
      error={cancel.error}
      onConfirm={() => cancel.mutate()}
      onClose={onClose}
    >
      <SlotSummary
        startAt={booking.startAt}
        endAt={booking.endAt}
        pricePaise={booking.pricePaise}
        sport={booking.court.sport}
        place={`${booking.court.name}, ${booking.venue.name}`}
      />
      <p>The slot opens up for other players straight away. There is nothing to pay.</p>
    </ConfirmDialog>
  );
}
