import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { listMovements } from '../api/client';
import type { Product } from '../api/types';
import { formatRelativeTime } from '../utils/format';

interface MovementHistoryDialogProps {
  open: boolean;
  product: Product | null;
  onClose: () => void;
}

export function MovementHistoryDialog({ open, product, onClose }: MovementHistoryDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && product) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, product]);

  const productId = product?.id ?? 0;
  const {
    data,
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['products', productId, 'movements'],
    queryFn: () => listMovements(productId),
    enabled: open && product !== null,
  });

  const movements = data?.data ?? [];

  return (
    <dialog ref={dialogRef} onClose={onClose}>
      <div>
        <h2>Movement History{product ? ` — ${product.sku} (${product.name})` : ''}</h2>

        {isPending ? (
          <p>Loading movement history...</p>
        ) : isError ? (
          <div role="alert">
            <p>{error instanceof Error ? error.message : 'Failed to load movement history'}</p>
            <button type="button" onClick={() => refetch()}>
              Retry
            </button>
          </div>
        ) : movements.length === 0 ? (
          <p>No movement history found.</p>
        ) : (
          <table border={1} cellPadding={6} style={{ borderCollapse: 'collapse', width: '100%' }}>
            <thead>
              <tr>
                <th>Type</th>
                <th>Quantity</th>
                <th>Note</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id}>
                  <td>{m.type}</td>
                  <td>{m.qty}</td>
                  <td>{m.note ?? '-'}</td>
                  <td>{formatRelativeTime(m.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div style={{ marginTop: '1rem' }}>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
}
