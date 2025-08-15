import { Router } from 'express';
import { authenticate } from '../middlewares/auth';

const router = Router();

router.get('/', authenticate, (req, res) => {
  res.json({ success: true, data: [], message: 'Maintenances route - implement controller' });
});

export default router;
