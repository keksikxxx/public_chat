import { encryptPrivateKey, decryptPrivateKey } from './keyBackup';

const ALGO = {
  name: "RSA-OAEP",
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: "SHA-256",
};

const PRIVATE_KEY_STORAGE = "sc_pk";
const PUBLIC_KEY_STORAGE = "sc_pbk";
const PRIVATE_SALT_STORAGE = "sc_pks";
const DERIVED_KEY_STORAGE = "sc_dk";

async function deriveMasterKey(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const passwordBuffer = encoder.encode(password);

  const salt = encoder.encode('secure-chat-master-key-v1');

  const baseKey = await crypto.subtle.importKey(
    'raw',
    passwordBuffer,
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: 100000,
      hash: 'SHA-256'
    },
    baseKey,
    256
  );

  const derivedArray = new Uint8Array(derivedBits);
  return btoa(String.fromCharCode(...derivedArray));
}

function getDerivedKey(): string | null {
  return sessionStorage.getItem(DERIVED_KEY_STORAGE);
}

async function getSessionPassword(): Promise<string | null> {
  const derivedKey = getDerivedKey();
  if (!derivedKey) return null;

  const keyBytes = Uint8Array.from(atob(derivedKey), c => c.charCodeAt(0));
  return new TextDecoder().decode(keyBytes);
}

export async function setSessionPassword(password: string) {
  const derivedKey = await deriveMasterKey(password);
  sessionStorage.setItem(DERIVED_KEY_STORAGE, derivedKey);
}

export function clearSessionPassword() {
  sessionStorage.removeItem(DERIVED_KEY_STORAGE);
}

export async function generateKeyPair(): Promise<{ publicKeyJwk: JsonWebKey; privateKeyJwk: JsonWebKey }> {
  const keyPair = await window.crypto.subtle.generateKey(ALGO, true, ["encrypt", "decrypt"]);
  const publicKeyJwk = await window.crypto.subtle.exportKey("jwk", keyPair.publicKey);
  const privateKeyJwk = await window.crypto.subtle.exportKey("jwk", keyPair.privateKey);
  return { publicKeyJwk, privateKeyJwk };
}

export async function savePrivateKey(jwk: JsonWebKey) {
  const sessionPassword = await getSessionPassword();
  if (!sessionPassword) throw new Error("Session password not set");
  const { encryptedKey, salt } = await encryptPrivateKey(jwk, sessionPassword);
  localStorage.setItem(PRIVATE_KEY_STORAGE, encryptedKey);
  localStorage.setItem(PRIVATE_SALT_STORAGE, salt);
}

export async function savePublicKey(jwk: JsonWebKey) {
  localStorage.setItem(PUBLIC_KEY_STORAGE, JSON.stringify(jwk));
}

export async function loadPrivateKeyJwk(): Promise<JsonWebKey | null> {
  const sessionPassword = await getSessionPassword();
  if (!sessionPassword) return null;
  const encrypted = localStorage.getItem(PRIVATE_KEY_STORAGE);
  const salt = localStorage.getItem(PRIVATE_SALT_STORAGE);
  if (!encrypted || !salt) return null;
  try {
    const { privateKeyJwk } = await decryptPrivateKey(encrypted, salt, sessionPassword);
    return privateKeyJwk;
  } catch {
    return null;
  }
}

export async function loadPublicKeyJwk(): Promise<JsonWebKey | null> {
  const raw = localStorage.getItem(PUBLIC_KEY_STORAGE);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearKeys() {
  localStorage.removeItem(PRIVATE_KEY_STORAGE);
  localStorage.removeItem(PUBLIC_KEY_STORAGE);
  localStorage.removeItem(PRIVATE_SALT_STORAGE);
  clearSessionPassword();
}

async function importPublicKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return window.crypto.subtle.importKey("jwk", jwk, { name: "RSA-OAEP", hash: "SHA-256" }, true, ["encrypt"]);
}

async function importPrivateKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return window.crypto.subtle.importKey("jwk", jwk, { name: "RSA-OAEP", hash: "SHA-256" }, true, ["decrypt"]);
}

