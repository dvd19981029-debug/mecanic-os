const express = require('express');
const router = express.Router();
const dteController = require('../controllers/dteController');
const { requireAuth, optionalAuth, rateLimit } = require('../middleware/security');

// Emision y consulta: ya exigen la llave DTE privada del taller en el cuerpo; el token es opcional (clientes anteriores).
router.post('/', optionalAuth, dteController.emitDte);
router.post('/test-connection', optionalAuth, dteController.testConnection);
router.post('/invalidate', optionalAuth, dteController.invalidateDte);
router.post('/retrieve', optionalAuth, dteController.retrieveDte);
router.post('/pdf', optionalAuth, dteController.downloadDtePdf);
// Envio de correos: requieren sesion de Firebase y limite de uso (evita usar el servidor como relevo de spam).
router.post('/resend-email', requireAuth, rateLimit(30), dteController.resendDteEmail);
router.post('/send-budget-email', requireAuth, rateLimit(30), dteController.sendBudgetEmail);
router.post('/send-custom-email', requireAuth, rateLimit(30), dteController.sendCustomEmail);
router.post('/incoming-webhook', rateLimit(60), dteController.receiveIncomingDte);

module.exports = router;
