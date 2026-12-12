import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Accelerometer } from 'expo-sensors';

// ==================================================
// ĐO RUNG THIẾT BỊ BẰNG CẢM BIẾN GIA TỐC CỦA ĐIỆN THOẠI
// Đặt điện thoại nằm phẳng lên cục nóng máy lạnh / nóc tủ lạnh đang chạy.
// App đo 10 giây ở ~100 lần/giây, lọc bỏ trọng lực, tính:
//  - độ rung hiệu dụng (RMS, m/s²)
//  - tần số rung chính (Hz) bằng phép biến đổi Fourier rời rạc
// rồi so với lần đo trước của cùng thiết bị để thấy rung tăng bất thường.
// ==================================================

type Props = {
  onBack: () => void;
  onBookTechnician: (note: string) => void;
};

type Phase = 'idle' | 'countdown' | 'measuring' | 'done';

interface Result {
  device: string;
  rms: number; // m/s²
  peak: number; // m/s²
  freq: number; // Hz
  samples: number;
  at: number;
}

const BLUE = '#0878E8';
const DARK = '#12345B';
const MUTED = '#64748B';
const BORDER = '#E4EDF8';
const G = 9.80665;
const DURATION_MS = 10_000;
const INTERVAL_MS = 10;
const HISTORY_KEY = 'smartcool_vibration_history_v1';

const DEVICES = [
  { id: 'ac-out', label: 'Cục nóng máy lạnh', icon: '🌀' },
  { id: 'ac-in', label: 'Dàn lạnh máy lạnh', icon: '❄️' },
  { id: 'fridge', label: 'Tủ lạnh', icon: '🧊' },
  { id: 'freezer', label: 'Tủ đông', icon: '🥶' },
];

function level(rms: number) {
  if (rms < 0.15) return { label: 'Rất êm', color: '#047857', bg: '#D1FAE5', advice: 'Máy chạy êm, chân đế và quạt ổn định.' };
  if (rms < 0.5) return { label: 'Bình thường', color: '#0369A1', bg: '#E0F2FE', advice: 'Mức rung bình thường khi máy nén đang chạy.' };
  if (rms < 1.2)
    return {
      label: 'Rung khá mạnh',
      color: '#B45309',
      bg: '#FEF3C7',
      advice: 'Kiểm tra ốc bắt chân đế, cao su giảm chấn, giá đỡ và cánh quạt có bám bẩn hay cong vênh không.',
    };
  return {
    label: 'Rung bất thường',
    color: '#B91C1C',
    bg: '#FEE2E2',
    advice: 'Có thể lỏng giá đỡ, mòn bạc đạn quạt hoặc máy nén có vấn đề. Nên tắt máy và gọi thợ kiểm tra.',
  };
}

function freqHint(freq: number) {
  if (freq < 1) return 'Không có rung tuần hoàn rõ ràng.';
  if (freq >= 45 && freq <= 52) return 'Rung quanh 50 Hz: thường do máy nén (chạy theo điện lưới 50 Hz).';
  if (freq >= 8 && freq <= 25) return 'Rung tần số thấp: thường do cánh quạt mất cân bằng hoặc giá đỡ lỏng.';
  if (freq > 25 && freq < 45) return 'Rung tần số trung bình: máy nén inverter hoặc quạt chạy tốc độ cao.';
  return 'Rung tần số thấp, có thể do bề mặt đặt máy không chắc.';
}

/** Tìm tần số có biên độ lớn nhất (1–50 Hz) bằng DFT đơn giản. */
function dominantFrequency(signal: number[], sampleRate: number) {
  const n = signal.length;
  if (n < 32) return 0;
  let best = 0;
  let bestPower = 0;
  for (let f = 1; f <= Math.min(50, sampleRate / 2 - 1); f += 0.5) {
    let re = 0;
    let im = 0;
    const w = (2 * Math.PI * f) / sampleRate;
    for (let i = 0; i < n; i += 1) {
      re += signal[i] * Math.cos(w * i);
      im -= signal[i] * Math.sin(w * i);
    }
    const power = re * re + im * im;
    if (power > bestPower) {
      bestPower = power;
      best = f;
    }
  }
  return best;
}

