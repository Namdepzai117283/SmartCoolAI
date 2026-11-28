import { prisma } from '../config/database';
import type { Prisma } from '../generated/prisma/client';
import { AppError, mapPrismaError, pageResult, paginate, parseId, parseInput, type Actor } from '../utils/http';
import {
  buildAdminUpdateSchema, buildCheckSchema, buildCreateSchema, buildQuerySchema,
  componentCreateSchema, componentQuerySchema, componentUpdateSchema, coolingTechSchema, recommendSchema,
} from '../validators/fridge.validator';
import { CATEGORY_INFO, DEFAULT_COMPONENTS, GUIDES, TECH_LABEL, evaluate, recommend, type Fees, type Part, type Picked } from './fridgeBuild.rules';
import { getSettings } from './setting.service';
import { audit } from './audit.service';

// ==========================================
// TỰ BUILD TỦ LẠNH
// - Linh kiện: Admin thêm/sửa/ẩn (giống Sản phẩm & giá)
// - Khách: chọn linh kiện → server kiểm tra tương thích → đặt thợ lắp (ASSEMBLED) hoặc mua linh kiện tự lắp (DIY)
// ==========================================

type ComponentRow = Awaited<ReturnType<typeof prisma.fridgeComponent.findMany>>[number];

export function serializeComponent(c: ComponentRow) {
  return { ...c, price: Number(c.price) };
}
function toPart(c: ComponentRow): Part {
  return {
    id: c.id, sku: c.sku, category: c.category, tech: c.tech, name: c.name, price: Number(c.price), powerW: c.powerW,
    capacityW: c.capacityW, volumeLiters: c.volumeLiters, voltage: c.voltage, minTempC: c.minTempC, installNote: c.installNote,
  };
}

export async function getFees(): Promise<Fees> {
  const s = await getSettings();
  const n = (k: string, d: number) => (typeof s[k] === 'number' ? (s[k] as number) : d);
  return {
    assemblyFee: n('fridgeBuild.assemblyFee', 450000),
    shippingAssembled: n('fridgeBuild.shippingAssembled', 200000),
    shippingParts: n('fridgeBuild.shippingParts', 35000),
    gasService: n('fridgeBuild.gasService', 450000),
    electricPrice: n('fridgeBuild.electricPrice', 3000),
  };
}

const buildInclude = {
  user: { select: { id: true, email: true, profile: { select: { fullName: true, phone: true } } } },
  technician: { select: { id: true, email: true, profile: { select: { fullName: true, phone: true } } } },
} as const;

function serializeBuild<T extends { partsCost: unknown; assemblyFee: unknown; shippingFee: unknown; totalCost: unknown }>(b: T) {
  return { ...b, partsCost: Number(b.partsCost), assemblyFee: Number(b.assemblyFee), shippingFee: Number(b.shippingFee), totalCost: Number(b.totalCost) };
}

