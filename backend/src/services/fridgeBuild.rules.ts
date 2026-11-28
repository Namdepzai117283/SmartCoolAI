// ==========================================
// TỰ BUILD TỦ LẠNH – LUẬT TƯƠNG THÍCH, GỢI Ý CẤU HÌNH, HƯỚNG DẪN LẮP
// Hàm thuần (không gọi DB) để dễ kiểm thử và dùng chung cho /check, /recommend và lúc đặt đơn.
// ==========================================

export type Category = 'COOLING' | 'CONDENSER' | 'EVAPORATOR' | 'CABINET' | 'CONTROLLER' | 'POWER' | 'ACCESSORY';
export type Tech = 'COMPRESSOR' | 'PELTIER' | 'ANY';

export interface Part {
  id: string;
  sku: string;
  category: Category;
  tech: Tech;
  name: string;
  price: number;
  powerW: number;
  capacityW: number | null;
  volumeLiters: number | null;
  voltage: string | null;
  minTempC: number | null;
  installNote?: string | null;
}

export interface Picked { part: Part; quantity: number }

export interface Fees {
  assemblyFee: number;
  shippingAssembled: number;
  shippingParts: number;
  gasService: number;
  electricPrice: number;
}

export const CATEGORY_INFO: Record<Category, { label: string; hint: string; multi: boolean; order: number }> = {
  CABINET: { label: 'Vỏ tủ cách nhiệt', hint: 'Quyết định dung tích và lượng nhiệt cần lấy đi', multi: false, order: 1 },
  COOLING: { label: 'Nguồn lạnh (block / sò Peltier)', hint: 'Trái tim của tủ: tạo ra công suất lạnh', multi: false, order: 2 },
  EVAPORATOR: { label: 'Dàn lạnh', hint: 'Hấp thụ nhiệt bên trong tủ', multi: false, order: 3 },
  CONDENSER: { label: 'Dàn nóng / tản nhiệt', hint: 'Thải nhiệt ra ngoài: phải tải được nhiệt lạnh + điện năng', multi: false, order: 4 },
  CONTROLLER: { label: 'Mạch điều khiển nhiệt độ', hint: 'Đo nhiệt và bật/tắt nguồn lạnh', multi: false, order: 5 },
  POWER: { label: 'Nguồn điện', hint: 'Đủ công suất cho mọi linh kiện cùng điện áp', multi: true, order: 6 },
  ACCESSORY: { label: 'Phụ kiện (không bắt buộc)', hint: 'Quạt đối lưu, đèn, cảm biến, gioăng cửa…', multi: true, order: 7 },
};

export const TECH_LABEL: Record<Tech, string> = { COMPRESSOR: 'Máy nén (block + gas)', PELTIER: 'Sò nóng lạnh Peltier', ANY: 'Dùng chung' };

const REQUIRED: Category[] = ['CABINET', 'COOLING', 'EVAPORATOR', 'CONDENSER', 'CONTROLLER', 'POWER'];

export type CheckLevel = 'ok' | 'warn' | 'error';
export interface Check { level: CheckLevel; title: string; detail: string }

const r0 = (n: number) => Math.round(n);
const r2 = (n: number) => Math.round(n * 100) / 100;
const volt = (p: Part) => (p.voltage || '').toUpperCase().replace(/\s/g, '');

