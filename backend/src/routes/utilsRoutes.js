const express = require('express');
const router = express.Router();
const utilsController = require('../controllers/utilsController');
const { requireAuth, rateLimit } = require('../middleware/security');

// Support both JSON parsing and plain text parsing for error logging
router.post('/log-error', rateLimit(30), express.json({ limit: '100kb' }), express.text({ type: '*/*', limit: '100kb' }), (req, res, next) => {
    if (typeof req.body === 'string') {
        try {
            req.body = JSON.parse(req.body);
        } catch (e) {
            // Keep as string if it cannot be parsed as JSON
        }
    }
    next();
}, utilsController.logError);

router.post('/export/excel', requireAuth, rateLimit(20), express.json({ limit: '25mb' }), utilsController.exportExcel);

module.exports = router;
