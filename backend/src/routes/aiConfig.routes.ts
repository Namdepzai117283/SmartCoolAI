import { Router } from 'express';
import { handle } from '../utils/http';
import { aiConfigService } from '../services/aiConfig.service';

// /api/ai-config – link LM Studio dùng chung
// GET: công khai (web mọi thiết bị đọc).  PUT: máy LM Studio gửi link mới, cần header X-LM-Key.
const router = Router();
router.get('/', handle(() => aiConfigService.get()));
router.put('/', handle((req) => aiConfigService.push(req.headers['x-lm-key'], req.body)));
export default router;
