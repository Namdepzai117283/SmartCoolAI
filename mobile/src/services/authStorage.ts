
import * as SecureStoreNative from 'expo-secure-store';
import { Platform } from 'react-native';

// Trên web không có SecureStore -> dùng localStorage để chạy thử trên trình duyệt.
const SecureStore = Platform.OS === 'web'
  ? {
      setItemAsync: async (k: string, v: string) => { globalThis.localStorage?.setItem(k, v); },
      getItemAsync: async (k: string) => globalThis.localStorage?.getItem(k) ?? null,
      deleteItemAsync: async (k: string) => { globalThis.localStorage?.removeItem(k); },
    }
  : SecureStoreNative;

// ==========================================
// STORAGE KEY
// ==========================================

const SESSION_KEY = 'smartcool_auth_tokens_v1';

// ==========================================
// TYPES
// ==========================================

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

// ==========================================
// LƯU PHIÊN ĐĂNG NHẬP
// ==========================================

export async function saveTokens(
  accessToken: string,
  refreshToken: string
): Promise<void> {
  const tokens: StoredTokens = {
    accessToken,
    refreshToken,
  };

  await SecureStore.setItemAsync(
    SESSION_KEY,
    JSON.stringify(tokens)
  );
}

// ==========================================
// ĐỌC PHIÊN ĐĂNG NHẬP
// ==========================================

export async function getTokens():
  Promise<StoredTokens | null> {
  const saved = await SecureStore.getItemAsync(
    SESSION_KEY
  );

  if (!saved) {
    return null;
  }

  try {
    const tokens = JSON.parse(saved);

    if (
      typeof tokens?.accessToken !== 'string' ||
      typeof tokens?.refreshToken !== 'string' ||
      !tokens.accessToken ||
      !tokens.refreshToken
    ) {
      return null;
    }

    return tokens as StoredTokens;
  } catch {
    return null;
  }
}

// ==========================================
// XÓA PHIÊN ĐĂNG NHẬP
// ==========================================

export async function clearTokens(): Promise<void> {
  await SecureStore.deleteItemAsync(
    SESSION_KEY
  );
}

// ==========================================
// EXPORT
// ==========================================

export const authStorage = {
  saveTokens,
  getTokens,
  clearTokens,
};

export default authStorage;
