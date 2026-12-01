


const PBKDF2_ITERATIONS = 100000;
const AES_KEY_LENGTH = 256;

/**
 * Derive an AES key from a password using PBKDF2
 */
export async function deriveKeyFromPassword(
  password: string,
  salt: Uint8Array
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const passwordBuffer = encoder.encode(password);


  const baseKey = await window.crypto.subtle.importKey(
    "raw",
    passwordBuffer,
    "PBKDF2",
    false,
    ["deriveBits", "deriveKey"]
  );


  const derivedKey = await window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: AES_KEY_LENGTH },
    false,
    ["encrypt", "decrypt"]
  );

  return derivedKey;
}

/**
 * Encrypt private and public keys with a master password
 * Returns base64-encoded encrypted keys and salt
 */
export async function encryptPrivateKey(
  privateKeyJwk: JsonWebKey,
  masterPassword: string,
  publicKeyJwk?: JsonWebKey
): Promise<{ encryptedKey: string; salt: string }> {

  const salt = window.crypto.getRandomValues(new Uint8Array(32));


  const aesKey = await deriveKeyFromPassword(masterPassword, salt);


  const keyData = publicKeyJwk
    ? { privateKey: privateKeyJwk, publicKey: publicKeyJwk }
    : privateKeyJwk;


  const keyString = JSON.stringify(keyData);
  const keyBuffer = new TextEncoder().encode(keyString);


  const iv = window.crypto.getRandomValues(new Uint8Array(12));


  const encryptedBuffer = await window.crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: iv,
    },
    aesKey,
    keyBuffer
  );


  const combined = new Uint8Array(iv.length + encryptedBuffer.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(encryptedBuffer), iv.length);


  const encryptedKey = bufferToBase64(combined);
  const saltBase64 = bufferToBase64(salt);

  return { encryptedKey, salt: saltBase64 };
}

/**
 * Decrypt keys with a master password
 * Returns both private and public keys if they were bundled
 * Throws error if password is incorrect
 */
export async function decryptPrivateKey(
  encryptedKey: string,
  saltBase64: string,
  masterPassword: string
): Promise<{ privateKeyJwk: JsonWebKey; publicKeyJwk?: JsonWebKey }> {

  const combined = base64ToBuffer(encryptedKey);
  const salt = base64ToBuffer(saltBase64);


  const iv = combined.slice(0, 12);
  const encryptedData = combined.slice(12);


  const aesKey = await deriveKeyFromPassword(masterPassword, salt);


  try {
    const decryptedBuffer = await window.crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: iv,
      },
      aesKey,
      encryptedData
    );


    const keyString = new TextDecoder().decode(decryptedBuffer);
    const keyData = JSON.parse(keyString);


    if (keyData.privateKey && keyData.publicKey) {
      return { privateKeyJwk: keyData.privateKey, publicKeyJwk: keyData.publicKey };
    } else {
      return { privateKeyJwk: keyData };
    }
  } catch (error) {
    throw new Error("Неверный мастер-пароль");
  }
}


function bufferToBase64(buffer: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < buffer.byteLength; i++) {
    binary += String.fromCharCode(buffer[i]);
  }
  return btoa(binary);
}

function base64ToBuffer(base64: string): Uint8Array {
  const binary = atob(base64);
  const buffer = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    buffer[i] = binary.charCodeAt(i);
  }
  return buffer;
}
