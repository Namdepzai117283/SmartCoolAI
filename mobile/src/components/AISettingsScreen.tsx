import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import {
  clearManualLmConfig,
  getLmConfig,
  saveManualLmConfig,
  testLm,
  type LmConfig,
} from '../services/lmStudio';

// ==================================================
// CÀI ĐẶT AI: xem link LM Studio đang dùng, kiểm tra kết nối, nhập link riêng
// ==================================================

const BLUE = '#0878E8';
const DARK = '#12345B';
const MUTED = '#64748B';
const BORDER = '#E4EDF8';

export default function AISettingsScreen({ onBack }: { onBack: () => void }) {
  const [cfg, setCfg] = useState<LmConfig | null>(null);
  const [url, setUrl] = useState('');
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function reload(force = true) {
    const c = await getLmConfig(force);
    setCfg(c);
    setUrl(c.url);
    setModel(c.model);
  }

  useEffect(() => {
    void reload();
  }, []);

  async function check(target = url) {
    if (!target.trim()) {
      setMessage({ ok: false, text: 'Chưa có link để kiểm tra.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const models = await testLm(target);
      setMessage({
        ok: true,
        text: models.length ? `Kết nối được. Model đang có: ${models.join(', ')}` : 'Kết nối được LM Studio.',
      });
    } catch {
      setMessage({ ok: false, text: `Không kết nối được ${target}. Máy LM Studio cần đang mở server và chạy file tunnel.` });
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!/^https?:\/\//i.test(url.trim())) {
      setMessage({ ok: false, text: 'Link phải bắt đầu bằng https:// (link tunnel) hoặc http://.' });
      return;
    }
    await saveManualLmConfig(url, model);
    await reload(false);
    await check(url);
  }

  async function useShared() {
    await clearManualLmConfig();
    await reload();
    setMessage({ ok: true, text: 'Đã chuyển về link chung do máy LM Studio tự cập nhật.' });
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <TouchableOpacity onPress={onBack}>
        <Text style={styles.back}>← Quay lại</Text>
      </TouchableOpacity>
      <View>
        <Text style={styles.title}>Cài đặt AI</Text>
        <Text style={styles.subtitle}>
          Trợ lý AI và AI Camera dùng model chạy bằng LM Studio trên máy tính. Khi máy LM Studio chạy file "mở AI cho mọi người", link sẽ tự cập nhật lên máy chủ và app tự dùng.
        </Text>
      </View>

      <View style={styles.box}>
        <Text style={styles.label}>Đang dùng</Text>
        {cfg ? (
          <Text style={styles.text}>
            {cfg.url ? cfg.url : 'Chưa có link (AI trả lời bằng dữ liệu có sẵn)'}
            {'\n'}
            <Text style={styles.note}>
              {cfg.source === 'server'
                ? `Link chung${cfg.updatedAt ? ` · cập nhật ${new Date(cfg.updatedAt).toLocaleString('vi-VN')}` : ''}`
                : cfg.source === 'manual'
                  ? 'Link bạn tự nhập'
                  : 'Chưa cấu hình'}
              {` · model ${cfg.model}`}
            </Text>
          </Text>
        ) : (
          <ActivityIndicator color={BLUE} />
        )}
        <TouchableOpacity style={styles.secondary} onPress={() => check(cfg?.url ?? '')} disabled={busy}>
          <Text style={styles.secondaryText}>Kiểm tra kết nối</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.box}>
        <Text style={styles.label}>Nhập link riêng</Text>
        <TextInput
          style={styles.input}
          value={url}
          onChangeText={setUrl}
          placeholder="https://xxxx.trycloudflare.com"
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <Text style={styles.label}>Model</Text>
        <TextInput
          style={styles.input}
          value={model}
          onChangeText={setModel}
          placeholder="qwen/qwen3-vl-2b"
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <TouchableOpacity style={styles.primary} onPress={save} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Lưu và kiểm tra</Text>}
        </TouchableOpacity>
        {cfg?.source === 'manual' ? (
          <TouchableOpacity onPress={useShared}>
            <Text style={styles.link}>Dùng lại link chung</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {message ? (
        <View style={[styles.box, { borderColor: message.ok ? '#86EFAC' : '#FCA5A5', backgroundColor: message.ok ? '#F0FDF4' : '#FEF2F2' }]}>
          <Text style={[styles.text, { color: message.ok ? '#166534' : '#991B1B' }]}>{message.text}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F8FF' },
  back: { color: BLUE, fontWeight: '700', fontSize: 14 },
  title: { fontSize: 26, fontWeight: '800', color: DARK },
  subtitle: { color: MUTED, fontSize: 13, lineHeight: 19, marginTop: 2 },
  box: { backgroundColor: '#fff', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: BORDER, gap: 8 },
  label: { fontWeight: '800', color: DARK, fontSize: 14 },
  text: { color: '#334155', lineHeight: 21 },
  note: { color: MUTED, fontSize: 12 },
  input: { borderWidth: 1, borderColor: BORDER, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: DARK, backgroundColor: '#FAFCFF' },
  primary: { backgroundColor: BLUE, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  secondary: { backgroundColor: '#E8F3FF', borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  secondaryText: { color: BLUE, fontWeight: '800' },
  link: { color: BLUE, fontWeight: '700', textAlign: 'center', paddingVertical: 4 },
});
