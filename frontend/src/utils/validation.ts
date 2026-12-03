import type { CreateOrderInput, StockAdjustmentInput } from '../api/types';

export function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

export function validateStockAdjustment(input: Partial<StockAdjustmentInput>): string[] {
  const errors: string[] = [];

  if (input.type !== 'in' && input.type !== 'out') {
    errors.push("Type must be 'in' or 'out'");
  }

  if (!isPositiveInteger(input.qty)) {
    errors.push('Quantity must be a positive integer');
  }

  return errors;
}

export function validateOrder(input: Partial<CreateOrderInput>): string[] {
  const errors: string[] = [];

  if (!input.customer || input.customer.trim() === '') {
    errors.push('Customer is required');
  }

  if (!input.items || input.items.length === 0) {
    errors.push('At least one order item is required');
    return errors;
  }

  const seenSKUs = new Set<string>();
  input.items.forEach((item, index) => {
    const sku = item.sku?.trim() ?? '';
    if (sku === '') {
      errors.push(`Item #${index + 1}: SKU is required`);
    } else if (seenSKUs.has(sku)) {
      errors.push(`Item #${index + 1}: Duplicate SKU (${sku})`);
    } else {
      seenSKUs.add(sku);
    }

    if (!isPositiveInteger(item.qty)) {
      errors.push(`Item #${index + 1}: Quantity must be a positive integer`);
    }
  });

  return errors;
}
