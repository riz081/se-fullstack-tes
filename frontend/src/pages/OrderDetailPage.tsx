import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ApiError, cancelOrder, getOrder } from '../api/client';
import { formatIDR } from '../utils/format';

function formatTimestamp(value: string): string {
  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? 'Invalid date'
    : date.toLocaleString();
}

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const orderId = Number(id);

  const isValidId =
    /^\d+$/.test(id ?? '') &&
    Number.isSafeInteger(orderId) &&
    orderId > 0;

  return (
    <section>
      <h1>Order Detail</h1>

      <p>
        <Link to="/">Back to Products</Link>
      </p>

      {isValidId ? (
        <OrderDetailContent key={orderId} orderId={orderId} />
      ) : (
        <p role="alert">
          Invalid order ID. ID must be a positive integer.
        </p>
      )}
    </section>
  );
}

function OrderDetailContent({ orderId }: { orderId: number }) {
  const queryClient = useQueryClient();

  const orderQuery = useQuery({
    queryKey: ['orders', orderId],
    queryFn: () => getOrder(orderId),
    retry: (failureCount, error) => {
      if (
        error instanceof ApiError &&
        error.status >= 400 &&
        error.status < 500
      ) {
        return false;
      }

      return failureCount < 1;
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => cancelOrder(orderId),
    onSuccess: async (updatedOrder) => {
      queryClient.setQueryData(['orders', orderId], updatedOrder);

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['orders', orderId],
        }),
        queryClient.invalidateQueries({
          queryKey: ['products'],
        }),
      ]);
    },
    onError: async (err: unknown) => {
      if (
        err instanceof ApiError &&
        err.code === 'ORDER_ALREADY_CANCELLED'
      ) {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: ['orders', orderId],
          }),
          queryClient.invalidateQueries({
            queryKey: ['products'],
          }),
        ]);
      }
    },
  });

  const order = orderQuery.data;

  const handleCancel = () => {
    if (
      !order ||
      order.status !== 'CREATED' ||
      cancelMutation.isPending
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Cancel order #${order.id}? Its stock quantities will be restored.`
    );

    if (confirmed) {
      cancelMutation.mutate();
    }
  };

  if (orderQuery.isPending) {
    return <p>Loading order...</p>;
  }

  if (!order) {
    const message =
      orderQuery.error instanceof ApiError &&
      orderQuery.error.status === 404
        ? 'Order not found.'
        : 'Failed to load order. Please try again.';

    return (
      <div role="alert">
        <p>{message}</p>
        <button
          type="button"
          disabled={orderQuery.isFetching}
          onClick={() => void orderQuery.refetch()}
        >
          {orderQuery.isFetching ? 'Retrying...' : 'Retry'}
        </button>
      </div>
    );
  }

  const cancelError = cancelMutation.error;

  const cancelErrorMessage =
    cancelError instanceof ApiError &&
    cancelError.code === 'ORDER_ALREADY_CANCELLED'
      ? 'ORDER_ALREADY_CANCELLED: This order has already been cancelled.'
      : 'Failed to cancel order. Please try again.';

  const alreadyCancelled =
    order.status === 'CANCELLED' ||
    (cancelError instanceof ApiError &&
      cancelError.code === 'ORDER_ALREADY_CANCELLED');

  return (
    <>
      <h2>Order #{order.id}</h2>

      {orderQuery.isError && (
        <div role="alert">
          <p>Failed to refresh order. Displayed data may be outdated.</p>
          <button
            type="button"
            disabled={orderQuery.isFetching}
            onClick={() => void orderQuery.refetch()}
          >
            {orderQuery.isFetching ? 'Retrying...' : 'Retry'}
          </button>
        </div>
      )}

      {cancelMutation.isError && (
        <p role="alert">{cancelErrorMessage}</p>
      )}

      <dl>
        <dt>Customer</dt>
        <dd>{order.customer}</dd>

        <dt>Status</dt>
        <dd>{order.status}</dd>

        <dt>Created time</dt>
        <dd>
          <time dateTime={order.created_at}>
            {formatTimestamp(order.created_at)}
          </time>
        </dd>

        {order.cancelled_at && (
          <>
            <dt>Cancelled time</dt>
            <dd>
              <time dateTime={order.cancelled_at}>
                {formatTimestamp(order.cancelled_at)}
              </time>
            </dd>
          </>
        )}

        <dt>Total</dt>
        <dd>{formatIDR(order.total)}</dd>
      </dl>

      <table>
        <caption>Order items</caption>
        <thead>
          <tr>
            <th scope="col">SKU</th>
            <th scope="col">Qty</th>
            <th scope="col">Unit price</th>
            <th scope="col">Line total</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item) => (
            <tr key={item.id}>
              <td>{item.sku}</td>
              <td>{item.qty}</td>
              <td>{formatIDR(item.unit_price)}</td>
              <td>{formatIDR(item.unit_price * item.qty)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p>
        <button
          type="button"
          disabled={
            alreadyCancelled ||
            order.status !== 'CREATED' ||
            cancelMutation.isPending
          }
          onClick={handleCancel}
        >
          {cancelMutation.isPending
            ? 'Cancelling...'
            : alreadyCancelled
              ? 'Order cancelled'
              : 'Cancel order'}
        </button>
      </p>
    </>
  );
}