function newCode() {
  const d = new Date();
  return `TL-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;
}

// Đọc linh kiện từ DB theo danh sách id, kiểm tra còn bán
async function loadPicked(items: { componentId: string; quantity: number }[]) {
  const ids = [...new Set(items.map((i) => i.componentId))];
  const rows = await prisma.fridgeComponent.findMany({ where: { id: { in: ids } } });
  const map = new Map(rows.map((r) => [r.id, r]));
  const picked: Picked[] = [];
  for (const it of items) {
    const row = map.get(it.componentId);
    if (!row || !row.isActive) throw new AppError(400, 'Có linh kiện không tồn tại hoặc đã ngừng bán. Hãy chọn lại.');
    picked.push({ part: toPart(row), quantity: it.quantity });
  }
  return { picked, rows: map };
}

export const fridgeComponentService = {
  // Tự nạp danh mục linh kiện mặc định khi bảng còn trống (deploy lần đầu trên Render/Neon)
  async ensureDefaults() {
    if (await prisma.fridgeComponent.count()) return 0;
    await prisma.fridgeComponent.createMany({ data: DEFAULT_COMPONENTS, skipDuplicates: true });
    return DEFAULT_COMPONENTS.length;
  },

  async list(rawQuery: unknown, includeInactive: boolean) {
    const q = parseInput(componentQuerySchema, rawQuery);
    const where: Prisma.FridgeComponentWhereInput = {
      ...(includeInactive ? {} : { isActive: true }),
      ...(q.category ? { category: q.category } : {}),
      ...(q.tech ? { tech: { in: [q.tech, 'ANY'] } } : {}),
      ...(q.q ? { OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { sku: { contains: q.q, mode: 'insensitive' } }, { brand: { contains: q.q, mode: 'insensitive' } }] } : {}),
    };
    const items = await prisma.fridgeComponent.findMany({ where, orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }, { price: 'asc' }] });
    return {
      items: items.map(serializeComponent),
      categories: Object.entries(CATEGORY_INFO).sort((a, b) => a[1].order - b[1].order).map(([key, v]) => ({ key, ...v })),
      techs: TECH_LABEL,
      fees: await getFees(),
    };
  },

  async create(actor: Actor, body: unknown) {
    const data = parseInput(componentCreateSchema, body);
    const c = await prisma.fridgeComponent.create({ data });
    await audit(actor, 'CREATE', 'fridge_component', c.id, { sku: c.sku, name: c.name, price: data.price });
    return serializeComponent(c);
  },

  async update(actor: Actor, rawId: unknown, body: unknown) {
    const id = parseId(rawId);
    const data = parseInput(componentUpdateSchema, body);
    const c = await prisma.fridgeComponent.update({ where: { id }, data });
    await audit(actor, 'UPDATE', 'fridge_component', id, data);
    return serializeComponent(c);
  },

  // Đơn cũ lưu ảnh chụp linh kiện trong JSON nên xóa hẳn không ảnh hưởng đơn đã đặt
  async remove(actor: Actor, rawId: unknown) {
    const id = parseId(rawId);
    await prisma.fridgeComponent.delete({ where: { id } });
    await audit(actor, 'DELETE', 'fridge_component', id);
    return { deleted: true };
  },
};

export const fridgeBuildService = {
  async check(body: unknown) {
    const data = parseInput(buildCheckSchema, body);
    const { picked } = await loadPicked(data.items);
    return evaluate(picked, data.mode, await getFees());
  },

  async recommend(rawQuery: unknown) {
    const q = parseInput(recommendSchema, rawQuery);
    const rows = await prisma.fridgeComponent.findMany({ where: { isActive: true } });
    const rec = recommend(rows.map(toPart), { volume: q.volume, tech: q.tech, smart: q.smart });
    const { picked } = await loadPicked(rec.items);
    return { ...rec, result: evaluate(picked, 'ASSEMBLED', await getFees()) };
  },

  guide(rawQuery: unknown) {
    const tech = coolingTechSchema.catch('PELTIER').parse((rawQuery as { tech?: unknown })?.tech);
    return { tech: tech === 'COMPRESSOR' ? 'COMPRESSOR' : 'PELTIER', ...GUIDES[tech === 'COMPRESSOR' ? 'COMPRESSOR' : 'PELTIER'] };
  },

  // Khách tạo đơn (hoặc chỉ lưu cấu hình)
  async create(userId: string, body: unknown) {
    const data = parseInput(buildCreateSchema, body);
    if (!data.items.length) throw new AppError(400, 'Chưa chọn linh kiện nào.');
    const { picked } = await loadPicked(data.items);
    const result = evaluate(picked, data.mode, await getFees());
    if (!data.saveOnly) {
      if (!result.ok) throw new AppError(400, `Cấu hình chưa tương thích: ${result.checks.filter((c) => c.level === 'error').map((c) => c.title).join(', ')}.`);
      if (!data.contactName || !data.phone || !data.address) throw new AppError(400, 'Cần họ tên, số điện thoại và địa chỉ giao hàng.');
      if (!/^[0-9+ .-]{8,20}$/.test(data.phone)) throw new AppError(400, 'Số điện thoại không hợp lệ.');
    }
    const items = picked.map(({ part, quantity }) => ({ componentId: part.id, sku: part.sku, category: part.category, name: part.name, price: part.price, quantity, powerW: part.powerW }));
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const b = await prisma.fridgeBuild.create({
          data: {
            code: newCode(), userId, mode: data.mode, status: data.saveOnly ? 'SAVED' : 'NEW', name: data.name || null,
            tech: result.tech, items, specs: JSON.parse(JSON.stringify({ ...result.specs, checks: result.checks, gasFee: result.cost.gasFee })) as Prisma.InputJsonValue,
            partsCost: result.cost.partsCost, assemblyFee: result.cost.assemblyFee + result.cost.gasFee, shippingFee: result.cost.shippingFee, totalCost: result.cost.totalCost,
            contactName: data.contactName || null, phone: data.phone || null, address: data.address || null, note: data.note || null,
          },
          include: buildInclude,
        });
        return serializeBuild(b);
      } catch (error) {
        if (mapPrismaError(error)?.statusCode !== 409) throw error;
      }
    }
    throw new AppError(500, 'Không tạo được mã đơn.');
  },

  async listMine(userId: string, rawQuery: unknown) {
    const q = parseInput(buildQuerySchema, rawQuery);
    const where: Prisma.FridgeBuildWhereInput = { userId, ...(q.status ? { status: q.status } : {}) };
    const [items, total] = await prisma.$transaction([
      prisma.fridgeBuild.findMany({ where, orderBy: { createdAt: 'desc' }, include: buildInclude, ...paginate(q.page, q.limit) }),
      prisma.fridgeBuild.count({ where }),
    ]);
    return pageResult(items.map(serializeBuild), total, q.page, q.limit);
  },

  async getMine(userId: string, rawId: unknown) {
    const b = await prisma.fridgeBuild.findFirst({ where: { id: parseId(rawId), userId }, include: buildInclude });
    if (!b) throw new AppError(404, 'Không tìm thấy đơn.');
    return serializeBuild(b);
  },

  // Khách hủy đơn khi chưa lắp ráp, hoặc xóa cấu hình đã lưu
  async cancelMine(userId: string, rawId: unknown) {
    const b = await prisma.fridgeBuild.findFirst({ where: { id: parseId(rawId), userId } });
    if (!b) throw new AppError(404, 'Không tìm thấy đơn.');
    if (b.status === 'SAVED') { await prisma.fridgeBuild.delete({ where: { id: b.id } }); return { deleted: true }; }
    if (!['NEW', 'CONFIRMED'].includes(b.status)) throw new AppError(400, 'Đơn đang lắp ráp/giao hàng, hãy gọi CSKH để hủy.');
    return serializeBuild(await prisma.fridgeBuild.update({ where: { id: b.id }, data: { status: 'CANCELLED' }, include: buildInclude }));
  },

  // ----- Admin -----
  async adminList(rawQuery: unknown) {
    const q = parseInput(buildQuerySchema, rawQuery);
    const where: Prisma.FridgeBuildWhereInput = {
      ...(q.status ? { status: q.status } : { status: { not: 'SAVED' } }),
      ...(q.mode ? { mode: q.mode } : {}),
      ...(q.q ? { OR: [
        { code: { contains: q.q, mode: 'insensitive' } },
        { contactName: { contains: q.q, mode: 'insensitive' } },
        { phone: { contains: q.q } },
        { user: { email: { contains: q.q, mode: 'insensitive' } } },
      ] } : {}),
    };
    const [items, total, groups] = await prisma.$transaction([
      prisma.fridgeBuild.findMany({ where, orderBy: { createdAt: 'desc' }, include: buildInclude, ...paginate(q.page, q.limit) }),
      prisma.fridgeBuild.count({ where }),
      prisma.fridgeBuild.groupBy({ by: ['status'], orderBy: { status: 'asc' }, _count: { _all: true }, _sum: { totalCost: true } }),
    ]);
    const summary = Object.fromEntries(groups.map((g) => [g.status, { count: (g._count as { _all: number })._all, revenue: Number(g._sum?.totalCost ?? 0) }]));
    return { ...pageResult(items.map(serializeBuild), total, q.page, q.limit), summary };
  },

  async adminGet(rawId: unknown) {
    const b = await prisma.fridgeBuild.findUnique({ where: { id: parseId(rawId) }, include: buildInclude });
    if (!b) throw new AppError(404, 'Không tìm thấy đơn.');
    return serializeBuild(b);
  },

  async adminUpdate(actor: Actor, rawId: unknown, body: unknown) {
    const id = parseId(rawId);
    const data = parseInput(buildAdminUpdateSchema, body);
    if (data.technicianId) {
      const t = await prisma.user.findUnique({ where: { id: data.technicianId } });
      if (!t || t.role !== 'TECHNICIAN') throw new AppError(400, 'Người được gán không phải kỹ thuật viên.');
    }
    const b = await prisma.fridgeBuild.update({ where: { id }, data, include: buildInclude });
    await audit(actor, 'UPDATE', 'fridge_build', id, data);
    return serializeBuild(b);
  },
};
