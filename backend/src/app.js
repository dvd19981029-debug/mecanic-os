const express = require('express');
const cors = require('cors');
const path = require('path');

const wompiRoutes = require('./routes/wompiRoutes');
const dteRoutes = require('./routes/dteRoutes');
const utilsRoutes = require('./routes/utilsRoutes');
const { corsOptions, rateLimit } = require('./middleware/security');

const app = express();
app.set('trust proxy', 1); // Render va detras de un proxy: necesario para limitar por IP real

// Middlewares globales
app.use(cors(corsOptions));
app.use('/api', rateLimit(240));
app.use('/api/log-error', (req, res, next) => (Number(req.headers['content-length'] || 0) > 102400 ? res.status(413).end() : next()));
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// Registrar rutas de la API
app.use('/api/wompi', wompiRoutes);
app.use('/api/dte', dteRoutes);
app.use('/api', utilsRoutes); // Mapea /api/log-error y /api/export/excel

// Servida de archivos estáticos del frontend
const frontendPath = path.join(__dirname, '..', '..', 'frontend');
app.use(express.static(frontendPath));

// Fallback SPA: sirve index.html para rutas no encontradas en el frontend
app.get('*any', (req, res) => {
    res.sendFile('index.html', { root: frontendPath });
});

module.exports = app;
