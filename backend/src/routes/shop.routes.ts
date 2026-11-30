import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';
import { currentUserId, handle } from '../utils/http';
import { shopService } from '../services/shop.service';

// ==========================================
// /api/shop – Cửa hàng sản phẩm & linh kiện
// catalog, quote: công khai · đặt hàng / xem / hủy đơn: cần đăng nhập (JWT)
// ==========================================
const router = Router();
router.get('/catalog', handle(() => shopService.catalog()));
router.post('/quote', handle((req) => shopService.quote(req.body)));
router.get('/orders', requireAuth, handle((req) => shopService.listMine(currentUserId(req), req.query)));
router.post('/orders', requireAuth, handle((req) => shopService.create(currentUserId(req), req.body), 201));
router.post('/orders/:id/cancel', requireAuth, handle((req) => shopService.cancelMine(currentUserId(req), req.params.id)));
export default router;
