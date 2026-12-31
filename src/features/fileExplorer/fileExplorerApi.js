import { baseApi } from "../../api/baseApi";
import { resolveApiBaseUrl } from "../../api/resolveApiBaseUrl";
import { refreshAccessToken } from "../../api/authSession";
import { tokenRefreshed } from "../auth/authSlice";

const root = "/saas/file-explorer";

export const fileExplorerApi = baseApi.injectEndpoints({
  overrideExisting: import.meta.env.DEV,
  endpoints: (builder) => ({
    inspectImages: builder.mutation({
      query: body => ({ url: root + "/image-references", method: "POST", body, timeout: 120000 }),
      transformResponse: response => response.data,
    }),
    getExplorerSources: builder.query({
      query: () => `${root}/sources`,
      transformResponse: (response) => response?.data || [],
    }),
    getExplorerListing: builder.query({
      query: ({ source, path = "", cursor }) => ({
        url: `${root}/list`,
        params: cursor ? { source, path, cursor } : { source, path },
      }),
      transformResponse: (response) => response?.data,
    }),
    getExplorerTail: builder.query({
      query: ({ source, path, bytes }) => ({ url: `${root}/tail`, method: "POST", body: { source, path, bytes } }),
      transformResponse: (response) => response?.data,
    }),
  }),
});

export const {
  useGetExplorerSourcesQuery,
  useLazyGetExplorerListingQuery,
  useLazyGetExplorerTailQuery,
} = fileExplorerApi;

async function authorizedFetch(source, path, store, signal) {
  const send = (token) => fetch(`${resolveApiBaseUrl()}${root}/download`, {
    method: "POST",
    credentials: "include",
    signal,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ source, path }),
  });
  let response = await send(store.getState()?.auth?.token);
  if (response.status === 401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      store.dispatch(tokenRefreshed({ token: refreshed }));
      response = await send(refreshed);
    }
  }
  if (!response.ok) {
    let message = `Download failed (${response.status}).`;
    try {
      message = (await response.json())?.message || message;
    } catch {
      // Non-JSON error body.
    }
    throw new Error(message);
  }
  return response;
}

async function pump(response, onChunk, writeChunk) {
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    await writeChunk(value);
    onChunk(value.byteLength);
  }
}

/**
 * Pulls one file from the server to the operator's machine.
 *
 * Uses the File System Access API when the browser has it, so large files
 * stream straight to disk; otherwise buffers into a Blob and triggers a normal
 * browser download.
 */
export async function pullFile({ source, path, name, store, onProgress, signal, askWhereToSave = false }) {
  const total = { received: 0, size: null };
  const report = (bytes) => {
    total.received += bytes;
    onProgress?.({ ...total });
  };

  if (askWhereToSave && typeof window.showSaveFilePicker === "function") {
    const handle = await window.showSaveFilePicker({ suggestedName: name });
    const response = await authorizedFetch(source, path, store, signal);
    total.size = Number(response.headers.get("content-length")) || null;
    const writable = await handle.createWritable();
    try {
      await pump(response, report, (chunk) => writable.write(chunk));
      await writable.close();
    } catch (error) {
      await writable.abort().catch(() => {});
      throw error;
    }
    return { savedTo: handle.name, bytes: total.received };
  }

  const response = await authorizedFetch(source, path, store, signal);
  total.size = Number(response.headers.get("content-length")) || null;
  const chunks = [];
  await pump(response, report, (chunk) => { chunks.push(chunk); });
  const blob = new Blob(chunks, { type: response.headers.get("content-type") || "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return { savedTo: name, bytes: total.received };
}
