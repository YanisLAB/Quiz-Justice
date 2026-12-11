import type { GenerationTask } from '../../shared/generation';
import type { ImportReport, PublicConfig, ThemeReserve, ThemeSummary } from '../../shared/types';

/** What an organizer-only route checks: the room, its host token, and `HOST_CODE` if needed. */
export interface HostCredentials {
  code: string;
  token: string;
  hostCode: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    /** The rest of the error body, such as how many questions were valid. */
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiError(0, 'offline');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const details = (typeof body === 'object' && body ? body : {}) as Record<string, unknown>;
    const code = typeof details.error === 'string' ? details.error : 'error';
    throw new ApiError(response.status, code, details);
  }
  return body as T;
}

const hostHeaders = (host: HostCredentials): Record<string, string> => ({
  'x-room-code': host.code,
  'x-host-token': host.token,
  'x-host-code': host.hostCode,
});

const json = (host: HostCredentials, method: string, body: unknown): RequestInit => ({
  method,
  headers: { ...hostHeaders(host), 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

const themePath = (id: string) => `/api/themes/${encodeURIComponent(id)}`;

export const api = {
  config: () => call<PublicConfig>('/api/config'),
  themes: () => call<{ themes: ThemeSummary[] }>('/api/themes').then((body) => body.themes),
  reserve: (id: string) => call<ThemeReserve>(`${themePath(id)}/reserve`),

  async exportData(host: HostCredentials): Promise<void> {
    let response: Response;
    try {
      response = await fetch('/api/export', { headers: hostHeaders(host) });
    } catch {
      throw new ApiError(0, 'offline');
    }
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new ApiError(response.status, body?.error ?? 'error');
    }
    const name = /filename="([^"]+)"/.exec(response.headers.get('content-disposition') ?? '');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await response.blob());
    link.download = name?.[1] ?? 'quiz-export.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  },

  importData: (host: HostCredentials, text: string) =>
    call<ImportReport>('/api/import', {
      method: 'POST',
      headers: { ...hostHeaders(host), 'content-type': 'application/json' },
      body: text,
    }),

  completionPrompt: (host: HostCredentials, id: string) =>
    call<{ prompt: string }>(`${themePath(id)}/prompt`, { headers: hostHeaders(host) }),
  addQuestions: (host: HostCredentials, id: string, text: string) =>
    call<{ added: number }>(`${themePath(id)}/questions`, json(host, 'POST', { text })),
  createTheme: (
    host: HostCredentials,
    theme: { name: string; description: string; text: string },
  ) => call<{ theme: ThemeSummary }>('/api/themes', json(host, 'POST', theme)),
  deleteTheme: (host: HostCredentials, id: string) =>
    call<object>(themePath(id), { method: 'DELETE', headers: hostHeaders(host) }),

  tasks: (host: HostCredentials) =>
    call<{ tasks: GenerationTask[] }>('/api/generation', { headers: hostHeaders(host) }).then(
      (body) => body.tasks,
    ),
  generate: (
    host: HostCredentials,
    request: { themeId: string } | { name: string; description: string },
  ) =>
    call<{ task: GenerationTask }>('/api/generation', json(host, 'POST', request)).then(
      (body) => body.task,
    ),
  cancelTask: (host: HostCredentials, id: string) =>
    call<{ task: GenerationTask }>(`/api/generation/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      headers: hostHeaders(host),
    }),
  retryTask: (host: HostCredentials, id: string) =>
    call<{ task: GenerationTask }>(`/api/generation/${encodeURIComponent(id)}/retry`, {
      method: 'POST',
      headers: hostHeaders(host),
    }),
};