function analyse(all: { x: number; y: number; z: number; t: number }[], device: string): Result {
  // Bỏ 0,3 giây đầu (lúc vừa bắt đầu đọc cảm biến hay bị nhiễu).
  const samples = all.length > 60 ? all.slice(30) : all;
  // Lọc thông cao: trừ trung bình trượt để bỏ trọng lực và độ nghiêng.
  const win = 25;
  const mags: number[] = [];
  const zs: number[] = [];
  for (let i = 0; i < samples.length; i += 1) {
    const from = Math.max(0, i - win);
    const to = Math.min(samples.length - 1, i + win);
    let mx = 0;
    let my = 0;
    let mz = 0;
    for (let j = from; j <= to; j += 1) {
      mx += samples[j].x;
      my += samples[j].y;
      mz += samples[j].z;
    }
    const c = to - from + 1;
    const dx = samples[i].x - mx / c;
    const dy = samples[i].y - my / c;
    const dz = samples[i].z - mz / c;
    mags.push(Math.sqrt(dx * dx + dy * dy + dz * dz) * G);
    // Trục vuông góc mặt máy (z) mang nhiều rung nhất -> dùng để tìm tần số.
    zs.push(dz * G);
  }
  const rms = Math.sqrt(mags.reduce((s, v) => s + v * v, 0) / Math.max(1, mags.length));
  // Đỉnh lấy phân vị 99% để một cú chạm tay không làm sai kết quả.
  const sorted = [...mags].sort((a, b) => a - b);
  const peak = sorted[Math.floor(sorted.length * 0.99)] ?? 0;
  const seconds = samples.length > 1 ? (samples[samples.length - 1].t - samples[0].t) / 1000 : 1;
  const rate = samples.length / Math.max(0.5, seconds);
  return { device, rms, peak, freq: dominantFrequency(zs, rate), samples: samples.length, at: Date.now() };
}

type Reading = { x: number; y: number; z: number };

/** Đăng ký đọc gia tốc (đơn vị g). Trên web dùng sự kiện devicemotion của trình duyệt. */
function listenAccelerometer(onReading: (r: Reading) => void): { remove: () => void } {
  if (Platform.OS === 'web') {
    const handler = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a) return;
      onReading({ x: (a.x ?? 0) / G, y: (a.y ?? 0) / G, z: (a.z ?? 0) / G });
    };
    window.addEventListener('devicemotion', handler);
    return { remove: () => window.removeEventListener('devicemotion', handler) };
  }
  Accelerometer.setUpdateInterval(INTERVAL_MS);
  return Accelerometer.addListener(onReading);
}

async function accelerometerAvailable() {
  if (Platform.OS === 'web') return typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
  return Accelerometer.isAvailableAsync();
}

