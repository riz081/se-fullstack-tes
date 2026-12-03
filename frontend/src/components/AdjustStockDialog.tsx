import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adjustStock, ApiError } from '../api/client';
import type { MovementType, Product } from '../api/types';
import { validateStockAdjustment } from '../utils/validation';

interface AdjustStockDialogProps {
  open: boolean;
  product: Product | null;
  onClose: () => void;
}

export function AdjustStockDialog({ open, product, onClose }: AdjustStockDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();

  const [type, setType] = useState<MovementType>('in');
  const [qty, setQty] = useState('1');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    setType('in');
    setQty('1');
    setNote('');
    setFormError(null);
    onClose();
  };

  const mutation = useMutation({
    mutationFn: (payload: { type: MovementType; qty: number; note?: string }) => {
      if (!product) {
        return Promise.reject(new Error('No product selected'));
      }
      return adjustStock(product.id, payload);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      handleClose();
    },
    onError: (err: unknown) => {
      if (err instanceof ApiError) {
        if (err.code === 'INSUFFICIENT_STOCK' && err.available !== undefined) {
          setFormError(`Insufficient stock. Available: ${err.available}`);
        } else {
          setFormError(`${err.code}: ${err.message}`);
        }
      } else if (err instanceof Error) {
        setFormError(err.message);
      } else {
        setFormError('Failed to adjust stock');
      }
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedQty = Number(qty);
    const validationErrors = validateStockAdjustment({ type, qty: parsedQty });
    if (validationErrors.length > 0) {
      setFormError(validationErrors.join(', '));
      return;
    }

    const trimmedNote = note.trim();
    mutation.mutate({
      type,
      qty: parsedQty,
      ...(trimmedNote ? { note: trimmedNote } : {}),
    });
  };

  return (
    <dialog ref={dialogRef} onClose={handleClose}>
      <form onSubmit={handleSubmit}>
        <h2>Adjust Stock{product ? ` — ${product.sku} (${product.name})` : ''}</h2>
        {product && <p>Current stock: {product.stock}</p>}

        {formError && <p role="alert">{formError}</p>}

        <div>
          <label htmlFor="adjust-direction">Direction</label>
          <br />
          <select
            id="adjust-direction"
            value={type}
            onChange={(e) => setType(e.target.value as MovementType)}
            disabled={mutation.isPending}
          >
            <option value="in">in (Add stock)</option>
            <option value="out">out (Reduce stock)</option>
          </select>
        </div>

        <div>
          <label htmlFor="adjust-qty">Quantity</label>
          <br />
          <input
            id="adjust-qty"
            type="number"
            min={1}
            step={1}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            disabled={mutation.isPending}
          />
        </div>

        <div>
          <label htmlFor="adjust-note">Note</label>
          <br />
          <input
            id="adjust-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note..."
            disabled={mutation.isPending}
          />
        </div>

        <div>
          <button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving...' : 'Save'}
          </button>
          <button type="button" onClick={handleClose} disabled={mutation.isPending}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
