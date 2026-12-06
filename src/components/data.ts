import { useEffect, useState } from 'react';
import { toast } from 'sonner';

export async function request<T>(path: string, body?: object) {
  const post = body !== undefined;
  const multipart = body instanceof FormData;
  const response = await fetch('/api/' + path, {
    method: post ? 'POST' : 'GET', cache: 'no-store',
    headers: post && !multipart ? { 'Content-Type': 'application/json' } : undefined,
    body: multipart ? body : post ? JSON.stringify(body) : undefined,
  });
  const result = await response.json() as { data?: T; error?: string };
  if (!response.ok) throw new Error(result.error ?? 'The request failed.');
  return result.data as T;
}

export function useData<T>(path: string) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>();
  const key = path + '#' + version;
  useEffect(() => {
    let active = true;
    request<T>(path).then((data) => { if (active) setResult({ key, data }); }).catch((error: Error) => {
      if (active) setResult({ key, error: error.message });
    });
    return () => { active = false; };
  }, [path, key]);
  return { data: result?.key === key ? result.data : undefined, error: result?.key === key ? result.error : undefined, reload: () => setVersion((value) => value + 1) };
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  async function run<T>(task: () => Promise<T>, message?: string) {
    setBusy(true);
    try {
      const result = await task();
      if (message) toast.success(message);
      return result;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Request failed.');
      return undefined;
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}
