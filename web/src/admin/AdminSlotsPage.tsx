import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../api/client';
import type { AdminCourtDay, AdminSlot } from '../api/types';
import { formatLongDate } from '../lib/dates';
import { CourtSlots, slotClass, SlotFace } from '../ui/CourtSlots';
import { DateStrip, useDateParam } from '../ui/DateStrip';
import { Notice } from '../ui/form';
import { Empty, ErrorState, Loading } from '../ui/states';
import { usePageTitle } from '../ui/usePageTitle';
import { BlockDialog } from './BlockDialog';
import { ReservationDialog } from './ReservationDialog';
import { SpecialHoursDialog, WeeklyHoursDialog } from './SpecialHoursDialogs';

const REFRESH_MS = 30_000;

type Selection = { courtId: string; starts: string[] };

export default function AdminSlotsPage() {
  const { id = '' } = useParams();
  const date = useDateParam();
  const venue = useQuery({
    queryKey: ['admin', 'venue', id],
    queryFn: ({ signal }) => api.admin.venue(id, signal),
  });
  usePageTitle(venue.data ? `Slots of ${venue.data.name}` : 'Manage slots');

  if (venue.isPending) return <Loading label="Loading venue" />;
  if (!venue.data) return <ErrorState error={venue.error} onRetry={() => venue.refetch()} />;
  return (
    <>
      <div className="admin-head">
        <h1>Slots of {venue.data.name}</h1>
        <Link className="button button-plain" to={`/admin/venues/${id}`}>
          Edit venue
        </Link>
      </div>
      <p className="admin-intro">Tap free slots to block them. Tap a booked or closed slot to see who or why.</p>
      <DateStrip selected={date} />
      <DaySlots key={date} venueId={id} date={date} />
    </>
  );
}

