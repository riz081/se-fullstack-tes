import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, createProduct, updateProduct } from '../api/client';
import type { Product } from '../api/types';

interface ProductFormDialogProps {
  open: boolean;
  product: Product | null;
  onClose: () => void;
}

export function ProductFormDialog({ open, product, onClose }: ProductFormDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();

  const [sku, setSku] = useState(product?.sku ?? '');
  const [name, setName] = useState(product?.name ?? '');
  const [price, setPrice] = useState(product ? String(product.price) : '');
  const [isActive, setIsActive] = useState(product?.is_active ?? true);
  const [formError, setFormError] = useState<string | null>(null);

  const isEditMode = product !== null;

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
    setSku('');
    setName('');
    setPrice('');
    setIsActive(true);
    setFormError(null);
    onClose();
  };

  const mutation = useMutation({
    mutationFn: async (payload: { sku: string; name: string; price: number; is_active: boolean }) => {
      if (isEditMode && product) {
        return updateProduct(product.id, payload);
      }
      return createProduct(payload);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      handleClose();
    },
    onError: (err: unknown) => {
      if (err instanceof ApiError) {
        setFormError(`${err.code}: ${err.message}`);
      } else if (err instanceof Error) {
        setFormError(err.message);
      } else {
        setFormError('Failed to save product');
      }
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedSku = product ? product.sku : sku.trim();
    const trimmedName = name.trim();
    const parsedPrice = Number(price);

    if (!trimmedSku) {
      setFormError('SKU is required');
      return;
    }
    if (!trimmedName) {
      setFormError('Name is required');
      return;
    }
    if (price.trim() === '' || !Number.isInteger(parsedPrice) || parsedPrice < 0) {
      setFormError('Price must be an integer greater than or equal to 0');
      return;
    }

    mutation.mutate({
      sku: trimmedSku,
      name: trimmedName,
      price: parsedPrice,
      is_active: isActive,
    });
  };

  return (
    <dialog ref={dialogRef} onClose={handleClose}>
      <form onSubmit={handleSubmit}>
        <h2>{isEditMode ? `Edit Product (${product.sku})` : 'Add Product'}</h2>

        {formError && <p role="alert">{formError}</p>}

        <div>
          <label htmlFor="product-sku">SKU</label>
          <br />
          <input
            id="product-sku"
            type="text"
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            disabled={isEditMode || mutation.isPending}
            aria-describedby="product-sku-help"
            />
            <small id="product-sku-help">
                SKU is only defined when creating a product and cannot be changed.
            </small>
        </div>

        <div>
          <label htmlFor="product-name">Name</label>
          <br />
          <input
            id="product-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={mutation.isPending}
          />
        </div>

        <div>
          <label htmlFor="product-price">Price (IDR)</label>
          <br />
          <input
            id="product-price"
            type="number"
            min={0}
            step={1}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            disabled={mutation.isPending}
          />
        </div>

        <div>
          <label>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              disabled={mutation.isPending}
            />
            Active
          </label>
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
