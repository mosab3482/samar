/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Address of the API when it is on another domain, for example https://api.example.com. */
  readonly VITE_API_URL?: string;
}
