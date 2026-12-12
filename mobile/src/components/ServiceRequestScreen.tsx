import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { authedRequest, formatVnd } from '../services/authedApi';

// ==================================================
// ĐẶT KỸ THUẬT VIÊN: gửi yêu cầu sửa / vệ sinh / bảo hành / lắp đặt
// API: /api/me/tickets (admin web nhận và phân công thợ)
// ==================================================

type TicketType = 'REPAIR' | 'MAINTENANCE' | 'WARRANTY' | 'INSTALLATION';
type TicketStatus = 'NEW' | 'ASSIGNED' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED';

interface Ticket {
  id: string;
  code: string;
  type: TicketType;
  status: TicketStatus;
  title: string;
  description?: string | null;
  errorCode?: string | null;
  address?: string | null;
  scheduledAt?: string | null;
  totalCost?: number | null;
  createdAt: string;
  technician?: { profile?: { fullName?: string | null; phone?: string | null } | null } | null;
}

type Props = {
  onBack: () => void;
  defaultAddress: string;
  initialType?: TicketType;
  initialNote?: string;
};

const BLUE = '#0878E8';
const DARK = '#12345B';
const MUTED = '#64748B';
const BORDER = '#E4EDF8';

const TYPES: { id: TicketType; icon: string; label: string; hint: string }[] = [
  { id: 'REPAIR', icon: '🔧', label: 'Sửa chữa', hint: 'Máy hỏng, báo lỗi, không mát' },
  { id: 'MAINTENANCE', icon: '🧽', label: 'Vệ sinh, bảo dưỡng', hint: 'Vệ sinh định kỳ, nạp gas' },
  { id: 'WARRANTY', icon: '🛡️', label: 'Bảo hành', hint: 'Máy còn trong thời hạn' },
  { id: 'INSTALLATION', icon: '🏠', label: 'Lắp đặt, di dời', hint: 'Lắp mới hoặc chuyển chỗ' },
];

const DEVICES = ['Máy lạnh', 'Tủ lạnh', 'Tủ đông'];
const SLOTS = [8, 10, 14, 16];

const STATUS: Record<TicketStatus, { label: string; color: string; bg: string }> = {
  NEW: { label: 'Chờ tiếp nhận', color: '#B45309', bg: '#FEF3C7' },
  ASSIGNED: { label: 'Đã có thợ', color: '#0369A1', bg: '#E0F2FE' },
  IN_PROGRESS: { label: 'Đang xử lý', color: '#6D28D9', bg: '#EDE9FE' },
  DONE: { label: 'Hoàn tất', color: '#047857', bg: '#D1FAE5' },
  CANCELLED: { label: 'Đã hủy', color: '#B91C1C', bg: '#FEE2E2' },
};

function nextDays(count: number) {
  const out: Date[] = [];
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  for (let i = 1; i <= count; i += 1) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    out.push(d);
  }
  return out;
}

