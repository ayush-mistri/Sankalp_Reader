import type { AuthResponse, UserProfile } from "./types";
import { clearAllLocalUserData } from "./localBookStore";

export interface AuthSessionSnapshot {
  user: UserProfile | null;
  accessToken: string | null;
  checked: boolean;
  sessionNotice: string | null;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  payload?: Record<string, unknown>;

  constructor(message: string, status: number, code?: string, payload?: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

const SERVER_AUTH_SNAPSHOT: AuthSessionSnapshot = {
  user: null,
  accessToken: null,
  checked: false,
  sessionNotice: null,
};

let inMemoryAccessToken: string | null = null;
let currentUser: UserProfile | null = null;
let authChecked = false;
let sessionNotice: string | null = null;
let authSnapshot: AuthSessionSnapshot = SERVER_AUTH_SNAPSHOT;
let refreshPromise: Promise<AuthResponse | null> | null = null;
const authListeners = new Set<() => void>();

function emitAuthChange() {
  authSnapshot = {
    user: currentUser,
    accessToken: inMemoryAccessToken,
    checked: authChecked,
    sessionNotice,
  };
  for (const listener of authListeners) {
    listener();
  }
}

export function subscribeAuth(listener: () => void): () => void {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

export function getAuthSnapshot(): AuthSessionSnapshot {
  return authSnapshot;
}

export function getServerAuthSnapshot(): AuthSessionSnapshot {
  return SERVER_AUTH_SNAPSHOT;
}

export function clearSessionNotice() {
  if (!sessionNotice) return;
  sessionNotice = null;
  emitAuthChange();
}

const OFFLINE_USER_CACHE_KEY = "sankalp-offline-user-v1";

function saveOfflineUserCache(user: UserProfile | null) {
  if (typeof window === "undefined") return;
  try {
    if (user) {
      window.localStorage.setItem(OFFLINE_USER_CACHE_KEY, JSON.stringify(user));
    } else {
      window.localStorage.removeItem(OFFLINE_USER_CACHE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function readOfflineUserCache(): UserProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(OFFLINE_USER_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

export function setAuthSession(
  token: string | null,
  user: UserProfile | null,
  notice: string | null = null
) {
  inMemoryAccessToken = token;
  currentUser = user;
  authChecked = true;
  sessionNotice = token ? null : notice;
  if (typeof window !== "undefined") {
    try {
      if (token && user) {
        window.localStorage.setItem("sankalp-has-session", "1");
        saveOfflineUserCache(user);
      } else {
        window.localStorage.removeItem("sankalp-has-session");
        saveOfflineUserCache(null);
      }
    } catch {
      // Ignore storage errors
    }
  }
  emitAuthChange();
}

export function updateAuthUser(patch: Partial<UserProfile>) {
  if (!currentUser) return;
  currentUser = { ...currentUser, ...patch };
  emitAuthChange();
}

export function setAccessToken(token: string | null) {
  inMemoryAccessToken = token;
  if (token === null) {
    currentUser = null;
  }
  authChecked = true;
  if (token) sessionNotice = null;
  emitAuthChange();
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export async function refreshSession(): Promise<AuthResponse | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    const controller = new AbortController();
    const timer = typeof window !== "undefined" ? window.setTimeout(() => controller.abort(), 8000) : null;
    try {
      const res = await fetch("/api/auth/refresh", {
        method: "POST",
        credentials: "include",
        signal: controller.signal,
      });
      if (!res.ok) {
        let notice: string | null = null;
        try {
          const errBody = (await res.json()) as { code?: string; error?: string };
          if (errBody?.code === "SESSION_CONFLICT" && errBody.error) {
            notice = errBody.error;
          }
        } catch {
          // Ignore non-JSON body
        }
        setAuthSession(null, null, notice);
        return null;
      }
      const data: AuthResponse = await res.json();
      setAuthSession(data.accessToken, data.user, null);
      return data;
    } catch {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const cachedUser = readOfflineUserCache();
        if (cachedUser) {
          inMemoryAccessToken = null;
          currentUser = cachedUser;
          authChecked = true;
          emitAuthChange();
          return null;
        }
      }
      setAuthSession(null, null, null);
      return null;
    } finally {
      if (timer !== null) window.clearTimeout(timer);
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function ensureAuthSession(): Promise<AuthResponse | null> {
  if (authChecked && inMemoryAccessToken && currentUser) {
    return { accessToken: inMemoryAccessToken, user: currentUser };
  }
  if (authChecked) {
    return null;
  }
  return refreshSession();
}

export async function logoutSession(): Promise<void> {
  setAuthSession(null, null, null);
  clearAllLocalUserData();
  try {
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem("sr_initial_redirect_done");
      } catch {
        // Ignore storage errors
      }
    }
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // Ignore network failures after clearing client session state
  } finally {
    if (typeof window !== "undefined") {
      window.location.assign("/");
    }
  }
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  retryOnAuthError = true
): Promise<T> {
  const headers = new Headers(init.headers);
  if (inMemoryAccessToken) {
    headers.set("Authorization", `Bearer ${inMemoryAccessToken}`);
  }
  if (init.body && !headers.has("Content-Type") && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: "include",
  });

  if (res.status === 401 && retryOnAuthError) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return apiFetch<T>(path, init, false);
    }
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code: string | undefined;
    let payload: Record<string, unknown> | undefined;
    try {
      const errBody = (await res.json()) as Record<string, unknown>;
      payload = errBody;
      if (typeof errBody?.error === "string") {
        message = errBody.error;
      }
      if (typeof errBody?.code === "string") {
        code = errBody.code;
      }
      if (res.status === 401 && code === "SESSION_CONFLICT") {
        setAuthSession(null, null, message);
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new ApiError(message, res.status, code, payload);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}
