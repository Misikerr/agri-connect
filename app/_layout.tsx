import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '@/theme/tokens';
import { SessionProvider } from '@/state/SessionContext';
import { CartProvider } from '@/state/CartContext';

export default function RootLayout() {
  return (
    <SessionProvider>
      <CartProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
      </CartProvider>
    </SessionProvider>
  );
}
