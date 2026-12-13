const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "http://127.0.0.1:8001" : "")
).replace(/\/+$/, "");

export function apiUrl(path) {
  if (!API_BASE_URL) {
    throw new Error("VITE_API_URL is not configured. Set it to the deployed Render API URL in Vercel project settings.");
  }

  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
