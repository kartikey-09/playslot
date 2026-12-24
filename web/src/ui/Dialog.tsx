import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { FormError } from './form';
import './dialog.css';

type DialogProps = {
  title: string;
  onClose: () => void;
  /** Something is being sent: the dialog stays until its result is known. */
  isBusy?: boolean;
  children: ReactNode;
};

/** A sheet at the bottom on phones, a panel at the side on wide screens. */
export function Dialog({ title, onClose, isBusy = false, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pressedBackdrop = useRef(false);

  // Layout effect: the clean-up must run while the dialog is still in the page, so that closing it gives focus back.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
      else document.getElementById('main')?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (isBusy) event.preventDefault();
      }}
      onClose={() => {
        // React's development double mount closes and reopens it; that close event arrives while it is open again.
        if (!ref.current || ref.current.open) return;
        // Browsers let a second Escape through although the first was prevented.
        if (isBusy) ref.current.showModal();
        else onClose();
      }}
      // A text selection dragged out of a field also ends in a click on the backdrop, so look at where it began.
      onPointerDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && pressedBackdrop.current && !isBusy) onClose();
      }}
    >
      <div className="dialog-body">
        <div className="dialog-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} disabled={isBusy} aria-label="Close">
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2 2l12 12M14 2L2 14" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

type ConfirmProps = Omit<DialogProps, 'isBusy'> & {
  action: string;
  pendingAction: string;
  keep: string;
  isPending: boolean;
  error: Error | null;
  onConfirm: () => void;
};

export function ConfirmDialog({
  action,
  pendingAction,
  keep,
  isPending,
  error,
  onConfirm,
  children,
  ...dialog
}: ConfirmProps) {
  return (
    <Dialog {...dialog} isBusy={isPending}>
      {children}
      <FormError error={error} />
      <div className="dialog-actions">
        <button className="button button-danger" onClick={onConfirm} disabled={isPending}>
          {isPending ? pendingAction : action}
        </button>
        <button className="button button-plain" onClick={dialog.onClose} disabled={isPending}>
          {keep}
        </button>
      </div>
    </Dialog>
  );
}