const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export default function ServiceRequestScreen({ onBack, defaultAddress, initialType, initialNote }: Props) {
  const [type, setType] = useState<TicketType>(initialType ?? 'REPAIR');
  const [device, setDevice] = useState(DEVICES[0]);
  const [errorCode, setErrorCode] = useState('');
  const [description, setDescription] = useState(initialNote ?? '');
  const [address, setAddress] = useState(defaultAddress);
  const days = useMemo(() => nextDays(7), []);
  const [day, setDay] = useState(0);
  const [slot, setSlot] = useState(SLOTS[0]);
  const [sending, setSending] = useState(false);

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await authedRequest<Ticket[]>('/me/tickets');
      setTickets(Array.isArray(data) ? data : []);
    } catch {
      // Hiển thị danh sách trống nếu chưa tải được
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit() {
    if (sending) return;
    if (address.trim().length < 5) {
      Alert.alert('Thông báo', 'Nhập địa chỉ để thợ đến tận nơi.');
      return;
    }
    const when = new Date(days[day]);
    when.setHours(slot, 0, 0, 0);
    const typeLabel = TYPES.find((t) => t.id === type)?.label ?? '';

    setSending(true);
    try {
      const ticket = await authedRequest<Ticket>('/me/tickets', {
        method: 'POST',
        body: {
          type,
          title: `${typeLabel} ${device.toLowerCase()}`.slice(0, 255),
          description: description.trim() || null,
          errorCode: errorCode.trim().toUpperCase().slice(0, 20) || null,
          address: address.trim(),
          scheduledAt: when.toISOString(),
        },
      });
      setDescription('');
      setErrorCode('');
      await load();
      Alert.alert(
        'Đã gửi yêu cầu',
        `Mã phiếu ${ticket.code}. Hẹn ${slot}h ngày ${when.toLocaleDateString('vi-VN')}. Cửa hàng sẽ gọi xác nhận và phân công thợ.`
      );
    } catch (e) {
      Alert.alert('Chưa gửi được', e instanceof Error ? e.message : 'Vui lòng thử lại.');
    } finally {
      setSending(false);
    }
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 48 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
    >
      <TouchableOpacity onPress={onBack}>
        <Text style={styles.back}>← Quay lại</Text>
      </TouchableOpacity>
      <View>
        <Text style={styles.title}>Đặt kỹ thuật viên</Text>
        <Text style={styles.subtitle}>Thợ SmartCool đến tận nhà. Chọn dịch vụ, ngày giờ và gửi yêu cầu.</Text>
      </View>

      <View style={styles.grid}>
        {TYPES.map((t) => (
          <TouchableOpacity key={t.id} style={[styles.typeCard, type === t.id && styles.typeOn]} onPress={() => setType(t.id)}>
            <Text style={styles.typeIcon}>{t.icon}</Text>
            <Text style={[styles.typeLabel, type === t.id && { color: BLUE }]}>{t.label}</Text>
            <Text style={styles.typeHint}>{t.hint}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.box}>
        <Text style={styles.label}>Thiết bị</Text>
        <View style={styles.rowWrap}>
          {DEVICES.map((d) => (
            <TouchableOpacity key={d} style={[styles.chip, device === d && styles.chipOn]} onPress={() => setDevice(d)}>
              <Text style={[styles.chipText, device === d && styles.chipTextOn]}>{d}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Mã lỗi (nếu có)</Text>
        <TextInput style={styles.input} value={errorCode} onChangeText={setErrorCode} placeholder="Ví dụ: U4, E1, H6" placeholderTextColor="#94A3B8" autoCapitalize="characters" />

        <Text style={styles.label}>Mô tả tình trạng</Text>
        <TextInput
          style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
          value={description}
          onChangeText={setDescription}
          placeholder="Máy chạy nhưng không mát, có tiếng kêu..."
          placeholderTextColor="#94A3B8"
          multiline
        />

        <Text style={styles.label}>Địa chỉ</Text>
        <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholder="Số nhà, đường, phường, quận" placeholderTextColor="#94A3B8" />
      </View>

      <View style={styles.box}>
        <Text style={styles.label}>Ngày hẹn</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {days.map((d, i) => (
            <TouchableOpacity key={d.toISOString()} style={[styles.day, day === i && styles.chipOn]} onPress={() => setDay(i)}>
              <Text style={[styles.dayTop, day === i && styles.chipTextOn]}>{WEEKDAY[d.getDay()]}</Text>
              <Text style={[styles.dayNum, day === i && styles.chipTextOn]}>{d.getDate()}/{d.getMonth() + 1}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <Text style={styles.label}>Khung giờ</Text>
        <View style={styles.rowWrap}>
          {SLOTS.map((h) => (
            <TouchableOpacity key={h} style={[styles.chip, slot === h && styles.chipOn]} onPress={() => setSlot(h)}>
              <Text style={[styles.chipText, slot === h && styles.chipTextOn]}>{h}:00 – {h + 2}:00</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <TouchableOpacity style={[styles.primary, sending && { opacity: 0.6 }]} disabled={sending} onPress={submit}>
        {sending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Gửi yêu cầu</Text>}
      </TouchableOpacity>

      <Text style={[styles.title, { fontSize: 20, marginTop: 8 }]}>Yêu cầu của tôi</Text>
      {loading ? <ActivityIndicator color={BLUE} /> : null}
      {!loading && tickets.length === 0 ? (
        <Text style={styles.subtitle}>Chưa có yêu cầu nào.</Text>
      ) : null}
      {tickets.map((t) => {
        const st = STATUS[t.status] ?? STATUS.NEW;
        const tech = t.technician?.profile;
        return (
          <View key={t.id} style={styles.box}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Text style={styles.ticketTitle} numberOfLines={1}>{t.title}</Text>
              <Text style={[styles.status, { color: st.color, backgroundColor: st.bg }]}>{st.label}</Text>
            </View>
            <Text style={styles.meta}>
              {t.code}
              {t.scheduledAt ? ` · Hẹn ${new Date(t.scheduledAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}` : ''}
            </Text>
            {t.errorCode ? <Text style={styles.meta}>Mã lỗi: {t.errorCode}</Text> : null}
            {tech?.fullName ? <Text style={styles.meta}>Thợ: {tech.fullName}{tech.phone ? ` · ${tech.phone}` : ''}</Text> : null}
            {t.totalCost ? <Text style={styles.meta}>Chi phí: {formatVnd(t.totalCost)}</Text> : null}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F8FF' },
  back: { color: BLUE, fontWeight: '700', fontSize: 14 },
  title: { fontSize: 26, fontWeight: '800', color: DARK },
  subtitle: { color: MUTED, fontSize: 13, lineHeight: 19, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  typeCard: { width: '48%', flexGrow: 1, backgroundColor: '#fff', borderRadius: 16, padding: 12, borderWidth: 1.5, borderColor: BORDER, gap: 2 },
  typeOn: { borderColor: BLUE, backgroundColor: '#F2F8FF' },
  typeIcon: { fontSize: 24 },
  typeLabel: { fontWeight: '800', color: DARK, fontSize: 14 },
  typeHint: { color: MUTED, fontSize: 11 },
  box: { backgroundColor: '#fff', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: BORDER, gap: 8 },
  label: { fontWeight: '700', color: DARK, fontSize: 13 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: BORDER },
  chipOn: { backgroundColor: BLUE, borderColor: BLUE },
  chipText: { color: DARK, fontWeight: '600', fontSize: 13 },
  chipTextOn: { color: '#fff' },
  input: { borderWidth: 1, borderColor: BORDER, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: DARK, backgroundColor: '#FAFCFF' },
  day: { width: 62, paddingVertical: 10, borderRadius: 14, alignItems: 'center', backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: BORDER },
  dayTop: { color: MUTED, fontSize: 12, fontWeight: '700' },
  dayNum: { color: DARK, fontSize: 15, fontWeight: '800' },
  primary: { backgroundColor: BLUE, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  ticketTitle: { fontWeight: '800', color: DARK, fontSize: 15, flex: 1 },
  status: { fontSize: 12, fontWeight: '800', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  meta: { color: MUTED, fontSize: 13 },
});
