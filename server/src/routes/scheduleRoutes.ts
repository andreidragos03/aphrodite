import express from 'express';
import { getSchedule, updateSchedule } from '../controllers/scheduleController';

const router = express.Router();

router.get('/', getSchedule);
router.post('/', updateSchedule);

export default router;
