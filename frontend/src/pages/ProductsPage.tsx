import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, deleteProduct, listAllProducts } from '../api/client';
import type { Product } from '../api/types';
import { AdjustStockDialog } from '../components/AdjustStockDialog';
import { MovementHistoryDialog } from '../components/MovementHistoryDialog';
import { ProductFormDialog } from '../components/ProductFormDialog';
import { useDebounce } from '../hooks/useDebounce';
import { formatIDR, formatRelativeTime } from '../utils/format';

type ProductFilter = 'all' | 'active' | 'inactive' | 'low';

export function ProductsPage() {
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState('');
  const [filter, setFilter] = useState<ProductFilter>('all');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [formOpen, setFormOpen] = useState(false);
  const [formProduct, setFormProduct] = useState<Product | null>(null);
  const [adjustProduct, setAdjustProduct] = useState<Product | null>(null);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const debouncedSearch = useDebounce(searchInput, 300);

  const {
    data: products = [],
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['products', 'list', debouncedSearch],
    queryFn: () => listAllProducts(debouncedSearch),
  });

  const { data: allProductsForSummary = [] } = useQuery({
    queryKey: ['products', 'summary'],
    queryFn: () => listAllProducts(),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteProduct(id),
    onMutate: (id) => {
      setDeletingId(id);
      setActionError(null);
    },
    onSuccess: async () => {
      setPage(1);
      await queryClient.invalidateQueries({ queryKey: ['products'] });
    },
    onError: (err: unknown) => {
      let message = 'Failed to delete product. Please try again.';

      if (err instanceof ApiError && err.code === 'PRODUCT_HAS_HISTORY') {
        message =
          'This product cannot be deleted because it has stock movement history ' +
          'from stock adjustments or transactions. This history must be preserved.\n\n' +
          'To deactivate this product, click Edit, uncheck Active, then click Save.';
      } else if (err instanceof Error) {
        message = err.message;
      }

      setActionError(message);
      window.alert(message);
    },
    onSettled: () => {
      setDeletingId(null);
    },
  });

  const summary = useMemo(() => {
    const totalProducts = allProductsForSummary.length;
    let activeProducts = 0;
    let totalStockValue = 0;
    let lowStockCount = 0;

    for (const p of allProductsForSummary) {
      if (p.is_active) activeProducts += 1;
      totalStockValue += p.price * p.stock;
      if (p.stock <= 10) lowStockCount += 1;
    }

    return { totalProducts, activeProducts, totalStockValue, lowStockCount };
  }, [allProductsForSummary]);

  const filteredProducts = useMemo(() => {
    switch (filter) {
      case 'active':
        return products.filter((p) => p.is_active);
      case 'inactive':
        return products.filter((p) => !p.is_active);
      case 'low':
        return products.filter((p) => p.stock <= 10);
      default:
        return products;
    }
  }, [products, filter]);

  const totalPages = Math.ceil(filteredProducts.length / pageSize);
  const start = (page - 1) * pageSize;
  const visibleProducts = filteredProducts.slice(start, start + pageSize);

  const handleOpenCreate = () => {
    setActionError(null);
    setFormProduct(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (product: Product) => {
    setActionError(null);
    setFormProduct(product);
    setFormOpen(true);
  };

  const handleDelete = (product: Product) => {
    setActionError(null);
    const confirmed = window.confirm(`Delete product ${product.sku} (${product.name})?`);
    if (!confirmed) return;
    deleteMutation.mutate(product.id);
  };

  return (
    <section>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1>Products</h1>
        <button type="button" onClick={handleOpenCreate}>
          Add Product
        </button>
      </div>

      {actionError && <p role="alert">{actionError}</p>}

      <dl style={{ display: 'flex', gap: '2rem', marginBottom: '1.5rem' }}>
        <div>
          <dt>Total Products</dt>
          <dd style={{ margin: 0, fontWeight: 'bold' }}>{summary.totalProducts}</dd>
        </div>
        <div>
          <dt>Active Products</dt>
          <dd style={{ margin: 0, fontWeight: 'bold' }}>{summary.activeProducts}</dd>
        </div>
        <div>
          <dt>Total Stock Value</dt>
          <dd style={{ margin: 0, fontWeight: 'bold' }}>{formatIDR(summary.totalStockValue)}</dd>
        </div>
        <div>
          <dt>Low Stock Count</dt>
          <dd style={{ margin: 0, fontWeight: 'bold' }}>{summary.lowStockCount}</dd>
        </div>
      </dl>

      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
        <div>
          <label htmlFor="product-search">Search: </label>
          <input
            id="product-search"
            type="search"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder="SKU or product name..."
          />
        </div>

        <div>
          <label htmlFor="product-filter">Filter: </label>
          <select
            id="product-filter"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value as ProductFilter);
              setPage(1);
            }}
          >
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="low">Low stock</option>
          </select>
        </div>
      </div>

      {isPending ? (
        <p>Loading products...</p>
      ) : isError ? (
        <div role="alert">
          <p>{error instanceof Error ? error.message : 'Failed to load products'}</p>
          <button type="button" onClick={() => refetch()}>
            Retry
          </button>
        </div>
      ) : filteredProducts.length === 0 ? (
        <p>No products found.</p>
      ) : (
        <>
          <table border={1} cellPadding={8} style={{ borderCollapse: 'collapse', width: '100%' }}>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Name</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Status</th>
                <th>Last Movement</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleProducts.map((product) => {
                const isDeleting = deletingId === product.id;
                return (
                  <tr key={product.id}>
                    <td>{product.sku}</td>
                    <td>{product.name}</td>
                    <td>{formatIDR(product.price)}</td>
                    <td>{product.stock}</td>
                    <td>{product.is_active ? 'Active' : 'Inactive'}</td>
                    <td>{formatRelativeTime(product.last_movement_at)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.25rem' }}>
                        <button
                          type="button"
                          aria-label={`Adjust ${product.sku}`}
                          onClick={() => {
                            setActionError(null);
                            setAdjustProduct(product);
                          }}
                        >
                          Adjust
                        </button>
                        <button
                          type="button"
                          aria-label={`History ${product.sku}`}
                          onClick={() => {
                            setActionError(null);
                            setHistoryProduct(product);
                          }}
                        >
                          History
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit ${product.sku}`}
                          onClick={() => handleOpenEdit(product)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${product.sku}`}
                          disabled={isDeleting}
                          onClick={() => handleDelete(product)}
                        >
                          {isDeleting ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginTop: '1rem' }}>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((prev) => prev - 1)}
            >
              Previous
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((prev) => prev + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}

      {formOpen && (
        <ProductFormDialog
          open={formOpen}
          product={formProduct}
          onClose={() => {
            setFormOpen(false);
            setFormProduct(null);
          }}
        />
      )}

      {adjustProduct !== null && (
        <AdjustStockDialog
          open={true}
          product={adjustProduct}
          onClose={() => setAdjustProduct(null)}
        />
      )}

      {historyProduct !== null && (
        <MovementHistoryDialog
          open={true}
          product={historyProduct}
          onClose={() => setHistoryProduct(null)}
        />
      )}
    </section>
  );
}