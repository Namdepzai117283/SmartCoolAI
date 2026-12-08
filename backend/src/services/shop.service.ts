import { prisma } from '../config/database';
import type { Prisma } from '../generated/prisma/client';
import { AppError, mapPrismaError, pageResult, paginate, parseId, parseInput, type Actor } from '../utils/http';
import { shopOrderAdminUpdateSchema, shopOrderCreateSchema, shopOrderQuerySchema, shopQuoteSchema } from '../validators/shop.validator';
import { getSettings } from './setting.service';
import { audit } from './audit.service';

// ==========================================
// CỬA HÀNG
// - Bán 2 loại hàng có sẵn trong Admin: Sản phẩm (máy lạnh, tủ lạnh, tủ đông) và Linh kiện tủ lạnh
// - Giá luôn lấy từ database lúc đặt (không tin giá do trình duyệt gửi lên)
// - Linh kiện có tồn kho: đặt hàng trừ kho, hủy đơn cộng lại
// ==========================================

const DEVICE_LABEL: Record<string, string> = { AIR_CONDITIONER: 'Máy lạnh', REFRIGERATOR: 'Tủ lạnh', FREEZER: 'Tủ đông' };
const PART_LABEL: Record<string, string> = { CABINET: 'Vỏ tủ cách nhiệt', COOLING: 'Nguồn lạnh', EVAPORATOR: 'Dàn lạnh', CONDENSER: 'Dàn nóng / tản nhiệt', CONTROLLER: 'Mạch điều khiển', POWER: 'Nguồn điện', ACCESSORY: 'Phụ kiện', AC_INDOOR: 'Dàn lạnh máy lạnh', AC_OUTDOOR: 'Dàn nóng máy lạnh', AC_PIPE: 'Ống đồng máy lạnh' };

export async function getShopFees() {
  const s = await getSettings();
  const n = (k: string, d: number) => (typeof s[k] === 'number' ? (s[k] as number) : d);
  return { shippingFee: n('shop.shippingFee', 30000), freeShipFrom: n('shop.freeShipFrom', 2000000) };
}

type CartLine = { kind: 'PRODUCT' | 'COMPONENT'; refId: string; name: string; sub: string; imageUrl: string | null; price: number; quantity: number };

// Đọc giá thật trong DB cho từng món trong giỏ, gộp món trùng
async function priceCart(raw: { kind: 'PRODUCT' | 'COMPONENT'; id: string; quantity: number }[]) {
  const merged = new Map<string, { kind: 'PRODUCT' | 'COMPONENT'; id: string; quantity: number }>();
  for (const i of raw) {
    const k = `${i.kind}:${i.id}`;
    const cur = merged.get(k);
    merged.set(k, { ...i, quantity: Math.min(20, (cur?.quantity || 0) + i.quantity) });
  }
  const list = [...merged.values()];
  const [products, parts] = await Promise.all([
    prisma.product.findMany({ where: { id: { in: list.filter((i) => i.kind === 'PRODUCT').map((i) => i.id) } }, include: { brand: { select: { name: true } } } }),
    prisma.fridgeComponent.findMany({ where: { id: { in: list.filter((i) => i.kind === 'COMPONENT').map((i) => i.id) } } }),
  ]);
  const pMap = new Map(products.map((p) => [p.id, p]));
  const cMap = new Map(parts.map((c) => [c.id, c]));
  const lines: CartLine[] = [];
  for (const i of list) {
    if (i.kind === 'PRODUCT') {
      const p = pMap.get(i.id);
      if (!p || !p.isActive) throw new AppError(400, 'Có sản phẩm trong giỏ đã ngừng bán. Hãy xóa khỏi giỏ rồi đặt lại.');
      lines.push({ kind: 'PRODUCT', refId: p.id, name: p.name, sub: `${DEVICE_LABEL[p.deviceType] || ''} · ${p.brand.name} · ${p.model}`, imageUrl: p.imageUrl, price: Number(p.price), quantity: i.quantity });
    } else {
      const c = cMap.get(i.id);
      if (!c || !c.isActive) throw new AppError(400, 'Có linh kiện trong giỏ đã ngừng bán. Hãy xóa khỏi giỏ rồi đặt lại.');
      if (c.stock < i.quantity) throw new AppError(400, `"${c.name}" chỉ còn ${c.stock} cái trong kho.`);
      lines.push({ kind: 'COMPONENT', refId: c.id, name: c.name, sub: `${PART_LABEL[c.category] || 'Linh kiện'} · ${c.sku}`, imageUrl: c.imageUrl, price: Number(c.price), quantity: i.quantity });
    }
  }
  const fees = await getShopFees();
  const subtotal = lines.reduce((t, l) => t + l.price * l.quantity, 0);
  const shippingFee = subtotal >= fees.freeShipFrom ? 0 : fees.shippingFee;
  return { lines, subtotal, shippingFee, total: subtotal + shippingFee, itemCount: lines.reduce((t, l) => t + l.quantity, 0), fees };
}

