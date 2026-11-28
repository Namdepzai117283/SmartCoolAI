import { Router } from 'express';
import { optionalAuth, requireAuth, requirePermission } from '../middlewares/auth.middleware';
import { currentUserId, handle, isAdmin, actorOf } from '../utils/http';
import { fridgeBuildService, fridgeComponentService } from '../services/fridgeBuild.service';

// ==========================================
// /api/fridge-components – Linh kiện tủ lạnh
// GET: công khai (nhân viên có token thấy cả linh kiện đã ẩn)
// POST / PATCH / DELETE: quyền catalog:write (Super Admin, Quản lý kho)
// ==========================================
export const fridgeComponentRoutes = Router();
const requireCatalog = requirePermission('catalog:write');
fridgeComponentRoutes.get('/', optionalAuth, handle((req) => fridgeComponentService.list(req.query, isAdmin(req))));
fridgeComponentRoutes.post('/', requireAuth, requireCatalog, handle((req) => fridgeComponentService.create(actorOf(req), req.body), 201));
fridgeComponentRoutes.patch('/:id', requireAuth, requireCatalog, handle((req) => fridgeComponentService.update(actorOf(req), req.params.id, req.body)));
fridgeComponentRoutes.delete('/:id', requireAuth, requireCatalog, handle((req) => fridgeComponentService.remove(actorOf(req), req.params.id)));

// ==========================================
// /api/fridge-builds – Cấu hình / đơn build tủ lạnh của khách
// check, recommend, guide: công khai (chưa đăng nhập vẫn thử được)
// ==========================================
export const fridgeBuildRoutes = Router();
fridgeBuildRoutes.post('/check', handle((req) => fridgeBuildService.check(req.body)));
fridgeBuildRoutes.get('/recommend', handle((req) => fridgeBuildService.recommend(req.query)));
fridgeBuildRoutes.get('/guide', handle(async (req) => fridgeBuildService.guide(req.query)));
fridgeBuildRoutes.get('/', requireAuth, handle((req) => fridgeBuildService.listMine(currentUserId(req), req.query)));
fridgeBuildRoutes.post('/', requireAuth, handle((req) => fridgeBuildService.create(currentUserId(req), req.body), 201));
fridgeBuildRoutes.get('/:id', requireAuth, handle((req) => fridgeBuildService.getMine(currentUserId(req), req.params.id)));
fridgeBuildRoutes.post('/:id/cancel', requireAuth, handle((req) => fridgeBuildService.cancelMine(currentUserId(req), req.params.id)));
