import sample from "./sample.json";
import { mapSchema } from "../../shared/map.js";
export type Note = {
  id: string;
  title: string;
  content: string;
  tags: string[];
  x: number;
  y: number;
  createdAt?: string;
  updatedAt?: string;
};
export type MapData = {
  id?: string;
  version: 1;
  name: string;
  revision: number;
  notes: Note[];
  connections: { source: string; target: string }[];
};
export type User = { id: string; name: string; email: string };
export type Summary = {
  id: string;
  name: string;
  updatedAt: string;
  noteCount: number;
  revision: number;
};
export const starter = (): MapData => ({
  ...structuredClone(sample),
  version: 1,
  revision: 0,
});
export function parseMap(text: string): MapData {
  const result = mapSchema.safeParse(JSON.parse(text));
  if (!result.success)
    throw Error(result.error.issues.map((i) => i.message).join(" "));
  return { ...result.data, revision: 0 };
}
export function download(map: MapData) {
  const { version, name, notes, connections } = map;
  const url = URL.createObjectURL(
    new Blob([JSON.stringify({ version, name, notes, connections })], {
      type: "application/json",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download =
    (name.replace(/[^\p{L}\p{N} ._-]/gu, "_") || "workspace") + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
let csrf = "";
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  if (method !== "GET" && !csrf)
    csrf = (await api<{ csrf: string }>("/auth/csrf")).csrf;
  const res = await fetch("/api/v1" + path, {
    method,
    credentials: "same-origin",
    headers:
      method === "GET"
        ? {}
        : { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) {
    if (path === "/auth/logout") csrf = "";
    return undefined as T;
  }
  const data = await res.json().catch(() => ({
    message: "The service is unavailable. Please try again.",
  }));
  if (!res.ok) {
    if (res.status === 403 || res.status === 401) csrf = "";
    throw Object.assign(Error(data.message), {
      status: res.status,
      code: data.code,
    });
  }
  if (data?.csrf) csrf = data.csrf;
  if (path === "/auth/logout") csrf = "";
  return data;
}