// Đánh giá một cấu hình: thông số + danh sách kiểm tra tương thích + chi phí
export function evaluate(picked: Picked[], mode: 'ASSEMBLED' | 'DIY', fees: Fees) {
  const checks: Check[] = [];
  const by = (c: Category) => picked.filter((x) => x.part.category === c);
  const one = (c: Category) => by(c)[0]?.part;

  const cabinet = one('CABINET');
  const cooling = one('COOLING');
  const evaporator = one('EVAPORATOR');
  const condenser = one('CONDENSER');
  const controller = one('CONTROLLER');
  const powers = by('POWER').map((x) => x.part);

  // 1. Đủ linh kiện bắt buộc, mục chọn một không bị chọn trùng
  const missing = REQUIRED.filter((c) => !by(c).length);
  if (missing.length) checks.push({ level: 'error', title: 'Thiếu linh kiện', detail: `Còn thiếu: ${missing.map((c) => CATEGORY_INFO[c].label).join(', ')}.` });
  for (const c of Object.keys(CATEGORY_INFO) as Category[]) {
    if (!CATEGORY_INFO[c].multi && by(c).length > 1) checks.push({ level: 'error', title: `Chỉ chọn một ${CATEGORY_INFO[c].label.toLowerCase()}`, detail: 'Mục này chỉ lắp được một linh kiện.' });
  }

  // 2. Cùng công nghệ làm lạnh
  const tech: Tech = cooling?.tech && cooling.tech !== 'ANY' ? cooling.tech : 'ANY';
  if (tech !== 'ANY') {
    const wrong = picked.filter((x) => x.part.tech !== 'ANY' && x.part.tech !== tech);
    if (wrong.length) checks.push({ level: 'error', title: 'Sai công nghệ làm lạnh', detail: `${wrong.map((x) => x.part.name).join(', ')} dành cho ${TECH_LABEL[wrong[0].part.tech]}, không dùng với ${TECH_LABEL[tech]}.` });
  }

  const heatLoadW = cabinet?.capacityW ?? 0;
  const coolingW = cooling?.capacityW ?? 0;
  const ratio = heatLoadW > 0 ? coolingW / heatLoadW : 0;

  // 3. Công suất lạnh so với tải nhiệt của vỏ tủ
  if (cabinet && cooling) {
    if (ratio < 0.8) checks.push({ level: 'error', title: 'Không đủ lạnh', detail: `Nguồn lạnh ${r0(coolingW)} W < tải nhiệt ${r0(heatLoadW)} W của vỏ tủ. Chọn nguồn lạnh mạnh hơn hoặc vỏ nhỏ hơn.` });
    else if (ratio < 1) checks.push({ level: 'warn', title: 'Hơi yếu', detail: `Công suất lạnh chỉ bằng ${r0(ratio * 100)}% tải nhiệt: tủ sẽ chạy liên tục và lâu lạnh.` });
    else if (ratio > 3) checks.push({ level: 'warn', title: 'Dư công suất', detail: `Nguồn lạnh mạnh gấp ${r2(ratio)} lần nhu cầu: tốn tiền mua và đóng/ngắt nhiều.` });
    else checks.push({ level: 'ok', title: 'Đủ công suất lạnh', detail: `${r0(coolingW)} W lạnh cho tải nhiệt ${r0(heatLoadW)} W (dư ${r0((ratio - 1) * 100)}%).` });
  }

  // 4. Dàn nóng phải thải được nhiệt lạnh + điện năng của nguồn lạnh
  if (condenser && cooling) {
    const need = coolingW + cooling.powerW;
    const cap = condenser.capacityW ?? 0;
    if (cap < need * 0.85) checks.push({ level: 'error', title: 'Dàn nóng quá nhỏ', detail: `Cần thải ${r0(need)} W nhiệt (lạnh ${r0(coolingW)} W + điện ${r0(cooling.powerW)} W) nhưng dàn nóng chỉ tải ${r0(cap)} W: dễ quá nhiệt, cháy sò/block.` });
    else if (cap < need) checks.push({ level: 'warn', title: 'Dàn nóng sát ngưỡng', detail: `Dàn nóng tải ${r0(cap)} W, cần ${r0(need)} W. Nên đặt nơi thoáng gió.` });
    else checks.push({ level: 'ok', title: 'Dàn nóng phù hợp', detail: `Tải ${r0(cap)} W ≥ ${r0(need)} W nhiệt cần thải.` });
  }

  // 5. Dàn lạnh phải hấp thụ đủ công suất lạnh
  if (evaporator && cooling) {
    const cap = evaporator.capacityW ?? 0;
    if (cap < coolingW * 0.6) checks.push({ level: 'error', title: 'Dàn lạnh quá nhỏ', detail: `Dàn lạnh ${r0(cap)} W không hấp thụ nổi ${r0(coolingW)} W lạnh: đóng tuyết, kém lạnh.` });
    else if (cap < coolingW * 0.9) checks.push({ level: 'warn', title: 'Dàn lạnh hơi nhỏ', detail: `Dàn lạnh ${r0(cap)} W so với ${r0(coolingW)} W lạnh.` });
    else checks.push({ level: 'ok', title: 'Dàn lạnh phù hợp', detail: `Hấp thụ ${r0(cap)} W.` });
  }

  // 6. Điện áp + nguồn đủ công suất
  const loadByVolt: Record<string, number> = {};
  for (const x of picked) {
    if (x.part.category === 'POWER' || !x.part.powerW) continue;
    const v = volt(x.part);
    if (!v) continue;
    loadByVolt[v] = (loadByVolt[v] || 0) + x.part.powerW * x.quantity;
  }
  for (const [v, load] of Object.entries(loadByVolt)) {
    const supply = powers.filter((p) => volt(p) === v).reduce((s, p) => s + (p.capacityW ?? 0), 0);
    if (!powers.length) continue;
    if (!supply) checks.push({ level: 'error', title: `Thiếu nguồn ${v}`, detail: `Có ${r0(load)} W linh kiện chạy điện ${v} nhưng chưa chọn nguồn ${v}.` });
    else if (supply < load) checks.push({ level: 'error', title: `Nguồn ${v} quá tải`, detail: `Tải ${r0(load)} W > nguồn ${r0(supply)} W.` });
    else if (supply < load * 1.2) checks.push({ level: 'warn', title: `Nguồn ${v} sát tải`, detail: `Tải ${r0(load)} W / nguồn ${r0(supply)} W: nên dư ít nhất 20%.` });
    else checks.push({ level: 'ok', title: `Nguồn ${v} đủ`, detail: `Tải ${r0(load)} W / nguồn ${r0(supply)} W.` });
  }
  const unusedPower = powers.filter((p) => !loadByVolt[volt(p)]);
  if (unusedPower.length) checks.push({ level: 'warn', title: 'Nguồn thừa', detail: `${unusedPower.map((p) => p.name).join(', ')}: không có linh kiện nào dùng điện áp này.` });

  // 7. Mạch điều khiển chịu được tải đóng/ngắt và cùng điện áp nguồn lạnh
  if (controller && cooling) {
    const cap = controller.capacityW ?? 0;
    if (cap && cap < cooling.powerW) checks.push({ level: 'error', title: 'Mạch điều khiển không chịu nổi tải', detail: `Rơ-le/MOSFET chịu ${r0(cap)} W < ${r0(cooling.powerW)} W của nguồn lạnh.` });
    if (volt(controller) && volt(cooling) && volt(controller) !== volt(cooling)) checks.push({ level: 'warn', title: 'Khác điện áp điều khiển', detail: `Mạch ${volt(controller)} điều khiển nguồn lạnh ${volt(cooling)}: cần thêm rơ-le trung gian phù hợp.` });
  }

  // 8. Lời khuyên theo công nghệ
  const volume = cabinet?.volumeLiters ?? 0;
  if (tech === 'PELTIER' && volume > 60) checks.push({ level: 'warn', title: 'Peltier không hợp tủ lớn', detail: `Sò Peltier hiệu suất thấp, chỉ nên dùng cho tủ ≤ 60 lít (đang chọn ${volume} lít). Tủ lớn nên dùng máy nén.` });
  if (tech === 'COMPRESSOR' && mode === 'DIY') checks.push({ level: 'warn', title: 'Cần thợ hàn ống & nạp gas', detail: `Hệ máy nén phải hút chân không và nạp gas bằng dụng cụ chuyên dụng. Đã cộng dịch vụ "Hàn ống & nạp gas" ${fees.gasService.toLocaleString('vi-VN')}đ: kỹ thuật viên đến làm bước này.` });

  // Thông số tổng hợp
  const totalPowerW = picked.filter((x) => x.part.category !== 'POWER').reduce((s, x) => s + x.part.powerW * x.quantity, 0);
  const duty = cooling ? Math.min(1, Math.max(tech === 'PELTIER' ? 0.6 : 0.25, ratio ? 1 / ratio : 1)) : 0;
  const kwhPerDay = r2((totalPowerW * duty * 24) / 1000);
  const monthlyCost = r0((kwhPerDay * 30 * fees.electricPrice) / 1000) * 1000;
  const estTempC = cooling && cooling.minTempC != null ? r0(cooling.minTempC + Math.max(0, 1 - ratio) * 25) : null;
  const usage = estTempC == null ? null : estTempC <= -15 ? 'Làm được cả tủ lạnh lẫn tủ đông' : estTempC <= 8 ? 'Tủ lạnh (ngăn mát 3–8°C)' : 'Tủ mát đồ uống';

  const partsCost = picked.reduce((s, x) => s + x.part.price * x.quantity, 0);
  const assemblyFee = mode === 'ASSEMBLED' ? fees.assemblyFee : 0;
  const gasFee = tech === 'COMPRESSOR' ? fees.gasService : 0;
  const shippingFee = mode === 'ASSEMBLED' ? fees.shippingAssembled : fees.shippingParts;
  const totalCost = partsCost + assemblyFee + gasFee + shippingFee;

  const ok = !checks.some((c) => c.level === 'error');
  return {
    ok,
    tech,
    checks: checks.sort((a, b) => ['error', 'warn', 'ok'].indexOf(a.level) - ['error', 'warn', 'ok'].indexOf(b.level)),
    specs: { volumeLiters: volume, heatLoadW: r0(heatLoadW), coolingW: r0(coolingW), coolingRatio: r2(ratio), totalPowerW: r0(totalPowerW), dutyPercent: r0(duty * 100), kwhPerDay, monthlyCost, estTempC, usage },
    cost: { partsCost, assemblyFee, gasFee, shippingFee, totalCost },
  };
}

