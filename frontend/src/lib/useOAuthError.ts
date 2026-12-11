"use client";

import { useEffect, useRef } from "react";

/**
 * Reads an `?oauthError=` query parameter after an OAuth redirect, strips it
 * from the browser address bar, and invokes `onError` asynchronously so React
 * StrictMode remounts and Effect lint rules stay clean.
 */
export function useOAuthError(cleanPath: string, onError: (message: string) => void) {
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("oauthError");
    if (!err) return;

    const timer = window.setTimeout(() => {
      const latestParams = new URLSearchParams(window.location.search);
      const latestErr = latestParams.get("oauthError");
      if (!latestErr) return;

      latestParams.delete("oauthError");
      const remaining = latestParams.toString();
      window.history.replaceState(
        {},
        "",
        remaining ? `${cleanPath}?${remaining}` : cleanPath
      );
      onErrorRef.current(latestErr);
    }, 0);

    return () => window.clearTimeout(timer);
  }, [cleanPath]);
}
