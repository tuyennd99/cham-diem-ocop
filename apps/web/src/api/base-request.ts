import axios, { type AxiosRequestConfig } from 'axios';
import { API, API_BASE } from '../constants/api';
import { HTTP_STATUS } from '../constants/http-status';
import { ApiError } from '../lib/api-error';
import { getSession, setSession } from '../stores/session-store';
import type { ApiPaginationMeta, ApiResult } from '../types/api';

const baseRequest = axios.create({ baseURL: API_BASE });
const publicAuthUrls = new Set<string>(
  Object.values(API.auth).filter((url) => url !== API.auth.me && url !== API.auth.changePassword),
);

function resolveServerApiBase(): string {
  if (/^https?:\/\//i.test(API_BASE)) {
    return API_BASE;
  }
  const rawOrigin =
    (typeof process !== 'undefined'
      ? process.env.API_INTERNAL_URL || process.env.VITE_API_PROXY || process.env.VITE_API_URL
      : undefined) || 'http://localhost:3030';
  const normalizedOrigin = rawOrigin.replace(/\/+$/, '');
  if (normalizedOrigin.endsWith('/api')) {
    return normalizedOrigin;
  }
  const suffix = API_BASE.startsWith('/') ? API_BASE : `/${API_BASE}`;
  return `${normalizedOrigin}${suffix}`;
}

baseRequest.interceptors.request.use((config) => {
  if (typeof window === 'undefined') {
    config.baseURL = resolveServerApiBase();
    config.headers.delete('Authorization');
  } else {
    const token = getSession()?.accessToken;
    if (publicAuthUrls.has(config.url ?? '')) config.headers.delete('Authorization');
    else if (token) config.headers.set('Authorization', `Bearer ${token}`);
  }
  if (config.data instanceof FormData) config.headers.setContentType(false);
  return config;
});

baseRequest.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error) || !error.response) return Promise.reject(error);
    const status = error.response.status;
    let body: unknown = error.response.data;
    if (body instanceof Blob) {
      try {
        body = JSON.parse(await body.text()) as unknown;
      } catch {
        body = null;
      }
    }
    const rawBodyMessage =
      typeof body === 'object' && body !== null && 'message' in body ? body.message : null;
    const message =
      typeof rawBodyMessage === 'string' && rawBodyMessage.trim()
        ? rawBodyMessage
        : Array.isArray(rawBodyMessage)
          ? rawBodyMessage
              .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
              .join('; ') || `Request failed (${status})`
          : `Request failed (${status})`;
    const session = getSession();
    const sentAuthorization = error.config?.headers.get('Authorization');
    const wrongPassword =
      error.config?.url === API.auth.changePassword && message === 'Current password is incorrect';
    if (
      typeof window !== 'undefined' &&
      status === HTTP_STATUS.UNAUTHORIZED &&
      session &&
      sentAuthorization === `Bearer ${session.accessToken}` &&
      !wrongPassword
    ) {
      setSession(null);
      window.location?.replace?.('/login');
    }
    return Promise.reject(new ApiError(message, status));
  },
);

export async function requestJson<T, M = ApiPaginationMeta>(
  config: AxiosRequestConfig,
): Promise<ApiResult<T, M>> {
  const response = await baseRequest.request<unknown>(config);
  const body = response.data === '' ? null : response.data;
  if (typeof body === 'object' && body !== null && 'data' in body) {
    return {
      data: body.data as T,
      ...('meta' in body ? { meta: body.meta as M } : {}),
    };
  }
  return { data: body as T };
}

export async function requestBlob(path: string): Promise<Blob> {
  return (await baseRequest.get<Blob>(path, { responseType: 'blob' })).data;
}

export default baseRequest;
