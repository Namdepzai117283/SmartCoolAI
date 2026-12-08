import { z } from 'zod';
import { paginationSchema } from '../utils/http';

export const fridgeCategorySchema = z.enum(['COOLING', 'CONDENSER', 'EVAPORATOR', 'CABINET', 'CONTROLLER', 'POWER', 'ACCESSORY', 'AC_INDOOR', 'AC_OUTDOOR', 'AC_PIPE']);
export const coolingTechSchema = z.enum(['COMPRESSOR', 'PELTIER', 'INVERTER', 'NON_INVERTER', 'ANY']);
export const buildDeviceSchema = z.enum(['FRIDGE', 'FREEZER', 'AIR_CONDITIONER']);
export const buildModeSchema = z.enum(['ASSEMBLED', 'DIY']);
export const buildStatusSchema = z.enum(['SAVED', 'NEW', 'CONFIRMED', 'ASSEMBLING', 'DELIVERING', 'DONE', 'CANCELLED']);

const money = z.coerce.number().int().min(0).max(10_000_000_000);

// ----- Linh kiện (Admin) -----
export const componentCreateSchema = z.object({
  sku: z.string().trim().min(2).max(60).regex(/^[A-Za-z0-9._-]+$/, 'chỉ gồm chữ, số, . _ -'),
  category: fridgeCategorySchema,
  tech: coolingTechSchema.optional(),
  devices: z.array(buildDeviceSchema).min(1).max(3).optional(),
  name: z.string().trim().min(1).max(255),
  brand: z.string().trim().max(100).nullish(),
  price: money,
  powerW: z.coerce.number().min(0).max(5000).optional(),
  capacityW: z.coerce.number().min(0).max(10000).nullish(),
  volumeLiters: z.coerce.number().int().min(0).max(2000).nullish(),
  voltage: z.enum(['12V', '24V', '220V']).nullish(),
  minTempC: z.coerce.number().int().min(-60).max(30).nullish(),
  specs: z.array(z.string().max(300)).max(30).optional(),
  description: z.string().max(5000).nullish(),
  installNote: z.string().max(5000).nullish(),
  imageUrl: z.string().url().nullish(),
  stock: z.coerce.number().int().min(0).max(100000).optional(),
  sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
  isActive: z.boolean().optional(),
}).strict();

export const componentUpdateSchema = componentCreateSchema.partial().strict()
  .refine((v) => Object.keys(v).length > 0, 'Cần ít nhất một trường để cập nhật');

export const componentQuerySchema = z.object({
  category: fridgeCategorySchema.optional(),
  tech: coolingTechSchema.optional(),
  q: z.string().trim().max(100).optional(),
});

// ----- Cấu hình build (khách) -----
const itemSchema = z.object({ componentId: z.string().uuid(), quantity: z.coerce.number().int().min(1).max(10).default(1) });

export const buildCheckSchema = z.object({
  device: buildDeviceSchema.default('FRIDGE'),
  areaM2: z.coerce.number().min(5).max(200).optional(), // máy lạnh: diện tích phòng
  mode: buildModeSchema.default('ASSEMBLED'),
  items: z.array(itemSchema).max(30),
});

export const buildCreateSchema = buildCheckSchema.extend({
  name: z.string().trim().max(150).nullish(),
  saveOnly: z.boolean().optional(), // true = chỉ lưu cấu hình, chưa đặt
  contactName: z.string().trim().max(150).nullish(),
  phone: z.string().trim().max(30).nullish(),
  address: z.string().trim().max(500).nullish(),
  note: z.string().max(2000).nullish(),
}).strict();

export const recommendSchema = z.object({
  device: buildDeviceSchema.default('FRIDGE'),
  volume: z.coerce.number().int().min(10).max(500).optional(),
  area: z.coerce.number().min(5).max(200).optional(),
  tech: coolingTechSchema.optional(),
  smart: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
});

export const buildQuerySchema = paginationSchema.extend({
  status: buildStatusSchema.optional(),
  mode: buildModeSchema.optional(),
  device: buildDeviceSchema.optional(),
  q: z.string().trim().max(100).optional(),
});

export const buildAdminUpdateSchema = z.object({
  status: buildStatusSchema.optional(),
  technicianId: z.string().uuid().nullish(),
  adminNote: z.string().max(5000).nullish(),
  deliveryAt: z.coerce.date().nullish(),
}).strict().refine((v) => Object.keys(v).length > 0, 'Cần ít nhất một trường để cập nhật');
