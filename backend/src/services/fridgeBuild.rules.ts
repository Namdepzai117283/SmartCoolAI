// ==========================================
// TỰ BUILD TỦ LẠNH – LUẬT TƯƠNG THÍCH, GỢI Ý CẤU HÌNH, HƯỚNG DẪN LẮP
// Hàm thuần (không gọi DB) để dễ kiểm thử và dùng chung cho /check, /recommend và lúc đặt đơn.
// ==========================================

export type Category = 'COOLING' | 'CONDENSER' | 'EVAPORATOR' | 'CABINET' | 'CONTROLLER' | 'POWER' | 'ACCESSORY' | 'AC_INDOOR' | 'AC_OUTDOOR' | 'AC_PIPE';
export type Tech = 'COMPRESSOR' | 'PELTIER' | 'INVERTER' | 'NON_INVERTER' | 'ANY';
export type Device = 'FRIDGE' | 'FREEZER' | 'AIR_CONDITIONER';

export interface Part {
  id: string;
  sku: string;
  category: Category;
  tech: Tech;
  devices: Device[];
  name: string;
  brand?: string | null;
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
  acInstallFee: number;
}

// Nhãn chung của từng nhóm linh kiện (dùng ở Admin, Cửa hàng)
export const CATEGORY_INFO: Record<Category, { label: string; hint: string; multi: boolean; order: number }> = {
  CABINET: { label: 'Vỏ tủ cách nhiệt', hint: 'Quyết định dung tích và lượng nhiệt cần lấy đi', multi: false, order: 1 },
  COOLING: { label: 'Nguồn lạnh (block / sò Peltier)', hint: 'Trái tim của tủ: tạo ra công suất lạnh', multi: false, order: 2 },
  EVAPORATOR: { label: 'Dàn lạnh', hint: 'Hấp thụ nhiệt bên trong tủ', multi: false, order: 3 },
  CONDENSER: { label: 'Dàn nóng / tản nhiệt', hint: 'Thải nhiệt ra ngoài: phải tải được nhiệt lạnh + điện năng', multi: false, order: 4 },
  CONTROLLER: { label: 'Mạch điều khiển nhiệt độ', hint: 'Đo nhiệt và bật/tắt nguồn lạnh', multi: false, order: 5 },
  POWER: { label: 'Nguồn điện', hint: 'Đủ công suất cho mọi linh kiện cùng điện áp', multi: true, order: 6 },
  ACCESSORY: { label: 'Phụ kiện (không bắt buộc)', hint: 'Quạt đối lưu, đèn, cảm biến, gioăng cửa…', multi: true, order: 7 },
  AC_INDOOR: { label: 'Dàn lạnh máy lạnh (cục trong nhà)', hint: 'Thổi gió lạnh vào phòng, công suất phải đủ cho diện tích phòng', multi: false, order: 8 },
  AC_OUTDOOR: { label: 'Dàn nóng máy lạnh (cục ngoài trời)', hint: 'Chứa máy nén, phải cùng hãng, cùng công suất, cùng loại Inverter với dàn lạnh', multi: false, order: 9 },
  AC_PIPE: { label: 'Ống đồng, bảo ôn, dây điện', hint: 'Cỡ ống phải hợp với công suất máy', multi: false, order: 10 },
};

export const TECH_LABEL: Record<Tech, string> = { COMPRESSOR: 'Máy nén (block + gas)', PELTIER: 'Sò nóng lạnh Peltier', INVERTER: 'Inverter (tiết kiệm điện)', NON_INVERTER: 'Thường (không Inverter)', ANY: 'Dùng chung' };

// Mỗi loại thiết bị có danh sách mục linh kiện và nhãn riêng
type Slot = { key: Category; label: string; hint: string; multi: boolean; required: boolean };
export interface DeviceInfo {
  label: string; short: string; prefix: string; icon: string; desc: string;
  size: { kind: 'volume' | 'area'; label: string; unit: string; min: number; max: number; step: number; def: number };
  techs: Tech[];
  slots: Slot[];
}
const S = (key: Category, required: boolean, label?: string, hint?: string): Slot => ({ key, label: label ?? CATEGORY_INFO[key].label, hint: hint ?? CATEGORY_INFO[key].hint, multi: CATEGORY_INFO[key].multi, required });

export const DEVICE_INFO: Record<Device, DeviceInfo> = {
  FRIDGE: {
    label: 'Tủ lạnh', short: 'Tủ', prefix: 'TL', icon: 'fridge', desc: 'Tủ lạnh, tủ mát mini từ 30 đến 250 lít',
    size: { kind: 'volume', label: 'Dung tích mong muốn', unit: 'lít', min: 20, max: 300, step: 10, def: 50 },
    techs: ['PELTIER', 'COMPRESSOR'],
    slots: [S('CABINET', true), S('COOLING', true), S('EVAPORATOR', true), S('CONDENSER', true), S('CONTROLLER', true), S('POWER', true), S('ACCESSORY', false)],
  },
  FREEZER: {
    label: 'Tủ đông', short: 'Tủ đông', prefix: 'TD', icon: 'box', desc: 'Tủ đông -18°C trữ thịt cá, chỉ dùng máy nén',
    size: { kind: 'volume', label: 'Dung tích mong muốn', unit: 'lít', min: 50, max: 400, step: 10, def: 150 },
    techs: ['COMPRESSOR'],
    slots: [S('CABINET', true, 'Vỏ tủ đông cách nhiệt', 'Tủ đông cần lớp cách nhiệt dày, tải nhiệt cao hơn tủ lạnh khoảng 1,7 lần'), S('COOLING', true, 'Block máy nén', 'Phải xuống được -18°C trở xuống'), S('EVAPORATOR', true, 'Dàn lạnh (dàn đông)'), S('CONDENSER', true), S('CONTROLLER', true), S('POWER', true), S('ACCESSORY', false)],
  },
  AIR_CONDITIONER: {
    label: 'Máy lạnh', short: 'Máy lạnh', prefix: 'ML', icon: 'snow', desc: 'Máy lạnh treo tường: chọn dàn lạnh, dàn nóng, ống đồng theo diện tích phòng',
    size: { kind: 'area', label: 'Diện tích phòng', unit: 'm²', min: 8, max: 50, step: 1, def: 15 },
    techs: ['INVERTER', 'NON_INVERTER'],
    slots: [S('AC_INDOOR', true), S('AC_OUTDOOR', true), S('AC_PIPE', true), S('POWER', true, 'Aptomat & dây nguồn', 'Aptomat riêng cho máy lạnh, chịu được dòng của dàn nóng'), S('CONTROLLER', false, 'Điều khiển thông minh (không bắt buộc)', 'Module Wi-Fi để bật/tắt máy lạnh bằng app'), S('ACCESSORY', false, 'Phụ kiện lắp đặt (không bắt buộc)', 'Giá đỡ, ống thoát nước, bơm nước…')],
  },
};

