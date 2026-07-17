import { useCallback, useEffect, useState, type ReactNode } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type ConfirmActionOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Destructive red confirm button (default true). */
  destructive?: boolean;
};

type PendingConfirm = ConfirmActionOptions & {
  resolve: (value: boolean) => void;
};

type Listener = (pending: PendingConfirm | null) => void;

let pending: PendingConfirm | null = null;
const listeners = new Set<Listener>();

function emit(next: PendingConfirm | null) {
  pending = next;
  listeners.forEach((listener) => listener(next));
}

/**
 * Opens an in-app confirm modal (never window.confirm).
 * Resolves true if confirmed, false if cancelled.
 */
export function confirmAction(options: ConfirmActionOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (pending) {
      pending.resolve(false);
    }
    emit({ ...options, resolve });
  });
}

export function ConfirmDialogProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<PendingConfirm | null>(null);

  useEffect(() => {
    const listener: Listener = (next) => setCurrent(next);
    listeners.add(listener);
    setCurrent(pending);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const finish = useCallback((result: boolean) => {
    const active = pending;
    emit(null);
    active?.resolve(result);
  }, []);

  return (
    <>
      {children}
      <AlertDialog
        open={Boolean(current)}
        onOpenChange={(open) => {
          if (!open) finish(false);
        }}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{current?.title ?? 'Are you sure?'}</AlertDialogTitle>
            {current?.description ? (
              <AlertDialogDescription>{current.description}</AlertDialogDescription>
            ) : null}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              className="rounded-xl"
              onClick={(event) => {
                event.preventDefault();
                finish(false);
              }}
            >
              {current?.cancelLabel ?? 'Cancel'}
            </AlertDialogCancel>
            <AlertDialogAction
              className={cn(
                'rounded-xl',
                (current?.destructive ?? true) &&
                  buttonVariants({ variant: 'destructive' }),
              )}
              onClick={(event) => {
                event.preventDefault();
                finish(true);
              }}
            >
              {current?.confirmLabel ?? 'Confirm'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
