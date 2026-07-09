import express from 'express';
import { getNotifications, markNotificationAsRead } from '../controllers/notificationController';

const router = express.Router();

router.get('/:userId', getNotifications);
router.put('/:id/read', markNotificationAsRead);

export default router;
