import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import App from "./App";
import "./index.css";
import { errorOf } from "./lib/api";
import { applyPrefs } from "./stores/prefs";

applyPrefs();

const client = new QueryClient({
  defaultOptions: {
    queries: {
      // The server pushes changes, so cached data stays fresh until an event says otherwise.
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      retry: (count, error) => count < 2 && (errorOf(error).status ?? 500) >= 500,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
