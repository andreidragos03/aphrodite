import express from 'express';
import { getBusiness, updateBusiness, getAllBusinesses, getSubscriptionInfo } from '../controllers/businessController';

const router = express.Router();

// Rute pentru business-uri
router.get('/', getBusiness); // Obține business-ul curent pe baza businessId din request
router.get('/all', getAllBusinesses); // Obține toate business-urile (pentru admin)
router.get('/subscription-info', getSubscriptionInfo); // Obține informațiile abonamentului

router.put('/', updateBusiness); // Actualizează business-ul curent

export default router; 