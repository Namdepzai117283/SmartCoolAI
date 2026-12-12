import AsyncStorage from '@react-native-async-storage/async-storage';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { apiRequest } from './apiService';

// ==========================================
// LM STUDIO (model AI chạy trên máy tính)
// Máy LM Studio tự gửi link tunnel lên máy chủ (/api/ai-config),
// app đọc link đó về nên người dùng không phải tự điền.
// Người dùng vẫn có thể tự nhập link riêng trong "Cài đặt AI".
// ==========================================

const LOCAL_KEY = 'smartcool_lmstudio_v1';
const DEFAULT_MODEL = 'qwen/qwen3-vl-2b';

export interface LmConfig {
  url: string;
  model: string;
  source: 'server' | 'manual' | 'none';
  updatedAt?: string | null;
}

interface ServerConfig {
  url: string;
  model: string;
  updatedAt: string | null;
}

interface ManualConfig {
  url: string;
  model: string;
  savedAt: number;
}

export type LmContent =
  | string
  | Array<
      | { type: 'text'; text: string }
      | { type: 'image_url'; image_url: { url: string } }
    >;

export interface LmMessage {
  role: 'system' | 'user' | 'assistant';
  content: LmContent;
}

let serverCache: { at: number; value: ServerConfig | null } | null = null;

function cleanUrl(url: string) {
  return url.trim().replace(/\/+$/, '').replace(/\/v1$/, '');
}

async function readManual(): Promise<ManualConfig | null> {
  try {
    const raw = await AsyncStorage.getItem(LOCAL_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed.url === 'string' && parsed.url) return parsed;
  } catch {
    // bỏ qua dữ liệu hỏng
  }
  return null;
}

async function readServer(force = false): Promise<ServerConfig | null> {
  if (!force && serverCache && Date.now() - serverCache.at < 60_000) {
    return serverCache.value;
  }
  try {
    const res = await apiRequest<ServerConfig>('/ai-config');
    const value = res.data ?? null;
    serverCache = { at: Date.now(), value };
    return value;
  } catch {
    return serverCache?.value ?? null;
  }
}

/** Lấy cấu hình đang dùng: link tự nhập mới hơn link chung thì ưu tiên link tự nhập. */
export async function getLmConfig(force = false): Promise<LmConfig> {
  const [manual, server] = await Promise.all([readManual(), readServer(force)]);
  const serverTime = server?.updatedAt ? Date.parse(server.updatedAt) : 0;

  if (manual && (!server?.url || manual.savedAt > serverTime)) {
    return { url: cleanUrl(manual.url), model: manual.model || DEFAULT_MODEL, source: 'manual' };
  }
  if (server?.url) {
    return {
      url: cleanUrl(server.url),
      model: server.model || DEFAULT_MODEL,
      source: 'server',
      updatedAt: server.updatedAt,
    };
  }
  return { url: '', model: manual?.model || DEFAULT_MODEL, source: 'none' };
}

export async function saveManualLmConfig(url: string, model: string) {
  const value: ManualConfig = {
    url: cleanUrl(url),
    model: model.trim() || DEFAULT_MODEL,
    savedAt: Date.now(),
  };
  await AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(value));
}

export async function clearManualLmConfig() {
  await AsyncStorage.removeItem(LOCAL_KEY);
}

