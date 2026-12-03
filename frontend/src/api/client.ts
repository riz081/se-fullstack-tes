import type {
  CreateOrderInput,
  CreateProductInput,
  ErrorEnvelope,
  MovementListResponse,
  Product,
  ProductListResponse,
  SalesOrder,
  StockAdjustmentInput,
  StockAdjustmentResponse,
  UpdateProductInput,
} from './types';

export class ApiError extends Error {
  status: number;
  code: string;
  available?: number;
  sku?: string;
  details?: string[];

  constructor(
    status: number,
    code: string,
    message: string,
    extra?: { available?: number; sku?: string; details?: string[] }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.available = extra?.available;
    this.sku = extra?.sku;
    this.details = extra?.details;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new ApiError(
        response.status,
        'INVALID_RESPONSE',
        response.statusText || 'Invalid JSON response from server'
      );
    }
  }


  if (!response.ok) {
    const envelope = parsed as ErrorEnvelope | null;
    if (envelope?.error) {
      throw new ApiError(response.status, envelope.error.code, envelope.error.message, {
        available: envelope.error.available,
        sku: envelope.error.sku,
        details: envelope.error.details,
      });
    }
    throw new ApiError(response.status, 'HTTP_ERROR', response.statusText || 'Request failed');
  }

  return parsed as T;
}

export async function listAllProducts(search?: string): Promise<Product[]> {
  const limit = 100;
  const firstPage = await listProducts({ search, page: 1, limit });
  const allProducts: Product[] = [...firstPage.data];

  const totalPages = Math.ceil(firstPage.total / limit);
  if (totalPages > 1) {
    const remainingPromises: Promise<ProductListResponse>[] = [];
    for (let page = 2; page <= totalPages; page++) {
      remainingPromises.push(listProducts({ search, page, limit }));
    }
    const remainingPages = await Promise.all(remainingPromises);
    for (const res of remainingPages) {
      allProducts.push(...res.data);
    }
  }

  return allProducts;
}


export function listProducts(params: { search?: string; page?: number; limit?: number } = {}): Promise<ProductListResponse> {
  const searchParams = new URLSearchParams();
  if (params.search && params.search.trim() !== '') {
    searchParams.set('search', params.search.trim());
  }
  if (params.page !== undefined) {
    searchParams.set('page', String(params.page));
  }
  if (params.limit !== undefined) {
    searchParams.set('limit', String(params.limit));
  }

  const query = searchParams.toString();
  const path = query ? `/api/products?${query}` : '/api/products';
  return request<ProductListResponse>(path);
}

export function createProduct(input: CreateProductInput): Promise<Product> {
  return request<Product>('/api/products', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateProduct(id: number, input: UpdateProductInput): Promise<Product> {
  return request<Product>(`/api/products/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function deleteProduct(id: number): Promise<void> {
  return request<void>(`/api/products/${id}`, {
    method: 'DELETE',
  });
}

export function adjustStock(productId: number, input: StockAdjustmentInput): Promise<StockAdjustmentResponse> {
  return request<StockAdjustmentResponse>(`/api/products/${productId}/stock`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function listMovements(productId: number): Promise<MovementListResponse> {
  return request<MovementListResponse>(`/api/products/${productId}/movements`);
}

export function createOrder(input: CreateOrderInput): Promise<SalesOrder> {
  return request<SalesOrder>('/api/orders', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function getOrder(id: number): Promise<SalesOrder> {
  return request<SalesOrder>(`/api/orders/${id}`);
}

export function cancelOrder(id: number): Promise<SalesOrder> {
  return request<SalesOrder>(`/api/orders/${id}/cancel`, {
    method: 'POST',
  });
}
