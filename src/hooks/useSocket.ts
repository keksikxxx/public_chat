import { useEffect, useRef, useState } from "react";
import { Socket } from "socket.io-client";
import { connectSocket, disconnectSocket } from "@/services/socket";
import { useAuth } from "./useAuth";
import { usersApi } from "@/services/api";

export function useSocket() {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const publicKeyUploadedRef = useRef(false);

  useEffect(() => {
    if (!user) return;
    const s = connectSocket();
    socketRef.current = s;
    const onConnect = () => {
      setConnected(true);
    };
    const onDisconnect = () => {
      setConnected(false);
    };
    const onError = (error: any) => {
    };
    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    s.on("connect_error", onError);
    if (s.connected) {
      setConnected(true);
    }
    return () => {
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
      s.off("connect_error", onError);
    };
  }, [user]);


  useEffect(() => {
    if (!user || !connected || publicKeyUploadedRef.current) return;

    const uploadPublicKey = async () => {
      try {
        const publicKeyStr = localStorage.getItem('secure_chat_public_key_jwk');
        if (!publicKeyStr) {
          return;
        }

        const publicKey = JSON.parse(publicKeyStr);
        await usersApi.updatePublicKey(publicKey);
        publicKeyUploadedRef.current = true;
      } catch (error) {
      }
    };

    uploadPublicKey();
  }, [user, connected]);

  useEffect(() => {
    return () => {
      if (!user) disconnectSocket();
    };
  }, [user]);

  return { socket: socketRef.current, connected };
}
