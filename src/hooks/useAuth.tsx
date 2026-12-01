import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from "react";
import { authApi, keyBackupApi } from "@/services/api";
import { tokenStore } from "@/services/tokenStore";
import { generateKeyPair, savePrivateKey, savePublicKey, clearKeys, loadPrivateKeyJwk, loadPublicKeyJwk, setSessionPassword, clearSessionPassword } from "@/crypto/rsa";
import { encryptPrivateKey, decryptPrivateKey } from "@/crypto/keyBackup";
import { disconnectSocket } from "@/services/socket";
import { MasterPasswordModal } from "@/components/auth/MasterPasswordModal";

export interface AuthUser {
  id: string;
  username: string;
  avatarUrl?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => void;
  updateUser: (updates: Partial<AuthUser>) => void;
  masterPasswordModal: {
    open: boolean;
    mode: "create" | "unlock";
    error: string;
  };
  keysUnlocked: boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const USER_KEY = "secure_chat_user";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  });
  const [loading, setLoading] = useState(false);
  const [keysUnlocked, setKeysUnlocked] = useState(false);
  const [masterPasswordModal, setMasterPasswordModal] = useState({
    open: false,
    mode: "create" as "create" | "unlock",
    error: "",
  });
  const [pendingKeySetup, setPendingKeySetup] = useState<{
    mode: "register" | "login";
    publicKeyJwk?: JsonWebKey;
    privateKeyJwk?: JsonWebKey;
  } | null>(null);

  const persistUser = (u: AuthUser | null) => {
    if (u) localStorage.setItem(USER_KEY, JSON.stringify(u));
    else localStorage.removeItem(USER_KEY);
    setUser(u);
  };

  const handleMasterPasswordSubmit = async (masterPassword: string) => {
    if (!pendingKeySetup) return;

    try {
      setSessionPassword(masterPassword);

      if (pendingKeySetup.mode === "register") {
        const { publicKeyJwk, privateKeyJwk } = pendingKeySetup;
        if (!publicKeyJwk || !privateKeyJwk) throw new Error("Keys not generated");

        await savePrivateKey(privateKeyJwk);
        await savePublicKey(publicKeyJwk);

        const { encryptedKey, salt } = await encryptPrivateKey(privateKeyJwk, masterPassword, publicKeyJwk);
        await keyBackupApi.save(encryptedKey, salt);

        setMasterPasswordModal({ open: false, mode: "create", error: "" });
        setPendingKeySetup(null);
        setKeysUnlocked(true);
      } else {
        const hasLocalKeys = localStorage.getItem('sc_pk') && localStorage.getItem('sc_pks') && localStorage.getItem('sc_pbk');

        if (hasLocalKeys) {
          const privateKeyJwk = await loadPrivateKeyJwk();
          const publicKeyJwk = await loadPublicKeyJwk();

          if (!privateKeyJwk || !publicKeyJwk) {
            throw new Error("Неверный мастер-пароль");
          }
        } else {
          const backup = await keyBackupApi.get();
          const { privateKeyJwk, publicKeyJwk } = await decryptPrivateKey(backup.encryptedKey, backup.salt, masterPassword);

          await savePrivateKey(privateKeyJwk);
          if (publicKeyJwk) {
            await savePublicKey(publicKeyJwk);
          }
        }

        setMasterPasswordModal({ open: false, mode: "unlock", error: "" });
        setPendingKeySetup(null);
        setKeysUnlocked(true);
      }
    } catch (error: any) {
      clearSessionPassword();
      setMasterPasswordModal((prev) => ({
        ...prev,
        error: error.message || "Ошибка обработки мастер-пароля",
      }));
      throw error;
    }
  };

  const register = useCallback(async (username: string, password: string) => {
    setLoading(true);
    try {
      const { publicKeyJwk, privateKeyJwk } = await generateKeyPair();

      const data = await authApi.register(username, password, publicKeyJwk);
      if (data?.accessToken || data?.token) {
        tokenStore.setTokens(data.accessToken ?? data.token, data.refreshToken);
        const u: AuthUser = data.user ?? { id: data.id ?? username, username };
        persistUser(u);

        setPendingKeySetup({ mode: "register", publicKeyJwk, privateKeyJwk });
        setMasterPasswordModal({ open: true, mode: "create", error: "" });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    setLoading(true);
    try {
      const data = await authApi.login(username, password);
      const access = data.accessToken ?? data.token;
      tokenStore.setTokens(access, data.refreshToken);
      const u: AuthUser = data.user ?? { id: data.id ?? username, username };

      const previousUser = localStorage.getItem(USER_KEY);
      if (previousUser) {
        const prevUserData = JSON.parse(previousUser);
        if (prevUserData.id !== u.id) {
          clearKeys();
        }
      }

      persistUser(u);

      const hasEncryptedKeys = localStorage.getItem('sc_pk') && localStorage.getItem('sc_pks') && localStorage.getItem('sc_pbk');

      if (hasEncryptedKeys) {
        setPendingKeySetup({ mode: "login" });
        setMasterPasswordModal({ open: true, mode: "unlock", error: "" });
      } else {
        try {
          const backup = await keyBackupApi.get();
          setPendingKeySetup({ mode: "login" });
          setMasterPasswordModal({ open: true, mode: "unlock", error: "" });
        } catch (backupError: any) {
          if (backupError.response?.status === 404) {
            const { publicKeyJwk, privateKeyJwk } = await generateKeyPair();
            setPendingKeySetup({ mode: "register", publicKeyJwk, privateKeyJwk });
            setMasterPasswordModal({ open: true, mode: "create", error: "" });
          } else {
            throw backupError;
          }
        }
      }
    } catch (error) {
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    clearKeys();
    persistUser(null);
    disconnectSocket();
    setKeysUnlocked(false);
  }, []);

  const updateUser = useCallback((updates: Partial<AuthUser>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, ...updates };
      localStorage.setItem(USER_KEY, JSON.stringify(updated));
      return updated;
    });
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "secure_chat_access_token" && !e.newValue) persistUser(null);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const checkKeysOnMount = async () => {
      if (!user) return;

      const hasEncryptedKeys = localStorage.getItem('sc_pk') && localStorage.getItem('sc_pks') && localStorage.getItem('sc_pbk');
      if (!hasEncryptedKeys) return;

      const privateKey = await loadPrivateKeyJwk();
      if (!privateKey) {
        setPendingKeySetup({ mode: "login" });
        setMasterPasswordModal({ open: true, mode: "unlock", error: "" });
      }
    };

    checkKeysOnMount();
  }, [user]);

  const value = useMemo(() => ({ user, loading, login, register, logout, updateUser, masterPasswordModal, keysUnlocked }), [user, loading, login, register, logout, updateUser, masterPasswordModal, keysUnlocked]);

  return (
    <AuthContext.Provider value={value}>
      {children}
      <MasterPasswordModal
        open={masterPasswordModal.open}
        onOpenChange={(open) => {
          if (!open && pendingKeySetup) {

            logout();
            setPendingKeySetup(null);
          }
          setMasterPasswordModal((prev) => ({ ...prev, open }));
        }}
        mode={masterPasswordModal.mode}
        onSubmit={handleMasterPasswordSubmit}
        error={masterPasswordModal.error}
      />
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
