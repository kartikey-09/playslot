import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { Link } from 'react-router';
import { ApiError, api, hasCode, isUncertain } from '../api/client';
import type { Booking, NewBooking, Slot, Sport, User, Venue } from '../api/types';
import { hasAccount, useStartSession } from '../auth/session';
import { formatPaise } from '../lib/money';
import { loginPath } from '../lib/nextPath';
import { Dialog } from '../ui/Dialog';
import { Field, FormError, Notice, readForm } from '../ui/form';
import { attemptKey, endAttempt, hasOpenAttempt } from './attemptKeys';
import { SlotSummary } from './SlotSummary';

type BookingDialogProps = {
  venue: Venue;
  courtName: string;
  sport: Sport | undefined;
  courtId: string;
  startAt: string;
  /** The slot as the grid knows it now. It changes when the grid refreshes behind the panel. */
  slot: Slot | undefined;
  /** A guest or nobody books with their contact details, without an account. */
  user: User | null;
  /** This page with this slot open, to come back to after sign in. */
  address: string;
  priceCheckFailed: boolean;
  onRefresh: () => void;
  onClose: () => void;
  onBooked: (booking: Booking) => void;
};

type Guest = { name: string; email: string; phone: string };

export function BookingDialog(props: BookingDialogProps) {
  const { venue, courtId, startAt, slot, user, address, onClose, onBooked } = props;
  const queryClient = useQueryClient();
  const startSession = useStartSession();
  const isGuest = !hasAccount(user);
  const [agreedPrice, setAgreedPrice] = useState(slot?.pricePaise ?? 0);

  async function startGuest(guest: Guest) {
    try {
      await startSession(await api.guest(guest));
    } catch (error) {
      if (!hasCode(error, 'FORBIDDEN')) throw error;
      await queryClient.refetchQueries({ queryKey: ['me'] });
      throw new ApiError(403, 'FORBIDDEN', 'You have signed in in another tab. Check your details, then book again.');
    }
  }

  const book = useMutation({
    mutationFn: async ({ guest, body }: { guest: Guest | undefined; body: NewBooking }) => {
      // On a retry this keeps the guest's session, so the same key finds the same booking.
      if (guest) await startGuest(guest);
      const send = async () => {
        const booking = await api.book(body, attemptKey(courtId, startAt));
        endAttempt(courtId, startAt);
        return booking;
      };
      const booking = await send();
      // The key belonged to an earlier attempt whose answer was lost, and the player has cancelled that booking since.
      return booking.status === 'CANCELLED' ? send() : booking;
    },
    onSuccess: onBooked,
    // Also after an error: when only the answer was lost, the booking exists. These run even if the panel is gone.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['availability', venue.id] });
    },
  });

  // After a lost answer the grid may show the slot as booked because this very request booked it. Retrying is safe.
  const answerLost = book.isError && isUncertain(book.error) && hasOpenAttempt(courtId, startAt);
  const taken = hasCode(book.error, 'SLOT_TAKEN');
  const refused = taken || hasCode(book.error, 'INVALID_SLOT');
  const gone = !book.isPending && !answerLost && (refused || slot?.status !== 'AVAILABLE');

  if (gone) {
    return (
      <Dialog title="This slot is gone" onClose={onClose}>
        <div role="alert">
          <Notice kind="error">
            {taken && 'Someone else has just taken this slot. Choose another time.'}
            {!taken && slot?.status === 'BOOKED' && (
              <>
                This slot is already booked. If you booked it yourself, you find it in{' '}
                <Link to="/bookings">My bookings</Link>.
              </>
            )}
            {!taken &&
              slot?.status !== 'BOOKED' &&
              'This slot can no longer be booked. It has started, or the venue closed it or changed its hours.'}
          </Notice>
        </div>
        <div className="dialog-actions">
          <button className="button" onClick={onClose}>
            Choose another slot
          </button>
        </div>
      </Dialog>
    );
  }

  const priceNow = slot?.pricePaise ?? agreedPrice;
  const priceChanged = !answerLost && !book.isPending && priceNow !== agreedPrice;
  const waitingForPrice = hasCode(book.error, 'PRICE_CHANGED') && !priceChanged;
  const price = priceChanged ? priceNow : agreedPrice;

  // The names under which the API reports what is wrong with them.
  const nameField = isGuest ? 'name' : 'contactName';
  const phoneField = isGuest ? 'phone' : 'contactPhone';

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = readForm(event.currentTarget);
    setAgreedPrice(price);
    const name = form.text(nameField);
    const phone = form.text(phoneField);
    book.mutate({
      guest: isGuest ? { name, phone, email: form.text('email') } : undefined,
      body: { courtId, startAt, expectedPricePaise: price, contactName: name, contactPhone: phone },
    });
  }

  return (
    <Dialog title="Book this slot" onClose={onClose} isBusy={book.isPending}>
      {slot && (
        <SlotSummary
          startAt={slot.startAt}
          endAt={slot.endAt}
          pricePaise={price}
          sport={props.sport}
          place={`${props.courtName}, ${venue.name}`}
        />
      )}
      <form className="form" onSubmit={submit}>
        {isGuest && (
          <p className={book.isPending ? 'sign-in-offer is-sending' : 'sign-in-offer'}>
            Have an account? <Link to={loginPath(address)}>Sign in</Link>
          </p>
        )}
        <Field
          label="Name"
          name={nameField}
          autoComplete="name"
          defaultValue={user?.name}
          required
          minLength={2}
          maxLength={80}
          error={book.error}
        />
        <Field
          label="Mobile number"
          name={phoneField}
          type="tel"
          autoComplete="tel"
          defaultValue={user?.phone}
          required
          error={book.error}
        />
        {isGuest && (
          <Field
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={user?.email}
            required
            maxLength={254}
            error={book.error}
          />
        )}
        <p>
          <strong>Pay at venue.</strong> You can cancel in My bookings until the slot starts.
        </p>

        <div role="alert">
          {priceChanged && (
            <Notice kind="warning">
              The price changed from {formatPaise(agreedPrice)} to <strong>{formatPaise(priceNow)}</strong>. Nothing is
              booked yet.
            </Notice>
          )}
          {waitingForPrice && (
            <Notice kind="warning">
              The price of this slot has changed.{' '}
              {props.priceCheckFailed ? (
                <button type="button" className="text-button" onClick={props.onRefresh}>
                  Get the new price
                </button>
              ) : (
                'Getting the new price…'
              )}
            </Notice>
          )}
          {answerLost && (
            <Notice kind="error">
              We did not get an answer, so we cannot tell if your booking went through. Press the button again to find
              out, or look in <Link to="/bookings">My bookings</Link>. You will not be booked twice.
            </Notice>
          )}
        </div>
        {!answerLost && !hasCode(book.error, 'PRICE_CHANGED') && (
          <FormError error={book.error} shown={[nameField, phoneField, 'email']} />
        )}
        {hasCode(book.error, 'BOOKING_LIMIT') && <Link to="/bookings">Go to my bookings</Link>}

        {/* The key makes a new button when the price changes, so a press that began on the old price does not count. */}
        <button key={price} className="button" disabled={book.isPending || waitingForPrice}>
          {book.isPending ? 'Booking…' : priceChanged ? `Book slot for ${formatPaise(price)}` : 'Book slot'}
        </button>
      </form>
    </Dialog>
  );
}
