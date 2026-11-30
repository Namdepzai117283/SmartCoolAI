import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../config/database';
import { AppError, parseInput } from '../utils/http';

// ==========================================
// Link LM Studio dùng chung cho mọi người dùng web / điện thoại.
// Máy chạy LM Studio tự gửi link tunnel mới lên đây mỗi lần mở (kèm khóa bí mật),
// web mọi thiết bị đọc link này làm mặc định -> không ai phải tự điền.
// Khóa: biến môi trường LM_PUSH_KEY; nếu không đặt thì khóa của lần gửi ĐẦU TIÊN được ghi nhớ.
// ==========================================
const URL_KEY = 'ai.lmStudioUrl';
const MODEL_KEY = 'ai.lmStudioModel';
const PUSH_KEY = 'secret.lmPushKey';

const pushSchema = z.object({
  url: z.string().trim().url().regex(/^https?:\/\//, 'Phải bắt đầu bằng http:// hoặc https://').max(300),
  model: z.string().trim().min(1).max(200).optional(),
});

const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const sameKey = (a: string, b: string) => {
  const x = Buffer.from(sha(a)), y = Buffer.from(sha(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export const aiConfigService = {
  async get() {
    const rows = await prisma.systemSetting.findMany({ where: { key: { in: [URL_KEY, MODEL_KEY] } } });
    const url = rows.find((r) => r.key === URL_KEY);
    const model = rows.find((r) => r.key === MODEL_KEY);
    return {
      url: typeof url?.value === 'string' ? url.value : '',
      model: typeof model?.value === 'string' && model.value ? model.value : 'qwen/qwen3-vl-2b',
      updatedAt: url?.updatedAt ?? null,
    };
  },

  async push(key: unknown, body: unknown) {
    const k = typeof key === 'string' ? key.trim() : '';
    if (k.length < 16) throw new AppError(401, 'Thiếu khóa gửi link (X-LM-Key).');
    const envKey = process.env.LM_PUSH_KEY?.trim();
    if (envKey) {
      if (!sameKey(k, envKey)) throw new AppError(403, 'Khóa gửi link không đúng.');
    } else {
      const saved = await prisma.systemSetting.findUnique({ where: { key: PUSH_KEY } });
      if (saved) {
        if (typeof saved.value !== 'string' || !sameKey(sha(k), saved.value)) throw new AppError(403, 'Khóa gửi link không đúng.');
      } else {
        await prisma.systemSetting.create({ data: { key: PUSH_KEY, value: sha(k), description: 'Mã băm khóa gửi link LM Studio (không sửa tay)' } });
      }
    }
    const data = parseInput(pushSchema, body);
    const url = data.url.replace(/\/+$/, '');
    const ops = [prisma.systemSetting.upsert({ where: { key: URL_KEY }, create: { key: URL_KEY, value: url, description: 'Link LM Studio dùng chung (máy LM Studio tự gửi lên)' }, update: { value: url } })];
    if (data.model) ops.push(prisma.systemSetting.upsert({ where: { key: MODEL_KEY }, create: { key: MODEL_KEY, value: data.model, description: 'Model LM Studio dùng chung' }, update: { value: data.model } }));
    await prisma.$transaction(ops);
    return this.get();
  },
};
