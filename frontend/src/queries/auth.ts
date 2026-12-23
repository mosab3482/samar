import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { api, errorOf } from "../lib/api";
import { keepPending } from "../lib/pendingCode";
import { forgetChatBackgrounds } from "../components/wallpaper/store";
import { useDrafts, useOutbox } from "../stores/session";
import type { Lang } from "../stores/prefs";
import type { Me, PublicUser } from "../types";

const ME = ["me"] as const;

const HINT = "samar-signed-in";
/** Whether this browser was signed in last time. Only decides what to show while the server answers. */
export const wasSignedIn = () => localStorage.getItem(HINT) !== null;
export const rememberSession = (on: boolean) => (on ? localStorage.setItem(HINT, "1") : localStorage.removeItem(HINT));

async function fetchMe(): Promise<Me | null> {
  try {
    return (await api.get<{ user: Me }>("/auth/me")).data.user;
  } catch (error) {
    // Signed out is an answer. A server that does not reply is an error, and must not look like signing out.
    if (errorOf(error).status === 401) return null;
    throw error;
  }
}

export const useSession = () => useQuery({ queryKey: ME, queryFn: fetchMe, staleTime: Infinity, retry: 1 });

/** For components that only exist while someone is signed in. */
export function useMe(): Me {
  const { data } = useSession();
  if (!data) throw new Error("useMe needs a signed-in user");
  return data;
}

function leave(client: QueryClient) {
  useDrafts.getState().clear();
  useOutbox.setState({ items: [] });
  forgetChatBackgrounds();
  client.setQueryData(ME, null);
  client.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
}

const useMeMutation = <Input>(send: (input: Input) => Promise<{ data: { user: Me } }>) => {
  const client = useQueryClient();
  return useMutation({ mutationFn: send, onSuccess: ({ data }) => client.setQueryData(ME, data.user) });
};

export const useLogin = () =>
  useMeMutation((input: { identifier: string; password: string }) => api.post("/auth/login", input));
/** Opens a private copy of the sample conversations, signed in as a guest. */
export const useStartDemo = () =>
  useMeMutation((lang: Lang) => api.post("/auth/demo", { lang }));
export const useOptions = () =>
  useQuery({
    queryKey: ["options"],
    queryFn: async () => (await api.get<{ demo: boolean; mail?: boolean }>("/auth/options")).data,
    staleTime: Infinity,
  });
interface NewAccount {
  fullName: string;
  username: string;
  email: string;
  password: string;
  lang: Lang;
}

/** Signs in at once, or answers with the id of a code that was sent to the address. */
export function useRegister() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewAccount) =>
      (await api.post<{ user?: Me; verify?: { id: string } }>("/auth/register", input)).data,
    onSuccess: ({ user }) => user && client.setQueryData(ME, user),
  });
}
async function spendCode(path: string, input: object) {
  const answer = await api.post<{ user: Me }>(path, input);
  keepPending(null);
  return answer;
}
export const useConfirmEmail = () =>
  useMeMutation((input: { id: string; code: string }) => spendCode("/auth/register/verify", input));
export const useResendCode = () =>
  useMutation({
    mutationFn: async (input: { id: string; lang: Lang }) =>
      (await api.post<{ verify: { id: string } }>("/auth/register/resend", input)).data.verify.id,
  });
export const useForgotPassword = () =>
  useMutation({
    mutationFn: async (input: { identifier: string; lang: Lang }) =>
      (await api.post<{ reset: { id: string } }>("/auth/password/forgot", input)).data.reset.id,
  });
export const useResetPassword = () =>
  useMeMutation((input: { id: string; code: string; newPassword: string }) => spendCode("/auth/password/reset", input));
export const useUpdateProfile = () =>
  useMeMutation((input: { fullName?: string; username?: string; bio?: string; privacy?: Partial<Me["privacy"]> }) =>
    api.patch("/users/me", input),
  );
export const useSetAvatar = () =>
  useMeMutation((picture: Blob | null) => {
    if (!picture) return api.delete("/users/me/avatar");
    const form = new FormData();
    form.append("avatar", picture, "avatar");
    return api.put("/users/me/avatar", form);
  });
/** Which friends are not shown my statuses. */
export const useStatusAudience = () =>
  useMeMutation((hiddenFrom: string[]) => api.put("/users/me/status-audience", { hiddenFrom }));
export const useRenewCode = () => useMeMutation<void>(() => api.post("/users/me/connect-code"));
export const useChangePassword = () =>
  useMeMutation((input: { currentPassword: string; newPassword: string }) => api.post("/auth/password", input));
export const useSignOutOthers = () => useMeMutation<void>(() => api.post("/auth/logout-all"));

export function useLogout() {
  const client = useQueryClient();
  return useMutation({ mutationFn: () => api.post("/auth/logout"), onSuccess: () => leave(client) });
}

/** Ends the trial and goes on to a real account. */
export function useLeaveDemo() {
  const client = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () => api.post("/auth/logout"),
    onSuccess: () => {
      leave(client);
      return navigate("/auth", { state: { mode: "signUp" } });
    },
  });
}

/** Called when the server says this session has ended. */
export const sessionEnded = leave;

export const useBlocked = () =>
  useQuery({
    queryKey: ["friends", "blocked"],
    queryFn: async () => (await api.get<{ users: PublicUser[] }>("/users/blocked")).data.users,
  });
