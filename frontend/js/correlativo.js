/**
 * Correlativo de presupuestos por taller.
 * El último número usado se guarda en db.contadores.presupuestos y NUNCA baja:
 * si un presupuesto se elimina o se rechaza, su número no se vuelve a usar.
 */

function readCounter(db) {
    const stored = parseInt(db && db.contadores && db.contadores.presupuestos) || 0;
    const budgets = (db && db.presupuestos) || [];
    const maxExisting = budgets.reduce((m, b) => Math.max(m, parseInt(b && b.Correlativo) || 0), 0);
    let last = Math.max(stored, maxExisting);
    // Primera vez en un taller con presupuestos previos sin número: continuar desde la cantidad existente
    if (last === 0 && budgets.length > 0) last = budgets.length;
    return last;
}

// Número que tendría el próximo presupuesto (no lo consume)
export function peekNextBudgetCorrelativo(db) {
    return readCounter(db) + 1;
}

// Asigna el siguiente correlativo al presupuesto (si aún no tiene) y lo consume
export function assignBudgetCorrelativo(db, budget) {
    if (!budget) return null;
    if (parseInt(budget.Correlativo) > 0) return budget.Correlativo;
    const next = readCounter(db) + 1;
    if (!db.contadores || typeof db.contadores !== 'object') db.contadores = {};
    db.contadores.presupuestos = next;
    budget.Correlativo = next;
    // Reserva el numero en la nube (evita que dos equipos usen el mismo correlativo)
    reserveBudgetCorrelativo(db, budget).catch(e => console.warn('Reserva de correlativo:', e));
    return next;
}

/**
 * Reserva el correlativo en Firestore de forma atomica.
 * - Si otro presupuesto ya sincronizado tiene ese numero, o otro equipo lo reservo antes, toma el siguiente libre.
 * - Sin conexion no puede reservar: se conserva el numero local y no se bloquea al usuario.
 */
export async function reserveBudgetCorrelativo(db, budget) {
    if (typeof dbFirestore === 'undefined' || !dbFirestore || typeof dataService === 'undefined') return;
    const uid = dataService.activeUserUid;
    if (!uid || !budget || !budget['ID Presupuesto']) return;
    const ws = dbFirestore.collection('workshops').doc(uid);
    const id = String(budget['ID Presupuesto']);
    const original = parseInt(budget.Correlativo) || 0;
    let n = original;

    for (let attempt = 0; attempt < 10 && n > 0; attempt++) {
        let taken = false;
        try {
            const same = await ws.collection('presupuestos').where('Correlativo', '==', n).get();
            taken = same.docs.some(d => d.id !== id);
            if (!taken) {
                await dbFirestore.runTransaction(async tx => {
                    const ref = ws.collection('correlativos').doc(String(n));
                    const snap = await tx.get(ref);
                    if (snap.exists && snap.data().id !== id) { taken = true; return; }
                    if (!snap.exists) tx.set(ref, { id, at: Date.now() });
                });
            }
        } catch (e) {
            return; // sin conexion u otro error: se queda el numero local
        }
        if (!taken) break;
        n = Math.max(n, readCounter(db)) + 1;
    }

    if (n !== original) {
        budget.Correlativo = n;
        if (!db.contadores || typeof db.contadores !== 'object') db.contadores = {};
        db.contadores.presupuestos = Math.max(parseInt(db.contadores.presupuestos) || 0, n);
        if (typeof showToast === 'function') showToast(`El correlativo ${original} ya estaba en uso en otro equipo; se asignó el ${n}.`, 'warning');
        dataService.save(db);
    }
}
