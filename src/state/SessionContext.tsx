import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiRequest, loadSavedApiBaseUrl, tokenStore } from '@/services/api';
import type { UserProfile, UserRole } from '@/types/account';

type Credentials = { login: string; password: string };
type ProfileUpdate = Pick<RegistrationData, 'fullName' | 'email' | 'region' | 'zone' | 'woreda' | 'address' | 'farmName' | 'businessName' | 'vehicleType' | 'vehicleCapacity' | 'operatingAreas' | 'verificationDocUrl' | 'verificationDocLabel'>;
export type RegistrationData = {
  fullName: string;
  phoneNumber: string;
  email?: string;
  password: string;
  role: Exclude<UserRole, 'admin'>;
  region: string;
  zone?: string;
  woreda?: string;
  address?: string;
  farmName?: string;
  businessName?: string;
  vehicleType?: string;
  vehicleCapacity?: number;
  operatingAreas?: string[];
  verificationDocUrl?: string;
  verificationDocLabel?: string;
};

type AuthResult = { token: string; user: UserProfile };
type SessionContextValue = {
  user: UserProfile | null;
  loading: boolean;
  signIn: (credentials: Credentials) => Promise<UserProfile>;
  signUp: (data: RegistrationData) => Promise<UserProfile>;
  updateProfile: (data: ProfileUpdate) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        await loadSavedApiBaseUrl();
        const token = await tokenStore.get();
        if (!token) return;
        const result = await apiRequest<{ user: UserProfile }>('/auth/me', {}, token);
        if (mounted) setUser(result.user);
      } catch {
        try { await tokenStore.clear(); } catch { /* Keep startup usable if platform storage is unavailable. */ }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const acceptAuth = useCallback(async (result: AuthResult): Promise<UserProfile> => {
    await tokenStore.set(result.token);
    setUser(result.user);
    return result.user;
  }, []);

  const signIn = useCallback(async (credentials: Credentials) => {
    const result = await apiRequest<AuthResult>('/auth/login', { method: 'POST', body: JSON.stringify(credentials) });
    return acceptAuth(result);
  }, [acceptAuth]);

  const signUp = useCallback(async (data: RegistrationData) => {
    const result = await apiRequest<AuthResult>('/auth/register', { method: 'POST', body: JSON.stringify(data) });
    return acceptAuth(result);
  }, [acceptAuth]);

  const updateProfile = useCallback(async (data: ProfileUpdate) => {
    const token = await tokenStore.get();
    const result = await apiRequest<{ user: UserProfile }>('/auth/me', { method: 'PATCH', body: JSON.stringify(data) }, token);
    setUser(result.user);
  }, []);

  const signOut = useCallback(async () => {
    await tokenStore.clear();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, signIn, signUp, updateProfile, signOut }), [user, loading, signIn, signUp, updateProfile, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used within SessionProvider');
  return value;
}
