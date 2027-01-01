import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ProductSummary } from '@/types/marketplace';
import { useSession } from '@/state/SessionContext';

export interface CartItem { product: ProductSummary; quantity: number }
interface CartContextValue {
  items: CartItem[];
  count: number;
  subtotal: number;
  addItem: (product: ProductSummary, quantity: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const [items, setItems] = useState<CartItem[]>([]);
  useEffect(() => { setItems([]); }, [user?.id]);
  const addItem = useCallback((product: ProductSummary, quantity: number) => {
    setItems(previous => {
      const existing = previous.find(item => item.product._id === product._id);
      if (existing) return previous.map(item => item.product._id === product._id ? { product, quantity: item.quantity + quantity } : item);
      return [...previous, { product, quantity }];
    });
  }, []);
  const setQuantity = useCallback((productId: string, quantity: number) => setItems(previous => previous.map(item => item.product._id === productId ? { ...item, quantity } : item)), []);
  const removeItem = useCallback((productId: string) => setItems(previous => previous.filter(item => item.product._id !== productId)), []);
  const clear = useCallback(() => setItems([]), []);
  const value = useMemo(() => ({ items, count: items.reduce((sum, item) => sum + item.quantity, 0), subtotal: items.reduce((sum, item) => sum + item.quantity * item.product.pricePerUnit, 0), addItem, setQuantity, removeItem, clear }), [items, addItem, setQuantity, removeItem, clear]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart must be used within CartProvider');
  return value;
}