export const BTU_PER_W = 3.412;
export const AC_W_PER_M2 = 176; // ≈ 600 BTU/m² cho phòng ở Việt Nam
export const FREEZER_LOAD = 1.7; // tủ đông -18°C tải nhiệt cao hơn tủ lạnh ~1,7 lần

export type CheckLevel = 'ok' | 'warn' | 'error';
export interface Check { level: CheckLevel; title: string; detail: string }

const r0 = (n: number) => Math.round(n);
const r2 = (n: number) => Math.round(n * 100) / 100;
const volt = (p: Part) => (p.voltage || '').toUpperCase().replace(/\s/g, '');
const btu = (w: number) => (Math.round((w * BTU_PER_W) / 100) * 100).toLocaleString('vi-VN');
const fits = (p: Part, d: Device) => !p.devices?.length || p.devices.includes(d);

export interface EvalOpts { device?: Device; areaM2?: number }

// Kiểm tra chung: đủ mục bắt buộc, mục chọn một không trùng, linh kiện đúng loại thiết bị
function baseChecks(picked: Picked[], device: Device, checks: Check[]) {
  const info = DEVICE_INFO[device];
  const by = (c: Category) => picked.filter((x) => x.part.category === c);
  const missing = info.slots.filter((s) => s.required && !by(s.key).length);
  if (missing.length) checks.push({ level: 'error', title: 'Thiếu linh kiện', detail: `Còn thiếu: ${missing.map((s) => s.label).join(', ')}.` });
  for (const s of info.slots) if (!s.multi && by(s.key).length > 1) checks.push({ level: 'error', title: `Chỉ chọn một ${s.label.toLowerCase()}`, detail: 'Mục này chỉ lắp được một linh kiện.' });
  const wrong = picked.filter((x) => !fits(x.part, device) || !info.slots.some((s) => s.key === x.part.category));
  if (wrong.length) checks.push({ level: 'error', title: `Linh kiện không dùng cho ${info.label.toLowerCase()}`, detail: `${wrong.map((x) => x.part.name).join(', ')}: hãy bỏ ra hoặc chọn loại khác.` });
}

// Điện áp + nguồn đủ công suất (dùng chung cho mọi thiết bị)
function powerChecks(picked: Picked[], checks: Check[], unit: string) {
  const powers = picked.filter((x) => x.part.category === 'POWER').map((x) => x.part);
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
    if (!supply) checks.push({ level: 'error', title: `Thiếu ${unit} ${v}`, detail: `Có ${r0(load)} W linh kiện chạy điện ${v} nhưng chưa chọn ${unit} ${v}.` });
    else if (supply < load) checks.push({ level: 'error', title: `${unit[0].toUpperCase() + unit.slice(1)} ${v} quá tải`, detail: `Tải ${r0(load)} W > ${unit} chịu ${r0(supply)} W.` });
    else if (supply < load * 1.2) checks.push({ level: 'warn', title: `${unit[0].toUpperCase() + unit.slice(1)} ${v} sát tải`, detail: `Tải ${r0(load)} W / ${unit} ${r0(supply)} W: nên dư ít nhất 20%.` });
    else checks.push({ level: 'ok', title: `${unit[0].toUpperCase() + unit.slice(1)} ${v} đủ`, detail: `Tải ${r0(load)} W / ${unit} ${r0(supply)} W.` });
  }
  const unusedPower = powers.filter((p) => !loadByVolt[volt(p)]);
  if (unusedPower.length) checks.push({ level: 'warn', title: `${unit[0].toUpperCase() + unit.slice(1)} thừa`, detail: `${unusedPower.map((p) => p.name).join(', ')}: không có linh kiện nào dùng điện áp này.` });
}

const sortChecks = (c: Check[]) => c.sort((a, b) => ['error', 'warn', 'ok'].indexOf(a.level) - ['error', 'warn', 'ok'].indexOf(b.level));

// Đánh giá một cấu hình: thông số + danh sách kiểm tra tương thích + chi phí
export function evaluate(picked: Picked[], mode: 'ASSEMBLED' | 'DIY', fees: Fees, opts: EvalOpts = {}) {
  const device: Device = opts.device ?? 'FRIDGE';
  return device === 'AIR_CONDITIONER' ? evaluateAC(picked, mode, fees, opts.areaM2 ?? DEVICE_INFO.AIR_CONDITIONER.size.def) : evaluateFridge(picked, mode, fees, device);
}