export default function VibrationCheckScreen({ onBack, onBookTechnician }: Props) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [device, setDevice] = useState(DEVICES[0].id);
  const [phase, setPhase] = useState<Phase>('idle');
  const [count, setCount] = useState(3);
  const [progress, setProgress] = useState(0);
  const [live, setLive] = useState<number[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<Result[]>([]);

  const samples = useRef<{ x: number; y: number; z: number; t: number }[]>([]);
  const sub = useRef<{ remove: () => void } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    accelerometerAvailable()
      .then(setAvailable)
      .catch(() => setAvailable(false));
    AsyncStorage.getItem(HISTORY_KEY)
      .then((raw) => {
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) setHistory(parsed);
      })
      .catch(() => undefined);
    return stopAll;
  }, []);

  function stopAll() {
    sub.current?.remove();
    sub.current = null;
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }

  function start() {
    if (!available) {
      Alert.alert('Không có cảm biến', 'Thiết bị này không có cảm biến gia tốc. Hãy dùng điện thoại thật.');
      return;
    }
    stopAll();
    setResult(null);
    setLive([]);
    setProgress(0);
    setPhase('countdown');
    setCount(3);
    // Đếm ngược 3 giây để người dùng đặt máy xuống và bỏ tay ra.
    [1, 2].forEach((s) => timers.current.push(setTimeout(() => setCount(3 - s), s * 1000)));
    timers.current.push(setTimeout(measure, 3000));
  }

  function measure() {
    samples.current = [];
    setPhase('measuring');
    const begin = Date.now();
    let lastUi = 0;
    sub.current = listenAccelerometer(({ x, y, z }) => {
      const t = Date.now();
      samples.current.push({ x, y, z, t });
      if (t - lastUi > 120) {
        lastUi = t;
        const recent = samples.current.slice(-12);
        const mean = recent.reduce((s, p) => s + p.z, 0) / recent.length;
        const amp = Math.sqrt(recent.reduce((s, p) => s + (p.z - mean) ** 2, 0) / recent.length) * G;
        setLive((prev) => [...prev.slice(-39), amp]);
        setProgress(Math.min(1, (t - begin) / DURATION_MS));
      }
    });
    timers.current.push(setTimeout(finish, DURATION_MS));
  }

  async function finish() {
    sub.current?.remove();
    sub.current = null;
    if (samples.current.length < 50) {
      setPhase('idle');
      Alert.alert('Chưa đo được', 'Cảm biến không gửi đủ dữ liệu. Thử lại nhé.');
      return;
    }
    const r = analyse(samples.current, device);
    setResult(r);
    setProgress(1);
    setPhase('done');
    const next = [r, ...history].slice(0, 30);
    setHistory(next);
    AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next)).catch(() => undefined);
  }

  function cancel() {
    stopAll();
    setPhase('idle');
    setProgress(0);
  }

  const deviceInfo = DEVICES.find((d) => d.id === device) ?? DEVICES[0];
  const previous = result ? history.find((h) => h.device === result.device && h.at !== result.at) : undefined;
  const change = result && previous && previous.rms > 0 ? ((result.rms - previous.rms) / previous.rms) * 100 : null;
  const lv = result ? level(result.rms) : null;
  const maxLive = Math.max(0.3, ...live);

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 48 }}>
      <TouchableOpacity onPress={onBack}>
        <Text style={styles.back}>← Quay lại</Text>
      </TouchableOpacity>

      <View>
        <Text style={styles.title}>Đo rung thiết bị</Text>
        <Text style={styles.subtitle}>
          Dùng cảm biến gia tốc của điện thoại để phát hiện máy rung bất thường (lỏng chân đế, quạt lệch, máy nén yếu) trước khi hỏng nặng.
        </Text>
      </View>

      {available === false ? (
        <View style={[styles.box, { backgroundColor: '#FFF7ED', borderColor: '#FED7AA' }]}>
          <Text style={styles.boxTitle}>Không tìm thấy cảm biến</Text>
          <Text style={styles.text}>Tính năng này cần chạy trên điện thoại thật (iPhone/Android) có cảm biến gia tốc.</Text>
        </View>
      ) : null}

      <View style={styles.box}>
        <Text style={styles.boxTitle}>1. Chọn thiết bị cần đo</Text>
        <View style={styles.grid}>
          {DEVICES.map((d) => (
            <TouchableOpacity
              key={d.id}
              disabled={phase === 'measuring' || phase === 'countdown'}
              style={[styles.devCard, device === d.id && styles.devOn]}
              onPress={() => setDevice(d.id)}
            >
              <Text style={{ fontSize: 22 }}>{d.icon}</Text>
              <Text style={[styles.devLabel, device === d.id && { color: BLUE }]}>{d.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.boxTitle}>2. Đặt điện thoại</Text>
        <Text style={styles.text}>
          Bật máy chạy ít nhất 5 phút. Đặt điện thoại nằm phẳng trên {deviceInfo.label.toLowerCase()}, màn hình hướng lên, tháo ốp dày nếu có. Không chạm tay trong lúc đo.
        </Text>
      </View>

      <View style={[styles.box, { alignItems: 'center' }]}>
        {phase === 'countdown' ? (
          <>
            <Text style={styles.big}>{count}</Text>
            <Text style={styles.text}>Đặt máy xuống và bỏ tay ra...</Text>
          </>
        ) : phase === 'measuring' ? (
          <>
            <Text style={styles.boxTitle}>Đang đo... {Math.round(progress * 10)}/10 giây</Text>
            <View style={styles.chart}>
              {live.map((v, i) => (
                <View key={i} style={[styles.bar, { height: `${Math.max(4, (v / maxLive) * 100)}%` }]} />
              ))}
            </View>
            <View style={styles.progress}>
              <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
            </View>
            <TouchableOpacity onPress={cancel} style={{ marginTop: 8 }}>
              <Text style={{ color: '#DC2626', fontWeight: '700' }}>Dừng đo</Text>
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity style={[styles.primary, available === false && { opacity: 0.5 }]} onPress={start} disabled={available === false}>
            <Text style={styles.primaryText}>{phase === 'done' ? '↻ Đo lại' : '▶ Bắt đầu đo (10 giây)'}</Text>
          </TouchableOpacity>
        )}
      </View>

      {result && lv ? (
        <View style={[styles.box, { borderColor: lv.color }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={styles.boxTitle}>Kết quả · {deviceInfo.label}</Text>
            <Text style={[styles.status, { color: lv.color, backgroundColor: lv.bg }]}>{lv.label}</Text>
          </View>
          <View style={styles.metrics}>
            <Metric label="Độ rung" value={result.rms.toFixed(2)} unit="m/s²" />
            <Metric label="Đỉnh" value={result.peak.toFixed(2)} unit="m/s²" />
            <Metric label="Tần số chính" value={result.freq ? result.freq.toFixed(1) : '–'} unit="Hz" />
          </View>
          <Text style={styles.text}>{lv.advice}</Text>
          <Text style={styles.text}>{freqHint(result.freq)}</Text>
          {change !== null ? (
            <Text style={[styles.text, { fontWeight: '700', color: change > 30 ? '#B91C1C' : '#047857' }]}>
              {change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(0)}% so với lần đo trước ({new Date(previous!.at).toLocaleDateString('vi-VN')})
              {change > 30 ? ' · rung tăng nhanh, nên kiểm tra sớm.' : ''}
            </Text>
          ) : (
            <Text style={styles.note}>Đo lại định kỳ mỗi tháng để app so sánh và cảnh báo khi rung tăng.</Text>
          )}
          {result.rms >= 0.5 || (change ?? 0) > 30 ? (
            <TouchableOpacity
              style={[styles.primary, { backgroundColor: '#DC2626', marginTop: 4 }]}
              onPress={() =>
                onBookTechnician(
                  `Đo rung bằng app: ${deviceInfo.label} rung ${result.rms.toFixed(2)} m/s², tần số chính ${result.freq.toFixed(1)} Hz (${lv.label}).`
                )
              }
            >
              <Text style={styles.primaryText}>Đặt thợ kiểm tra</Text>
            </TouchableOpacity>
          ) : null}
          <Text style={styles.note}>
            Đo {result.samples} mẫu. Cảm biến điện thoại đo được rung đến khoảng 50 Hz; kết quả mang tính tham khảo, phụ thuộc vị trí đặt máy và ốp điện thoại.
          </Text>
        </View>
      ) : null}

      {history.length ? (
        <View style={styles.box}>
          <Text style={styles.boxTitle}>Lịch sử đo</Text>
          {history.slice(0, 8).map((h) => {
            const l = level(h.rms);
            const d = DEVICES.find((x) => x.id === h.device);
            return (
              <View key={h.at} style={styles.histRow}>
                <Text style={{ fontSize: 18 }}>{d?.icon ?? '❄️'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.histName}>{d?.label ?? h.device}</Text>
                  <Text style={styles.note}>{new Date(h.at).toLocaleString('vi-VN')}</Text>
                </View>
                <Text style={[styles.histVal, { color: l.color }]}>{h.rms.toFixed(2)} m/s²</Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </ScrollView>
  );
}

function Metric({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricUnit}>{unit}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F8FF' },
  back: { color: BLUE, fontWeight: '700', fontSize: 14 },
  title: { fontSize: 26, fontWeight: '800', color: DARK },
  subtitle: { color: MUTED, fontSize: 13, lineHeight: 19, marginTop: 2 },
  box: { backgroundColor: '#fff', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: BORDER, gap: 8 },
  boxTitle: { fontWeight: '800', color: DARK, fontSize: 15 },
  text: { color: '#334155', lineHeight: 21 },
  note: { color: MUTED, fontSize: 12, lineHeight: 17 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  devCard: { width: '48%', flexGrow: 1, borderRadius: 14, borderWidth: 1.5, borderColor: BORDER, padding: 10, gap: 2, backgroundColor: '#FAFCFF' },
  devOn: { borderColor: BLUE, backgroundColor: '#F2F8FF' },
  devLabel: { fontWeight: '700', color: DARK, fontSize: 13 },
  big: { fontSize: 64, fontWeight: '900', color: BLUE },
  chart: { width: '100%', height: 110, flexDirection: 'row', alignItems: 'flex-end', gap: 2, backgroundColor: '#F1F6FD', borderRadius: 12, padding: 6 },
  bar: { flex: 1, backgroundColor: BLUE, borderRadius: 2 },
  progress: { width: '100%', height: 8, borderRadius: 4, backgroundColor: '#E2E8F0', overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: BLUE },
  primary: { backgroundColor: BLUE, borderRadius: 14, paddingVertical: 15, paddingHorizontal: 24, alignItems: 'center', alignSelf: 'stretch' },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  status: { fontSize: 12, fontWeight: '800', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  metrics: { flexDirection: 'row', gap: 8 },
  metric: { flex: 1, backgroundColor: '#F8FAFC', borderRadius: 12, padding: 10, alignItems: 'center' },
  metricLabel: { color: MUTED, fontSize: 11, fontWeight: '700' },
  metricValue: { color: DARK, fontSize: 22, fontWeight: '900' },
  metricUnit: { color: MUTED, fontSize: 11 },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  histName: { fontWeight: '700', color: DARK },
  histVal: { fontWeight: '800' },
});
