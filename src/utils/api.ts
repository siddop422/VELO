import { bundleVeloProject } from '../../server/projectBundler';

declare global {
  interface Window {
    VeloBridge?: {
      request(path: string, payload: string): string;
    };
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

/**
 * Shared API adapter. Web and desktop use Express; Android routes the same
 * calls to the local C++ compiler and VM through a JavaScript/JNI bridge.
 */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string'
    ? input
    : input instanceof URL
      ? input.toString()
      : input.url;

  if (!window.VeloBridge || !url.startsWith('/api/')) {
    return window.fetch(input, init);
  }

  let payload: Record<string, unknown> = {};
  if (typeof init?.body === 'string' && init.body.length > 0) {
    try {
      const parsed: unknown = JSON.parse(init.body);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        payload = parsed as Record<string, unknown>;
      }
    } catch {
      return jsonResponse({ error: 'The Android API bridge received invalid JSON.' }, 400);
    }
  }

  // Bundle workspace imports on-device, just as the Express compiler service does.
  const code = payload.code;
  const files = payload.files;
  const entryFile = payload.entryFile;
  if (typeof code === 'string' && typeof entryFile === 'string' &&
      files && typeof files === 'object' && !Array.isArray(files)) {
    const workspace = { ...(files as Record<string, string>), [entryFile]: code };
    const bundled = bundleVeloProject(entryFile, workspace);
    if (!bundled.ok) {
      return jsonResponse({
        error: bundled.diagnostics[0]?.message ?? 'Unable to bundle the VELO workspace.',
      }, 400);
    }
    payload.code = bundled.bundledSource;
    delete payload.files;
    delete payload.entryFile;
  }

  try {
    const packet = JSON.parse(window.VeloBridge.request(url, JSON.stringify(payload))) as {
      status?: number;
      body?: unknown;
    };
    return jsonResponse(packet.body ?? { error: 'The Android bridge returned an empty response.' }, packet.status ?? 500);
  } catch (error) {
    return jsonResponse({
      error: error instanceof Error ? error.message : 'The native VELO bridge failed.',
    }, 500);
  }
}
