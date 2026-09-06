/**
 * secureSessionStorage.ts
 *
 * M2 (21 Aug 2026): Supabase's session (refresh token + access token) was
 * persisted via plain AsyncStorage — an unencrypted SQLite/file on disk,
 * readable via ADB/cloud backup extraction on Android or a jailbroken/
 * unlocked iOS device.
 *
 * expo-secure-store (Keychain on iOS, Keystore-backed EncryptedSharedPreferences
 * on Android) is the correct place for secrets, but it caps individual
 * values at 2048 bytes — too small for a full Supabase session object
 * (access_token + refresh_token + user metadata routinely exceeds that).
 * This follows Supabase's own documented React Native pattern: generate a
 * random AES-256 key once, keep ONLY that key in SecureStore, and use it
 * to encrypt the actual (arbitrarily large) session blob stored in
 * AsyncStorage. AsyncStorage never sees plaintext; SecureStore never holds
 * more than a 32-byte key.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as aesjs from 'aes-js';

// SecureStore keys may only contain alphanumeric characters, ".", "-", and
// "_" — a colon (the original separator here) is rejected outright, which
// made every setItem() throw before anything was ever persisted.
const KEY_STORAGE_PREFIX = 'dragon-session-key-';

async function getOrCreateEncryptionKey(storageKey: string): Promise<Uint8Array> {
  const secureKeyName = KEY_STORAGE_PREFIX + storageKey;
  const existing = await SecureStore.getItemAsync(secureKeyName);
  if (existing) return aesjs.utils.hex.toBytes(existing);

  const keyBytes = Crypto.getRandomBytes(32); // AES-256
  const keyHex = aesjs.utils.hex.fromBytes(keyBytes);
  await SecureStore.setItemAsync(secureKeyName, keyHex);
  return keyBytes;
}

const IV_BYTES = 16;

/** Supabase auth `storage` adapter: AES-256-CTR encrypted AsyncStorage,
 * key held in SecureStore.
 *
 * SECURITY FIX (21 Aug 2026, caught by automated review): the first
 * version used a fixed `Counter(0)` for every encryption. Reusing a
 * (key, counter) pair in CTR mode is a real cryptographic failure —
 * identical plaintext produces identical ciphertext (the session gets
 * re-written on every token refresh, so this would repeat constantly),
 * and if two different values were ever compared, XORing the ciphertexts
 * cancels the keystream and leaks the XOR of the plaintexts. Fixed by
 * generating a fresh random 16-byte IV per setItem call and storing
 * `iv || ciphertext`, splitting them back apart on read. */
export const secureSessionStorage = {
  async getItem(key: string): Promise<string | null> {
    const stored = await AsyncStorage.getItem(key);
    if (!stored) return null;
    try {
      const encryptionKey = await getOrCreateEncryptionKey(key);
      const allBytes = aesjs.utils.hex.toBytes(stored);
      const iv = allBytes.slice(0, IV_BYTES);
      const encryptedBytes = allBytes.slice(IV_BYTES);
      const counter = new aesjs.Counter(iv);
      const aesCtr = new aesjs.ModeOfOperation.ctr(encryptionKey, counter);
      const decryptedBytes = aesCtr.decrypt(encryptedBytes);
      return aesjs.utils.utf8.fromBytes(decryptedBytes);
    } catch (err) {
      // Undecryptable (key rotated/removed, corrupted value) — treat as
      // signed-out rather than crashing the auth bootstrap.
      console.warn('secureSessionStorage: failed to decrypt stored session, clearing it', err);
      await AsyncStorage.removeItem(key);
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    const encryptionKey = await getOrCreateEncryptionKey(key);
    const iv = Crypto.getRandomBytes(IV_BYTES);
    const counter = new aesjs.Counter(iv);
    const aesCtr = new aesjs.ModeOfOperation.ctr(encryptionKey, counter);
    const encryptedBytes = aesCtr.encrypt(aesjs.utils.utf8.toBytes(value));
    const combined = new Uint8Array(IV_BYTES + encryptedBytes.length);
    combined.set(iv, 0);
    combined.set(encryptedBytes, IV_BYTES);
    await AsyncStorage.setItem(key, aesjs.utils.hex.fromBytes(combined));
  },

  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
    await SecureStore.deleteItemAsync(KEY_STORAGE_PREFIX + key);
  },
};
