import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, View, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useSession } from '@/state/SessionContext';
import type { UserRole } from '@/types/account';
import { colors } from '@/theme/tokens';

export function RoleGuard({ role, children }: { role: UserRole | UserRole[]; children: ReactNode }) {
  const { user, loading } = useSession();
  const roles = Array.isArray(role) ? role : [role];
  useEffect(() => {
    if (!loading && !user) router.replace('/');
    else if (!loading && user && !roles.includes(user.role)) router.replace(`/${user.role}` as never);
  }, [loading, role, user]);
  if (loading || !user || !roles.includes(user.role)) return <View style={styles.container}><ActivityIndicator color={colors.primary} /></View>;
  return <>{children}</>;
}

const styles = StyleSheet.create({ container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background } });