// Gợi ý cấu hình rẻ nhất mà vẫn tương thích cho dung tích mong muốn
export function recommend(catalog: Part[], want: { volume: number; tech?: Tech | null; smart?: boolean }) {
  const tech: Tech = want.tech && want.tech !== 'ANY' ? want.tech : want.volume <= 50 ? 'PELTIER' : 'COMPRESSOR';
  const fits = (p: Part) => p.tech === 'ANY' || p.tech === tech;
  const cheapest = (list: Part[]) => [...list].sort((a, b) => a.price - b.price)[0];
  const of = (c: Category) => catalog.filter((p) => p.category === c && fits(p));

  const cabinets = of('CABINET').sort((a, b) => (a.volumeLiters ?? 0) - (b.volumeLiters ?? 0));
  const cabinet = cabinets.find((p) => (p.volumeLiters ?? 0) >= want.volume) ?? cabinets[cabinets.length - 1];
  const load = cabinet?.capacityW ?? 0;

  const pickCap = (list: Part[], need: number) => cheapest(list.filter((p) => (p.capacityW ?? 0) >= need)) ?? [...list].sort((a, b) => (b.capacityW ?? 0) - (a.capacityW ?? 0))[0];
  const cooling = pickCap(of('COOLING'), load * 1.1);
  const q = cooling?.capacityW ?? 0;
  const evaporator = pickCap(of('EVAPORATOR'), q * 0.9);
  const condenser = pickCap(of('CONDENSER'), q + (cooling?.powerW ?? 0));

  const controllers = of('CONTROLLER').filter((p) => !cooling || !p.capacityW || p.capacityW >= cooling.powerW);
  const smart = controllers.filter((p) => /esp32|wifi|app/i.test(p.name));
  const sameVolt = controllers.filter((p) => !p.voltage || !cooling?.voltage || volt(p) === volt(cooling));
  const controller = (want.smart && smart.length ? cheapest(smart) : undefined) ?? cheapest(sameVolt) ?? cheapest(controllers);

  const chosen = [cabinet, cooling, evaporator, condenser, controller].filter(Boolean) as Part[];
  const loadByVolt: Record<string, number> = {};
  for (const p of chosen) if (p.powerW && volt(p)) loadByVolt[volt(p)] = (loadByVolt[volt(p)] || 0) + p.powerW;
  const powers = Object.entries(loadByVolt).map(([v, w]) => pickCap(catalog.filter((p) => p.category === 'POWER' && volt(p) === v), w * 1.25)).filter(Boolean) as Part[];

  return { tech, items: [...chosen, ...powers].map((p) => ({ componentId: p.id, quantity: 1 })) };
}

