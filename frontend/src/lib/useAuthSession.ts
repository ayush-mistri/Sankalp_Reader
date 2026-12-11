"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  ensureAuthSession,
  getAuthSnapshot,
  getServerAuthSnapshot,
  subscribeAuth,
} from "@/lib/api";

export function useAuthSession() {
  const snapshot = useSyncExternalStore(
    subscribeAuth,
    getAuthSnapshot,
    getServerAuthSnapshot
  );

  useEffect(() => {
    void ensureAuthSession();
  }, []);

  return snapshot;
}
