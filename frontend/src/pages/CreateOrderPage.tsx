import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, createOrder, listAllProducts } from '../api/client';
import type { CreateOrderInput } from '../api/types';
import { validateOrder } from '../utils/validation';

interface OrderItemForm {
  sku: string;
  qty: string;
}

export function CreateOrderPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [customer, setCustomer] = useState('');
  const [items, setItems] = useState<OrderItemForm[]>([
    { sku: '', qty: '1' },
  ]);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [itemErrors, setItemErrors] = useState<Record<string, string>>({});

  const productsQuery = useQuery({
    queryKey: ['products', 'order-options'],
    queryFn: () => listAllProducts(),
  });

  const products = productsQuery.data ?? [];

  const mutation = useMutation({
    mutationFn: createOrder,
    onSuccess: async (order) => {
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      navigate(`/orders/${order.id}`);
    },
    onError: (err: unknown) => {
      setItemErrors({});

      if (err instanceof ApiError) {
        if (err.code === 'INSUFFICIENT_STOCK') {
          const message =
            `Insufficient stock for ${err.sku ?? 'the selected product'}. ` +
            `Available: ${err.available ?? 'unknown'}.`;

          setFormErrors([message]);

          if (err.sku) {
            setItemErrors({ [err.sku]: message });
          }

          void queryClient.invalidateQueries({
            queryKey: ['products'],
          });
          return;
        }

        if (err.code === 'VALIDATION_ERROR') {
          setFormErrors(
            err.details?.length ? err.details : [err.message]
          );
          return;
        }

        if (err.code === 'UNKNOWN_SKU') {
          const message = err.sku
            ? `Unknown SKU: ${err.sku}. Please select another product.`
            : err.message;

          setFormErrors([message]);

          if (err.sku) {
            setItemErrors({ [err.sku]: message });
          }

          void queryClient.invalidateQueries({
            queryKey: ['products'],
          });
          return;
        }
      }

      setFormErrors([
        'Failed to create order. Please check your connection and try again.',
      ]);
    },
  });

  const clearErrors = () => {
    setFormErrors([]);
    setItemErrors({});
  };

  const updateItem = (
    index: number,
    field: keyof OrderItemForm,
    value: string
  ) => {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      )
    );
    clearErrors();
  };

  const addItem = () => {
    setItems((current) => [...current, { sku: '', qty: '1' }]);
    clearErrors();
  };

  const removeItem = (index: number) => {
    setItems((current) =>
      current.length > 1
        ? current.filter((_, itemIndex) => itemIndex !== index)
        : current
    );
    clearErrors();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (
      mutation.isPending ||
      productsQuery.isPending ||
      productsQuery.isError ||
      products.length === 0
    ) {
      return;
    }

    clearErrors();

    const payload: CreateOrderInput = {
      customer: customer.trim(),
      items: items.map((item) => ({
        sku: item.sku.trim(),
        qty: item.qty.trim() === '' ? NaN : Number(item.qty),
      })),
    };

    const errors = validateOrder(payload);

    if (errors.length > 0) {
      setFormErrors(errors);
      return;
    }

    mutation.mutate(payload);
  };

  return (
    <section>
      <h1>Create Order</h1>
      <p>
        <Link to="/">Back to Products</Link>
      </p>

      {productsQuery.isPending && <p>Loading products...</p>}

      {productsQuery.isError && (
        <div role="alert">
          <p>Failed to load product options.</p>
          <button
            type="button"
            disabled={productsQuery.isFetching}
            onClick={() => void productsQuery.refetch()}
          >
            {productsQuery.isFetching ? 'Retrying...' : 'Retry'}
          </button>
        </div>
      )}

      {productsQuery.isSuccess && products.length === 0 && (
        <p>No products available. Create a product first.</p>
      )}

      {formErrors.length > 0 && (
        <div role="alert">
          <ul>
            {formErrors.map((message, index) => (
              <li key={`${index}-${message}`}>{message}</li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <fieldset
          disabled={
            mutation.isPending ||
            productsQuery.isPending ||
            productsQuery.isError ||
            products.length === 0
          }
        >
          <legend>Order information</legend>

          <div>
            <label htmlFor="order-customer">Customer name</label>
            <br />
            <input
              id="order-customer"
              type="text"
              value={customer}
              required
              onChange={(event) => {
                setCustomer(event.target.value);
                clearErrors();
              }}
            />
          </div>

          <h2>Items</h2>

          {items.map((item, index) => {
            const rowError = itemErrors[item.sku];
            const errorId = `order-item-error-${index}`;

            return (
              <fieldset key={index}>
                <legend>Item {index + 1}</legend>

                <div>
                  <label htmlFor={`order-sku-${index}`}>
                    Product / SKU
                  </label>
                  <br />
                  <select
                    id={`order-sku-${index}`}
                    value={item.sku}
                    required
                    aria-invalid={Boolean(rowError)}
                    aria-describedby={rowError ? errorId : undefined}
                    onChange={(event) =>
                      updateItem(index, 'sku', event.target.value)
                    }
                  >
                    <option value="">Select a product</option>

                    {item.sku &&
                      !products.some((product) => product.sku === item.sku) && (
                        <option value={item.sku} disabled>
                          {item.sku} — Unavailable
                        </option>
                      )}

                    {products.map((product) => (
                      <option key={product.id} value={product.sku}>
                        {product.sku} — {product.name} — Stock: {product.stock}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor={`order-qty-${index}`}>Quantity</label>
                  <br />
                  <input
                    id={`order-qty-${index}`}
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={item.qty}
                    aria-invalid={Boolean(rowError)}
                    aria-describedby={rowError ? errorId : undefined}
                    onChange={(event) =>
                      updateItem(index, 'qty', event.target.value)
                    }
                  />
                </div>

                {rowError && <p id={errorId}>{rowError}</p>}

                <button
                  type="button"
                  disabled={items.length === 1}
                  onClick={() => removeItem(index)}
                >
                  Remove item
                </button>
              </fieldset>
            );
          })}

          <button type="button" onClick={addItem}>
            Add item
          </button>

          <button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Submitting...' : 'Submit order'}
          </button>
        </fieldset>
      </form>
    </section>
  );
}