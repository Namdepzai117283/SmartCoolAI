import { z } from 'zod';
import { paginationSchema } from '../utils/http';

// ==========================================
// CỬA HÀNG – kiểm tra dữ liệu đầu vào
// ==========================================

export const shopOrderStatusSchema = z.enum(['NEW', 'CONFIRMED', 'SHIPPING', 'DONE', 'CANCELLED']);
export const shopPaymentSchema = z.enum(['COD', 'BANK_TRANSFER']);

const cartItemSchema = z.object({
  kind: z.enum(['PRODUCT', 'COMPONENT']),
  id: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
});

export const shopQuoteSchema = z.object({
  items: z.array(cartItemSchema).min(1, 'Giỏ hàng đang trống').max(50),
});

export const shopOrderCreateSchema = shopQuoteSchema.extend({
  contactName: z.string().trim().min(2, 'Nhập họ tên người nhận').max(150),
  phone: z.string().trim().regex(/^[0-9+ .-]{8,20}$/, 'Số điện thoại không hợp lệ'),
  address: z.string().trim().min(5, 'Nhập địa chỉ giao hàng').max(500),
  note: z.string().max(2000).nullish(),
  paymentMethod: shopPaymentSchema.default('COD'),
}).strict();

export const shopOrderQuerySchema = paginationSchema.extend({
  status: shopOrderStatusSchema.optional(),
  q: z.string().trim().max(100).optional(),
});

export const shopOrderAdminUpdateSchema = z.object({
  status: shopOrderStatusSchema.optional(),
  adminNote: z.string().max(5000).nullish(),
}).strict().refine((v) => Object.keys(v).length > 0, 'Cần ít nhất một trường để cập nhật');
