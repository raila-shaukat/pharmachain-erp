import axios, { AxiosError } from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || '';
 

// Token is kept strictly in memory to prevent XSS storage exfiltration.
let inMemoryToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function registerUnauthorizedHandler(handler: () => void): void {
  onUnauthorizedCallback = handler;
}

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ message?: string; error?: string }>) => {
    const status = error.response?.status;
    const url = error.config?.url || '';

    if (status === 401 && !url.includes('/api/auth/login')) {
      inMemoryToken = null;
      if (onUnauthorizedCallback) {
        onUnauthorizedCallback();
      }
    }
    return Promise.reject(error);
  }
);

export function extractApiError(
  error: unknown,
  fallback = 'Request failed. Please try again.'
): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string; error?: string } | undefined;
    if (typeof Blob !== 'undefined' && error.response?.data instanceof Blob) {
      return 'Download failed. Please check the selected dates and try again.';
    }
    if (data?.message) return data.message;
    if (data?.error) return data.error;
    if (error.response?.status === 403) {
      return 'Permission denied by server for your role or branch.';
    }
    if (error.response?.status === 429) {
      return 'Too many attempts. Please wait 15 minutes before trying again.';
    }
    if (error.code === 'ERR_NETWORK') {
      return `Cannot reach backend server at ${API_BASE_URL}. Start your Express server on port 3000.`;
    }
  }
  return fallback;
}

// Downloads a file (CSV etc.) from the API using the logged-in user's token and saves it in the browser.
export async function downloadBlob(
  url: string,
  params: Record<string, string | number>,
  fallbackName: string
): Promise<void> {
  const res = await api.get(url, { params, responseType: 'blob' });
  const disposition = String(res.headers['content-disposition'] || '');
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match ? match[1] : fallbackName;
  const blobUrl = window.URL.createObjectURL(res.data as Blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(blobUrl);
}
