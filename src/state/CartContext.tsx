import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ProductSummary } from '@/types/marketplace';
import { getProductTransportMeta } from '@/utils/transport';
import { useSession } from '@/state/SessionContext';

export interface CartItem {
  product: ProductSummary;
  quantity: number;
  buyerTransportPercent: number;
}
interface CartContextValue {
  items: CartItem[];
  count: number;
  subtotal: number;
  transportTotal: number;
  totalPayable: number;
  addItem: (product: ProductSummary, quantity: number, buyerTransportPercent?: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  setTransportPercent: (productId: string, buyerTransportPercent: number) => void;
  removeItem: (productId: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const [items, setItems] = useState<CartItem[]>([]);
  useEffect(() => { setItems([]); }, [user?.id]);
  const addItem = useCallback((product: ProductSummary, quantity: number, buyerTransportPercent?: number) => {
    const meta = getProductTransportMeta(product, buyerTransportPercent);
    setItems(previous => {
      const existing = previous.find(item => item.product._id === product._id);
      if (existing) {
        return previous.map(item =>
          item.product._id === product._id
            ? {
                product,
                quantity: item.quantity + quantity,
                buyerTransportPercent: buyerTransportPercent !== undefined ? meta.selectedPercent : item.buyerTransportPercent
              }
            : item
        );
      }
      return [...previous, { product, quantity, buyerTransportPercent: meta.selectedPercent }];
    });
  }, []);
  const setQuantity = useCallback((productId: string, quantity: number) => setItems(previous => previous.map(item => item.product._id === productId ? { ...item, quantity } : item)), []);
  const setTransportPercent = useCallback((productId: string, buyerTransportPercent: number) => setItems(previous => previous.map(item => item.product._id === productId ? { ...item, buyerTransportPercent } : item)), []);
  const removeItem = useCallback((productId: string) => setItems(previous => previous.filter(item => item.product._id !== productId)), []);
  const clear = useCallback(() => setItems([]), []);
  const value = useMemo(() => {
    const subtotal = items.reduce((sum, item) => sum + item.quantity * item.product.pricePerUnit, 0);
    const transportTotal = Math.round(items.reduce((sum, item) => sum + getProductTransportMeta(item.product, item.buyerTransportPercent).buyerTransport, 0) * 100) / 100;
    const totalPayable = Math.round((subtotal + transportTotal) * 100) / 100;
    return {
      items,
      count: items.reduce((sum, item) => sum + item.quantity, 0),
      subtotal,
      transportTotal,
      totalPayable,
      addItem,
      setQuantity,
      setTransportPercent,
      removeItem,
      clear
    };
  }, [items, addItem, setQuantity, setTransportPercent, removeItem, clear]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart must be used within CartProvider');
  return value;
}
