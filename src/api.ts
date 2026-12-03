import createClient, { type Middleware } from "openapi-fetch";
import type { paths } from "./generated/schema";

declare const __API_URL__: string;
export const API_URL = __API_URL__;

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// The web app reads chunkly_csrf from document.cookie; the service worker has no document, so it asks chrome.cookies.
async function readCsrfToken(): Promise<string | null> {
  const cookie = await chrome.cookies.get({
    url: API_URL,
    name: "chunkly_csrf",
  });
  return cookie ? decodeURIComponent(cookie.value) : null;
}

const csrf: Middleware = {
  async onRequest({ request }) {
    if (SAFE_METHODS.has(request.method)) return request;
    const token = await readCsrfToken();
    if (token) request.headers.set("X-CSRF-Token", token);
    return request;
  },
};

/** API client for the service worker only: a page or content script has the wrong Origin. */
export const api = createClient<paths>({
  baseUrl: API_URL,
  credentials: "include",
});
api.use(csrf);
