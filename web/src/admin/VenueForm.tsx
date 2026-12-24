import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, type SubmitEvent } from 'react';
import type { AdminVenue, VenueInput } from '../api/types';
import { Field, FormError, Notice, readForm } from '../ui/form';

type VenueFormProps = {
  venue?: AdminVenue;
  action: string;
  save: (venue: VenueInput) => Promise<AdminVenue>;
  onSaved?: (venue: AdminVenue) => void;
};

export function VenueForm({ venue, action, save, onSaved }: VenueFormProps) {
  const queryClient = useQueryClient();
  const saving = useMutation({
    mutationFn: save,
    onSuccess: (saved) => {
      queryClient.setQueriesData({ queryKey: ['admin', 'venue', saved.id] }, saved);
      return queryClient.invalidateQueries();
    },
  });

  // Only an input that was reset follows newer data from the server; typing in it stops that. So reset them at the start,
  // and again after a save, when nothing in them is unsaved.
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => formRef.current?.reset(), []);
  const isEditSaved = Boolean(venue) && saving.isSuccess;
  useEffect(() => {
    if (!isEditSaved) return;
    formRef.current?.reset();
    formRef.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [isEditSaved]);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = readForm(event.currentTarget);
    const input: VenueInput = {
      name: form.text('name'),
      description: form.text('description'),
      address: form.text('address'),
      area: form.text('area'),
      city: form.text('city'),
      imageUrl: form.text('imageUrl') || null,
      active: form.raw('active') === 'on',
    };
    // Given here and not above, so that it does not run when the admin has left this screen.
    saving.mutate(input, { onSuccess: onSaved });
  }

  const { error } = saving;
  return (
    <form className="venue-form" onSubmit={submit} ref={formRef}>
      <fieldset className="form" disabled={saving.isPending}>
        <Field label="Name" name="name" required defaultValue={venue?.name} error={error} />
        <Field label="Address" name="address" required defaultValue={venue?.address} error={error} />
        <div className="form-pair">
          <Field label="Area" name="area" required defaultValue={venue?.area} error={error} />
          <Field label="City" name="city" required defaultValue={venue?.city} error={error} />
        </div>
        <Field
          label="Description (optional)"
          name="description"
          rows={3}
          defaultValue={venue?.description}
          error={error}
        />
        <Field
          label="Photo link (optional)"
          name="imageUrl"
          type="url"
          inputMode="url"
          pattern="https://.+"
          title="A link that starts with https://"
          hint="Starts with https://. Without a photo, players see a drawing of the courts."
          defaultValue={venue?.imageUrl ?? ''}
          error={error}
        />
        <label className="check">
          <input type="checkbox" name="active" defaultChecked={venue?.active ?? true} />
          Active: players can find and book it
        </label>
        <FormError error={error} shown={['name', 'address', 'area', 'city', 'description', 'imageUrl']} />
        <div role="status">{saving.isSuccess && <Notice kind="good">Venue saved.</Notice>}</div>
        <button className="button">{saving.isPending ? 'Saving…' : action}</button>
      </fieldset>
    </form>
  );
}
