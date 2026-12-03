const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8010';

export function resolveApiBaseUrl(rawUrl?: string): string {
  const candidate = (rawUrl ?? import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL).trim();
  const normalized = (candidate || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
  try {
    const parsed = new URL(normalized);
    if (parsed.port === '8000') {
      throw new Error(
        'Port 8000 is occupied and forbidden for Crowdflow backend. Use http://127.0.0.1:8010.',
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('8000')) {
      throw err;
    }
  }
  return normalized;
}

export const API_BASE_URL = resolveApiBaseUrl();
export const FRONTEND_DEFAULT_PORT = 5173;
