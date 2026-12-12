
import { Platform } from 'react-native';

// ==========================================
// CẤU HÌNH API
// ==========================================

// Mặc định dùng máy chủ thật trên Render; đặt EXPO_PUBLIC_API_URL để chạy với backend trên máy.
export const DEFAULT_API_URL = 'https://smartcool-ai-api.onrender.com/api';

export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL
).replace(/\/+$/, '');

// ==========================================
// KIỂU DỮ LIỆU
// ==========================================

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
}

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  accessToken?: string;
}

// ==========================================
// API ERROR
// ==========================================

export class ApiError extends Error {
  public readonly statusCode: number;

  constructor(
    message: string,
    statusCode: number = 0
  ) {
    super(message);

    this.name = 'ApiError';
    this.statusCode = statusCode;
  }
}

// ==========================================
// GỬI REQUEST ĐẾN BACKEND
// ==========================================

export async function apiRequest<T>(
  endpoint: string,
  options: ApiOptions = {}
): Promise<ApiResponse<T>> {
  if (!API_URL) {
    throw new ApiError(
      'Chưa cấu hình địa chỉ Backend.'
    );
  }

  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, 60000);

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Device-Name': `SmartCool AI ${Platform.OS}`,
    };

    if (options.accessToken) {
      headers.Authorization =
        `Bearer ${options.accessToken}`;
    }

    const path = endpoint.startsWith('/')
      ? endpoint
      : `/${endpoint}`;

    const response = await fetch(
      `${API_URL}${path}`,
      {
        method: options.method || 'GET',

        headers,

        body:
          options.body !== undefined
            ? JSON.stringify(options.body)
            : undefined,

        signal: controller.signal,
      }
    );

    let result: ApiResponse<T>;

    try {
      result = await response.json();
    } catch {
      throw new ApiError(
        'Backend trả về dữ liệu không hợp lệ.',
        response.status
      );
    }

    if (!response.ok || !result.success) {
      throw new ApiError(
        result.message ||
          'Yêu cầu không thành công.',
        response.status
      );
    }

    return result;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (controller.signal.aborted) {
      throw new ApiError(
        'Máy chủ phản hồi chậm (có thể đang khởi động sau thời gian nghỉ). Vui lòng thử lại sau ít giây.'
      );
    }

    throw new ApiError(
      'Không thể kết nối đến máy chủ SmartCool AI. Vui lòng kiểm tra mạng Wi-Fi và Backend.'
    );
  } finally {
    clearTimeout(timeout);
  }
}

// ==========================================
// KIỂM TRA KẾT NỐI BACKEND
// ==========================================

export async function checkBackendConnection() {
  return apiRequest<unknown>('/health');
}