// ---------- Hướng dẫn lắp đặt ----------
export interface GuideStep { title: string; detail: string; warn?: string }

const COMMON_SAFETY = [
  'Rút điện trước khi đấu nối, kiểm tra lại bằng bút thử điện.',
  'Dùng dây điện đúng tiết diện, có cầu chì hoặc CB bảo vệ, vỏ kim loại phải nối đất.',
  'Không chạy thử khi chưa gắn tản nhiệt mặt nóng: sò/block có thể hỏng trong vài giây.',
];

export const GUIDES: Record<'PELTIER' | 'COMPRESSOR', { title: string; time: string; level: string; tools: string[]; safety: string[]; steps: GuideStep[] }> = {
  PELTIER: {
    title: 'Lắp tủ lạnh mini dùng sò Peltier',
    time: '2 – 3 giờ',
    level: 'Dễ – tự làm được',
    tools: ['Tua vít, khoan cầm tay + mũi khoét lỗ', 'Keo tản nhiệt, keo silicon, băng keo nhôm', 'Đồng hồ vạn năng', 'Kìm tuốt dây, đầu cos, ống co nhiệt', 'Thước, bút đánh dấu'],
    safety: COMMON_SAFETY,
    steps: [
      { title: 'Chuẩn bị vỏ tủ', detail: 'Đánh dấu vị trí đặt cụm làm lạnh ở thành bên hoặc nắp (phía trên tốt hơn vì khí lạnh đi xuống). Khoét lỗ vừa khối đệm nhôm (thường 40×40 mm), cách mép ít nhất 5 cm.' },
      { title: 'Lắp khối đệm và sò Peltier', detail: 'Đặt khối đệm nhôm xuyên qua lớp cách nhiệt. Bôi lớp keo tản nhiệt mỏng 2 mặt sò. Mặt có chữ (mặt lạnh) quay VÀO trong tủ, mặt nóng quay RA ngoài.', warn: 'Lắp ngược mặt sò thì tủ sẽ nóng lên. Thử nhanh bằng pin 12V 1–2 giây để xác định mặt lạnh.' },
      { title: 'Gắn tản nhiệt hai mặt', detail: 'Bắt tản nhiệt lớn + quạt (dàn nóng) ở mặt ngoài, tản nhiệt nhỏ + quạt (dàn lạnh) ở mặt trong. Siết ốc chéo đều tay để sò ép phẳng, không nứt.' },
      { title: 'Bịt kín cách nhiệt', detail: 'Trám khe hở quanh khối đệm bằng silicon/foam, dán băng keo nhôm. Khe hở làm hơi ẩm vào, đọng nước và giảm lạnh.' },
      { title: 'Lắp mạch điều khiển và cảm biến', detail: 'Gắn cảm biến nhiệt (NTC / DS18B20) ở giữa tủ, không chạm dàn lạnh. Đấu tiếp điểm rơ-le / MOSFET của mạch nối tiếp với dây dương của sò.' },
      { title: 'Đấu nguồn 12V', detail: 'Quạt dàn nóng nối trực tiếp nguồn (chạy liên tục), sò đi qua mạch điều khiển. Dây sò dùng tiết diện ≥ 1,5 mm², có cầu chì 15A.', warn: 'Đúng cực: dây đỏ (+), đen (–). Nguồn tổ ong phải đặt nơi thoáng, có nắp che cực 220V.' },
      { title: 'Chạy thử và cài nhiệt độ', detail: 'Bật nguồn, đo dòng bằng đồng hồ vạn năng. Sau 30 phút mặt dàn lạnh phải lạnh rõ, mặt nóng chỉ ấm (< 50°C). Cài nhiệt độ ngắt 5–8°C, độ trễ 2°C.' },
      { title: 'Kết nối app (nếu dùng mạch ESP32)', detail: 'Nạp firmware, kết nối Wi-Fi, thêm thiết bị trong SmartCool AI để theo dõi nhiệt độ và nhận cảnh báo khi tủ không lạnh.' },
    ],
  },
  COMPRESSOR: {
    title: 'Lắp tủ lạnh dùng block máy nén',
    time: '4 – 6 giờ (gồm nạp gas)',
    level: 'Khó – cần thợ cho bước hàn & nạp gas',
    tools: ['Bộ hàn ống đồng (khò gas + que hàn bạc)', 'Máy hút chân không, đồng hồ nạp gas', 'Dao cắt ống, dụng cụ loe ống', 'Đồng hồ vạn năng, ampe kìm', 'Khoan, vít, keo silicon'],
    safety: [...COMMON_SAFETY, 'Gas R600a / R290 là gas DỄ CHÁY: chỉ thợ có chứng chỉ được hàn ống và nạp gas, làm nơi thoáng, không có lửa trần gần chỗ xả gas.'],
    steps: [
      { title: 'Bố trí vị trí linh kiện', detail: 'Đặt block ở đáy sau tủ trên đệm cao su chống rung. Dàn nóng phía sau hoặc bên hông, cách tường ≥ 10 cm. Dàn lạnh ở trên cùng bên trong tủ.' },
      { title: 'Cố định dàn lạnh trong tủ', detail: 'Khoan lỗ đi ống qua lớp cách nhiệt, luồn ống, bịt kín bằng foam. Dàn lạnh có quạt thì cấp điện quạt qua mạch điều khiển.' },
      { title: 'Lắp dàn nóng', detail: 'Bắt dàn nóng chắc chắn, để khe thoáng. Dàn có quạt thì đấu quạt chạy cùng block.' },
      { title: 'Hàn ống và phin lọc', detail: 'Nối block → dàn nóng → phin lọc → ống mao → dàn lạnh → về block (ống hút). Thổi nitơ khi hàn để không đóng xỉ trong ống.', warn: 'Bước này do kỹ thuật viên SmartCool thực hiện (đã gồm trong phí "Hàn ống & nạp gas").' },
      { title: 'Hút chân không và nạp gas', detail: 'Hút chân không ≥ 20 phút, giữ áp kiểm tra rò. Nạp đúng loại và đúng khối lượng gas ghi trên tem block (thường 25–60 g với R600a).' },
      { title: 'Đấu điện và mạch điều khiển', detail: 'Nguồn 220V qua CB 10A → mạch điều khiển → rơ-le khởi động block. Cảm biến nhiệt gắn ở giữa tủ (tủ mát) hoặc sát dàn lạnh (tủ đông). Vỏ block nối dây tiếp địa.' },
      { title: 'Chạy thử 24 giờ', detail: 'Đo dòng block bằng ampe kìm, so với tem. Sau 2–3 giờ tủ mát đạt 3–8°C (tủ đông ≤ -15°C). Kiểm tra mối hàn bằng bọt xà phòng, nghe tiếng block chạy êm.' },
      { title: 'Hoàn thiện và kết nối app', detail: 'Lắp gioăng cửa, đèn, kệ. Nếu dùng mạch ESP32, thêm thiết bị vào SmartCool AI để theo dõi nhiệt độ, điện năng và nhắc bảo trì.' },
    ],
  },
};

