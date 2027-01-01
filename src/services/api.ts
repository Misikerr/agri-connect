import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

function extractExpoHost(): string | undefined {
  const candidates = [
    Constants.expoConfig?.hostUri,
    Constants.expoGoConfig?.debuggerHost,
    Constants.linkingUri
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    const cleaned = raw.replace(/^[a-z]+:\/\//i, '').split('/')[0]?.split(':')[0]?.trim();
    if (cleaned) return cleaned;
  }
  return undefined;
}

function resolveApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  const expoHost = extractExpoHost();
  const hasLanHost = Boolean(expoHost && expoHost !== 'localhost' && expoHost !== '127.0.0.1');

  if (configured) {
    if (Platform.OS !== 'web') {
      const isLoopback = configured.includes('://localhost') || configured.includes('://127.0.0.1') || configured.includes('://10.0.2.2');
      if (isLoopback) {
        if (hasLanHost && expoHost) {
          return configured
            .replace('://localhost', `://${expoHost}`)
            .replace('://127.0.0.1', `://${expoHost}`)
            .replace('://10.0.2.2', `://${expoHost}`);
        }
        if (Platform.OS === 'android') {
          return configured.replace('://localhost', '://10.0.2.2').replace('://127.0.0.1', '://10.0.2.2');
        }
      }
    }
    return configured;
  }

  if (Platform.OS !== 'web' && hasLanHost && expoHost) {
    return `http://${expoHost}:4000/api`;
  }

  return Platform.OS === 'android' ? 'http://10.0.2.2:4000/api' : 'http://localhost:4000/api';
}

export const DEFAULT_API_BASE_URL = resolveApiBaseUrl();
const TOKEN_KEY = 'agri-connect.access-token';
const API_URL_KEY = 'agri-connect.api-base-url';

let customApiBaseUrl: string | null = null;
let loadedSavedApiUrl = false;

/** Normalize a user-provided server origin or /api URL into an API base URL ending with /api. */
export function normalizeApiBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  const isLocalHost = /^(localhost|127\.0\.0\.1|10\.0\.2\.2|\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(?:\/|$)/i.test(trimmed);
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `${isLocalHost ? 'http' : 'https'}://${trimmed}`;
  return /\/api$/i.test(withScheme) ? withScheme : `${withScheme}/api`;
}

export function getApiBaseUrl(): string {
  return customApiBaseUrl || DEFAULT_API_BASE_URL;
}

export function getApiOrigin(): string {
  return getApiBaseUrl().replace(/\/api\/?$/, '');
}

const storage = {
  get: async (key: string) => Platform.OS === 'web'
    ? (typeof window === 'undefined' ? null : window.localStorage.getItem(key))
    : SecureStore.getItemAsync(key),
  set: async (key: string, value: string) => {
    if (Platform.OS === 'web') { if (typeof window !== 'undefined') window.localStorage.setItem(key, value); return; }
    await SecureStore.setItemAsync(key, value);
  },
  clear: async (key: string) => {
    if (Platform.OS === 'web') { if (typeof window !== 'undefined') window.localStorage.removeItem(key); return; }
    await SecureStore.deleteItemAsync(key);
  }
};

export async function loadSavedApiBaseUrl(): Promise<string | null> {
  if (loadedSavedApiUrl) return customApiBaseUrl;
  loadedSavedApiUrl = true;
  try {
    const saved = await storage.get(API_URL_KEY);
    customApiBaseUrl = saved ? normalizeApiBaseUrl(saved) : null;
  } catch {
    customApiBaseUrl = null;
  }
  return customApiBaseUrl;
}

export async function setSavedApiBaseUrl(rawUrl: string): Promise<string> {
  const normalized = normalizeApiBaseUrl(rawUrl);
  if (!normalized) {
    await storage.clear(API_URL_KEY);
    customApiBaseUrl = null;
    loadedSavedApiUrl = true;
    return DEFAULT_API_BASE_URL;
  }
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error('Enter a valid URL (for example https://your-api.onrender.com).');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Server URL must start with http:// or https://.');
  }
  await storage.set(API_URL_KEY, normalized);
  customApiBaseUrl = normalized;
  loadedSavedApiUrl = true;
  return normalized;
}

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export function resolveMediaUrl(uri?: string | null): string | undefined {
  if (!uri) return undefined;
  const trimmed = uri.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/uploads/')) return `${getApiOrigin()}${trimmed}`;
  return trimmed;
}

export const tokenStore = {
  get: async () => storage.get(TOKEN_KEY),
  set: async (token: string) => storage.set(TOKEN_KEY, token),
  clear: async () => storage.clear(TOKEN_KEY)
};

export async function apiRequest<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  await loadSavedApiBaseUrl();
  const baseUrl = getApiBaseUrl();
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (baseUrl.includes('ngrok')) headers.set('ngrok-skip-browser-warning', '1');
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, { ...options, headers });
  } catch {
    throw new ApiError(`Can’t connect to Agri Connect. Check your connection and API address (${baseUrl}).`, 0);
  }
  const payload = await response.json().catch(() => ({})) as { error?: string; details?: Array<{ message?: string }> };
  if (!response.ok) {
    const detail = payload.details?.map(item => item.message).filter(Boolean).join(', ');
    throw new ApiError(detail || payload.error || 'The request could not be completed', response.status);
  }
  return payload as T;
}

export async function authenticatedRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  return apiRequest<T>(path, options, await tokenStore.get());
}

export async function uploadImageAsset(input: { dataUrl: string; filename?: string }): Promise<{ url: string }> {
  return authenticatedRequest<{ url: string }>('/uploads/image', {
    method: 'POST',
    body: JSON.stringify(input)
  });
}
