import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { authedRequest, formatVnd, publicRequest } from '../services/authedApi';

// ==================================================
// CỬA HÀNG: sản phẩm + linh kiện, giỏ hàng, đặt hàng, đơn của tôi
// Dùng chung API với web: /api/shop/*
// ==================================================

type Kind = 'PRODUCT' | 'COMPONENT';

interface ShopItem {
  kind: Kind;
  id: string;
  name: string;
  brand?: string | null;
  model?: string | null;
  sku?: string | null;
  group: string;
  groupLabel: string;
  price: number;
  imageUrl?: string | null;
  capacity?: string | null;
  inverter?: boolean;
  energyRating?: string | null;
  warrantyMonths?: number | null;
  description?: string | null;
  features?: string[];
  specs?: string[];
  suitableRoomArea?: string | null;
  advantages?: string[];
  disadvantages?: string[];
  stock?: number | null;
  installationCost?: number | null;
  powerConsumption?: number | null;
}

interface Catalog {
  fees: { shippingFee: number; freeShipFrom: number };
  products: ShopItem[];
  components: ShopItem[];
}

interface CartLine {
  kind: Kind;
  id: string;
  quantity: number;
}

interface Quote {
  items: { refId: string; kind: Kind; name: string; sub: string; price: number; quantity: number; imageUrl?: string | null }[];
  subtotal: number;
  shippingFee: number;
  total: number;
  itemCount: number;
}

interface Order {
  id: string;
  code: string;
  status: 'NEW' | 'CONFIRMED' | 'SHIPPING' | 'DONE' | 'CANCELLED';
  items: Quote['items'];
  total: number;
  shippingFee: number;
  paymentMethod: 'COD' | 'BANK_TRANSFER';
  address: string;
  createdAt: string;
  adminNote?: string | null;
}

type Tab = 'browse' | 'cart' | 'orders';

type Props = {
  onBack: () => void;
  profile: { name: string; phone: string; address: string };
};

const BLUE = '#0878E8';
const DARK = '#12345B';
const MUTED = '#64748B';
const BORDER = '#E4EDF8';
const CART_KEY = 'smartcool_cart_v1';

const STATUS: Record<Order['status'], { label: string; color: string; bg: string }> = {
  NEW: { label: 'Chờ xác nhận', color: '#B45309', bg: '#FEF3C7' },
  CONFIRMED: { label: 'Đã xác nhận', color: '#0369A1', bg: '#E0F2FE' },
  SHIPPING: { label: 'Đang giao', color: '#6D28D9', bg: '#EDE9FE' },
  DONE: { label: 'Hoàn tất', color: '#047857', bg: '#D1FAE5' },
  CANCELLED: { label: 'Đã hủy', color: '#B91C1C', bg: '#FEE2E2' },
};

const GROUP_ICON: Record<string, string> = {
  AIR_CONDITIONER: '❄️',
  REFRIGERATOR: '🧊',
  FREEZER: '🥶',
};

function itemIcon(item: { kind: Kind; group: string }) {
  if (item.kind === 'COMPONENT') return '🔩';
  return GROUP_ICON[item.group] ?? '❄️';
}

