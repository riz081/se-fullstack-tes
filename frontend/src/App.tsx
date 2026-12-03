import { Link, Route, Routes } from 'react-router-dom';
import { ProductsPage } from './pages/ProductsPage';
import { CreateOrderPage } from './pages/CreateOrderPage';
import { OrderDetailPage } from './pages/OrderDetailPage';

export default function App() {
  return (
    <div>
      <header style={{ display: 'flex', gap: '1rem', padding: '1rem', borderBottom: '1px solid #ccc' }}>
        <strong>StockFlow</strong>
        <nav style={{ display: 'flex', gap: '1rem' }}>
          <Link to="/">Products</Link>
          <Link to="/orders/new">Create Order</Link>
        </nav>
      </header>

      <main style={{ padding: '1rem' }}>
        <Routes>
          <Route path="/" element={<ProductsPage />} />
          <Route path="/orders/new" element={<CreateOrderPage />} />
          <Route path="/orders/:id" element={<OrderDetailPage />} />
        </Routes>
      </main>
    </div>
  );
}