function evaluateFridge(picked: Picked[], mode: 'ASSEMBLED' | 'DIY', fees: Fees, device: Device) {
  const checks: Check[] = [];
  const freezer = device === 'FREEZER';
  const by = (c: Category) => picked.filter((x) => x.part.category === c);
  const one = (c: Category) => by(c)[0]?.part;

  const cabinet = one('CABINET');
  const cooling = one('COOLING');
  const evaporator = one('EVAPORATOR');
  const condenser = one('CONDENSER');
  const controller = one('CONTROLLER');

  // 1. Đủ linh kiện, đúng loại thiết bị
  baseChecks(picked, device, checks);

  // 2. Cùng công nghệ làm lạnh
  const tech: Tech = cooling?.tech && cooling.tech !== 'ANY' ? cooling.tech : 'ANY';
  if (tech !== 'ANY') {
    const wrong = picked.filter((x) => x.part.tech !== 'ANY' && x.part.tech !== tech);
    if (wrong.length) checks.push({ level: 'error', title: 'Sai công nghệ làm lạnh', detail: `${wrong.map((x) => x.part.name).join(', ')} dành cho ${TECH_LABEL[wrong[0].part.tech]}, không dùng với ${TECH_LABEL[tech]}.` });
  }
  if (freezer && tech === 'PELTIER') checks.push({ level: 'error', title: 'Sò Peltier không làm đông được', detail: 'Tủ đông cần xuống -18°C, chỉ block máy nén làm được.' });
  if (freezer && cooling && cooling.minTempC != null && cooling.minTempC > -18) checks.push({ level: 'error', title: 'Block không đủ lạnh sâu', detail: `${cooling.name} chỉ xuống ${cooling.minTempC}°C, tủ đông cần -18°C trở xuống.` });

  const heatLoadW = (cabinet?.capacityW ?? 0) * (freezer ? FREEZER_LOAD : 1);
  const coolingW = cooling?.capacityW ?? 0;
  const ratio = heatLoadW > 0 ? coolingW / heatLoadW : 0;

  // 3. Công suất lạnh so với tải nhiệt của vỏ tủ
  if (cabinet && cooling) {
    const what = freezer ? 'tải nhiệt khi làm đông' : 'tải nhiệt';
    if (ratio < 0.8) checks.push({ level: 'error', title: freezer ? 'Không đủ đông' : 'Không đủ lạnh', detail: `Nguồn lạnh ${r0(coolingW)} W < ${what} ${r0(heatLoadW)} W của vỏ tủ. Chọn block mạnh hơn hoặc vỏ nhỏ hơn.` });
    else if (ratio < 1) checks.push({ level: 'warn', title: 'Hơi yếu', detail: `Công suất lạnh chỉ bằng ${r0(ratio * 100)}% ${what}: tủ sẽ chạy liên tục và lâu ${freezer ? 'đông' : 'lạnh'}.` });
    else if (ratio > 3) checks.push({ level: 'warn', title: 'Dư công suất', detail: `Nguồn lạnh mạnh gấp ${r2(ratio)} lần nhu cầu: tốn tiền mua và đóng/ngắt nhiều.` });
    else checks.push({ level: 'ok', title: 'Đủ công suất lạnh', detail: `${r0(coolingW)} W lạnh cho ${what} ${r0(heatLoadW)} W (dư ${r0((ratio - 1) * 100)}%).` });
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
  powerChecks(picked, checks, 'nguồn');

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
  const duty = cooling ? Math.min(1, Math.max(tech === 'PELTIER' ? 0.6 : freezer ? 0.4 : 0.25, ratio ? 1 / ratio : 1)) : 0;
  const kwhPerDay = r2((totalPowerW * duty * 24) / 1000);
  const monthlyCost = r0((kwhPerDay * 30 * fees.electricPrice) / 1000) * 1000;
  const estTempC = cooling && cooling.minTempC != null ? r0(cooling.minTempC + Math.max(0, 1 - ratio) * 25) : null;
  const usage = estTempC == null ? null : freezer
    ? (estTempC <= -18 ? 'Tủ đông -18°C, trữ thịt cá lâu dài' : estTempC <= -10 ? 'Chỉ đông mềm, chưa đủ -18°C' : 'Không đủ làm đông')
    : (estTempC <= -15 ? 'Làm được cả tủ lạnh lẫn tủ đông' : estTempC <= 8 ? 'Tủ lạnh (ngăn mát 3–8°C)' : 'Tủ mát đồ uống');

  const partsCost = picked.reduce((s, x) => s + x.part.price * x.quantity, 0);
  const assemblyFee = mode === 'ASSEMBLED' ? fees.assemblyFee : 0;
  const gasFee = tech === 'COMPRESSOR' ? fees.gasService : 0;
  const shippingFee = mode === 'ASSEMBLED' ? fees.shippingAssembled : fees.shippingParts;
  const totalCost = partsCost + assemblyFee + gasFee + shippingFee;

  const ok = !checks.some((c) => c.level === 'error');
  return {
    ok,
    device,
    tech,
    checks: sortChecks(checks),
    specs: { device, volumeLiters: volume, heatLoadW: r0(heatLoadW), coolingW: r0(coolingW), coolingRatio: r2(ratio), totalPowerW: r0(totalPowerW), dutyPercent: r0(duty * 100), kwhPerDay, monthlyCost, estTempC, usage },
    cost: { partsCost, assemblyFee, gasFee, shippingFee, totalCost },
  };
}

// ---------- Máy lạnh: dàn lạnh + dàn nóng + ống đồng theo diện tích phòng ----------
function evaluateAC(picked: Picked[], mode: 'ASSEMBLED' | 'DIY', fees: Fees, areaM2: number) {
  const checks: Check[] = [];
  const one = (c: Category) => picked.find((x) => x.part.category === c)?.part;
  const indoor = one('AC_INDOOR');
  const outdoor = one('AC_OUTDOOR');
  const pipe = one('AC_PIPE');

  baseChecks(picked, 'AIR_CONDITIONER', checks);

  // 1. Dàn lạnh và dàn nóng phải là một cặp: cùng hãng, cùng công suất, cùng loại Inverter
  const tech: Tech = (outdoor?.tech && outdoor.tech !== 'ANY' ? outdoor.tech : indoor?.tech && indoor.tech !== 'ANY' ? indoor.tech : 'ANY');
  if (indoor && outdoor) {
    const bi = (indoor.brand || '').toLowerCase(), bo = (outdoor.brand || '').toLowerCase();
    if (bi && bo && bi !== bo) checks.push({ level: 'error', title: 'Dàn lạnh và dàn nóng khác hãng', detail: `${indoor.brand} và ${outdoor.brand} dùng bo mạch, giao tiếp khác nhau nên không chạy cùng nhau. Chọn cùng hãng.` });
    if (indoor.tech !== 'ANY' && outdoor.tech !== 'ANY' && indoor.tech !== outdoor.tech) checks.push({ level: 'error', title: 'Không cùng loại Inverter', detail: `Dàn lạnh ${TECH_LABEL[indoor.tech]} nhưng dàn nóng ${TECH_LABEL[outdoor.tech]}.` });
    const ci = indoor.capacityW ?? 0, co = outdoor.capacityW ?? 0;
    if (ci && co && Math.abs(ci - co) / Math.max(ci, co) > 0.1) checks.push({ level: 'error', title: 'Lệch công suất hai cục', detail: `Dàn lạnh ${btu(ci)} BTU nhưng dàn nóng ${btu(co)} BTU. Hai cục phải cùng công suất.` });
    else if (ci && co && !checks.some((c) => c.level === 'error' && /hãng|Inverter/.test(c.title))) checks.push({ level: 'ok', title: 'Dàn lạnh và dàn nóng cùng bộ', detail: `Cùng hãng ${indoor.brand || ''}, cùng ${btu(co)} BTU, ${TECH_LABEL[tech]}.` });
  }

  // 2. Công suất so với diện tích phòng
  const heatLoadW = areaM2 * AC_W_PER_M2;
  const coolingW = Math.min(indoor?.capacityW ?? Infinity, outdoor?.capacityW ?? Infinity);
  const cw = Number.isFinite(coolingW) ? coolingW : 0;
  const ratio = heatLoadW > 0 ? cw / heatLoadW : 0;
  if (cw) {
    if (ratio < 0.8) checks.push({ level: 'error', title: 'Máy quá yếu cho phòng', detail: `Phòng ${areaM2} m² cần khoảng ${btu(heatLoadW)} BTU, máy chỉ ${btu(cw)} BTU: chạy mãi không mát, hao điện.` });
    else if (ratio < 0.95) checks.push({ level: 'warn', title: 'Hơi yếu', detail: `Máy ${btu(cw)} BTU so với nhu cầu ${btu(heatLoadW)} BTU: phòng nắng nóng sẽ lâu mát.` });
    else if (ratio > 1.8) checks.push({ level: 'warn', title: 'Dư công suất', detail: `Máy ${btu(cw)} BTU mạnh gấp ${r2(ratio)} lần nhu cầu phòng ${areaM2} m²: tốn tiền mua, máy thường dễ đóng/ngắt liên tục.` });
    else checks.push({ level: 'ok', title: 'Đủ công suất cho phòng', detail: `${btu(cw)} BTU cho phòng ${areaM2} m² (cần khoảng ${btu(heatLoadW)} BTU).` });
  }

  // 3. Cỡ ống đồng
  if (pipe && cw) {
    const cap = pipe.capacityW ?? 0;
    if (cap < cw * 0.95) checks.push({ level: 'error', title: 'Ống đồng quá nhỏ', detail: `${pipe.name} chỉ dùng cho máy đến ${btu(cap)} BTU, máy đang chọn ${btu(cw)} BTU: thiếu gas, máy nén quá tải.` });
    else if (cap > cw * 1.6) checks.push({ level: 'warn', title: 'Ống đồng to hơn cần thiết', detail: `Ống cho máy ${btu(cap)} BTU, máy chỉ ${btu(cw)} BTU: dầu khó hồi về máy nén. Nên chọn đúng cỡ.` });
    else checks.push({ level: 'ok', title: 'Ống đồng đúng cỡ', detail: `${pipe.name} hợp với máy ${btu(cw)} BTU.` });
  }

  // 4. Aptomat chịu được dòng của máy
  powerChecks(picked, checks, 'aptomat');

  if (mode === 'DIY') checks.push({ level: 'warn', title: 'Máy lạnh nên để thợ lắp', detail: 'Lắp máy lạnh cần khoan tường, treo dàn nóng trên cao, hút chân không bằng bơm chuyên dụng. Tự lắp sai dễ xì gas, mất bảo hành.' });

  const totalPowerW = picked.filter((x) => x.part.category !== 'POWER').reduce((s, x) => s + x.part.powerW * x.quantity, 0);
  const hours = 8; // dùng trung bình 8 giờ/ngày
  const duty = cw ? Math.min(1, Math.max(0.4, (tech === 'INVERTER' ? 0.6 : 0.85) / (ratio || 1))) : 0;
  const kwhPerDay = r2((totalPowerW * duty * hours) / 1000);
  const monthlyCost = r0((kwhPerDay * 30 * fees.electricPrice) / 1000) * 1000;
  const estTempC = cw ? r0(25 + Math.max(0, 1 - ratio) * 15) : null;
  const usage = estTempC == null ? null : estTempC <= 26 ? `Phòng ${areaM2} m² mát 25–26°C sau 10–15 phút` : `Phòng ${areaM2} m² chỉ xuống khoảng ${estTempC}°C`;

  const partsCost = picked.reduce((s, x) => s + x.part.price * x.quantity, 0);
  const assemblyFee = mode === 'ASSEMBLED' ? fees.acInstallFee : 0;
  const gasFee = 0;
  const shippingFee = mode === 'ASSEMBLED' ? fees.shippingAssembled : fees.shippingParts;
  const totalCost = partsCost + assemblyFee + shippingFee;
  const hp = cw ? Math.round((cw * BTU_PER_W) / 9000 * 2) / 2 : 0;

  const ok = !checks.some((c) => c.level === 'error');
  return {
    ok,
    device: 'AIR_CONDITIONER' as Device,
    tech,
    checks: sortChecks(checks),
    specs: { device: 'AIR_CONDITIONER', areaM2, volumeLiters: 0, heatLoadW: r0(heatLoadW), coolingW: r0(cw), coolingBtu: r0(cw * BTU_PER_W), hp, coolingRatio: r2(ratio), totalPowerW: r0(totalPowerW), dutyPercent: r0(duty * 100), kwhPerDay, monthlyCost, estTempC, usage },
    cost: { partsCost, assemblyFee, gasFee, shippingFee, totalCost },
  };
}

// Gợi ý cấu hình rẻ nhất mà vẫn tương thích
export function recommend(catalog: Part[], want: { device?: Device; volume?: number; area?: number; tech?: Tech | null; smart?: boolean }) {
  const device: Device = want.device ?? 'FRIDGE';
  const list = catalog.filter((p) => fits(p, device));
  return device === 'AIR_CONDITIONER' ? recommendAC(list, want.area ?? DEVICE_INFO.AIR_CONDITIONER.size.def, want.tech, want.smart) : recommendFridge(list, device, want.volume ?? DEVICE_INFO[device].size.def, want.tech, want.smart);
}

const cheapest = (list: Part[]) => [...list].sort((a, b) => a.price - b.price)[0];
const pickCap = (list: Part[], need: number) => cheapest(list.filter((p) => (p.capacityW ?? 0) >= need)) ?? [...list].sort((a, b) => (b.capacityW ?? 0) - (a.capacityW ?? 0))[0];
function pickPowers(catalog: Part[], chosen: Part[]) {
  const loadByVolt: Record<string, number> = {};
  for (const p of chosen) if (p.powerW && volt(p)) loadByVolt[volt(p)] = (loadByVolt[volt(p)] || 0) + p.powerW;
  return Object.entries(loadByVolt).map(([v, w]) => pickCap(catalog.filter((p) => p.category === 'POWER' && volt(p) === v), w * 1.25)).filter(Boolean) as Part[];
}

function recommendFridge(catalog: Part[], device: Device, volume: number, wantTech?: Tech | null, smartWanted?: boolean) {
  const freezer = device === 'FREEZER';
  const tech: Tech = freezer ? 'COMPRESSOR' : wantTech === 'PELTIER' || wantTech === 'COMPRESSOR' ? wantTech : volume <= 50 ? 'PELTIER' : 'COMPRESSOR';
  const ok = (p: Part) => p.tech === 'ANY' || p.tech === tech;
  const of = (c: Category) => catalog.filter((p) => p.category === c && ok(p));

  const allCab = of('CABINET').sort((a, b) => (a.volumeLiters ?? 0) - (b.volumeLiters ?? 0));
  // Tủ đông: ưu tiên vỏ tủ đông chuyên dụng (cách nhiệt dày) nếu có
  const fzCab = allCab.filter((p) => p.devices?.length === 1 && p.devices[0] === 'FREEZER');
  const cabinets = freezer && fzCab.length ? fzCab : allCab;
  const cabinet = cabinets.find((p) => (p.volumeLiters ?? 0) >= volume) ?? cabinets[cabinets.length - 1];
  const load = (cabinet?.capacityW ?? 0) * (freezer ? FREEZER_LOAD : 1);

  const coolings = of('COOLING').filter((p) => !freezer || p.minTempC == null || p.minTempC <= -18);
  const cooling = pickCap(coolings, load * 1.1);
  const q = cooling?.capacityW ?? 0;
  const evaporator = pickCap(of('EVAPORATOR'), q * 0.9);
  const condenser = pickCap(of('CONDENSER'), q + (cooling?.powerW ?? 0));

  const controllers = of('CONTROLLER').filter((p) => !cooling || !p.capacityW || p.capacityW >= cooling.powerW);
  const smart = controllers.filter((p) => /esp32|wifi|app/i.test(p.name));
  const sameVolt = controllers.filter((p) => !p.voltage || !cooling?.voltage || volt(p) === volt(cooling));
  const controller = (smartWanted && smart.length ? cheapest(smart) : undefined) ?? cheapest(sameVolt) ?? cheapest(controllers);

  const chosen = [cabinet, cooling, evaporator, condenser, controller].filter(Boolean) as Part[];
  const powers = pickPowers(catalog, chosen);
  return { device, tech, items: [...chosen, ...powers].map((p) => ({ componentId: p.id, quantity: 1 })) };
}

function recommendAC(catalog: Part[], area: number, wantTech?: Tech | null, smartWanted?: boolean) {
  const tech: Tech = wantTech === 'NON_INVERTER' ? 'NON_INVERTER' : 'INVERTER';
  const need = area * AC_W_PER_M2;
  const of = (c: Category, t?: Tech) => catalog.filter((p) => p.category === c && (!t || p.tech === 'ANY' || p.tech === t));
  // Chọn cặp dàn lạnh + dàn nóng rẻ nhất (cùng hãng, cùng công suất) đủ cho phòng
  const pairsOf = (t: Tech) => {
    const out: { i: Part; o: Part; cap: number; price: number }[] = [];
    for (const i of of('AC_INDOOR', t)) for (const o of of('AC_OUTDOOR', t)) {
      const ci = i.capacityW ?? 0, co = o.capacityW ?? 0;
      if ((i.brand || '').toLowerCase() !== (o.brand || '').toLowerCase() || !ci || Math.abs(ci - co) / Math.max(ci, co) > 0.1) continue;
      out.push({ i, o, cap: Math.min(ci, co), price: i.price + o.price });
    }
    return out;
  };
  const pref = pairsOf(tech), other = pairsOf(tech === 'INVERTER' ? 'NON_INVERTER' : 'INVERTER');
  const enough = (l: typeof pref) => l.filter((p) => p.cap >= need * 0.95).sort((a, b) => a.price - b.price)[0];
  // Ưu tiên loại khách chọn; nếu loại đó không có máy đủ lớn thì lấy loại còn lại
  const pair = enough(pref) ?? enough(other) ?? [...pref, ...other].sort((a, b) => b.cap - a.cap)[0];
  const chosen: Part[] = [];
  if (pair) {
    chosen.push(pair.i, pair.o);
    const pipe = pickCap(of('AC_PIPE'), pair.cap * 0.95);
    if (pipe) chosen.push(pipe);
  }
  if (smartWanted) { const s = cheapest(of('CONTROLLER')); if (s) chosen.push(s); }
  const powers = pickPowers(catalog, chosen);
  return { device: 'AIR_CONDITIONER' as Device, tech: pair ? (pair.o.tech === 'ANY' ? tech : pair.o.tech) : tech, items: [...chosen, ...powers].map((p) => ({ componentId: p.id, quantity: 1 })) };
}

// ---------- Hướng dẫn lắp đặt ----------
export interface GuideStep { title: string; detail: string; warn?: string }

const COMMON_SAFETY = [
  'Rút điện trước khi đấu nối, kiểm tra lại bằng bút thử điện.',
  'Dùng dây điện đúng tiết diện, có cầu chì hoặc CB bảo vệ, vỏ kim loại phải nối đất.',
  'Không chạy thử khi chưa gắn tản nhiệt mặt nóng: sò/block có thể hỏng trong vài giây.',
];

export const GUIDES: Record<'PELTIER' | 'COMPRESSOR' | 'AC', { title: string; time: string; level: string; tools: string[]; safety: string[]; steps: GuideStep[] }> = {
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
  AC: {
    title: 'Lắp máy lạnh treo tường (dàn lạnh + dàn nóng)',
    time: '2 – 3 giờ',
    level: 'Khó – nên để thợ lắp',
    tools: ['Khoan bê tông + mũi khoét Ø65 mm', 'Thước thủy, ke, tắc kê nở', 'Bộ loe ống đồng, dao cắt ống, cờ lê lực', 'Bơm hút chân không + đồng hồ gas', 'Băng keo quấn ống, ống thoát nước'],
    safety: ['Dùng aptomat riêng cho máy lạnh, dây đúng tiết diện, vỏ dàn nóng nối đất.', 'Lắp dàn nóng trên cao phải đeo dây an toàn, giá đỡ bắt chắc vào tường chịu lực.', 'Gas R32 dễ cháy nhẹ: không hàn, không dùng lửa gần chỗ mở van gas.'],
    steps: [
      { title: 'Chọn vị trí', detail: 'Dàn lạnh cách trần ≥ 15 cm, không thổi thẳng vào giường. Dàn nóng nơi thoáng, tránh nắng gắt, cách tường ≥ 30 cm, càng gần dàn lạnh càng tốt (ống ngắn ít hao gas).' },
      { title: 'Treo dàn lạnh', detail: 'Bắt tấm treo bằng thước thủy, nghiêng nhẹ về phía thoát nước. Khoan lỗ Ø65 mm dốc ra ngoài 5–10° để nước không chảy ngược.' },
      { title: 'Lắp giá đỡ và dàn nóng', detail: 'Bắt giá đỡ bằng tắc kê sắt, đặt dàn nóng lên đệm cao su chống rung, siết ốc chân.' },
      { title: 'Đi ống đồng, dây điện, ống nước', detail: 'Loe đầu ống đúng cỡ (6/10, 6/12…), siết rắc-co bằng cờ lê lực. Quấn chung ống gas, dây điện, ống nước bằng băng keo, ống nước luôn ở dưới cùng.', warn: 'Không gập ống đồng, mỗi chỗ uốn phải tròn đều. Ống bẹp làm máy kém lạnh, hỏng máy nén.' },
      { title: 'Hút chân không', detail: 'Nối bơm vào van dịch vụ, hút ≥ 15 phút đến -76 cmHg, khóa van chờ 5 phút xem kim có tụt không (kiểm tra rò).', warn: 'Bỏ qua bước này thì hơi ẩm còn trong ống, máy nhanh hỏng và mất bảo hành.' },
      { title: 'Mở van gas và đấu điện', detail: 'Mở van lỏng rồi van hơi của dàn nóng. Đấu dây theo sơ đồ trên nắp (1-2-3-tiếp địa), cấp nguồn qua aptomat riêng.' },
      { title: 'Chạy thử', detail: 'Bật Cool 18°C trong 20 phút: gió dàn lạnh phải lạnh rõ, ống hơi đọng sương, nước thoát đều ra ngoài. Đo dòng dàn nóng so với tem máy.' },
      { title: 'Kết nối app (nếu có module Wi-Fi)', detail: 'Cắm module, kết nối Wi-Fi, thêm máy lạnh vào SmartCool AI để hẹn giờ, theo dõi điện năng và nhắc vệ sinh lưới lọc.' },
    ],
  },
};

// ---------- Danh mục linh kiện mặc định (tự nạp khi bảng còn trống) ----------
type Seed = Omit<Part, 'id'> & { brand: string; specs: string[]; description: string; installNote?: string; stock: number; sortOrder: number };
const P = (s: Partial<Seed> & Pick<Seed, 'sku' | 'category' | 'name' | 'price'>): Seed => ({
  devices: s.category.startsWith('AC_') ? ['AIR_CONDITIONER'] : s.tech === 'PELTIER' ? ['FRIDGE'] : ['FRIDGE', 'FREEZER'],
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
  // Tủ đông (thêm 12/2026)
  P({ sku: 'CAB-FZ-150', category: 'CABINET', name: 'Vỏ tủ đông nằm 150 lít, nắp trên', price: 2900000, volumeLiters: 150, capacityW: 70, devices: ['FREEZER'], specs: ['Foam PU dày 8 cm', 'Nắp kính lùa / nắp dày', 'Lòng nhôm dễ vệ sinh'], description: 'Kiểu tủ đông nằm của quán, cách nhiệt dày hơn tủ lạnh.', sortOrder: 6 }),
  P({ sku: 'CAB-FZ-300', category: 'CABINET', name: 'Vỏ tủ đông nằm 300 lít, 2 nắp', price: 4600000, volumeLiters: 300, capacityW: 115, devices: ['FREEZER'], specs: ['Foam PU dày 8 cm', '2 nắp mở độc lập', 'Bánh xe di chuyển'], description: 'Cho quán ăn, cửa hàng trữ thịt cá, kem.', sortOrder: 7 }),
  P({ sku: 'CMP-1-4HP', category: 'COOLING', tech: 'COMPRESSOR', name: 'Block máy nén 1/4 HP gas R600a (tủ đông)', brand: 'Embraco', price: 2150000, powerW: 190, capacityW: 310, voltage: '220V', minTempC: -30, specs: ['220V – 50Hz', 'Gas R600a', 'Xuống tới -30°C'], description: 'Cho tủ đông 200–400 lít.', sortOrder: 6 }),
  P({ sku: 'EVA-FZ-320', category: 'EVAPORATOR', tech: 'COMPRESSOR', name: 'Dàn đông ống đồng âm vách 320 W', price: 690000, capacityW: 320, devices: ['FREEZER'], specs: ['Ống đồng quấn quanh lòng tủ', 'Làm đông đều 4 vách'], description: 'Kiểu dàn của tủ đông nằm, đông nhanh, ít đóng tuyết cục.', sortOrder: 5 }),
  P({ sku: 'CON-FAN-600', category: 'CONDENSER', tech: 'COMPRESSOR', name: 'Dàn nóng quạt cưỡng bức 600 W', price: 820000, powerW: 15, capacityW: 600, voltage: '220V', specs: ['Ống đồng lá nhôm', 'Quạt 220V 15 W'], description: 'Cho block 1/4 HP của tủ đông lớn.', sortOrder: 6 }),
  // Máy lạnh: dàn lạnh + dàn nóng phải cùng hãng, cùng công suất, cùng loại Inverter
  P({ sku: 'ACI-DK-09', category: 'AC_INDOOR', tech: 'INVERTER', name: 'Dàn lạnh Daikin 1 HP Inverter (9.000 BTU)', brand: 'Daikin', price: 3900000, powerW: 30, capacityW: 2640, voltage: '220V', specs: ['9.000 BTU', 'Gas R32', 'Độ ồn 21 dB'], description: 'Cho phòng dưới 15 m².', sortOrder: 1 }),
  P({ sku: 'ACI-DK-12', category: 'AC_INDOOR', tech: 'INVERTER', name: 'Dàn lạnh Daikin 1.5 HP Inverter (12.000 BTU)', brand: 'Daikin', price: 4900000, powerW: 35, capacityW: 3520, voltage: '220V', specs: ['12.000 BTU', 'Gas R32', 'Độ ồn 22 dB'], description: 'Cho phòng 15–20 m².', sortOrder: 2 }),
  P({ sku: 'ACI-DK-18', category: 'AC_INDOOR', tech: 'INVERTER', name: 'Dàn lạnh Daikin 2 HP Inverter (18.000 BTU)', brand: 'Daikin', price: 7400000, powerW: 45, capacityW: 5280, voltage: '220V', specs: ['18.000 BTU', 'Gas R32'], description: 'Cho phòng 20–30 m².', sortOrder: 3 }),
  P({ sku: 'ACI-CS-09', category: 'AC_INDOOR', tech: 'NON_INVERTER', name: 'Dàn lạnh Casper 1 HP thường (9.000 BTU)', brand: 'Casper', price: 2300000, powerW: 30, capacityW: 2640, voltage: '220V', specs: ['9.000 BTU', 'Gas R32', 'Không Inverter'], description: 'Giá rẻ, hợp phòng dùng ít giờ.', sortOrder: 4 }),
  P({ sku: 'ACI-CS-12', category: 'AC_INDOOR', tech: 'NON_INVERTER', name: 'Dàn lạnh Casper 1.5 HP thường (12.000 BTU)', brand: 'Casper', price: 2900000, powerW: 35, capacityW: 3520, voltage: '220V', specs: ['12.000 BTU', 'Gas R32', 'Không Inverter'], sortOrder: 5 }),
  P({ sku: 'ACI-CS-24', category: 'AC_INDOOR', tech: 'NON_INVERTER', name: 'Dàn lạnh Casper 2.5 HP thường (24.000 BTU)', brand: 'Casper', price: 5200000, powerW: 60, capacityW: 7030, voltage: '220V', specs: ['24.000 BTU', 'Gas R32'], description: 'Cho phòng khách 30–40 m².', sortOrder: 6 }),
  P({ sku: 'ACO-DK-09', category: 'AC_OUTDOOR', tech: 'INVERTER', name: 'Dàn nóng Daikin 1 HP Inverter', brand: 'Daikin', price: 5200000, powerW: 700, capacityW: 2640, voltage: '220V', specs: ['Máy nén Swing Inverter', 'Gas R32 nạp sẵn cho 7,5 m ống'], sortOrder: 1 }),
  P({ sku: 'ACO-DK-12', category: 'AC_OUTDOOR', tech: 'INVERTER', name: 'Dàn nóng Daikin 1.5 HP Inverter', brand: 'Daikin', price: 6300000, powerW: 980, capacityW: 3520, voltage: '220V', specs: ['Máy nén Swing Inverter', 'Gas R32 nạp sẵn cho 7,5 m ống'], sortOrder: 2 }),
  P({ sku: 'ACO-DK-18', category: 'AC_OUTDOOR', tech: 'INVERTER', name: 'Dàn nóng Daikin 2 HP Inverter', brand: 'Daikin', price: 9300000, powerW: 1500, capacityW: 5280, voltage: '220V', specs: ['Máy nén Swing Inverter', 'Gas R32'], sortOrder: 3 }),
  P({ sku: 'ACO-CS-09', category: 'AC_OUTDOOR', tech: 'NON_INVERTER', name: 'Dàn nóng Casper 1 HP thường', brand: 'Casper', price: 3100000, powerW: 820, capacityW: 2640, voltage: '220V', specs: ['Máy nén Rotary', 'Gas R32'], sortOrder: 4 }),
  P({ sku: 'ACO-CS-12', category: 'AC_OUTDOOR', tech: 'NON_INVERTER', name: 'Dàn nóng Casper 1.5 HP thường', brand: 'Casper', price: 3800000, powerW: 1100, capacityW: 3520, voltage: '220V', specs: ['Máy nén Rotary', 'Gas R32'], sortOrder: 5 }),
  P({ sku: 'ACO-CS-24', category: 'AC_OUTDOOR', tech: 'NON_INVERTER', name: 'Dàn nóng Casper 2.5 HP thường', brand: 'Casper', price: 6900000, powerW: 2200, capacityW: 7030, voltage: '220V', specs: ['Máy nén Rotary', 'Gas R32'], sortOrder: 6 }),
  P({ sku: 'PIPE-610-3', category: 'AC_PIPE', name: 'Bộ ống đồng 6/10 dài 3 m + bảo ôn + dây điện', price: 450000, capacityW: 3520, specs: ['Ống Ø6 – Ø10 mm', 'Dùng cho máy 9.000 – 12.000 BTU'], sortOrder: 1 }),
  P({ sku: 'PIPE-612-5', category: 'AC_PIPE', name: 'Bộ ống đồng 6/12 dài 5 m + bảo ôn + dây điện', price: 850000, capacityW: 5280, specs: ['Ống Ø6 – Ø12 mm', 'Dùng cho máy 18.000 BTU'], sortOrder: 2 }),
  P({ sku: 'PIPE-616-5', category: 'AC_PIPE', name: 'Bộ ống đồng 6/16 dài 5 m + bảo ôn + dây điện', price: 1050000, capacityW: 7030, specs: ['Ống Ø6 – Ø16 mm', 'Dùng cho máy 24.000 BTU'], sortOrder: 3 }),
  P({ sku: 'CB-AC-16A', category: 'POWER', name: 'Aptomat 16A + dây 2,5 mm² 10 m (máy lạnh)', price: 280000, capacityW: 3500, voltage: '220V', devices: ['AIR_CONDITIONER'], specs: ['CB 1 pha 16A', 'Dây đồng 2,5 mm²'], description: 'Cho máy 1 – 1.5 HP.', sortOrder: 5 }),
  P({ sku: 'CB-AC-25A', category: 'POWER', name: 'Aptomat 25A + dây 4 mm² 10 m (máy lạnh)', price: 450000, capacityW: 5500, voltage: '220V', devices: ['AIR_CONDITIONER'], specs: ['CB 1 pha 25A', 'Dây đồng 4 mm²'], description: 'Cho máy 2 – 2.5 HP.', sortOrder: 6 }),
  P({ sku: 'CTL-AC-WIFI', category: 'CONTROLLER', name: 'Module Wi-Fi điều khiển máy lạnh qua app', price: 290000, devices: ['AIR_CONDITIONER'], specs: ['Hồng ngoại + Wi-Fi', 'Hẹn giờ, xem nhiệt độ phòng trên app SmartCool'], sortOrder: 4 }),
  P({ sku: 'ACC-AC-BRACKET', category: 'ACCESSORY', name: 'Giá đỡ dàn nóng inox', price: 220000, devices: ['AIR_CONDITIONER'], specs: ['Inox 304', 'Chịu tải 120 kg'], sortOrder: 5 }),
  P({ sku: 'ACC-AC-DRAIN', category: 'ACCESSORY', name: 'Ống thoát nước mềm 5 m', price: 60000, devices: ['AIR_CONDITIONER'], sortOrder: 6 }),
  P({ sku: 'ACC-AC-PUMP', category: 'ACCESSORY', name: 'Bơm thoát nước mini cho dàn lạnh', price: 450000, powerW: 15, voltage: '220V', devices: ['AIR_CONDITIONER'], specs: ['Dùng khi không đi ống nước dốc được'], sortOrder: 7 }),
];
