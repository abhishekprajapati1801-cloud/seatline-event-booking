interface Failure {
  code?: string;
  message?: string;
  fields?: Record<string, string>;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  fields: Record<string, string>;

  constructor(status: number, failure: Failure = {}) {
    super(failure.message ?? 'The request could not be completed. Try again.');
    this.status = status;
    this.code = failure.code;
    this.fields = failure.fields ?? {};
  }
}

type Options = { method?: string; body?: unknown; signal?: AbortSignal };
export type ApiClient = <T>(path: string, options?: Options) => Promise<T>;

export function createClient(token?: string, onExpired?: () => void): ApiClient {
  return async <T>(path: string, options: Options = {}): Promise<T> => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch('/api' + path, {
      method: options.method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
    if (response.status === 204) return undefined as T;
    const payload = response.headers.get('content-type')?.includes('application/json')
      ? await response.json()
      : null;
    if (!response.ok) {
      const error = new ApiError(response.status, payload?.error);
      if (response.status === 401 && error.code === 'AUTH_REQUIRED') onExpired?.();
      throw error;
    }
    if (payload === null) throw new ApiError(response.status);
    return payload as T;
  };
}

export function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : 'Could not reach Seatline. Check your connection and try again.';
}
