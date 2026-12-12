import { ApiError, apiRequest } from './apiService';
import { authService } from './authService';
import { authStorage } from './authStorage';

type Options = Parameters<typeof apiRequest>[1];

/** Gọi API cần đăng nhập. Hết hạn token (401) thì tự làm mới token rồi gọi lại một lần. */
export async function authedRequest<T>(endpoint: string, options: Options = {}): Promise<T> {
  const tokens = await authStorage.getTokens();
  if (!tokens) throw new ApiError('Vui lòng đăng nhập lại.', 401);

  try {
    const res = await apiRequest<T>(endpoint, { ...options, accessToken: tokens.accessToken });
    return res.data as T;
  } catch (error) {
    if (!(error instanceof ApiError) || error.statusCode !== 401) throw error;
    const session = await authService.refresh(tokens.refreshToken);
    await authStorage.saveTokens(session.accessToken, session.refreshToken);
    const res = await apiRequest<T>(endpoint, { ...options, accessToken: session.accessToken });
    return res.data as T;
  }
}

export async function publicRequest<T>(endpoint: string, options: Options = {}): Promise<T> {
  const res = await apiRequest<T>(endpoint, options);
  return res.data as T;
}

export function formatVnd(value: number | null | undefined) {
  return `${Math.round(Number(value) || 0).toLocaleString('vi-VN')}đ`;
}