export default function ShopScreen({ onBack, profile }: Props) {
  const [tab, setTab] = useState<Tab>('browse');
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string>('ALL');
  const [detail, setDetail] = useState<ShopItem | null>(null);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoting, setQuoting] = useState(false);

  const [contactName, setContactName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [address, setAddress] = useState(profile.address);
  const [note, setNote] = useState('');
  const [payment, setPayment] = useState<'COD' | 'BANK_TRANSFER'>('COD');
  const [placing, setPlacing] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  // ---------- tải dữ liệu ----------

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCatalog(await publicRequest<Catalog>('/shop/catalog'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được cửa hàng.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const data = await authedRequest<{ items: Order[] }>('/shop/orders?limit=50');
      setOrders(data.items ?? []);
    } catch (e) {
      Alert.alert('Thông báo', e instanceof Error ? e.message : 'Không tải được đơn hàng.');
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    AsyncStorage.getItem(CART_KEY)
      .then((raw) => {
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) setCart(parsed.filter((l) => l && l.id && l.quantity > 0));
      })
      .catch(() => undefined)
      .finally(() => setCartReady(true));
  }, [loadCatalog]);

  useEffect(() => {
    if (cartReady) AsyncStorage.setItem(CART_KEY, JSON.stringify(cart)).catch(() => undefined);
  }, [cart, cartReady]);

  useEffect(() => {
    if (tab === 'orders') void loadOrders();
  }, [tab, loadOrders]);

  // Báo giá lại mỗi khi giỏ hàng đổi (máy chủ tính phí ship, giá mới nhất).
  useEffect(() => {
    if (!cart.length) {
      setQuote(null);
      return;
    }
    let alive = true;
    setQuoting(true);
    const t = setTimeout(() => {
      publicRequest<Quote>('/shop/quote', { method: 'POST', body: { items: cart } })
        .then((q) => alive && setQuote(q))
        .catch((e) => {
          if (!alive) return;
          setQuote(null);
          Alert.alert('Giỏ hàng', e instanceof Error ? e.message : 'Không tính được giá.');
        })
        .finally(() => alive && setQuoting(false));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [cart]);

  // ---------- lọc ----------

  const allItems = useMemo(
    () => (catalog ? [...catalog.products, ...catalog.components] : []),
    [catalog]
  );

  const groups = useMemo(() => {
    const map = new Map<string, string>();
    catalog?.products.forEach((p) => map.set(p.group, p.groupLabel));
    const list = [{ id: 'ALL', label: 'Tất cả' }, ...[...map].map(([id, label]) => ({ id, label }))];
    if (catalog?.components.length) list.push({ id: 'COMPONENT', label: 'Linh kiện' });
    return list;
  }, [catalog]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter((item) => {
      if (group === 'COMPONENT' && item.kind !== 'COMPONENT') return false;
      if (group !== 'ALL' && group !== 'COMPONENT' && (item.kind !== 'PRODUCT' || item.group !== group)) return false;
      if (!q) return true;
      return [item.name, item.brand, item.model, item.sku, item.groupLabel]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [allItems, group, query]);

  const cartCount = cart.reduce((n, l) => n + l.quantity, 0);

  // ---------- giỏ hàng ----------

  function addToCart(item: ShopItem) {
    setCart((prev) => {
      const found = prev.find((l) => l.id === item.id && l.kind === item.kind);
      if (found) {
        return prev.map((l) => (l === found ? { ...l, quantity: Math.min(20, l.quantity + 1) } : l));
      }
      return [...prev, { kind: item.kind, id: item.id, quantity: 1 }];
    });
  }

  function changeQty(id: string, delta: number) {
    setCart((prev) =>
      prev
        .map((l) => (l.id === id ? { ...l, quantity: Math.min(20, l.quantity + delta) } : l))
        .filter((l) => l.quantity > 0)
    );
  }

  async function placeOrder() {
    if (placing || !cart.length) return;
    if (contactName.trim().length < 2) return Alert.alert('Thông báo', 'Nhập họ tên người nhận.');
    if (!/^[0-9+ .-]{8,20}$/.test(phone.trim())) return Alert.alert('Thông báo', 'Số điện thoại không hợp lệ.');
    if (address.trim().length < 5) return Alert.alert('Thông báo', 'Nhập địa chỉ giao hàng.');

    setPlacing(true);
    try {
      const order = await authedRequest<Order>('/shop/orders', {
        method: 'POST',
        body: {
          items: cart,
          contactName: contactName.trim(),
          phone: phone.trim(),
          address: address.trim(),
          note: note.trim() || null,
          paymentMethod: payment,
        },
      });
      setCart([]);
      setNote('');
      setTab('orders');
      Alert.alert('Đặt hàng thành công', `Mã đơn ${order.code}. Cửa hàng sẽ gọi xác nhận trong ít phút.`);
    } catch (e) {
      Alert.alert('Chưa đặt được hàng', e instanceof Error ? e.message : 'Vui lòng thử lại.');
    } finally {
      setPlacing(false);
    }
  }

  function cancelOrder(order: Order) {
    Alert.alert('Hủy đơn', `Bạn chắc chắn muốn hủy đơn ${order.code}?`, [
      { text: 'Không', style: 'cancel' },
      {
        text: 'Hủy đơn',
        style: 'destructive',
        onPress: async () => {
          try {
            await authedRequest(`/shop/orders/${order.id}/cancel`, { method: 'POST' });
            await loadOrders();
          } catch (e) {
            Alert.alert('Thông báo', e instanceof Error ? e.message : 'Không hủy được đơn.');
          }
        },
      },
    ]);
  }

  // ---------- giao diện ----------

  function renderCard({ item }: { item: ShopItem }) {
    const inCart = cart.find((l) => l.id === item.id)?.quantity ?? 0;
    return (
      <Pressable style={styles.card} onPress={() => setDetail(item)}>
        <View style={styles.imageBox}>
          {item.imageUrl ? (
            <Image source={{ uri: item.imageUrl }} style={styles.image} resizeMode="contain" />
          ) : (
            <Text style={styles.imageIcon}>{itemIcon(item)}</Text>
          )}
          {item.inverter ? <Text style={styles.badge}>Inverter</Text> : null}
        </View>
        <Text style={styles.cardGroup} numberOfLines={1}>
          {item.groupLabel}
          {item.brand ? ` · ${item.brand}` : ''}
        </Text>
        <Text style={styles.cardName} numberOfLines={2}>{item.name}</Text>
        <Text style={styles.cardPrice}>{formatVnd(item.price)}</Text>
        <TouchableOpacity style={[styles.addBtn, inCart > 0 && styles.addBtnOn]} onPress={() => addToCart(item)}>
          <Text style={[styles.addText, inCart > 0 && styles.addTextOn]}>
            {inCart > 0 ? `Trong giỏ: ${inCart}  +` : '+ Thêm vào giỏ'}
          </Text>
        </TouchableOpacity>
      </Pressable>
    );
  }

  function renderBrowse() {
    if (loading) return <ActivityIndicator style={{ marginTop: 40 }} color={BLUE} />;
    if (error)
      return (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>📡</Text>
          <Text style={styles.emptyTitle}>Chưa tải được cửa hàng</Text>
          <Text style={styles.emptyText}>{error}</Text>
          <TouchableOpacity style={styles.primary} onPress={loadCatalog}>
            <Text style={styles.primaryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      );

    return (
      <FlatList
        data={filtered}
        keyExtractor={(item) => `${item.kind}-${item.id}`}
        numColumns={2}
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
        renderItem={renderCard}
        refreshControl={<RefreshControl refreshing={false} onRefresh={loadCatalog} />}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <View style={styles.search}>
              <Text style={{ color: MUTED }}>⌕</Text>
              <TextInput
                style={styles.searchInput}
                placeholder="Tìm máy lạnh, tủ lạnh, linh kiện..."
                placeholderTextColor="#94A3B8"
                value={query}
                onChangeText={setQuery}
              />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {groups.map((g) => (
                <TouchableOpacity
                  key={g.id}
                  style={[styles.chip, group === g.id && styles.chipOn]}
                  onPress={() => setGroup(g.id)}
                >
                  <Text style={[styles.chipText, group === g.id && styles.chipTextOn]}>{g.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            {catalog ? (
              <Text style={styles.shipNote}>
                🚚 Miễn phí giao hàng cho đơn từ {formatVnd(catalog.fees.freeShipFrom)}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={<Text style={styles.emptyText}>Không có sản phẩm phù hợp.</Text>}
      />
    );
  }

  function renderCart() {
    if (!cart.length)
      return (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>🛒</Text>
          <Text style={styles.emptyTitle}>Giỏ hàng trống</Text>
          <Text style={styles.emptyText}>Chọn sản phẩm ở tab Sản phẩm để thêm vào giỏ.</Text>
          <TouchableOpacity style={styles.primary} onPress={() => setTab('browse')}>
            <Text style={styles.primaryText}>Xem sản phẩm</Text>
          </TouchableOpacity>
        </View>
      );

    const byId = new Map(allItems.map((i) => [i.id, i]));
    return (
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {cart.map((line) => {
          const item = byId.get(line.id);
          return (
            <View key={line.id} style={styles.line}>
              <Text style={styles.lineIcon}>{item ? itemIcon(item) : '📦'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.lineName} numberOfLines={2}>{item?.name ?? 'Sản phẩm'}</Text>
                <Text style={styles.linePrice}>{formatVnd(item?.price)}</Text>
              </View>
              <View style={styles.qty}>
                <TouchableOpacity style={styles.qtyBtn} onPress={() => changeQty(line.id, -1)}>
                  <Text style={styles.qtyText}>−</Text>
                </TouchableOpacity>
                <Text style={styles.qtyValue}>{line.quantity}</Text>
                <TouchableOpacity style={styles.qtyBtn} onPress={() => changeQty(line.id, 1)}>
                  <Text style={styles.qtyText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}

        <View style={styles.box}>
          <Row label="Tạm tính" value={quote ? formatVnd(quote.subtotal) : '...'} />
          <Row label="Phí giao hàng" value={quote ? (quote.shippingFee ? formatVnd(quote.shippingFee) : 'Miễn phí') : '...'} />
          <View style={styles.divider} />
          <Row label="Tổng cộng" value={quote ? formatVnd(quote.total) : '...'} strong />
          {quoting ? <ActivityIndicator color={BLUE} style={{ marginTop: 6 }} /> : null}
        </View>

        <View style={styles.box}>
          <Text style={styles.boxTitle}>Thông tin giao hàng</Text>
          <Field label="Người nhận" value={contactName} onChange={setContactName} placeholder="Họ và tên" />
          <Field label="Số điện thoại" value={phone} onChange={setPhone} placeholder="09xxxxxxxx" keyboard="phone-pad" />
          <Field label="Địa chỉ" value={address} onChange={setAddress} placeholder="Số nhà, đường, phường, quận" multiline />
          <Field label="Ghi chú" value={note} onChange={setNote} placeholder="Giờ giao, cần lắp đặt..." multiline />
          <Text style={styles.fieldLabel}>Thanh toán</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['COD', 'BANK_TRANSFER'] as const).map((p) => (
              <TouchableOpacity key={p} style={[styles.chip, payment === p && styles.chipOn, { flex: 1 }]} onPress={() => setPayment(p)}>
                <Text style={[styles.chipText, payment === p && styles.chipTextOn, { textAlign: 'center' }]}>
                  {p === 'COD' ? 'Tiền mặt khi nhận' : 'Chuyển khoản'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <TouchableOpacity style={[styles.primary, (placing || !quote) && { opacity: 0.6 }]} disabled={placing || !quote} onPress={placeOrder}>
          {placing ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Đặt hàng · {quote ? formatVnd(quote.total) : ''}</Text>}
        </TouchableOpacity>
      </ScrollView>
    );
  }

  function renderOrders() {
    return (
      <FlatList
        data={orders}
        keyExtractor={(o) => o.id}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={ordersLoading} onRefresh={loadOrders} />}
        ListEmptyComponent={
          ordersLoading ? undefined : (
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>📦</Text>
              <Text style={styles.emptyTitle}>Chưa có đơn hàng</Text>
              <Text style={styles.emptyText}>Đơn bạn đặt sẽ hiện ở đây kèm trạng thái giao hàng.</Text>
            </View>
          )
        }
        renderItem={({ item: o }) => {
          const st = STATUS[o.status];
          return (
            <View style={styles.box}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.orderCode}>{o.code}</Text>
                <Text style={[styles.status, { color: st.color, backgroundColor: st.bg }]}>{st.label}</Text>
              </View>
              <Text style={styles.orderDate}>{new Date(o.createdAt).toLocaleString('vi-VN')}</Text>
              {o.items.map((it) => (
                <Text key={it.refId} style={styles.orderItem} numberOfLines={1}>
                  {it.quantity} × {it.name}
                </Text>
              ))}
              <View style={styles.divider} />
              <Row label={o.paymentMethod === 'COD' ? 'Thanh toán khi nhận' : 'Chuyển khoản'} value={formatVnd(o.total)} strong />
              {o.adminNote ? <Text style={styles.orderNote}>Cửa hàng: {o.adminNote}</Text> : null}
              {o.status === 'NEW' ? (
                <TouchableOpacity onPress={() => cancelOrder(o)} style={styles.cancelBtn}>
                  <Text style={styles.cancelText}>Hủy đơn</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          );
        }}
      />
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack}>
          <Text style={styles.back}>← Quay lại</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Cửa hàng</Text>
        <Text style={styles.subtitle}>Máy lạnh, tủ lạnh, tủ đông và linh kiện chính hãng</Text>
        <View style={styles.tabs}>
          {([
            ['browse', 'Sản phẩm'],
            ['cart', `Giỏ hàng${cartCount ? ` (${cartCount})` : ''}`],
            ['orders', 'Đơn của tôi'],
          ] as [Tab, string][]).map(([id, label]) => (
            <TouchableOpacity key={id} style={[styles.tab, tab === id && styles.tabOn]} onPress={() => setTab(id)}>
              <Text style={[styles.tabText, tab === id && styles.tabTextOn]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={{ flex: 1 }}>
        {tab === 'browse' ? renderBrowse() : tab === 'cart' ? renderCart() : renderOrders()}
      </View>

      <Modal visible={detail !== null} animationType="slide" transparent onRequestClose={() => setDetail(null)}>
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheet}>
            {detail ? (
              <ScrollView contentContainerStyle={{ padding: 20, gap: 10 }}>
                <View style={[styles.imageBox, { height: 180 }]}>
                  {detail.imageUrl ? (
                    <Image source={{ uri: detail.imageUrl }} style={styles.image} resizeMode="contain" />
                  ) : (
                    <Text style={[styles.imageIcon, { fontSize: 64 }]}>{itemIcon(detail)}</Text>
                  )}
                </View>
                <Text style={styles.cardGroup}>
                  {detail.groupLabel}
                  {detail.brand ? ` · ${detail.brand}` : ''}
                  {detail.model ? ` · ${detail.model}` : detail.sku ? ` · ${detail.sku}` : ''}
                </Text>
                <Text style={styles.detailName}>{detail.name}</Text>
                <Text style={[styles.cardPrice, { fontSize: 22 }]}>{formatVnd(detail.price)}</Text>
                {detail.description ? <Text style={styles.detailText}>{detail.description}</Text> : null}
                <View style={styles.specs}>
                  {detail.capacity ? <Spec k="Công suất" v={detail.capacity} /> : null}
                  {detail.suitableRoomArea ? <Spec k="Phòng phù hợp" v={detail.suitableRoomArea} /> : null}
                  {detail.energyRating ? <Spec k="Nhãn năng lượng" v={detail.energyRating} /> : null}
                  {detail.powerConsumption ? <Spec k="Điện năng" v={`${detail.powerConsumption} kW/h`} /> : null}
                  {detail.warrantyMonths ? <Spec k="Bảo hành" v={`${detail.warrantyMonths} tháng`} /> : null}
                  {detail.installationCost ? <Spec k="Công lắp đặt" v={formatVnd(detail.installationCost)} /> : null}
                  {detail.stock != null ? <Spec k="Còn hàng" v={String(detail.stock)} /> : null}
                  {(detail.specs ?? []).map((s) => <Spec key={s} k="•" v={s} />)}
                </View>
                {detail.advantages?.length ? <Text style={styles.detailText}>👍 {detail.advantages.join(' · ')}</Text> : null}
                {detail.disadvantages?.length ? <Text style={styles.detailText}>👎 {detail.disadvantages.join(' · ')}</Text> : null}
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                  <TouchableOpacity style={[styles.secondary, { flex: 1 }]} onPress={() => setDetail(null)}>
                    <Text style={styles.secondaryText}>Đóng</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.primary, { flex: 2 }]}
                    onPress={() => {
                      addToCart(detail);
                      setDetail(null);
                    }}
                  >
                    <Text style={styles.primaryText}>+ Thêm vào giỏ</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, strong && styles.rowStrong]}>{label}</Text>
      <Text style={[styles.rowValue, strong && styles.rowStrongValue]}>{value}</Text>
    </View>
  );
}

function Spec({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.specRow}>
      <Text style={styles.specKey}>{k}</Text>
      <Text style={styles.specVal}>{v}</Text>
    </View>
  );
}

function Field(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  multiline?: boolean;
  keyboard?: 'phone-pad';
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.fieldLabel}>{props.label}</Text>
      <TextInput
        style={[styles.input, props.multiline && { minHeight: 64, textAlignVertical: 'top' }]}
        value={props.value}
        onChangeText={props.onChange}
        placeholder={props.placeholder}
        placeholderTextColor="#94A3B8"
        multiline={props.multiline}
        keyboardType={props.keyboard}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F8FF' },
  header: { paddingHorizontal: 16, paddingTop: 12, gap: 4 },
  back: { color: BLUE, fontWeight: '700', fontSize: 14, marginBottom: 6 },
  title: { fontSize: 26, fontWeight: '800', color: DARK },
  subtitle: { color: MUTED, fontSize: 13 },
  tabs: { flexDirection: 'row', backgroundColor: '#E6EEF8', borderRadius: 14, padding: 4, marginTop: 12 },
  tab: { flex: 1, paddingVertical: 9, borderRadius: 11, alignItems: 'center' },
  tabOn: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  tabText: { color: MUTED, fontWeight: '700', fontSize: 13 },
  tabTextOn: { color: BLUE },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: BORDER, paddingHorizontal: 14 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 15, color: DARK },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#fff', borderWidth: 1, borderColor: BORDER },
  chipOn: { backgroundColor: BLUE, borderColor: BLUE },
  chipText: { color: DARK, fontWeight: '600', fontSize: 13 },
  chipTextOn: { color: '#fff' },
  shipNote: { color: '#047857', fontSize: 12, fontWeight: '600' },
  card: { flex: 1, backgroundColor: '#fff', borderRadius: 18, padding: 12, borderWidth: 1, borderColor: BORDER, gap: 4 },
  imageBox: { height: 110, borderRadius: 14, backgroundColor: '#F1F6FD', alignItems: 'center', justifyContent: 'center', marginBottom: 6, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  imageIcon: { fontSize: 44 },
  badge: { position: 'absolute', top: 8, left: 8, backgroundColor: '#DCFCE7', color: '#047857', fontSize: 10, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  cardGroup: { color: MUTED, fontSize: 11, fontWeight: '600' },
  cardName: { color: DARK, fontWeight: '700', fontSize: 14, minHeight: 36 },
  cardPrice: { color: '#DC2626', fontWeight: '800', fontSize: 15 },
  addBtn: { marginTop: 6, borderRadius: 10, paddingVertical: 8, alignItems: 'center', backgroundColor: '#E8F3FF' },
  addBtnOn: { backgroundColor: BLUE },
  addText: { color: BLUE, fontWeight: '700', fontSize: 12 },
  addTextOn: { color: '#fff' },
  empty: { alignItems: 'center', padding: 32, gap: 8 },
  emptyIcon: { fontSize: 44 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: DARK },
  emptyText: { color: MUTED, textAlign: 'center', lineHeight: 20 },
  primary: { backgroundColor: BLUE, borderRadius: 14, paddingVertical: 14, alignItems: 'center', paddingHorizontal: 20 },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  secondary: { backgroundColor: '#E8F3FF', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  secondaryText: { color: BLUE, fontWeight: '800', fontSize: 15 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 16, padding: 12, borderWidth: 1, borderColor: BORDER },
  lineIcon: { fontSize: 30 },
  lineName: { color: DARK, fontWeight: '700' },
  linePrice: { color: '#DC2626', fontWeight: '700', marginTop: 2 },
  qty: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: { width: 30, height: 30, borderRadius: 10, backgroundColor: '#E8F3FF', alignItems: 'center', justifyContent: 'center' },
  qtyText: { color: BLUE, fontSize: 18, fontWeight: '800' },
  qtyValue: { minWidth: 18, textAlign: 'center', fontWeight: '800', color: DARK },
  box: { backgroundColor: '#fff', borderRadius: 18, padding: 16, borderWidth: 1, borderColor: BORDER, gap: 8 },
  boxTitle: { fontSize: 16, fontWeight: '800', color: DARK },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rowLabel: { color: MUTED },
  rowValue: { color: DARK, fontWeight: '600' },
  rowStrong: { color: DARK, fontWeight: '800' },
  rowStrongValue: { color: '#DC2626', fontWeight: '800', fontSize: 16 },
  divider: { height: 1, backgroundColor: BORDER, marginVertical: 4 },
  fieldLabel: { color: DARK, fontWeight: '700', fontSize: 13 },
  input: { borderWidth: 1, borderColor: BORDER, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: DARK, backgroundColor: '#FAFCFF' },
  orderCode: { fontWeight: '800', color: DARK, fontSize: 15 },
  orderDate: { color: MUTED, fontSize: 12 },
  orderItem: { color: DARK },
  orderNote: { color: '#0369A1', fontSize: 13 },
  status: { fontSize: 12, fontWeight: '800', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  cancelBtn: { alignSelf: 'flex-start', marginTop: 4 },
  cancelText: { color: '#DC2626', fontWeight: '700' },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '88%' },
  detailName: { fontSize: 20, fontWeight: '800', color: DARK },
  detailText: { color: '#334155', lineHeight: 21 },
  specs: { backgroundColor: '#F8FAFC', borderRadius: 14, padding: 12, gap: 6 },
  specRow: { flexDirection: 'row', gap: 10 },
  specKey: { color: MUTED, minWidth: 110 },
  specVal: { color: DARK, fontWeight: '600', flex: 1 },
});
