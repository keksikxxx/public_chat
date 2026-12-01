import axios, { AxiosError, AxiosRequestConfig } from "axios";
import { tokenStore } from "./tokenStore";

const GATEWAY_URL =
  (import.meta.env.VITE_GATEWAY_URL as string | undefined) ?? "http://localhost:3000";

const AUTH_URL =
  (import.meta.env.VITE_AUTH_URL as string | undefined) ?? GATEWAY_URL;

const USER_URL =
  (import.meta.env.VITE_USER_URL as string | undefined) ?? GATEWAY_URL;

const CHAT_URL =
  (import.meta.env.VITE_CHAT_URL as string | undefined) ?? GATEWAY_URL;


const authClient = axios.create({
  baseURL: AUTH_URL,
  headers: { "Content-Type": "application/json" },
});

const userClient = axios.create({
  baseURL: USER_URL,
  headers: { "Content-Type": "application/json" },
});

const chatClient = axios.create({
  baseURL: CHAT_URL,
  headers: { "Content-Type": "application/json" },
});


const attachToken = (config: any) => {
  const token = tokenStore.getAccess();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
};

authClient.interceptors.request.use(attachToken);
userClient.interceptors.request.use(attachToken);
chatClient.interceptors.request.use(attachToken);


let refreshing: Promise<string | null> | null = null;

async function performRefresh(): Promise<string | null> {
  const refresh = tokenStore.getRefresh();
  if (!refresh) return null;

  try {
    const { data } = await authClient.post("/api/auth/refresh", {
      refreshToken: refresh,
    });

    const access = data.accessToken ?? data.token;

    if (access) {
      tokenStore.setTokens(access, data.refreshToken);
      return access;
    }

    return null;
  } catch {
    tokenStore.clear();
    return null;
  }
}


const attachResponseInterceptor = (client: any) => {
  client.interceptors.response.use(
    (r: any) => r,
    async (error: AxiosError) => {
      const original = error.config as AxiosRequestConfig & { _retry?: boolean };

      if (error.response?.status === 401 && !original._retry) {
        original._retry = true;

        refreshing = refreshing ?? performRefresh();
        const newToken = await refreshing;
        refreshing = null;

        if (newToken && original.headers) {
          (original.headers as Record<string, string>).Authorization = `Bearer ${newToken}`;
          return client.request(original);
        }
      }

      return Promise.reject(error);
    }
  );
};

attachResponseInterceptor(authClient);
attachResponseInterceptor(userClient);
attachResponseInterceptor(chatClient);


export interface ApiUser {
  id: string;
  username: string;
  online?: boolean;
  avatarUrl?: string;
}

export interface ApiChat {
  id: string;
  name: string;
  isGroup: boolean;
  members?: ApiUser[];
  lastMessage?: { ciphertext: string; createdAt: string } | null;
  avatarUrl?: string;
  createdBy?: string;
}

export interface ApiMessage {
  id: string;
  chatId: string;
  senderId: string;
  ciphertext: string;
  createdAt: string;
  updatedAt?: string;
  edited?: boolean;
}


export const authApi = {
  register: (username: string, password: string, publicKey: JsonWebKey) =>
    authClient
      .post("/api/auth/register", { username, password, publicKey })
      .then((r) => r.data),

  login: (username: string, password: string) =>
    authClient
      .post("/api/auth/login", { username, password })
      .then((r) => r.data),
};


export const usersApi = {
  list: () =>
    userClient.get<ApiUser[]>("/api/users/").then((r) => r.data),

  publicKey: (userId: string) =>
    userClient
      .get<{ publicKey: JsonWebKey }>(`/api/users/${userId}/public-key`)
      .then((r) => r.data.publicKey),

  updatePublicKey: (publicKey: JsonWebKey) =>
    userClient
      .put("/api/users/public-key", { publicKey })
      .then((r) => r.data),

  uploadAvatar: (file: File) => {
    const formData = new FormData();
    formData.append('avatar', file);
    return userClient
      .post("/api/users/avatar", formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      .then((r) => r.data);
  },

  deleteAvatar: () =>
    userClient
      .delete("/api/users/avatar")
      .then((r) => r.data),
};


export const keyBackupApi = {
  save: (encryptedKey: string, salt: string) =>
    userClient
      .post("/api/users/key-backup", { encryptedKey, salt })
      .then((r) => r.data),

  get: () =>
    userClient
      .get<{ encryptedKey: string; salt: string }>("/api/users/key-backup")
      .then((r) => r.data),

  delete: () =>
    userClient
      .delete("/api/users/key-backup")
      .then((r) => r.data),
};


export const chatsApi = {
  list: () =>
    chatClient
      .get("/api/chats")
      .then((r) => r.data.chats),
  messages: (chatId: string) =>
    chatClient
      .get<{ messages: ApiMessage[] }>(`/api/chats/${chatId}/messages`)
      .then((r) => r.data.messages),
  create: (payload: { type: "direct" | "group"; members: string[]; name?: string }) =>
    chatClient.post<ApiChat>("/api/chats", payload).then((r) => r.data),
  leave: (chatId: string) =>
    chatClient.delete(`/api/chats/${chatId}/leave`).then((r) => r.data),
  delete: (chatId: string) =>
    chatClient.delete(`/api/chats/${chatId}`).then((r) => r.data),
  uploadAvatar: (chatId: string, file: File) => {
    const formData = new FormData();
    formData.append('avatar', file);
    return chatClient
      .post(`/api/chats/${chatId}/avatar`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      .then((r) => r.data);
  },
  deleteAvatar: (chatId: string) =>
    chatClient.delete(`/api/chats/${chatId}/avatar`).then((r) => r.data),
  addMember: (chatId: string, userId: string) =>
    chatClient.post(`/api/chats/${chatId}/members`, { userId }).then((r) => r.data),
  kickMember: (chatId: string, userId: string) =>
    chatClient.delete(`/api/chats/${chatId}/members/${userId}`).then((r) => r.data),
};


export const messagesApi = {
  delete: (id: string) =>
    chatClient.delete(`/api/messages/${id}`).then((r) => r.data),

  edit: (id: string, ciphertexts: Record<string, string>) =>
    chatClient
      .put(`/api/messages/${id}`, { ciphertexts })
      .then((r) => r.data),
};