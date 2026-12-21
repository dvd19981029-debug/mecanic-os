const { getAuth } = require('firebase-admin/auth');
require('../config/firebaseAdmin'); // asegura que Firebase Admin este inicializado

// Origenes permitidos para llamar a la API desde un navegador o la app movil
const DEFAULT_ORIGINS = [
    'https://mecanicos.forbiddensoluciones.com',
    'https://dvd19981029-debug.github.io',
    'https://mecanic-os.onrender.com',
    'https://localhost',       // Capacitor Android
    'capacitor://localhost',   // Capacitor iOS
    'http://localhost',
    'http://localhost:3005',
    'http://127.0.0.1:3005'
];
const allowedOrigins = new Set([
    ...DEFAULT_ORIGINS,
    ...String(process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean)
]);

const corsOptions = {
    origin(origin, cb) {
        // Sin Origin: llamadas servidor a servidor (webhooks, curl). Los navegadores siempre lo envian.
        if (!origin || allowedOrigins.has(origin)) return cb(null, true);
        return cb(null, false);
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600
};

function bearerToken(req) {
    const h = req.headers.authorization || '';
    return h.startsWith('Bearer ') ? h.slice(7).trim() : '';
}

// Exige un usuario de Firebase con sesion iniciada
async function requireAuth(req, res, next) {
    const token = bearerToken(req);
    if (!token) return res.status(401).json({ success: false, message: 'Se requiere iniciar sesion.' });
    try {
        req.user = await getAuth().verifyIdToken(token);
        return next();
    } catch (e) {
        return res.status(401).json({ success: false, message: 'Sesion no valida o vencida.' });
    }
}

// Si trae token debe ser valido; si no trae, se permite (clientes anteriores). Solo para rutas que ya exigen la llave DTE del taller.
async function optionalAuth(req, res, next) {
    const token = bearerToken(req);
    if (!token) return next();
    try {
        req.user = await getAuth().verifyIdToken(token);
        return next();
    } catch (e) {
        return res.status(401).json({ success: false, message: 'Sesion no valida o vencida.' });
    }
}

// Limitador simple en memoria por IP (ventana de 1 minuto)
function rateLimit(maxPerMinute) {
    const hits = new Map();
    setInterval(() => hits.clear(), 60 * 1000).unref();
    return (req, res, next) => {
        const key = req.ip || 'x';
        const n = (hits.get(key) || 0) + 1;
        hits.set(key, n);
        if (n > maxPerMinute) {
            return res.status(429).json({ success: false, message: 'Demasiadas solicitudes. Intente de nuevo en un minuto.' });
        }
        next();
    };
}

module.exports = { corsOptions, requireAuth, optionalAuth, rateLimit };