// ---------- Danh mục linh kiện mặc định (tự nạp khi bảng còn trống) ----------
type Seed = Omit<Part, 'id'> & { brand: string; specs: string[]; description: string; installNote?: string; stock: number; sortOrder: number };
const P = (s: Partial<Seed> & Pick<Seed, 'sku' | 'category' | 'name' | 'price'>): Seed => ({
  tech: 'ANY', powerW: 0, capacityW: null, volumeLiters: null, voltage: null, minTempC: null, brand: 'SmartCool Parts', specs: [], description: '', stock: 20, sortOrder: 0, ...s,
});

export const DEFAULT_COMPONENTS: Seed[] = [
  // Vỏ tủ
  P({ sku: 'CAB-EPS-30', category: 'CABINET', name: 'Thùng xốp EPS cách nhiệt 30 lít', price: 180000, volumeLiters: 30, capacityW: 22, specs: ['Xốp EPS dày 5 cm', 'Nắp rời', 'Kích thước 50×35×35 cm'], description: 'Rẻ, nhẹ, dễ khoét lỗ. Hợp để thử nghiệm tủ Peltier nhỏ.', sortOrder: 1 }),
  P({ sku: 'CAB-PU-50', category: 'CABINET', name: 'Thùng giữ nhiệt PU 50 lít', price: 650000, volumeLiters: 50, capacityW: 32, specs: ['Foam PU dày 4 cm', 'Vỏ nhựa HDPE', 'Nắp có gioăng'], description: 'Cách nhiệt tốt hơn xốp, bền, mang đi dã ngoại được.', sortOrder: 2 }),
  P({ sku: 'CAB-PU-90', category: 'CABINET', name: 'Vỏ tủ mini PU 90 lít, cửa trước', price: 1900000, volumeLiters: 90, capacityW: 55, specs: ['Foam PU dày 5 cm', 'Vỏ thép sơn tĩnh điện', 'Gioăng cửa từ tính', '2 kệ'], description: 'Dáng tủ lạnh mini văn phòng, cửa mở trước.', sortOrder: 3 }),
  P({ sku: 'CAB-PU-150', category: 'CABINET', name: 'Vỏ tủ PU 150 lít, 1 cánh', price: 3200000, volumeLiters: 150, capacityW: 85, specs: ['Foam PU dày 6 cm', 'Vỏ thép, lòng nhựa ABS', '3 kệ kính'], description: 'Cỡ tủ lạnh gia đình nhỏ.', sortOrder: 4 }),
  P({ sku: 'CAB-PU-250', category: 'CABINET', name: 'Vỏ tủ PU 250 lít, 2 cánh', price: 4900000, volumeLiters: 250, capacityW: 120, specs: ['Foam PU dày 6 cm', '2 cánh trên dưới', 'Có khoang đặt block'], description: 'Cho gia đình 3–4 người, chia ngăn mát/ngăn đá.', sortOrder: 5 }),
  // Nguồn lạnh
  P({ sku: 'PEL-12706', category: 'COOLING', tech: 'PELTIER', name: 'Sò Peltier TEC1-12706 (1 sò)', brand: 'Hebei', price: 75000, powerW: 60, capacityW: 25, voltage: '12V', minTempC: 8, specs: ['12V – 5A', 'Qmax 50 W, lạnh hữu dụng ~25 W', 'Chênh nhiệt tối đa ~ 60°C'], description: 'Sò phổ biến nhất, hợp thùng ≤ 30 lít.', installNote: 'Mặt có chữ là mặt lạnh. Luôn gắn tản nhiệt mặt nóng trước khi cấp điện.', sortOrder: 1 }),
  P({ sku: 'PEL-12708x2', category: 'COOLING', tech: 'PELTIER', name: 'Bộ 2 sò Peltier TEC1-12708', brand: 'Hebei', price: 220000, powerW: 150, capacityW: 55, voltage: '12V', minTempC: 5, specs: ['12V – 2×6,3A', 'Lạnh hữu dụng ~55 W', 'Đấu song song'], description: 'Cho thùng 40–60 lít.', installNote: 'Hai sò đặt cạnh nhau trên cùng khối đệm, đấu song song.', sortOrder: 2 }),
  P({ sku: 'CMP-DC12', category: 'COOLING', tech: 'COMPRESSOR', name: 'Block máy nén mini DC 12/24V (R134a)', brand: 'Secop', price: 4200000, powerW: 55, capacityW: 90, voltage: '12V', minTempC: -18, specs: ['12/24V DC', 'Gas R134a', 'Có mạch điều khiển tốc độ'], description: 'Dùng cho tủ lạnh ô tô, tủ chạy pin mặt trời. Tiết kiệm điện hơn Peltier 3–4 lần.', sortOrder: 3 }),
  P({ sku: 'CMP-1-8HP', category: 'COOLING', tech: 'COMPRESSOR', name: 'Block máy nén 1/8 HP gas R600a', brand: 'Embraco', price: 1350000, powerW: 85, capacityW: 140, voltage: '220V', minTempC: -20, specs: ['220V – 50Hz', 'Gas R600a', 'Kèm rơ-le khởi động + rơ-le nhiệt'], description: 'Cho tủ 90–150 lít.', sortOrder: 4 }),
  P({ sku: 'CMP-1-5HP', category: 'COOLING', tech: 'COMPRESSOR', name: 'Block máy nén 1/5 HP gas R600a', brand: 'Embraco', price: 1750000, powerW: 140, capacityW: 230, voltage: '220V', minTempC: -25, specs: ['220V – 50Hz', 'Gas R600a', 'Đủ cho ngăn đá'], description: 'Cho tủ 150–300 lít hoặc tủ đông nhỏ.', sortOrder: 5 }),
  // Dàn lạnh
  P({ sku: 'EVA-PEL-S', category: 'EVAPORATOR', tech: 'PELTIER', name: 'Tản lạnh nhôm 60 mm + quạt 12V', price: 110000, powerW: 2, capacityW: 35, voltage: '12V', specs: ['Nhôm đùn 60×60 mm', 'Quạt 60 mm 12V'], description: 'Gắn mặt lạnh của 1 sò.', sortOrder: 1 }),
  P({ sku: 'EVA-PEL-L', category: 'EVAPORATOR', tech: 'PELTIER', name: 'Tản lạnh nhôm lớn 2 tầng + quạt 12V', price: 240000, powerW: 3, capacityW: 80, voltage: '12V', specs: ['Nhôm đùn 120×80 mm', 'Quạt 92 mm 12V'], description: 'Cho bộ 2 sò.', sortOrder: 2 }),
  P({ sku: 'EVA-RB-140', category: 'EVAPORATOR', tech: 'COMPRESSOR', name: 'Dàn lạnh tấm nhôm (roll-bond) 140 W', price: 280000, capacityW: 140, specs: ['Tấm nhôm 40×30 cm', 'Uốn được thành ngăn đá'], description: 'Kiểu dàn của tủ lạnh trực tiếp truyền thống.', sortOrder: 3 }),
  P({ sku: 'EVA-FAN-250', category: 'EVAPORATOR', tech: 'COMPRESSOR', name: 'Dàn lạnh ống nhôm có quạt 250 W', price: 520000, powerW: 6, capacityW: 250, voltage: '220V', specs: ['Lá nhôm, ống đồng', 'Quạt 220V', 'Làm lạnh đều, ít đóng tuyết'], description: 'Kiểu tủ mát siêu thị / tủ lạnh làm lạnh gián tiếp.', sortOrder: 4 }),
  // Dàn nóng
  P({ sku: 'CON-PEL-120', category: 'CONDENSER', tech: 'PELTIER', name: 'Tản nhiệt nhôm 120 mm + quạt 12V (mặt nóng)', price: 150000, powerW: 3, capacityW: 100, voltage: '12V', specs: ['Nhôm đùn 120×100 mm', 'Quạt 120 mm 12V'], description: 'Đủ cho 1 sò 60 W.', sortOrder: 1 }),
  P({ sku: 'CON-PEL-HP', category: 'CONDENSER', tech: 'PELTIER', name: 'Tản nhiệt tháp 4 ống đồng + 2 quạt 12V', price: 420000, powerW: 5, capacityW: 230, voltage: '12V', specs: ['4 ống dẫn nhiệt (heatpipe)', '2 quạt 120 mm'], description: 'Cho bộ 2 sò công suất cao.', sortOrder: 2 }),
  P({ sku: 'CON-DC-150', category: 'CONDENSER', tech: 'COMPRESSOR', name: 'Dàn nóng mini có quạt 12V (cho block DC)', price: 380000, powerW: 3, capacityW: 170, voltage: '12V', specs: ['Ống đồng lá nhôm', 'Quạt 12V'], description: 'Đi kèm block DC 12/24V.', sortOrder: 3 }),
  P({ sku: 'CON-WIRE-250', category: 'CONDENSER', tech: 'COMPRESSOR', name: 'Dàn nóng lưới (đối lưu tự nhiên) 250 W', price: 320000, capacityW: 250, specs: ['Ống thép mạ, lưới dây', 'Không cần quạt, êm'], description: 'Gắn sau lưng tủ 1/8 HP.', sortOrder: 4 }),
  P({ sku: 'CON-FAN-420', category: 'CONDENSER', tech: 'COMPRESSOR', name: 'Dàn nóng quạt cưỡng bức 420 W', price: 650000, powerW: 12, capacityW: 420, voltage: '220V', specs: ['Ống đồng lá nhôm', 'Quạt 220V 12 W'], description: 'Cho block 1/5 HP, gọn hơn dàn lưới.', sortOrder: 5 }),
  // Mạch điều khiển
  P({ sku: 'CTL-W1209', category: 'CONTROLLER', name: 'Mạch nhiệt W1209 + cảm biến NTC (12V)', price: 45000, powerW: 1, capacityW: 120, voltage: '12V', specs: ['Rơ-le 10A', 'Hiển thị LED', 'Cài -50 ~ 110°C'], description: 'Rẻ, đơn giản cho tủ Peltier.', sortOrder: 1 }),
  P({ sku: 'CTL-STC1000', category: 'CONTROLLER', name: 'Bộ điều khiển STC-1000 (220V)', price: 160000, powerW: 1, capacityW: 2200, voltage: '220V', specs: ['Rơ-le 10A 220V', 'Có trễ bảo vệ block 3 phút', 'Chế độ xả đá'], description: 'Chuẩn cho tủ dùng block 220V.', sortOrder: 2 }),
  P({ sku: 'CTL-ESP32', category: 'CONTROLLER', name: 'Mạch thông minh ESP32 + DS18B20 + rơ-le/MOSFET (kết nối app)', price: 320000, powerW: 2, capacityW: 360, specs: ['Wi-Fi, điều khiển qua app SmartCool', '2 cảm biến nhiệt DS18B20', 'Đo dòng điện, cảnh báo cửa mở'], description: 'Theo dõi nhiệt độ, điện năng và nhận cảnh báo trên điện thoại.', installNote: 'Cấp nguồn 5V/12V cho mạch, ngõ ra MOSFET cho tải 12V hoặc rơ-le cho tải 220V.', sortOrder: 3 }),
  // Nguồn
  P({ sku: 'PSU-12V-10A', category: 'POWER', name: 'Nguồn tổ ong 12V 10A (120 W)', price: 180000, capacityW: 120, voltage: '12V', specs: ['Vào 220V, ra 12V 10A', 'Có quạt làm mát'], sortOrder: 1 }),
  P({ sku: 'PSU-12V-20A', category: 'POWER', name: 'Nguồn tổ ong 12V 20A (240 W)', price: 290000, capacityW: 240, voltage: '12V', specs: ['Vào 220V, ra 12V 20A', 'Có quạt làm mát'], sortOrder: 2 }),
  P({ sku: 'PSU-12V-30A', category: 'POWER', name: 'Nguồn tổ ong 12V 30A (360 W)', price: 380000, capacityW: 360, voltage: '12V', specs: ['Vào 220V, ra 12V 30A'], sortOrder: 3 }),
  P({ sku: 'PSU-220-KIT', category: 'POWER', name: 'Bộ dây nguồn 220V + CB 10A + phích có tiếp địa', price: 120000, capacityW: 2200, voltage: '220V', specs: ['Dây 2×1,5 mm² + tiếp địa', 'CB chống quá tải'], sortOrder: 4 }),
  // Phụ kiện
  P({ sku: 'ACC-FAN-80', category: 'ACCESSORY', name: 'Quạt đối lưu trong tủ 12V 80 mm', price: 40000, powerW: 1.5, voltage: '12V', specs: ['Làm lạnh đều các kệ'], sortOrder: 1 }),
  P({ sku: 'ACC-LED', category: 'ACCESSORY', name: 'Đèn LED trong tủ 12V + công tắc cửa', price: 35000, powerW: 1, voltage: '12V', sortOrder: 2 }),
  P({ sku: 'ACC-GASKET', category: 'ACCESSORY', name: 'Gioăng cửa từ tính + bản lề', price: 150000, specs: ['Giảm thất thoát lạnh ~10%'], sortOrder: 3 }),
  P({ sku: 'ACC-DS18B20', category: 'ACCESSORY', name: 'Cảm biến nhiệt DS18B20 chống nước (thêm)', price: 30000, specs: ['Đo ngăn thứ hai'], sortOrder: 4 }),
];
