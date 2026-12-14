export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === "string" && data.error
        ? data.error
        : `Request failed (${res.status})`
    );
  }
  return data as T;
}