function serialize<T extends { subtotal: unknown; shippingFee: unknown; total: unknown }>(o: T) {
  return { ...o, subtotal: Number(o.subtotal), shippingFee: Number(o.shippingFee), total: Number(o.total) };
}

const orderInclude = { user: { select: { id: true, email: true, profile: { select: { fullName: true, phone: true } } } } } as const;

function newCode() {
  const d = new Date();
  return `DH-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;
}

// Trả lại tồn kho linh kiện khi đơn bị hủy
async function restock(tx: Prisma.TransactionClient, items: unknown) {
  for (const l of (items as CartLine[]) || []) {
    if (l.kind === 'COMPONENT') await tx.fridgeComponent.updateMany({ where: { id: l.refId }, data: { stock: { increment: l.quantity } } });
  }
}

export const shopService = {
  // Danh sách hàng đang bán (công khai)
  async catalog() {
    const [products, parts, fees] = await Promise.all([
      prisma.product.findMany({ where: { isActive: true }, include: { brand: { select: { name: true } } }, orderBy: [{ deviceType: 'asc' }, { price: 'asc' }] }),
      prisma.fridgeComponent.findMany({ where: { isActive: true }, orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }, { price: 'asc' }] }),
      getShopFees(),
    ]);
    return {
      fees,
      products: products.map((p) => ({
        kind: 'PRODUCT', id: p.id, name: p.name, model: p.model, brand: p.brand.name, group: p.deviceType, groupLabel: DEVICE_LABEL[p.deviceType],
        price: Number(p.price), imageUrl: p.imageUrl, capacity: p.capacity, inverter: p.inverter, energyRating: p.energyRating,
        warrantyMonths: p.warrantyMonths, description: p.description, features: p.features, installationCost: p.installationCost == null ? null : Number(p.installationCost),
        coolingCapacity: p.coolingCapacity, powerConsumption: p.powerConsumption, origin: p.origin, suitableRoomArea: p.suitableRoomArea, advantages: p.advantages, disadvantages: p.disadvantages,
      })),
      components: parts.map((c) => ({
        kind: 'COMPONENT', id: c.id, sku: c.sku, name: c.name, brand: c.brand, group: c.category, groupLabel: PART_LABEL[c.category],
        price: Number(c.price), imageUrl: c.imageUrl, powerW: c.powerW, voltage: c.voltage, specs: c.specs, description: c.description, stock: c.stock, capacityW: c.capacityW, volumeLiters: c.volumeLiters, minTempC: c.minTempC, installNote: c.installNote,
      })),
    };
  },

  // Tính tiền giỏ hàng (công khai, để web hiển thị đúng giá trước khi đặt)
  async quote(body: unknown) {
    const data = parseInput(shopQuoteSchema, body);
    const r = await priceCart(data.items);
    return { items: r.lines, subtotal: r.subtotal, shippingFee: r.shippingFee, total: r.total, itemCount: r.itemCount, fees: r.fees };
  },

  async create(userId: string, body: unknown) {
    const data = parseInput(shopOrderCreateSchema, body);
    const r = await priceCart(data.items);
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const o = await prisma.$transaction(async (tx) => {
          for (const l of r.lines) {
            if (l.kind !== 'COMPONENT') continue;
            const upd = await tx.fridgeComponent.updateMany({ where: { id: l.refId, stock: { gte: l.quantity } }, data: { stock: { decrement: l.quantity } } });
            if (upd.count === 0) throw new AppError(400, `"${l.name}" vừa hết hàng.`);
          }
          return tx.shopOrder.create({
            data: {
              code: newCode(), userId, items: r.lines as unknown as Prisma.InputJsonValue, itemCount: r.itemCount,
              subtotal: r.subtotal, shippingFee: r.shippingFee, total: r.total, paymentMethod: data.paymentMethod,
              contactName: data.contactName, phone: data.phone, address: data.address, note: data.note || null,
            },
            include: orderInclude,
          });
        });
        return serialize(o);
      } catch (error) {
        if (mapPrismaError(error)?.statusCode !== 409) throw error;
      }
    }
    throw new AppError(500, 'Không tạo được mã đơn.');
  },

  async listMine(userId: string, rawQuery: unknown) {
    const q = parseInput(shopOrderQuerySchema, rawQuery);
    const where: Prisma.ShopOrderWhereInput = { userId, ...(q.status ? { status: q.status } : {}) };
    const [items, total] = await prisma.$transaction([
      prisma.shopOrder.findMany({ where, orderBy: { createdAt: 'desc' }, ...paginate(q.page, q.limit) }),
      prisma.shopOrder.count({ where }),
    ]);
    return pageResult(items.map(serialize), total, q.page, q.limit);
  },

  // Khách tự hủy khi đơn chưa giao
  async cancelMine(userId: string, rawId: unknown) {
    const o = await prisma.shopOrder.findFirst({ where: { id: parseId(rawId), userId } });
    if (!o) throw new AppError(404, 'Không tìm thấy đơn hàng.');
    if (!['NEW', 'CONFIRMED'].includes(o.status)) throw new AppError(400, 'Đơn đang giao hoặc đã xong, hãy gọi CSKH để được hỗ trợ.');
    const updated = await prisma.$transaction(async (tx) => {
      await restock(tx, o.items);
      return tx.shopOrder.update({ where: { id: o.id }, data: { status: 'CANCELLED' } });
    });
    return serialize(updated);
  },

  // ----- Admin -----
  async adminList(rawQuery: unknown) {
    const q = parseInput(shopOrderQuerySchema, rawQuery);
    const where: Prisma.ShopOrderWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.q ? { OR: [
        { code: { contains: q.q, mode: 'insensitive' } },
        { contactName: { contains: q.q, mode: 'insensitive' } },
        { phone: { contains: q.q } },
        { user: { email: { contains: q.q, mode: 'insensitive' } } },
      ] } : {}),
    };
    const [items, total, groups] = await prisma.$transaction([
      prisma.shopOrder.findMany({ where, orderBy: { createdAt: 'desc' }, include: orderInclude, ...paginate(q.page, q.limit) }),
      prisma.shopOrder.count({ where }),
      prisma.shopOrder.groupBy({ by: ['status'], orderBy: { status: 'asc' }, _count: { _all: true }, _sum: { total: true } }),
    ]);
    const summary = Object.fromEntries(groups.map((g) => [g.status, { count: (g._count as { _all: number })._all, revenue: Number(g._sum?.total ?? 0) }]));
    return { ...pageResult(items.map(serialize), total, q.page, q.limit), summary };
  },

  async adminGet(rawId: unknown) {
    const o = await prisma.shopOrder.findUnique({ where: { id: parseId(rawId) }, include: orderInclude });
    if (!o) throw new AppError(404, 'Không tìm thấy đơn hàng.');
    return serialize(o);
  },

  async adminUpdate(actor: Actor, rawId: unknown, body: unknown) {
    const id = parseId(rawId);
    const data = parseInput(shopOrderAdminUpdateSchema, body);
    const cur = await prisma.shopOrder.findUnique({ where: { id } });
    if (!cur) throw new AppError(404, 'Không tìm thấy đơn hàng.');
    if (cur.status === 'CANCELLED' && data.status && data.status !== 'CANCELLED') throw new AppError(400, 'Đơn đã hủy không mở lại được. Hãy để khách đặt đơn mới.');
    const o = await prisma.$transaction(async (tx) => {
      if (data.status === 'CANCELLED' && cur.status !== 'CANCELLED') await restock(tx, cur.items);
      return tx.shopOrder.update({ where: { id }, data, include: orderInclude });
    });
    await audit(actor, 'UPDATE', 'shop_order', id, data);
    return serialize(o);
  },
};
