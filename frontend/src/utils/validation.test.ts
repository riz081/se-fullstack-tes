import { describe, it, expect } from 'vitest';
import {
  isPositiveInteger,
  validateStockAdjustment,
  validateOrder,
} from './validation';

describe('isPositiveInteger', () => {
  it('returns true for positive integers', () => {
    expect(isPositiveInteger(1)).toBe(true);
    expect(isPositiveInteger(10)).toBe(true);
  });

  it('returns false for zero, negative numbers, decimals, and non-numbers', () => {
    expect(isPositiveInteger(0)).toBe(false);
    expect(isPositiveInteger(-1)).toBe(false);
    expect(isPositiveInteger(1.5)).toBe(false);
    expect(isPositiveInteger('1')).toBe(false);
  });
});

describe('validateStockAdjustment', () => {
  it('returns no errors for valid inputs', () => {
    expect(validateStockAdjustment({ type: 'in', qty: 1 })).toEqual([]);
    expect(validateStockAdjustment({ type: 'out', qty: 2 })).toEqual([]);
  });

  it('returns quantity error when qty is 0 or decimal', () => {
    const zeroErrors = validateStockAdjustment({ type: 'in', qty: 0 });
    expect(zeroErrors).toContain('Quantity must be a positive integer');

    const decimalErrors = validateStockAdjustment({ type: 'out', qty: 1.5 });
    expect(decimalErrors).toContain('Quantity must be a positive integer');
  });

  it('returns type error when type is invalid', () => {
    const typeErrors = validateStockAdjustment({
      type: 'invalid' as never,
      qty: 5,
    });
    expect(typeErrors).toContain("Type must be 'in' or 'out'");
  });
});

describe('validateOrder', () => {
  it('returns error when customer is empty', () => {
    const errors = validateOrder({
      customer: '   ',
      items: [{ sku: 'SKU-001', qty: 1 }],
    });
    expect(errors).toContain('Customer is required');
  });

  it('returns error when items array is empty', () => {
    const errors = validateOrder({
      customer: 'Budi',
      items: [],
    });
    expect(errors).toContain('At least one order item is required');
  });

  it('returns error when item qty is 0', () => {
    const errors = validateOrder({
      customer: 'Budi',
      items: [{ sku: 'SKU-001', qty: 0 }],
    });
    expect(errors).toContain('Item #1: Quantity must be a positive integer');
  });

  it('returns error when duplicate SKUs exist', () => {
    const errors = validateOrder({
      customer: 'Budi',
      items: [
        { sku: 'SKU-001', qty: 1 },
        { sku: 'SKU-001', qty: 2 },
      ],
    });
    expect(errors).toContain('Item #2: Duplicate SKU (SKU-001)');
  });

  it('returns empty error array for valid customer and items', () => {
    const errors = validateOrder({
      customer: 'Andi Wijaya',
      items: [
        { sku: 'SKU-001', qty: 2 },
        { sku: 'SKU-002', qty: 3 },
      ],
    });
    expect(errors).toEqual([]);
  });
});
