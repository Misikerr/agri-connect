import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '@/theme/tokens';
import { LanguageProvider } from '@/state/LanguageContext';
import { SessionProvider } from '@/state/SessionContext';
import { CartProvider } from '@/state/CartContext';

export default function RootLayout() {
  return (
    <LanguageProvider>
      <SessionProvider>
        <CartProvider>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
        </CartProvider>
      </SessionProvider>
    </LanguageProvider>
  );
}
