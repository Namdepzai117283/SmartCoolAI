# SmartCool AI

Trợ lý điện lạnh thông minh – đồ án môn **Lập Trình Di Động**.

| Thư mục | Nội dung |
|---|---|
| `index.html` | Giao diện mới (bản thiết kế web, mở trực tiếp bằng trình duyệt) |
| `backend/` | **API**: Express + Prisma + PostgreSQL + JWT – [backend/README.md](backend/README.md) |
| `client/` | Web React + Vite |
| `mobile/` | App điện thoại Expo / React Native |
| `docs/DATABASE_SERVER.md` | Cài database (local / Neon) và host server (Render) |
| `DEFENSE_GUIDE.md` | Ôn bảo vệ: phân lớp, luồng request, CRUD, JWT, database |

## Chạy nhanh backend

```bash
docker compose up -d          # hoặc dùng PostgreSQL cài sẵn trên Windows
cd backend
copy .env.example .env        # macOS/Linux: cp
npm install
npm run db:deploy && npm run db:seed
npm run dev                   # http://localhost:5000/api/health
```

Windows: bấm đúp `backend/CHAY-BACKEND.cmd`.

Tài khoản mẫu: `admin@smartcool.vn / Admin@123456` · `demo@smartcool.vn / Demo@123456`

**Trang quản trị**: chạy backend rồi mở `http://localhost:5000/admin` (nhân viên: `kho@`, `cskh@`, `ktv.hung@smartcool.vn` / `Staff@123456`). Đăng nhập Google: đặt `GOOGLE_CLIENT_ID` (xem `docs/DATABASE_SERVER.md` mục 5).

## Tự build tủ lạnh

Trang web `#build` cho khách tự chọn linh kiện như build PC: vỏ tủ, nguồn lạnh (block máy nén / sò Peltier), dàn lạnh, dàn nóng, mạch điều khiển, nguồn điện, phụ kiện.

- **Tủ lạnh cá nhân hóa**: khách chọn cấu hình, kỹ thuật viên lắp ráp, chạy thử rồi giao tận nhà.
- **Tự lắp (DIY)**: gợi ý linh kiện theo dung tích, giao linh kiện kèm hướng dẫn lắp từng bước.
- Server kiểm tra tương thích (`backend/src/services/fridgeBuild.rules.ts`): công suất lạnh ≥ tải nhiệt vỏ tủ, dàn nóng thải được nhiệt lạnh + điện, nguồn đủ tải theo điện áp, đúng công nghệ; tính tổng công suất điện, kWh/ngày, tiền điện/tháng và giá.
- Admin: trang **Linh kiện tủ lạnh** (thêm/sửa giá, thông số) và **Đơn build tủ lạnh** (xác nhận, gán kỹ thuật viên, cập nhật trạng thái). Phí lắp ráp, giao hàng, nạp gas sửa ở **Cấu hình**.
- API: `GET /api/fridge-components`, `POST /api/fridge-builds/check`, `GET /api/fridge-builds/recommend?volume=50`, `GET /api/fridge-builds/guide?tech=PELTIER`, `POST /api/fridge-builds` (JWT), `GET|PATCH /api/admin/fridge-builds`.
- Lần chạy đầu server tự nạp 30 linh kiện mẫu nếu bảng còn trống.
- Trang có 4 tab giống app build PC: **Build** (kèm bảng "Giá linh kiện hôm nay"), **Quét linh kiện** (camera hoặc ảnh → LM Studio Vision đọc tem, gợi ý linh kiện tương đương đang bán, thêm thẳng vào cấu hình), **Tư vấn AI** (chat với LM Studio, AI chỉ dùng linh kiện có trong cửa hàng, bấm "Áp dụng" để đưa cấu hình vào Build; nếu chưa kết nối LM Studio thì gợi ý theo quy tắc của server) và **Đã lưu** (cấu hình/đơn của tài khoản, mở lại, xóa, hủy).
- LM Studio được trình duyệt gọi trực tiếp: mở LM Studio → Developer → Start Server, bật **Enable CORS**, tải model có hỗ trợ ảnh (vd `qwen3-vl-8b`). Địa chỉ và tên model đổi ở mục **Cài đặt AI (LM Studio)** cuối trang (mặc định `http://localhost:1234`).