function DaySlots({ venueId, date }: { venueId: string; date: string }) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [isBlocking, setIsBlocking] = useState(false);
  const [opened, setOpened] = useState<{ court: AdminCourtDay; slot: AdminSlot } | null>(null);
  const [hoursDialog, setHoursDialog] = useState<{ court: AdminCourtDay; use: 'special' | 'weekly' } | null>(null);
  const [message, setMessage] = useState('');
  const availability = useQuery({
    queryKey: ['admin', 'availability', venueId, date],
    queryFn: ({ signal }) => api.admin.availability(venueId, date, signal),
    refetchInterval: REFRESH_MS,
  });

  const selectedCourt = availability.data?.courts.find((court) => court.id === selection?.courtId);
  const inSelection = selectedCourt?.slots.filter((slot) => selection?.starts.includes(slot.startAt)) ?? [];
  // Only slots that are still free: a player may have booked one of them since.
  const selectedSlots = inSelection.filter((slot) => slot.status === 'AVAILABLE');

  function toggle(courtId: string, startAt: string) {
    setMessage('');
    setSelection((current) => {
      const starts = current?.courtId === courtId ? current.starts : [];
      return {
        courtId,
        starts: starts.includes(startAt) ? starts.filter((start) => start !== startAt) : [...starts, startAt],
      };
    });
  }

  function blockWholeDay(court: AdminCourtDay) {
    setMessage('');
    setSelection({ courtId: court.id, starts: court.slots.map((slot) => slot.startAt) });
    setIsBlocking(true);
  }

  function finish(result: string) {
    setMessage(result);
    setSelection(null);
    setIsBlocking(false);
    setOpened(null);
    setHoursDialog(null);
  }

  function openHours(court: AdminCourtDay, use: 'special' | 'weekly') {
    setMessage('');
    setHoursDialog({ court, use });
  }

  return (
    <>
      <h2 className="admin-day">{formatLongDate(date)}</h2>
      <div role="status">{message && <Notice kind="good">{message}</Notice>}</div>
      {availability.isPending && <Loading label="Loading slots" />}
      {availability.isError && !availability.data && (
        <ErrorState error={availability.error} onRetry={() => availability.refetch()} />
      )}
      {availability.isError && availability.data && (
        <Notice kind="warning">We could not refresh the slots, so some may be out of date. Trying again soon.</Notice>
      )}
      {availability.data?.courts.length === 0 && (
        <Empty title="No active courts">
          <p>Add a court, or make one active, to manage its slots.</p>
          <Link className="button" to={`/admin/venues/${venueId}`}>
            Edit venue
          </Link>
        </Empty>
      )}
      {availability.data?.courts.map((court) => (
        <CourtSlots
          key={court.id}
          court={court}
          actions={
            <>
              {court.hasDateHours && <p className="label label-active">Special hours</p>}
              <div className="court-actions">
                {court.slots.some((slot) => slot.status === 'AVAILABLE') && (
                  <button className="text-button" onClick={() => blockWholeDay(court)}>
                    Block whole day<span className="visually-hidden"> on {court.name}</span>
                  </button>
                )}
                <button className="text-button" onClick={() => openHours(court, 'special')}>
                  {court.hasDateHours ? 'Change special hours' : 'Special hours'}
                  <span className="visually-hidden"> on {court.name}</span>
                </button>
                {court.hasDateHours && (
                  <button className="text-button" onClick={() => openHours(court, 'weekly')}>
                    Use weekly hours again<span className="visually-hidden"> on {court.name}</span>
                  </button>
                )}
              </div>
            </>
          }
          renderSlot={(slot) => {
            if (slot.reservation) {
              return (
                <button
                  className={slotClass(slot)}
                  onClick={() => {
                    setMessage('');
                    setOpened({ court, slot });
                  }}
                >
                  <SlotFace slot={slot} note={slot.reservation.contactName ?? slot.reservation.reason} />
                </button>
              );
            }
            if (slot.status !== 'AVAILABLE') {
              return (
                <div className={slotClass(slot)}>
                  <SlotFace slot={slot} />
                </div>
              );
            }
            const isSelected = selection?.courtId === court.id && selection.starts.includes(slot.startAt);
            return (
              <button
                className={slotClass(slot)}
                aria-pressed={isSelected}
                onClick={() => toggle(court.id, slot.startAt)}
              >
                <SlotFace slot={slot} selected={isSelected} />
              </button>
            );
          }}
        />
      ))}

      {selectedCourt && selectedSlots.length > 0 && (
        <div className="selection-bar">
          <p>
            <strong>
              {selectedSlots.length} {selectedSlots.length === 1 ? 'slot' : 'slots'}
            </strong>{' '}
            on {selectedCourt.name}
          </p>
          <button className="button button-plain button-small" onClick={() => setSelection(null)}>
            Clear
          </button>
          <button className="button button-small" onClick={() => setIsBlocking(true)}>
            Block slots
          </button>
        </div>
      )}

      {isBlocking && selectedCourt && (
        <BlockDialog
          court={selectedCourt}
          slots={selectedSlots}
          skipped={inSelection.filter((slot) => slot.status === 'BOOKED').length}
          onClose={() => setIsBlocking(false)}
          onBlocked={finish}
        />
      )}
      {hoursDialog?.use === 'special' && (
        <SpecialHoursDialog
          venueId={venueId}
          courtId={hoursDialog.court.id}
          courtName={hoursDialog.court.name}
          date={date}
          onClose={() => setHoursDialog(null)}
          onSaved={finish}
        />
      )}
      {hoursDialog?.use === 'weekly' && (
        <WeeklyHoursDialog
          court={hoursDialog.court}
          date={date}
          onClose={() => setHoursDialog(null)}
          onSaved={finish}
        />
      )}
      {opened?.slot.reservation && (
        <ReservationDialog
          court={opened.court}
          reservation={opened.slot.reservation}
          onClose={() => setOpened(null)}
          onFreed={finish}
        />
      )}
    </>
  );
}