function bufToB64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64ToBuf(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export async function encryptMessage(plaintext: string, recipientPublicKeyJwk: JsonWebKey): Promise<string> {
  try {
    // Для длинных сообщений используем гибридное шифрование (AES + RSA)
    // RSA-2048 может зашифровать максимум ~190 байт
    const plaintextBytes = new TextEncoder().encode(plaintext);

    if (plaintextBytes.byteLength > 190) {
      // Генерируем случайный AES-256 ключ
      const aesKey = await window.crypto.subtle.generateKey(
        { name: "AES-GCM", length: 256 },
        true,
        ["encrypt", "decrypt"]
      );

      // Генерируем случайный IV (12 байт для GCM)
      const iv = window.crypto.getRandomValues(new Uint8Array(12));

      // Шифруем сообщение с помощью AES
      const encryptedData = await window.crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        aesKey,
        plaintextBytes
      );

      // Экспортируем AES ключ в raw формат
      const aesKeyRaw = await window.crypto.subtle.exportKey("raw", aesKey);

      // Шифруем AES ключ с помощью RSA
      const rsaKey = await importPublicKey(recipientPublicKeyJwk);
      const encryptedAesKey = await window.crypto.subtle.encrypt(
        { name: "RSA-OAEP" },
        rsaKey,
        aesKeyRaw
      );

      // Объединяем: [длина зашифрованного ключа (4 байта)][зашифрованный ключ][IV (12 байт)][зашифрованные данные]
      const encryptedAesKeyBytes = new Uint8Array(encryptedAesKey);
      const encryptedDataBytes = new Uint8Array(encryptedData);

      const result = new Uint8Array(4 + encryptedAesKeyBytes.length + 12 + encryptedDataBytes.length);
      const view = new DataView(result.buffer);

      // Записываем длину зашифрованного ключа
      view.setUint32(0, encryptedAesKeyBytes.length, false);

      // Записываем зашифрованный ключ
      result.set(encryptedAesKeyBytes, 4);

      // Записываем IV
      result.set(iv, 4 + encryptedAesKeyBytes.length);

      // Записываем зашифрованные данные
      result.set(encryptedDataBytes, 4 + encryptedAesKeyBytes.length + 12);

      return bufToB64(result.buffer);
    } else {
      // Для коротких сообщений используем обычное RSA шифрование
      const key = await importPublicKey(recipientPublicKeyJwk);
      const cipher = await window.crypto.subtle.encrypt({ name: "RSA-OAEP" }, key, plaintextBytes);
      return bufToB64(cipher);
    }
  } catch (error) {
    throw error;
  }
}

export async function decryptMessage(ciphertextB64: string, privateKeyJwk?: JsonWebKey): Promise<string> {
  const jwk = privateKeyJwk ?? await loadPrivateKeyJwk();
  if (!jwk) throw new Error("Приватный ключ не найден в этом браузере");

  const buf = b64ToBuf(ciphertextB64);
  const bytes = new Uint8Array(buf);

  // Проверяем, это гибридное шифрование или обычное RSA
  // Гибридное: начинается с 4 байт длины ключа
  // Обычное RSA-2048: всегда 256 байт
  if (bytes.length > 256) {
    // Читаем длину зашифрованного AES ключа
    const view = new DataView(buf);
    const encryptedKeyLength = view.getUint32(0, false);

    // Извлекаем компоненты
    const encryptedAesKey = buf.slice(4, 4 + encryptedKeyLength);
    const iv = new Uint8Array(buf.slice(4 + encryptedKeyLength, 4 + encryptedKeyLength + 12));
    const encryptedData = buf.slice(4 + encryptedKeyLength + 12);

    // Расшифровываем AES ключ с помощью RSA
    const rsaKey = await importPrivateKey(jwk);
    const aesKeyRaw = await window.crypto.subtle.decrypt(
      { name: "RSA-OAEP" },
      rsaKey,
      encryptedAesKey
    );

    // Импортируем AES ключ
    const aesKey = await window.crypto.subtle.importKey(
      "raw",
      aesKeyRaw,
      { name: "AES-GCM" },
      false,
      ["decrypt"]
    );

    // Расшифровываем данные с помощью AES
    const decryptedData = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      aesKey,
      encryptedData
    );

    return new TextDecoder().decode(decryptedData);
  } else {
    // Обычное RSA шифрование
    const key = await importPrivateKey(jwk);
    const plain = await window.crypto.subtle.decrypt({ name: "RSA-OAEP" }, key, buf);
    return new TextDecoder().decode(plain);
  }
}

export async function safeDecrypt(ciphertextB64: string): Promise<string> {
  try {
    return await decryptMessage(ciphertextB64);
  } catch {
    return "🔒 [не удалось расшифровать]";
  }
}
