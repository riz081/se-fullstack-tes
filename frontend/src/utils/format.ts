import { formatDistanceToNow } from 'date-fns';

const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

export function formatIDR(value: number): string {
  return idrFormatter.format(value);
}

export function formatRelativeTime(isoDateOrNull: string | null): string {
  if (!isoDateOrNull) {
    return 'Never';
  }
  const date = new Date(isoDateOrNull);
  if (Number.isNaN(date.getTime())) {
    return 'Never';
  }
  return formatDistanceToNow(date, { addSuffix: true });
}
