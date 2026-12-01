import { useCallback } from "react";
import { encryptMessage, safeDecrypt } from "@/crypto/rsa";
import { usersApi } from "@/services/api";

export function useEncryption() {
  const encryptForUser = useCallback(async (userId: string, plaintext: string) => {
    const pk = await usersApi.publicKey(userId);
    if (!pk) {
      throw new Error(`Public key not found for user ${userId}`);
    }
    if (!pk.kty) {
      throw new Error(`Invalid public key for user ${userId}: missing kty`);
    }
    return encryptMessage(plaintext, pk);
  }, []);

  const encryptForUsers = useCallback(async (userIds: string[], plaintext: string) => {
    const entries = await Promise.all(
      userIds.map(async (uid) => [uid, await encryptForUser(uid, plaintext)] as const)
    );
    return Object.fromEntries(entries) as Record<string, string>;
  }, [encryptForUser]);

  const decrypt = useCallback((ciphertext: string) => safeDecrypt(ciphertext), []);

  return { encryptForUser, encryptForUsers, decrypt };
}
