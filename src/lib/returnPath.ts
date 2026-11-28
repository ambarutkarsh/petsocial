const RETURN_PATH_KEY = "petosauras_return_path";

export function sanitizeReturnPath(path: string | null | undefined): string | null {
  if (!path) return null;
  const trimmed = path.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (/^\/[a-zA-Z]+:/.test(trimmed)) return null;
  if (trimmed.startsWith("/auth") || trimmed.startsWith("/reset-password")) return null;
  return trimmed;
}

export function setReturnPath(path: string): void {
  const safe = sanitizeReturnPath(path);
  if (!safe) return;
  try {
    sessionStorage.setItem(RETURN_PATH_KEY, safe);
  } catch {
    // ignore storage errors
  }
  try {
    localStorage.setItem(RETURN_PATH_KEY, safe);
  } catch {
    // ignore storage errors
  }
}

export function peekReturnPath(): string | null {
  try {
    const fromSession = sanitizeReturnPath(sessionStorage.getItem(RETURN_PATH_KEY));
    if (fromSession) return fromSession;
  } catch {
    // ignore
  }
  try {
    return sanitizeReturnPath(localStorage.getItem(RETURN_PATH_KEY));
  } catch {
    return null;
  }
}

export function consumeReturnPath(fallback = "/"): string {
  const path = peekReturnPath();
  try {
    sessionStorage.removeItem(RETURN_PATH_KEY);
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(RETURN_PATH_KEY);
  } catch {
    // ignore
  }
  return path ?? fallback;
}