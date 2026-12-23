/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Address of the API when it is on another domain, for example https://api.example.com. */
  readonly VITE_API_URL?: string;
  /** Where live events connect when the site's own host passes on requests but not WebSockets, as Vercel does. */
  readonly VITE_SOCKET_URL?: string;
}