/** Bỏ phần suy nghĩ <think>, dòng lặp lại và khoảng trắng thừa. */
export function cleanLmText(text: string | undefined | null): string {
  let out = String(text ?? '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<\/?think>/gi, '')
    .trim();

  const seen = new Set<string>();
  out = out
    .split('\n')
    .filter((line) => {
      const key = line.trim().toLowerCase();
      if (key.length < 12) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return out;
}

export class LmError extends Error {}

/** Gọi /v1/chat/completions của LM Studio. Ném LmError khi chưa có link hoặc lỗi mạng. */
export async function lmChat(
  messages: LmMessage[],
  maxTokens = 500,
  timeoutMs = 60_000,
  retry = true
): Promise<string> {
  const cfg = await getLmConfig();
  if (!cfg.url) {
    throw new LmError('Chưa có link LM Studio. Hãy chạy file mở AI trên máy có LM Studio hoặc nhập link trong Cài đặt AI.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${cfg.url}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        temperature: 0.3,
        max_tokens: maxTokens,
        repeat_penalty: 1.15,
        frequency_penalty: 0.4,
        stream: false,
      }),
      signal: controller.signal,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = json?.error?.message || json?.error || `LM Studio trả lỗi ${res.status}`;
      throw new LmError(String(msg));
    }
    const text = cleanLmText(json?.choices?.[0]?.message?.content);
    if (!text) throw new LmError('LM Studio không trả về nội dung.');
    return text;
  } catch (error) {
    if (error instanceof LmError) throw error;
    if (controller.signal.aborted) {
      throw new LmError('LM Studio phản hồi quá lâu. Model có thể đang tải, thử lại sau ít giây.');
    }
    if (retry) {
      // Link tunnel có thể vừa đổi: tải lại link chung rồi thử thêm một lần.
      const before = cfg.url;
      const after = await getLmConfig(true);
      if (after.url && after.url !== before) return lmChat(messages, maxTokens, timeoutMs, false);
    }
    throw new LmError(`Không kết nối được LM Studio tại ${cfg.url}. Máy LM Studio cần đang mở và chạy file tunnel.`);
  } finally {
    clearTimeout(timer);
  }
}

/** Kiểm tra nhanh link LM Studio (đọc danh sách model). */
export async function testLm(url: string): Promise<string[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(`${cleanUrl(url)}/v1/models`, { signal: controller.signal });
    const json = await res.json();
    return Array.isArray(json?.data) ? json.data.map((m: { id: string }) => m.id) : [];
  } finally {
    clearTimeout(timer);
  }
}

export const ASSIST_SYSTEM_PROMPT =
  'Bạn là SmartCool AI, trợ lý của cửa hàng điện lạnh SmartCool ở Việt Nam. ' +
  'Bạn CHỈ tư vấn về máy lạnh (điều hòa), tủ lạnh, tủ đông và linh kiện điện lạnh. ' +
  'Luôn trả lời bằng tiếng Việt, ngắn gọn 3-6 câu, không lặp ý, không dùng bảng.\n' +
  'Quy tắc:\n' +
  '- Hỏi sự cố: nêu nguyên nhân hay gặp và bước kiểm tra an toàn; việc về gas, điện, hàn ống thì khuyên gọi thợ.\n' +
  '- Không bịa mã lỗi, giá hay model. Không chắc thì nói không chắc.\n' +
  '- Chủ đề khác điện lạnh thì nói lịch sự là bạn chỉ hỗ trợ điện lạnh.\n' +
  '- Chào hỏi thì đáp 1-2 câu và hỏi họ cần gì.';

export const VISION_PROMPT =
  'Bạn là kỹ thuật viên điện lạnh. Hãy xem ảnh (máy lạnh, tủ lạnh, tủ đông, tem nhãn, màn hình mã lỗi hoặc linh kiện) và trả lời bằng tiếng Việt theo đúng 4 mục, mỗi mục 1-2 câu:\n' +
  'Thiết bị: (loại, hãng, model nếu đọc được trên tem)\n' +
  'Tình trạng nhìn thấy: (mã lỗi, đèn báo, bám bẩn, đóng tuyết, rỉ sét...)\n' +
  'Nguyên nhân có thể: \n' +
  'Nên làm gì: (bước an toàn người dùng tự làm được; việc gas/điện thì gọi thợ)\n' +
  'Không đọc được thì nói rõ là không đọc được, không bịa.';

/** Thu nhỏ ảnh còn cạnh dài 1024px rồi đổi sang data URL JPEG để gửi cho model Vision. */
export async function imageToDataUrl(uri: string): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  context.resize({ width: 1024 });
  const image = await context.renderAsync();
  const result = await image.saveAsync({ base64: true, compress: 0.7, format: SaveFormat.JPEG });
  if (!result.base64) throw new LmError('Không đọc được ảnh.');
  return `data:image/jpeg;base64,${result.base64}`;
}
