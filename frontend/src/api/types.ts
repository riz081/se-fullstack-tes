export type OrderStatus = 'CREATED' | 'CANCELLED';
export type MovementType = 'in' | 'out';

export interface Product {
  id: number;
  sku: string;
  name: string;
  price: number;
  stock: number;
  is_active: boolean;
  created_at: string;
  last_movement_at: string | null;
}

export interface StockMovement {
  id: number;
  product_id: number;
  type: MovementType;
  qty: number;
  note: string | null;
  created_at: string;
}

export interface SalesOrderItem {
  id: number;
  order_id: number;
  sku: string;
  qty: number;
  unit_price: number;
}

export interface SalesOrder {
  id: number;
  customer: string;
  status: OrderStatus;
  total: number;
  created_at: string;
  cancelled_at: string | null;
  items: SalesOrderItem[];
}

export interface ProductListResponse {
  data: Product[];
  page: number;
  limit: number;
  total: number;
}

export interface MovementListResponse {
  data: StockMovement[];
}

export interface StockAdjustmentResponse {
  movement: StockMovement;
  stock: number;
}

export interface ErrorDetail {
  code: string;
  message: string;
  available?: number;
  sku?: string;
  details?: string[];
}

export interface ErrorEnvelope {
  error: ErrorDetail;
}

export interface CreateProductInput {
  sku: string;
  name: string;
  price: number;
  is_active?: boolean;
}

export interface UpdateProductInput {
  sku: string;
  name: string;
  price: number;
  is_active: boolean;
}

export interface StockAdjustmentInput {
  type: MovementType;
  qty: number;
  note?: string;
}

export interface CreateOrderItemInput {
  sku: string;
  qty: number;
}

export interface CreateOrderInput {
  customer: string;
  items: CreateOrderItemInput[];
}
