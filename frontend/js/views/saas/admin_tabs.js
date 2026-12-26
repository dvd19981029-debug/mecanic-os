import { safe } from '../../../app.js?v=102';
import { showToast, escapeHtml } from '../../utils.js?v=95';

export function renderRequestsTab(ctx = {}) {
    const { solicitudes = [] } = ctx;
    if (solicitudes.length === 0) {
        return `
            <div style="text-align:center; padding:3rem; color:var(--text-secondary);">
                <div style="font-size:3rem; margin-bottom:1rem; opacity:0.5;"><i class="fa-solid fa-folder-open"></i></div>
                <p>No hay solicitudes de registro registradas en este momento.</p>
            </div>
        `;
    }
    return `
        <div class="glass-card" style="padding:1.5rem;">
            <h3 style="font-family:'Outfit', sans-serif; font-size:1.25rem; margin-bottom:1rem; color:var(--text-primary);">Historial de Solicitudes</h3>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>Fecha</th>
                            <th>Taller</th>
                            <th>Contacto / Propietario</th>
                            <th>NIT / NRC</th>
                            <th>Estado</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${safe(solicitudes.map(s => {
                            let badgeColor = 'badge-warning';
                            if (s.status === 'aprobado' || s.status === 'active') badgeColor = 'badge-success';
                            if (s.status === 'rechazado') badgeColor = 'badge-danger';
                            
                            return `
                                <tr>
                                    <td>${new Date(s.createdAt).toLocaleDateString()}</td>
                                    <td>
                                        <strong>${s.nombre}</strong><br>
                                        <small style="color:var(--text-muted);">${s.giro}</small><br>
                                        <small style="color:var(--text-muted); font-size:0.75rem;">${s.direccion}</small>
                                    </td>
                                    <td>
                                        <strong>${s.propietario}</strong><br>
                                        <small style="color:var(--text-muted);">${s.correo}</small><br>
                                        <small style="color:var(--text-muted); font-size:0.75rem;">TEL: ${s.telefono}</small>
                                    </td>
                                    <td>
                                        <small>NIT: ${s.nit}</small><br>
                                        <small>NRC: ${s.nrc}</small>
                                    </td>
                                    <td><span class="badge-tag ${badgeColor}">${s.status.toUpperCase()}</span></td>
                                    <td>
                                        <div style="display:flex; align-items:center; gap:0.5rem;">
                                            ${s.status === 'pendiente' 
                                                ? `
                                                    <button class="btn btn-primary btn-approve-saas" data-id="${s.id}" style="padding:0.3rem 0.6rem; font-size:0.75rem;"><i class="fa-solid fa-circle-check"></i> Aprobar</button>
                                                    <button class="btn btn-secondary btn-reject-saas" data-id="${s.id}" style="padding:0.3rem 0.6rem; font-size:0.75rem; color:var(--danger); border-color:var(--danger);"><i class="fa-solid fa-circle-xmark"></i> Rechazar</button>
                                                ` 
                                                : `<span style="font-size:0.8rem; color:var(--text-muted); margin-right:0.25rem;">Procesado</span>`}
                                            <button class="btn btn-secondary btn-delete-saas" data-id="${s.id}" style="padding:0.3rem 0.6rem; font-size:0.75rem; color:var(--danger); border-color:var(--danger); background:transparent; display:flex; align-items:center; justify-content:center;" title="Eliminar Solicitud">
                                                <i class="fa-solid fa-trash-can"></i>
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            `;
                        }).join(''))}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

export function renderSubscriptionsTab(ctx = {}) {
    const { db = {}, solicitudes = [] } = ctx;
    const approvedClients = solicitudes.filter(s => s.status === 'aprobado' || s.status === 'active');
    
    return `
        <div class="glass-card" style="padding:1.5rem;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem;">
                <h3 style="font-family:'Outfit', sans-serif; font-size:1.25rem; color:var(--text-primary); margin:0;">Registro de Clientes y Suscripciones Negociadas</h3>
                <button id="btn-man-register-saas" class="btn btn-primary" style="padding:0.5rem 1rem;"><i class="fa-solid fa-square-plus"></i> Registrar Taller Manualmente</button>
            </div>
            
            ${safe(approvedClients.length === 0 ? `
                <div style="text-align:center; padding:3rem; color:var(--text-secondary);">
                    <div style="font-size:3rem; margin-bottom:1rem; opacity:0.5;"><i class="fa-solid fa-user-xmark"></i></div>
                    <p>No hay clientes o talleres activos aprobados en este momento.</p>
                </div>
            ` : `
                <div class="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Taller / Cliente</th>
                                <th>Contacto</th>
                                <th>Plan Contratado</th>
                                <th>Cuota Mensual</th>
                                <th>Estado</th>
                                <th>Renovación</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${approvedClients.map(c => {
                                const plan = c.plan || 'Pro';
                                const price = c.precio_mensual || 75.00;
                                const status = c.suscripcion_status || 'activo';
                                const nextPay = c.proximo_pago ? new Date(c.proximo_pago).toLocaleDateString() : 'N/A';
                                
                                let badgeColor = 'badge-success';
                                if (status === 'suspendido') badgeColor = 'badge-danger';
                                if (status === 'demo') badgeColor = 'badge-warning';
                                
                                const isCurrent = db.saas_state.workshopData && db.saas_state.workshopData.id === c.id;
                                
                                return `
                                    <tr style="${isCurrent ? 'background:rgba(99, 102, 241, 0.05); border-left:3px solid var(--primary);' : ''}">
                                        <td>
                                            <strong>${c.nombre}</strong> ${isCurrent ? '<span style="font-size:0.7rem; background:var(--primary); color:white; padding:1px 5px; border-radius:3px; margin-left:5px;">ACTIVO EN SESIÓN</span>' : ''}<br>
                                            <small style="color:var(--text-muted);">${c.giro}</small><br>
                                            <small style="color:var(--text-muted); font-size:0.75rem;">${c.direccion}</small>
                                            ${c.idEnlace ? `<br><span class="badge-tag badge-info" style="font-size:0.7rem; padding:2px 6px; margin-top:4px; display:inline-block;"><i class="fa-solid fa-link"></i> Wompi Link: ${c.idEnlace}</span>` : ''}
                                        </td>
                                        <td>
                                            <strong>${c.propietario}</strong><br>
                                            <small style="color:var(--text-muted);">${c.correo}</small><br>
                                            <small style="color:var(--text-muted); font-size:0.75rem;">TEL: ${c.telefono}</small>
                                        </td>
                                        <td>
                                            <strong style="color:var(--primary);">${plan.toUpperCase()}</strong>
                                        </td>
                                        <td>
                                            <strong style="font-size:1rem; color:var(--text-primary);">$${price.toFixed(2)}</strong>
                                        </td>
                                        <td><span class="badge-tag ${badgeColor}">${status.toUpperCase()}</span></td>
                                        <td>
                                            <span style="${c.proximo_pago && c.proximo_pago < Date.now() ? 'color:var(--danger); font-weight:bold;' : 'color:var(--text-primary);'}">
                                                ${nextPay}
                                            </span>
                                            ${c.proximo_pago && c.proximo_pago < Date.now() ? '<br><small style="color:var(--danger);">VENCIDO</small>' : ''}
                                        </td>
                                        <td>
                                            <button class="btn btn-primary btn-view-saas-details" data-id="${c.id}" style="padding:0.4rem 0.8rem; font-size:0.8rem; border-radius:6px; display:inline-flex; align-items:center; gap:6px;">
                                                <i class="fa-solid fa-folder-open"></i> Ver Detalles
                                            </button>
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `)}
        </div>
    `;
}

export function renderPaymentsTab(ctx = {}) {
    const { payments = [] } = ctx;
    if (payments.length === 0) {
        return `
            <div style="text-align:center; padding:3rem; color:var(--text-secondary);">
                <div style="font-size:3rem; margin-bottom:1rem; opacity:0.5;"><i class="fa-solid fa-receipt"></i></div>
                <p>No se han registrado pagos en el historial.</p>
            </div>
        `;
    }
    
    return `
        <div class="glass-card" style="padding:1.5rem;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem;">
                <h3 style="font-family:'Outfit', sans-serif; font-size:1.25rem; color:var(--text-primary); margin:0;">Registro de Cobros Recibidos</h3>
            </div>
            
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>Fecha Recibo</th>
                            <th>Taller / Cliente</th>
                            <th>Plan</th>
                            <th>N° Comprobante</th>
                            <th>Método de Pago</th>
                            <th>Monto Recaudado</th>
                            <th>Estado</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${safe(payments.slice().sort((a,b) => b.fecha - a.fecha).map(p => `
                            <tr>
                                <td>${new Date(p.fecha).toLocaleDateString()}</td>
                                <td><strong>${p.workshopName}</strong></td>
                                <td><span style="font-size:0.75rem; background:rgba(99, 102, 241, 0.1); color:var(--primary); padding:2px 6px; border-radius:3px; font-weight:bold;">${p.plan}</span></td>
                                <td><code style="font-family:monospace; font-size:0.9rem;">${p.factura}</code></td>
                                <td>${p.metodo}</td>
                                <td><strong style="color:var(--success); font-size:0.95rem;">$${Number(p.monto).toFixed(2)}</strong></td>
                                <td>
                                    <span class="badge-tag badge-success">${p.estado.toUpperCase()}</span>
                                    ${p.dte ? `
                                    <span style="font-size:0.7rem; background:rgba(46, 204, 113, 0.1); color:#2ecc71; padding:2px 6px; border-radius:3px; font-weight:bold; margin-left:0.25rem; white-space:nowrap;" title="Factura Electrónica Certificada (MH)">
                                        <i class="fa-solid fa-circle-check"></i> DTE MH
                                    </span>
                                    ` : ''}
                                </td>
                                <td>
                                    <button class="btn btn-secondary btn-view-saas-receipt" data-id="${p.id}" style="padding:0.3rem 0.6rem; font-size:0.75rem;"><i class="fa-solid fa-receipt"></i> Ver Recibo</button>
                                    ${p.dte ? `
                                    <a href="${p.dte.mhDteUrl}" target="_blank" class="btn btn-secondary" style="padding:0.3rem 0.6rem; font-size:0.75rem; border-color:#2ecc71; color:#2ecc71; text-decoration:none; margin-left:0.25rem; display:inline-flex; align-items:center; gap:0.25rem;"><i class="fa-solid fa-cloud-arrow-down"></i> PDF MH</a>
                                    ` : ''}
                                </td>
                            </tr>
                        `).join(''))}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

export function renderMetricsTab(ctx = {}) {
    const { solicitudes = [], payments = [] } = ctx;
    const approvedClients = solicitudes.filter(s => s.status === 'aprobado' || s.status === 'active');
    const activeClients = approvedClients.filter(c => c.suscripcion_status === 'activo' || c.suscripcion_status === 'demo');
    const suspendedClients = approvedClients.filter(c => c.suscripcion_status === 'suspendido');
    
    // Calculate MRR
    const mrr = activeClients.reduce((sum, c) => sum + (c.precio_mensual || 75.00), 0);
    // Total collected
    const totalCollected = payments.reduce((sum, p) => sum + Number(p.monto), 0);
    // ARPU
    const arpu = activeClients.length > 0 ? (mrr / activeClients.length) : 0;
    // Churn Rate
    const churnRate = approvedClients.length > 0 ? ((suspendedClients.length / approvedClients.length) * 100) : 0;
    
    // Count payment methods share
    const paymentMethods = payments.reduce((acc, p) => {
        const m = p.metodo || 'Tarjeta de Crédito (Online)';
        const cleanMethod = m.includes('Tarjeta') ? 'Tarjeta de Crédito' : (m.includes('Transferencia') ? 'Transferencia' : (m.includes('Chivo') ? 'Bitcoin / Chivo' : 'Efectivo/Otros'));
        acc[cleanMethod] = (acc[cleanMethod] || 0) + Number(p.monto);
        return acc;
    }, {});
    
    return `
        <div class="saas-metrics-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem; margin-bottom: 2rem;">
            <div class="metric-card-saas primary">
                <span class="metric-label">MRR (Recurrente Mensual)</span>
                <div class="metric-val">$${mrr.toFixed(2)}</div>
                <small style="color:var(--text-muted); font-size:0.75rem;">Suma de cuotas mensuales activas</small>
            </div>
            <div class="metric-card-saas success">
                <span class="metric-label">Recaudación Histórica</span>
                <div class="metric-val">$${totalCollected.toFixed(2)}</div>
                <small style="color:var(--text-muted); font-size:0.75rem;">${payments.length} facturas cobradas</small>
            </div>
            <div class="metric-card-saas warning">
                <span class="metric-label">ARPU (Ingreso Medio)</span>
                <div class="metric-val">$${arpu.toFixed(2)}</div>
                <small style="color:var(--text-muted); font-size:0.75rem;">Ingreso promedio por taller</small>
            </div>
            <div class="metric-card-saas danger">
                <span class="metric-label">Tasa de Churn (Suspensión)</span>
                <div class="metric-val">${churnRate.toFixed(1)}%</div>
                <small style="color:var(--text-muted); font-size:0.75rem;">${suspendedClients.length} de ${approvedClients.length} talleres suspendidos</small>
            </div>
        </div>
        
        <!-- Estado del Sistema y Límites de Google Cloud -->
        <div class="glass-card" style="padding:1.5rem; margin-bottom:2rem;">
            <h3 style="font-family:'Outfit', sans-serif; font-size:1.2rem; color:var(--text-primary); margin-bottom:1.25rem; display:flex; align-items:center; gap:0.5rem;">
                <i class="fa-solid fa-server" style="color:var(--primary);"></i> Estado del Sistema y Límites de Google Cloud
            </h3>
            
            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:1.5rem;">
                <!-- Conectividad -->
                <div style="background:rgba(255,255,255,0.02); border:1px solid var(--border-color); padding:1.25rem; border-radius:8px;">
                    <h4 style="font-size:0.9rem; margin-bottom:1rem; color:var(--text-secondary); border-bottom:1px solid var(--border-color); padding-bottom:0.5rem; font-family:'Outfit', sans-serif;">Canales de Comunicación</h4>
                    <div style="display:flex; flex-direction:column; gap:0.75rem;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <span style="font-size:0.8rem; color:var(--text-muted);">Base de Datos Central (GCP):</span>
                            <span id="saas-perf-db-status" style="font-size:0.75rem; padding:2px 8px; border-radius:10px; font-weight:bold; display:flex; align-items:center; gap:4px;">
                                <span class="dot" style="width:8px; height:8px; border-radius:50%; display:inline-block;"></span>
                                <span>Cargando...</span>
                            </span>
                        </div>
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <span style="font-size:0.8rem; color:var(--text-muted);">Respaldo Local (IndexedDB):</span>
                            <span style="font-size:0.75rem; padding:2px 8px; border-radius:10px; font-weight:bold; background:rgba(46, 204, 113, 0.15); color:#2ecc71; display:flex; align-items:center; gap:4px;">
                                <span class="dot" style="background:#2ecc71; width:8px; height:8px; border-radius:50%; display:inline-block;"></span>
                                <span>ACTIVO</span>
                            </span>
                        </div>
                    </div>
                </div>
                
                <!-- Límites de Operaciones -->
                <div style="background:rgba(255,255,255,0.02); border:1px solid var(--border-color); padding:1.25rem; border-radius:8px; grid-column: span 1;">
                    <h4 style="font-size:0.9rem; margin-bottom:1rem; color:var(--text-secondary); border-bottom:1px solid var(--border-color); padding-bottom:0.5rem; font-family:'Outfit', sans-serif; display:flex; justify-content:space-between; align-items:center;">
                        <span>Consumo Diario (Google Cloud Quotas)</span>
                    </h4>
                    <div style="display:flex; flex-direction:column; gap:0.85rem;" id="saas-quota-progress-container">
                        <span style="font-size:0.8rem; color:var(--text-muted);">Cargando cuotas en tiempo real...</span>
                    </div>
                </div>
            </div>
        </div>
        
        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:1.5rem; margin-top:1.5rem;">
            <!-- Chart 1: Participación de MRR -->
            <div class="glass-card" style="padding:1.5rem;">
                <h3 style="font-family:'Outfit', sans-serif; font-size:1.1rem; margin-bottom:1.5rem; color:var(--text-primary);">Participación de MRR por Taller</h3>
                
                <div style="display:flex; flex-wrap:wrap; gap:1.5rem; justify-content:space-around; align-items:center;">
                    <div style="text-align:center;">
                        <svg width="130" height="130" viewBox="0 0 200 200" style="transform: rotate(-90deg);">
                            <circle r="70" cx="100" cy="100" fill="transparent" stroke="var(--border-color)" stroke-width="20"></circle>
                            <!-- Circle segments representing MRR portion -->
                            <circle r="70" cx="100" cy="100" fill="transparent" stroke="var(--primary)" stroke-width="20" stroke-dasharray="240 440" stroke-dashoffset="0"></circle>
                            <circle r="70" cx="100" cy="100" fill="transparent" stroke="var(--success)" stroke-width="20" stroke-dasharray="150 440" stroke-dashoffset="-240"></circle>
                            <circle r="70" cx="100" cy="100" fill="transparent" stroke="var(--warning)" stroke-width="20" stroke-dasharray="50 440" stroke-dashoffset="-390"></circle>
                        </svg>
                        <div style="margin-top:0.5rem; font-size:0.75rem; color:var(--text-muted);">Cuotas Activas</div>
                    </div>
                    
                    <div style="flex:1; min-width:180px; display:flex; flex-direction:column; gap:0.75rem; max-height:150px; overflow-y:auto;">
                        ${safe(activeClients.length === 0 ? '<p style="font-size:0.8rem; color:var(--text-muted);">No hay talleres activos</p>' : activeClients.map((c, idx) => {
                            const share = mrr > 0 ? (((c.precio_mensual || 75.00) / mrr) * 100) : 0;
                            const colors = ['var(--primary)', 'var(--success)', 'var(--warning)', 'var(--danger)', '#6366f1', '#a855f7', '#ec4899'];
                            const color = colors[idx % colors.length];
                            return `
                                <div>
                                    <div style="display:flex; justify-content:space-between; font-size:0.75rem; margin-bottom:0.2rem;">
                                        <span style="font-weight:600; color:var(--text-primary);">${c.nombre}</span>
                                        <span>$${(c.precio_mensual || 75.00).toFixed(0)} (${share.toFixed(0)}%)</span>
                                    </div>
                                    <div style="height:5px; background:var(--border-color); border-radius:3px; overflow:hidden;">
                                        <div style="width:${share}%; height:100%; background:${color}; border-radius:3px;"></div>
                                    </div>
                                </div>
                            `;
                        }).join(''))}
                    </div>
                </div>
            </div>
            
            <!-- Chart 2: Canales de Cobro -->
            <div class="glass-card" style="padding:1.5rem;">
                <h3 style="font-family:'Outfit', sans-serif; font-size:1.1rem; margin-bottom:1.5rem; color:var(--text-primary);">Volumen de Venta por Método de Pago</h3>
                <div style="display:flex; flex-direction:column; gap:1rem;">
                    ${safe(Object.keys(paymentMethods).length === 0 ? '<p style="font-size:0.8rem; color:var(--text-muted); text-align:center; padding:2rem;">No hay cobros registrados</p>' : Object.entries(paymentMethods).map(([method, amount]) => {
                        const pct = totalCollected > 0 ? ((amount / totalCollected) * 100) : 0;
                        let color = 'var(--primary)';
                        if (method.includes('Tarjeta')) color = 'var(--primary)';
                        else if (method.includes('Transferencia')) color = 'var(--success)';
                        else if (method.includes('Bitcoin')) color = 'var(--warning)';
                        else color = 'var(--text-muted)';
                        
                        return `
                            <div>
                                <div style="display:flex; justify-content:space-between; font-size:0.8rem; margin-bottom:0.25rem;">
                                    <span style="font-weight:600; color:var(--text-primary);"><i class="fa-solid fa-money-bill-transfer" style="margin-right:0.4rem; color:${color};"></i> ${method}</span>
                                    <span><strong>$${amount.toFixed(2)}</strong> (${pct.toFixed(0)}%)</span>
                                </div>
                                <div style="height:6px; background:var(--border-color); border-radius:3px; overflow:hidden;">
                                    <div style="width:${pct}%; height:100%; background:${color}; border-radius:3px;"></div>
                                </div>
                            </div>
                        `;
                    }).join(''))}
                </div>
            </div>
        </div>
    `;
}

export function renderLandingAnalyticsTab(ctx = {}) {
    const { onRefresh } = ctx;
    const timeFrame = window.saasAnalyticsTimeframe || 'all';

    setTimeout(async () => {
        const summaryContainer = document.getElementById('saas-analytics-content');
        if (!summaryContainer) return;

        try {
            const data = await dataService.saas.getAnalyticsSummary(window.saasAnalyticsTimeframe || 'all');
            
            const formatTime = (ts) => {
                const d = new Date(ts);
                return d.toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit' }) + ' (' + d.toLocaleDateString('es-SV') + ')';
            };

            const targetBadge = (t) => {
                if (t === 'pricing_lifetime') return '<span class="badge" style="background:rgba(16, 185, 129, 0.2); color:var(--success); border:1px solid rgba(16, 185, 129, 0.4);"><i class="fa-solid fa-gem"></i> Vitalicia $600</span>';
                if (t === 'pricing_monthly') return '<span class="badge" style="background:rgba(99, 102, 241, 0.2); color:var(--primary); border:1px solid rgba(99, 102, 241, 0.4);"><i class="fa-solid fa-calendar"></i> Mensual $50</span>';
                if (t === 'register_cta') return '<span class="badge" style="background:rgba(245, 158, 11, 0.2); color:var(--warning); border:1px solid rgba(245, 158, 11, 0.4);"><i class="fa-solid fa-rocket"></i> Clic Registro</span>';
                if (t === 'login_cta') return '<span class="badge" style="background:rgba(255, 255, 255, 0.08); color:var(--text-primary); border:1px solid var(--border-color);"><i class="fa-solid fa-right-to-bracket"></i> Login</span>';
                if (t === 'landing_view') return '<span class="badge" style="background:rgba(6, 182, 212, 0.2); color:var(--cyan); border:1px solid rgba(6, 182, 212, 0.4);"><i class="fa-solid fa-eye"></i> Vista Landing</span>';
                return `<span class="badge" style="background:rgba(255,255,255,0.05); color:var(--text-muted);">${escapeHtml(t)}</span>`;
            };

            summaryContainer.innerHTML = `
                <!-- Metric Cards -->
                <div class="saas-metrics-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem; margin-bottom: 2rem;">
                    <div class="metric-card-saas primary">
                        <span class="metric-label"><i class="fa-solid fa-eye"></i> Visitas a la Landing</span>
                        <div class="metric-val">${data.totalViews}</div>
                        <small style="color:var(--text-muted); font-size:0.75rem;">${data.uniqueSessions} visitantes únicos</small>
                    </div>
                    <div class="metric-card-saas success">
                        <span class="metric-label"><i class="fa-solid fa-gem"></i> Clics en Vitalicia ($600)</span>
                        <div class="metric-val">${data.pricingLifetimeClicks}</div>
                        <small style="color:var(--text-muted); font-size:0.75rem;">Interés de compra definitiva</small>
                    </div>
                    <div class="metric-card-saas warning">
                        <span class="metric-label"><i class="fa-solid fa-calendar"></i> Clics en Mensual ($50)</span>
                        <div class="metric-val">${data.pricingMonthlyClicks}</div>
                        <small style="color:var(--text-muted); font-size:0.75rem;">Interés de suscripción mensual</small>
                    </div>
                    <div class="metric-card-saas danger">
                        <span class="metric-label"><i class="fa-solid fa-bolt"></i> Conversión a Registro</span>
                        <div class="metric-val">${data.conversionRate}%</div>
                        <small style="color:var(--text-muted); font-size:0.75rem;">${data.registerClicks} clics en botones de registro</small>
                    </div>
                </div>

                <!-- Distribución & Interacción -->
                <div style="display:grid; grid-template-columns: 1fr 1fr; gap:1.5rem; margin-bottom:2rem;">
                    <!-- Preferencia de Planes -->
                    <div class="glass-card" style="padding:1.5rem;">
                        <h3 style="font-family:'Outfit', sans-serif; font-size:1.1rem; margin-bottom:1.25rem; color:var(--text-primary); display:flex; align-items:center; gap:0.5rem;">
                            <i class="fa-solid fa-scale-balanced" style="color:var(--primary);"></i> Interés Comercial: Vitalicia vs Mensual
                        </h3>
                        <div style="display:flex; flex-direction:column; gap:1.25rem;">
                            <div>
                                <div style="display:flex; justify-content:space-between; font-size:0.85rem; margin-bottom:0.4rem;">
                                    <span style="font-weight:700; color:var(--success);"><i class="fa-solid fa-gem"></i> Licencia Vitalicia ($600 Pago Único)</span>
                                    <strong>${data.pricingLifetimeClicks} clics</strong>
                                </div>
                                <div style="height:10px; background:rgba(255,255,255,0.05); border-radius:5px; overflow:hidden;">
                                    <div style="width:${(data.pricingLifetimeClicks + data.pricingMonthlyClicks) > 0 ? ((data.pricingLifetimeClicks / (data.pricingLifetimeClicks + data.pricingMonthlyClicks)) * 100) : 0}%; height:100%; background:var(--success); border-radius:5px;"></div>
                                </div>
                            </div>

                            <div>
                                <div style="display:flex; justify-content:space-between; font-size:0.85rem; margin-bottom:0.4rem;">
                                    <span style="font-weight:700; color:var(--primary);"><i class="fa-solid fa-calendar"></i> Licencia Mensual ($50/mes)</span>
                                    <strong>${data.pricingMonthlyClicks} clics</strong>
                                </div>
                                <div style="height:10px; background:rgba(255,255,255,0.05); border-radius:5px; overflow:hidden;">
                                    <div style="width:${(data.pricingLifetimeClicks + data.pricingMonthlyClicks) > 0 ? ((data.pricingMonthlyClicks / (data.pricingLifetimeClicks + data.pricingMonthlyClicks)) * 100) : 0}%; height:100%; background:var(--primary); border-radius:5px;"></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Dispositivos de los Prospectos -->
                    <div class="glass-card" style="padding:1.5rem;">
                        <h3 style="font-family:'Outfit', sans-serif; font-size:1.1rem; margin-bottom:1.25rem; color:var(--text-primary); display:flex; align-items:center; gap:0.5rem;">
                            <i class="fa-solid fa-mobile-screen-button" style="color:var(--cyan);"></i> Dispositivos de Visitantes
                        </h3>
                        <div style="display:flex; flex-direction:column; gap:1rem;">
                            ${Object.entries(data.devices).length === 0 ? '<p style="color:var(--text-muted); font-size:0.85rem;">Esperando visitas...</p>' : Object.entries(data.devices).map(([dev, count]) => {
                                const totalD = Object.values(data.devices).reduce((a, b) => a + b, 0);
                                const pct = totalD > 0 ? ((count / totalD) * 100).toFixed(0) : 0;
                                const icon = dev === 'Móvil' ? 'fa-mobile-screen' : (dev === 'Tablet' ? 'fa-tablet-screen-button' : 'fa-laptop');
                                return `
                                    <div>
                                        <div style="display:flex; justify-content:space-between; font-size:0.85rem; margin-bottom:0.3rem;">
                                            <span><i class="fa-solid ${icon}" style="margin-right:0.4rem; color:var(--cyan);"></i> ${dev}</span>
                                            <strong>${count} (${pct}%)</strong>
                                        </div>
                                        <div style="height:6px; background:rgba(255,255,255,0.05); border-radius:3px; overflow:hidden;">
                                            <div style="width:${pct}%; height:100%; background:var(--cyan); border-radius:3px;"></div>
                                        </div>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </div>
                </div>

                <!-- Log en Vivo de Actividad -->
                <div class="glass-card" style="padding:1.5rem;">
                    <h3 style="font-family:'Outfit', sans-serif; font-size:1.1rem; margin-bottom:1rem; color:var(--text-primary); display:flex; justify-content:space-between; align-items:center;">
                        <span><i class="fa-solid fa-satellite-dish" style="color:var(--warning);"></i> Registro de Actividad Reciente</span>
                        <small style="font-size:0.75rem; color:var(--text-muted); font-weight:normal;">Últimos 30 eventos</small>
                    </h3>
                    <div style="overflow-x:auto;">
                        <table style="width:100%; border-collapse:collapse; font-size:0.82rem; text-align:left;">
                            <thead>
                                <tr style="border-bottom:1px solid var(--border-color); color:var(--text-muted);">
                                    <th style="padding:0.6rem 0.5rem;">Hora / Fecha</th>
                                    <th style="padding:0.6rem 0.5rem;">Evento / Acción</th>
                                    <th style="padding:0.6rem 0.5rem;">Detalle del Clic</th>
                                    <th style="padding:0.6rem 0.5rem;">Dispositivo</th>
                                    <th style="padding:0.6rem 0.5rem;">Pantalla</th>
                                    <th style="padding:0.6rem 0.5rem;">Origen</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${data.recentEvents.length === 0 ? `
                                    <tr><td colspan="6" style="text-align:center; padding:2rem; color:var(--text-muted);">No hay eventos de telemetría registrados en este período.</td></tr>
                                ` : data.recentEvents.map(ev => `
                                    <tr style="border-bottom:1px solid rgba(255,255,255,0.03);">
                                        <td style="padding:0.6rem 0.5rem; color:var(--text-secondary); white-space:nowrap;">${formatTime(ev.timestamp)}</td>
                                        <td style="padding:0.6rem 0.5rem;">${targetBadge(ev.target || ev.type)}</td>
                                        <td style="padding:0.6rem 0.5rem; font-weight:600; color:var(--text-primary);">${escapeHtml(ev.label || ev.type)}</td>
                                        <td style="padding:0.6rem 0.5rem; color:var(--text-secondary);"><i class="fa-solid ${ev.device === 'Móvil' ? 'fa-mobile-screen' : 'fa-desktop'}" style="margin-right:0.3rem;"></i> ${ev.device}</td>
                                        <td style="padding:0.6rem 0.5rem; font-family:monospace; color:var(--text-muted);">${ev.screen || 'N/D'}</td>
                                        <td style="padding:0.6rem 0.5rem; color:var(--text-muted);">${escapeHtml(ev.referrer || 'Directo')}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        } catch (err) {
            console.error("Error loading landing analytics summary:", err);
            summaryContainer.innerHTML = `<div style="padding:2rem; text-align:center; color:var(--danger);">Error cargando analíticas: ${err.message}</div>`;
        }
    }, 50);

    window.setAnalyticsTimeframe = function(tf) {
        window.saasAnalyticsTimeframe = tf;
        if (typeof onRefresh === 'function') onRefresh();
    };

    return `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem; flex-wrap:wrap; gap:1rem;">
            <div>
                <h3 style="font-family:'Outfit', sans-serif; font-size:1.3rem; color:var(--text-primary); margin:0;">
                    <i class="fa-solid fa-chart-pie" style="color:var(--primary);"></i> Analíticas & Telemetría de la Landing Page
                </h3>
                <p style="color:var(--text-secondary); font-size:0.85rem; margin:0.25rem 0 0 0;">
                    Monitorea cuántos prospectos visitan la página, qué botones presionan y su preferencia entre planes.
                </p>
            </div>
            <div style="display:flex; gap:0.5rem; background:rgba(255,255,255,0.03); padding:0.25rem; border-radius:8px; border:1px solid var(--border-color);">
                <button class="btn btn-secondary" onclick="window.setAnalyticsTimeframe('today')" style="font-size:0.75rem; padding:0.35rem 0.75rem; ${timeFrame === 'today' ? 'background:var(--primary); color:#fff;' : ''}">Hoy</button>
                <button class="btn btn-secondary" onclick="window.setAnalyticsTimeframe('7d')" style="font-size:0.75rem; padding:0.35rem 0.75rem; ${timeFrame === '7d' ? 'background:var(--primary); color:#fff;' : ''}">Últimos 7 Días</button>
                <button class="btn btn-secondary" onclick="window.setAnalyticsTimeframe('all')" style="font-size:0.75rem; padding:0.35rem 0.75rem; ${timeFrame === 'all' ? 'background:var(--primary); color:#fff;' : ''}">Histórico Completo</button>
            </div>
        </div>

        <div id="saas-analytics-content">
            <div style="text-align:center; padding:3rem; color:var(--text-muted);">
                <i class="fa-solid fa-spinner fa-spin" style="font-size:2rem; margin-bottom:1rem; color:var(--primary);"></i><br>
                Cargando métricas de telemetría en tiempo real...
            </div>
        </div>
    `;
}

export function renderPlansCouponsTab(ctx = {}) {
    const { db = {} } = ctx;
    const plans = db.saas_plans || [];
    const coupons = db.saas_coupons || [];

    if (window.saasAddPlanForm || window.saasEditPlanId) {
        const isEdit = !!window.saasEditPlanId;
        const plan = isEdit ? plans.find(p => p.id === window.saasEditPlanId) : {
            id: 'plan-' + Date.now(),
            nombre: '',
            precio: 0,
            descripcion: '',
            max_usuarios: 5,
            features: []
        };

        if (isEdit && !plan) {
            window.saasCloseForm();
            return '';
        }

        return `
            <div class="glass-card" style="padding:2rem; max-width:600px; margin:0 auto;">
                <h3 style="font-family:'Outfit', sans-serif; font-size:1.25rem; margin-bottom:1.5rem; color:var(--text-primary); border-bottom:1px solid var(--border-color); padding-bottom:0.75rem;">
                    ${isEdit ? 'Editar Plan de Suscripción' : 'Agregar Nuevo Plan de Suscripción'}
                </h3>
                <form id="saas-plan-form" style="display:flex; flex-direction:column; gap:1.25rem;">
                    <div class="form-group">
                        <label>Nombre del Plan</label>
                        <input type="text" id="plan-form-nombre" required value="${plan.nombre}" placeholder="Ej: Standard" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Precio Mensual ($ USD)</label>
                            <input type="number" step="0.01" id="plan-form-precio" required value="${plan.precio}" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                        <div class="form-group">
                            <label>Límite de Usuarios</label>
                            <input type="number" id="plan-form-users" required value="${plan.max_usuarios}" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                    </div>
                    <div class="form-group">
                        <label>Descripción Corta</label>
                        <input type="text" id="plan-form-desc" required value="${plan.descripcion}" placeholder="Resumen del plan" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                    </div>
                    <div class="form-group">
                        <label>Características (Una por línea o separadas por comas)</label>
                        <textarea id="plan-form-features" rows="4" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; font-family:sans-serif;" placeholder="Gestión de inventario&#10;Facturación electrónica&#10;Soporte básico">${(plan.features || []).join('\n')}</textarea>
                    </div>
                    
                    <div style="display:flex; gap:1rem; margin-top:1rem;">
                        <button type="submit" class="btn btn-primary" style="flex:1; padding:0.75rem;"><i class="fa-solid fa-save"></i> Guardar Plan</button>
                        <button type="button" onclick="window.saasCloseForm()" class="btn btn-secondary" style="flex:1; padding:0.75rem;">Cancelar</button>
                    </div>
                </form>
            </div>
        `;
    }

    if (window.saasAddCouponForm) {
        const todayStr = new Date().toISOString().split('T')[0];
        return `
            <div class="glass-card" style="padding:2rem; max-width:600px; margin:0 auto;">
                <h3 style="font-family:'Outfit', sans-serif; font-size:1.25rem; margin-bottom:1.5rem; color:var(--text-primary); border-bottom:1px solid var(--border-color); padding-bottom:0.75rem;">
                    Crear Nuevo Cupón de Descuento
                </h3>
                <form id="saas-coupon-form" style="display:flex; flex-direction:column; gap:1.25rem;">
                    <div class="form-row">
                        <div class="form-group">
                            <label>Código del Cupón (Mayúsculas)</label>
                            <input type="text" id="coupon-form-codigo" required placeholder="Ej: PROMO50" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; text-transform:uppercase;">
                        </div>
                        <div class="form-group">
                            <label>Tipo de Descuento</label>
                            <select id="coupon-form-tipo" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height: 38px;">
                                <option value="porcentaje">Porcentaje (%)</option>
                                <option value="fijo">Cantidad Fija ($ USD)</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Valor del Descuento</label>
                            <input type="number" step="0.01" id="coupon-form-valor" required placeholder="50 o 15" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                        <div class="form-group">
                            <label>Fecha de Expiración</label>
                            <input type="date" id="coupon-form-expiry" required value="${todayStr}" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                    </div>
                    <div class="form-group">
                        <label>Descripción para el Cliente</label>
                        <input type="text" id="coupon-form-desc" required placeholder="Ej: 50% de descuento en el primer mes" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                    </div>
                    <div class="form-group" style="flex-direction:row; align-items:center; gap:0.5rem;">
                        <input type="checkbox" id="coupon-form-active" checked style="width:20px; height:20px;">
                        <label for="coupon-form-active" style="margin:0; cursor:pointer;">Cupón Activo e Habilitado</label>
                    </div>
                    
                    <div style="display:flex; gap:1rem; margin-top:1rem;">
                        <button type="submit" class="btn btn-primary" style="flex:1; padding:0.75rem;"><i class="fa-solid fa-save"></i> Guardar Cupón</button>
                        <button type="button" onclick="window.saasCloseForm()" class="btn btn-secondary" style="flex:1; padding:0.75rem;">Cancelar</button>
                    </div>
                </form>
            </div>
        `;
    }

    // Default view: list of plans and coupons
    return `
        <div style="display:flex; flex-direction:column; gap:2.5rem;">
            <!-- Configuración Global SaaS -->
            <div class="glass-card" style="padding:2rem;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem; border-bottom:1px solid var(--border-color); padding-bottom:0.75rem;">
                    <h3 style="font-family:'Outfit', sans-serif; font-size:1.25rem; color:var(--text-primary); margin:0;"><i class="fa-solid fa-gears" style="color:var(--primary);"></i> Configuración Global de la Plataforma (SaaS)</h3>
                </div>
                
                <div style="display:grid; grid-template-columns: 1fr 1fr; gap:1.5rem; margin-bottom:1.5rem;" id="saas-global-config-fields">
                    <!-- Wompi Config -->
                    <div style="display:flex; flex-direction:column; gap:1rem;">
                        <h4 style="font-family:'Outfit', sans-serif; font-size:1.05rem; border-left:3px solid var(--primary); padding-left:0.5rem; color:var(--text-primary); margin:0;">Pasarela de Pago Wompi SV</h4>
                        <div class="form-group">
                            <label>Client ID (OAuth)</label>
                            <input type="text" id="global-wompi-client-id" value="${(db.saas_config && db.saas_config.wompi && db.saas_config.wompi.clientId) || ''}" placeholder="Ej: client_id_..." style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                        <div class="form-group">
                            <label>Client Secret</label>
                            <input type="text" id="global-wompi-client-secret" value="${(db.saas_config && db.saas_config.wompi && db.saas_config.wompi.clientSecret) || ''}" placeholder="Ej: client_secret_... (u opcional si está en variables de entorno del servidor)" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                        <div class="form-group">
                            <label>ID Aplicativo (Opcional - Auto-recuperar si vacío)</label>
                            <input type="text" id="global-wompi-app-id" value="${(db.saas_config && db.saas_config.wompi && db.saas_config.wompi.appId) || ''}" placeholder="Ej: app_id_..." style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                    </div>
                    
                    <!-- FacturaLlama Config -->
                    <div style="display:flex; flex-direction:column; gap:1rem;">
                        <h4 style="font-family:'Outfit', sans-serif; font-size:1.05rem; border-left:3px solid var(--success); padding-left:0.5rem; color:var(--text-primary); margin:0;">Facturación Electrónica (DTE) de la Plataforma</h4>
                        <div class="form-group">
                            <label>API Key de FacturaLlama</label>
                            <input type="text" id="global-dte-api-key" value="${(db.saas_config && db.saas_config.dte && db.saas_config.dte.apiKey) || ''}" placeholder="Ej: api_key_... (u opcional si está en variables de entorno del servidor)" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                        <div class="form-group">
                            <label>URL de Producción del Servidor Backend (Render/Railway)</label>
                            <input type="text" id="global-backend-url" value="${(db.saas_config && db.saas_config.backendUrl) || ''}" placeholder="https://mecanic-os-backend.onrender.com" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px;">
                        </div>
                        <div style="background:rgba(99, 102, 241, 0.05); border:1px solid rgba(99, 102, 241, 0.15); border-radius:6px; padding:0.85rem; font-size:0.75rem; color:var(--text-secondary); line-height:1.4; display:flex; gap:0.5rem; align-items:flex-start; margin-top:1.15rem;">
                            <i class="fa-solid fa-circle-info" style="color:var(--primary); font-size:1rem; margin-top:0.1rem;"></i>
                            <span><strong>Importante:</strong> Deja en blanco las credenciales de Wompi para operar en **Modo Simulación**, permitiendo cobros de prueba sin conectar al servidor real de Wompi.</span>
                        </div>
                    </div>
                </div>
                
                <div style="display:flex; gap:1rem; flex-wrap:wrap;">
                    <button type="button" id="btn-save-saas-global-config" class="btn btn-primary" style="padding:0.6rem 1.2rem; font-size:0.85rem; width:fit-content;"><i class="fa-solid fa-save"></i> Guardar Configuración Global</button>
                    <button type="button" id="btn-test-wompi-connection" class="btn btn-secondary" style="padding:0.6rem 1.2rem; font-size:0.85rem; width:fit-content; background:transparent; border:1px solid var(--border-color); color:var(--text-primary);"><i class="fa-solid fa-signal" style="color:var(--primary);"></i> Probar Conexión Wompi</button>
                    <button type="button" id="btn-test-dte-connection" class="btn btn-secondary" style="padding:0.6rem 1.2rem; font-size:0.85rem; width:fit-content; background:transparent; border:1px solid var(--border-color); color:var(--text-primary);"><i class="fa-solid fa-file-invoice-dollar" style="color:var(--success);"></i> Probar Conexión FacturaLlama</button>
                </div>
            </div>

            <!-- Catalog Section -->
            <div class="glass-card" style="padding:2rem;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem;">
                    <h3 style="font-family:'Outfit', sans-serif; font-size:1.25rem; color:var(--text-primary); margin:0;"><i class="fa-solid fa-layer-group" style="color:var(--primary);"></i> Planes de Suscripción Oficiales</h3>
                    <button id="btn-add-saas-plan" class="btn btn-primary" style="padding:0.5rem 1rem;"><i class="fa-solid fa-plus"></i> Crear Nuevo Plan</button>
                </div>

                <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap:1.5rem;">
                    ${safe(plans.map(p => `
                        <div class="glass-card" style="padding:1.5rem; display:flex; flex-direction:column; justify-content:space-between; border-color: rgba(255,255,255,0.08);">
                            <div>
                                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.75rem;">
                                    <h4 style="font-family:'Outfit', sans-serif; font-size:1.2rem; color:var(--text-primary); margin:0;">Plan ${p.nombre}</h4>
                                    <strong style="font-size:1.25rem; color:var(--primary);">$${p.precio}/mes</strong>
                                </div>
                                <p style="color:var(--text-secondary); font-size:0.8rem; line-height:1.5; margin-bottom:1rem;">${p.descripcion}</p>
                                <div style="font-size:0.75rem; color:var(--text-muted); margin-bottom:1rem;">Máximo: <strong>${p.max_usuarios} usuarios</strong></div>
                                
                                <div style="font-size:0.8rem; color:var(--text-secondary); display:flex; flex-direction:column; gap:0.4rem; border-top:1px solid var(--border-color); padding-top:1rem; margin-bottom:1.5rem;">
                                    ${(p.features || []).map(f => `<div><i class="fa-solid fa-check" style="color:var(--success); margin-right:0.4rem;"></i> ${f}</div>`).join('')}
                                </div>
                            </div>
                            <div style="display:flex; gap:0.5rem;">
                                <button class="btn btn-secondary btn-edit-saas-plan" data-id="${p.id}" style="flex:1; padding:0.4rem; font-size:0.75rem;"><i class="fa-solid fa-pencil"></i> Editar</button>
                                <button class="btn btn-secondary btn-delete-saas-plan" data-id="${p.id}" style="flex:1; padding:0.4rem; font-size:0.75rem; color:var(--danger); border-color:var(--danger);"><i class="fa-solid fa-trash"></i> Eliminar</button>
                            </div>
                        </div>
                    `).join(''))}
                </div>
            </div>

            <!-- Coupons Section -->
            <div class="glass-card" style="padding:2rem;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem;">
                    <h3 style="font-family:'Outfit', sans-serif; font-size:1.25rem; color:var(--text-primary); margin:0;"><i class="fa-solid fa-ticket" style="color:var(--success);"></i> Cupones de Descuento y Promociones</h3>
                    <button id="btn-add-saas-coupon" class="btn btn-primary" style="padding:0.5rem 1rem;"><i class="fa-solid fa-plus"></i> Crear Cupón</button>
                </div>

                ${safe(coupons.length === 0 ? `
                    <div style="text-align:center; padding:2rem; color:var(--text-secondary);">
                        <p>No se han registrado cupones comerciales.</p>
                    </div>
                ` : `
                    <div class="table-container">
                        <table>
                            <thead>
                                <tr>
                                    <th>Código</th>
                                    <th>Tipo Descuento</th>
                                    <th>Valor</th>
                                    <th>Descripción</th>
                                    <th>Expiración</th>
                                    <th>Estado</th>
                                    <th>Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${coupons.map(c => {
                                    let badgeColor = c.activo ? 'badge-success' : 'badge-danger';
                                    let isExpired = Date.parse(c.expiracion) < Date.now();
                                    if (isExpired) {
                                        badgeColor = 'badge-warning';
                                    }
                                    return `
                                        <tr>
                                            <td><strong style="color:var(--primary); font-family:monospace; font-size:1.05rem; letter-spacing:0.05em;">${c.codigo}</strong></td>
                                            <td>${c.tipo === 'porcentaje' ? 'Porcentaje (%)' : 'Fijo ($ USD)'}</td>
                                            <td><strong>${c.tipo === 'porcentaje' ? c.valor + '%' : '$' + c.valor.toFixed(2)}</strong></td>
                                            <td><small>${c.descripcion}</small></td>
                                            <td>
                                                <span style="${isExpired ? 'color:var(--danger); font-weight:bold;' : ''}">${new Date(c.expiracion + 'T00:00:00').toLocaleDateString()}</span>
                                                ${isExpired ? '<br><small style="color:var(--danger); font-size:0.75rem;">EXPIRADO</small>' : ''}
                                            </td>
                                            <td><span class="badge-tag ${badgeColor}">${isExpired ? 'EXPIRADO' : (c.activo ? 'ACTIVO' : 'INACTIVO')}</span></td>
                                            <td>
                                                <div style="display:flex; gap:0.5rem;">
                                                    <button class="btn btn-secondary btn-toggle-saas-coupon" data-id="${c.codigo}" style="padding:0.3rem 0.6rem; font-size:0.75rem; color:${c.activo ? 'var(--warning)' : 'var(--success)'}; border-color:${c.activo ? 'var(--warning)' : 'var(--success)'};">
                                                        ${c.activo ? 'Desactivar' : 'Activar'}
                                                    </button>
                                                    <button class="btn btn-secondary btn-delete-saas-coupon" data-id="${c.codigo}" style="padding:0.3rem 0.6rem; font-size:0.75rem; color:var(--danger); border-color:var(--danger);"><i class="fa-solid fa-trash-can"></i></button>
                                                </div>
                                            </td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                `)}
            </div>
        </div>
    `;
}

export function renderDteLogsTab() {
    if (typeof window !== 'undefined') {
        window.viewDteJsonLog = viewDteJsonLog;
    }
    // Ejecutar carga asíncrona de logs
    setTimeout(async () => {
        const logsContainer = document.getElementById('saas-dte-logs-container');
        if (!logsContainer) return;
        
        if (typeof dbFirestore === 'undefined' || !dbFirestore) {
            logsContainer.innerHTML = `
                <div style="text-align: center; color: var(--text-muted); padding: 3rem;">
                    <i class="fa-solid fa-triangle-exclamation" style="font-size: 2.5rem; color: var(--warning); margin-bottom: 1rem;"></i>
                    <div>Firebase Firestore no está inicializado en este entorno de desarrollo.</div>
                </div>
            `;
            return;
        }

        try {
            const logsSnap = await dbFirestore.collection('dte_api_logs')
                .orderBy('timestamp', 'desc')
                .limit(100)
                .get();
            
            if (logsSnap.empty) {
                logsContainer.innerHTML = `
                    <div style="text-align: center; color: var(--text-muted); padding: 3rem;">
                        <i class="fa-solid fa-folder-open" style="font-size: 2.5rem; margin-bottom: 1rem;"></i>
                        <div>No se han registrado peticiones al servidor todavía.</div>
                    </div>
                `;
                return;
            }

            let html = `
                <div class="table-responsive">
                    <table class="saas-table" style="width: 100%; border-collapse: collapse; text-align: left; font-size: 0.85rem;">
                        <thead>
                            <tr style="border-bottom: 2px solid var(--border-color); padding: 0.5rem;">
                                <th style="padding: 0.75rem;">Fecha / Hora</th>
                                <th style="padding: 0.75rem;">Taller / Emisor</th>
                                <th style="padding: 0.75rem;">Acción</th>
                                <th style="padding: 0.75rem;">Tipo DTE</th>
                                <th style="padding: 0.75rem;">Estado HTTP</th>
                                <th style="padding: 0.75rem; text-align: center;">Acción</th>
                            </tr>
                        </thead>
                        <tbody>
            `;

            window.saasDteLogsData = window.saasDteLogsData || {};

            logsSnap.forEach(doc => {
                const log = doc.data();
                const dateStr = log.timestamp ? new Date(log.timestamp).toLocaleString() : 'N/A';
                const isSuccess = log.responseStatus >= 200 && log.responseStatus < 300;
                const statusColor = isSuccess ? '#2ecc71' : '#e74c3c';
                const docTypeLabel = (log.docType || '').toUpperCase();
                
                const logId = doc.id;
                window.saasDteLogsData[logId] = log;

                html += `
                    <tr style="border-bottom: 1px solid var(--border-color);">
                        <td style="padding: 0.75rem;">${dateStr}</td>
                        <td style="padding: 0.75rem;"><strong>${escapeHtml(log.workshopId || 'desconocido')}</strong></td>
                        <td style="padding: 0.75rem;"><span class="badge" style="background: rgba(52, 152, 219, 0.15); color: #3498db; padding: 0.25rem 0.5rem; border-radius: 4px; font-weight: bold; font-size: 0.75rem;">${escapeHtml(log.action || 'DTE')}</span></td>
                        <td style="padding: 0.75rem;">${escapeHtml(docTypeLabel)}</td>
                        <td style="padding: 0.75rem;">
                            <span style="color: ${statusColor}; font-weight: bold; display: inline-flex; align-items: center; gap: 0.25rem;">
                                <i class="fa-solid ${isSuccess ? 'fa-circle-check' : 'fa-circle-xmark'}"></i>
                                ${log.responseStatus || 'N/A'}
                            </span>
                        </td>
                        <td style="padding: 0.75rem; text-align: center;">
                            <button class="btn btn-primary" onclick="window.viewDteJsonLog('${logId}')" style="padding: 0.3rem 0.6rem; font-size: 0.75rem; border-radius: 4px;">
                                <i class="fa-solid fa-code"></i> Ver JSONs
                            </button>
                        </td>
                    </tr>
                `;
            });

            html += `
                        </tbody>
                    </table>
                </div>
            `;
            logsContainer.innerHTML = html;
        } catch (err) {
            console.error("Error fetching DTE logs:", err);
            logsContainer.innerHTML = `
                <div style="text-align: center; color: var(--danger); padding: 3rem;">
                    <i class="fa-solid fa-circle-exclamation" style="font-size: 2.5rem; margin-bottom: 1rem;"></i>
                    <div>Error al cargar logs: ${escapeHtml(err.message)}</div>
                </div>
            `;
        }
    }, 50);

    return `
        <div class="saas-card" style="background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 8px; padding: 1.5rem; margin-top: 1.5rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.25rem; border-bottom: 1px solid var(--border-color); padding-bottom: 0.75rem;">
                <h3 style="margin: 0; font-family: 'Outfit', sans-serif; font-size: 1.25rem; color: var(--text-primary); display: flex; align-items: center; gap: 0.5rem;">
                    <i class="fa-solid fa-server" style="color: var(--primary);"></i> Historial de Peticiones del Servidor (Logs DTE)
                </h3>
                <button class="btn btn-secondary" onclick="window.switchSaaSTab('dte-logs')" style="padding: 0.4rem 0.8rem; font-size: 0.8rem; border-radius: 4px;">
                    <i class="fa-solid fa-sync"></i> Refrescar
                </button>
            </div>
            <div id="saas-dte-logs-container">
                <div style="text-align: center; color: var(--text-muted); padding: 3rem;">
                    <i class="fa-solid fa-circle-notch fa-spin" style="font-size: 2.5rem; color: var(--primary); margin-bottom: 1rem;"></i>
                    <div>Cargando logs del servidor...</div>
                </div>
            </div>
        </div>
    `;
}

export function syntaxHighlightJson(json) {
    if (!json) return '';
    if (typeof json !== 'string') {
        json = JSON.stringify(json, null, 2);
    }
    json = json.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return json.replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g, function (match) {
        let cls = 'number';
        if (/^"/.test(match)) {
            if (/:$/.test(match)) {
                cls = 'key';
            } else {
                cls = 'string';
            }
        } else if (/true|false/.test(match)) {
            cls = 'boolean';
        } else if (/null/.test(match)) {
            cls = 'null';
        }
        return '<span class="json-' + cls + '">' + match + '</span>';
    });
}

function viewDteJsonLog(logId) {
    console.log("=== viewDteJsonLog invoked ===");
    console.log("logId:", logId);
    
    try {
        const dataMap = window.saasDteLogsData || {};
        const log = dataMap[logId];
        if (!log) {
            console.warn("Log not found in window.saasDteLogsData for key:", logId);
            showToast("No se encontró el detalle de la petición para ID: " + logId, "warning");
            return;
        }
        
        const modal = document.createElement('div');
        modal.className = 'custom-modal active';
        modal.id = 'dte-log-modal';
        modal.style.zIndex = '9999';
        modal.style.position = 'fixed';
        modal.style.top = '0';
        modal.style.left = '0';
        modal.style.width = '100vw';
        modal.style.height = '100vh';
        modal.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
        modal.style.display = 'flex';
        modal.style.justifyContent = 'center';
        modal.style.alignItems = 'center';
        
        let reqJsonHtml = '';
        try {
            reqJsonHtml = log.requestPayload ? syntaxHighlightJson(log.requestPayload) : 'No payload';
        } catch (e) {
            reqJsonHtml = 'Error al resaltar requestPayload: ' + escapeHtml(e.message);
        }
        
        let resJsonHtml = '';
        try {
            resJsonHtml = typeof log.responseBody === 'object' 
                ? syntaxHighlightJson(log.responseBody) 
                : syntaxHighlightJson(String(log.responseBody || 'No response body'));
        } catch (e) {
            resJsonHtml = 'Error al resaltar responseBody: ' + escapeHtml(e.message);
        }
            
        modal.innerHTML = `
            <style>
                .json-key { color: #9cdcfe; font-weight: bold; }
                .json-string { color: #ce9178; }
                .json-number { color: #b5cea8; }
                .json-boolean { color: #569cd6; font-weight: bold; }
                .json-null { color: #569cd6; font-weight: bold; }
            </style>
            <div class="modal-wrapper" style="max-width: 90%; width: 1200px; height: 85vh; display: flex; flex-direction: column; background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 8px;">
                <div class="modal-header" style="display: flex; justify-content: space-between; align-items: center; padding: 1.25rem; border-bottom: 1px solid var(--border-color);">
                    <h3 style="margin: 0; font-family: 'Outfit', sans-serif; font-size: 1.2rem; color: var(--text-primary); display: flex; align-items: center; gap: 0.5rem;">
                        <i class="fa-solid fa-code" style="color: var(--primary);"></i> Petición DTE - ${escapeHtml(log.action || 'Detalle')} (${log.timestamp ? new Date(log.timestamp).toLocaleString() : 'N/A'})
                    </h3>
                    <button class="modal-close" style="background: none; border: none; font-size: 1.75rem; cursor: pointer; color: var(--text-muted);">&times;</button>
                </div>
                <div class="modal-body" style="flex: 1; overflow-y: auto; padding: 1.25rem; display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; background: var(--bg-body);">
                    <div style="display: flex; flex-direction: column; height: 100%;">
                        <h4 style="margin: 0 0 0.5rem 0; font-family: 'Outfit', sans-serif; color: var(--text-secondary); display: flex; align-items: center; gap: 0.25rem; font-size: 0.95rem;">
                            <i class="fa-solid fa-arrow-up" style="color: #3498db;"></i> JSON Enviado (Petición)
                        </h4>
                        <pre style="flex: 1; background: #1e1e1e; color: #d4d4d4; padding: 1rem; border-radius: 6px; font-family: monospace; font-size: 0.8rem; overflow: auto; border: 1px solid var(--border-color); margin: 0; line-height: 1.4; white-space: pre-wrap; word-break: break-all;">${reqJsonHtml}</pre>
                    </div>
                    <div style="display: flex; flex-direction: column; height: 100%;">
                        <h4 style="margin: 0 0 0.5rem 0; font-family: 'Outfit', sans-serif; color: var(--text-secondary); display: flex; align-items: center; gap: 0.25rem; font-size: 0.95rem;">
                            <i class="fa-solid fa-arrow-down" style="color: #2ecc71;"></i> JSON Recibido (Respuesta - HTTP ${log.responseStatus || 0})
                        </h4>
                        <pre style="flex: 1; background: #1e1e1e; color: #d4d4d4; padding: 1rem; border-radius: 6px; font-family: monospace; font-size: 0.8rem; overflow: auto; border: 1px solid var(--border-color); margin: 0; line-height: 1.4; white-space: pre-wrap; word-break: break-all;">${resJsonHtml}</pre>
                    </div>
                </div>
                <div class="modal-footer" style="padding: 1.25rem; border-top: 1px solid var(--border-color); text-align: right; background: var(--bg-card); border-bottom-left-radius: 8px; border-bottom-right-radius: 8px;">
                    <button class="btn btn-secondary close-btn" style="padding: 0.5rem 1.25rem; border-radius: 4px;">Cerrar Visor</button>
                </div>
            </div>
        `;
        
        const close = () => { modal.remove(); };
        modal.querySelector('.modal-close').addEventListener('click', close);
        modal.querySelector('.close-btn').addEventListener('click', close);
        document.body.appendChild(modal);
        console.log("Modal DTE appended to body successfully.");
    } catch (err) {
        console.error("Error in viewDteJsonLog:", err);
        showToast("Error al abrir visor: " + err.message, "danger");
    }
};

// -------------------------------------------------------------
// AUDITORÍA PRIVADA DE TALLERES (AUDIT TRAIL EXCLUSIVO SUPER ADMIN)
// -------------------------------------------------------------
export function renderAuditLogsTab(ctx = {}) {
    const { solicitudes = [] } = ctx;
    if (typeof window !== 'undefined') {
        window.renderAuditLogsTable = renderAuditLogsTable;
        window.viewAuditLogDetail = viewAuditLogDetail;
    }
    setTimeout(async () => {
        const container = document.getElementById('saas-audit-logs-container');
        if (!container) return;

        if (typeof dbFirestore === 'undefined' || !dbFirestore) {
            container.innerHTML = `
                <div style="text-align: center; color: var(--text-muted); padding: 3rem;">
                    <i class="fa-solid fa-triangle-exclamation" style="font-size: 2.5rem; color: var(--warning); margin-bottom: 1rem;"></i>
                    <div>Firebase Firestore no está inicializado en este entorno.</div>
                </div>
            `;
            return;
        }

        try {
            let logs = [];
            try {
                const snap = await dbFirestore.collection('saas_audit_logs')
                    .orderBy('timestamp_millis', 'desc')
                    .limit(200)
                    .get();
                snap.forEach(doc => logs.push({ id: doc.id, ...doc.data() }));
            } catch (idxErr) {
                console.warn("Falling back to client sort for audit logs:", idxErr);
                const snap = await dbFirestore.collection('saas_audit_logs')
                    .limit(200)
                    .get();
                snap.forEach(doc => logs.push({ id: doc.id, ...doc.data() }));
                logs.sort((a, b) => (b.timestamp_millis || 0) - (a.timestamp_millis || 0));
            }

            window.saasAllAuditLogsList = logs;
            window.saasAuditLogsData = {};
            logs.forEach(l => { window.saasAuditLogsData[l.id] = l; });

            // Populate workshop filter dropdown
            const filterSelect = document.getElementById('saas-audit-workshop-filter');
            if (filterSelect) {
                const uniqueWorkshops = new Map();
                logs.forEach(l => {
                    if (l.workshopId) {
                        uniqueWorkshops.set(l.workshopId, l.workshopName || l.workshopId);
                    }
                });
                (solicitudes || []).forEach(s => {
                    if (s.id) {
                        uniqueWorkshops.set(s.id, s.nombre || s.nombre_comercial || s.id);
                    }
                });

                const currentVal = filterSelect.value;
                let opts = `<option value="">Todos los talleres (${uniqueWorkshops.size})</option>`;
                uniqueWorkshops.forEach((name, id) => {
                    opts += `<option value="${escapeHtml(id)}">${escapeHtml(name)}</option>`;
                });
                filterSelect.innerHTML = opts;
                if (currentVal) filterSelect.value = currentVal;
            }

            window.renderAuditLogsTable();
        } catch (err) {
            console.error("Error fetching audit logs:", err);
            container.innerHTML = `
                <div style="text-align: center; color: var(--danger); padding: 3rem;">
                    <i class="fa-solid fa-circle-exclamation" style="font-size: 2.5rem; margin-bottom: 1rem;"></i>
                    <div>Error al consultar logs de auditoría: ${escapeHtml(err.message)}</div>
                </div>
            `;
        }
    }, 50);

    return `
        <div class="saas-card" style="background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 8px; padding: 1.15rem; width: 100%; box-sizing: border-box;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.85rem; border-bottom: 1px solid var(--border-color); padding-bottom: 0.6rem; flex-wrap: wrap; gap: 0.75rem;">
                <div>
                    <h3 style="margin: 0; font-family: 'Outfit', sans-serif; font-size: 1.15rem; color: var(--text-primary); display: flex; align-items: center; gap: 0.5rem;">
                        <i class="fa-solid fa-shield-halved" style="color: var(--primary);"></i> Auditoría Privada de Talleres (Audit Trail)
                    </h3>
                    <p style="margin: 0.2rem 0 0 0; font-size: 0.78rem; color: var(--text-muted);">
                        Registro inmutable de modificaciones en configuraciones, roles, modelos de factura y datos de talleres.
                    </p>
                </div>
                <button class="btn btn-secondary" onclick="window.switchSaaSTab('audit-logs')" style="padding: 0.3rem 0.65rem; font-size: 0.75rem; border-radius: 4px;">
                    <i class="fa-solid fa-sync"></i> Refrescar
                </button>
            </div>

            <!-- Barra de Filtros -->
            <div style="display: grid; grid-template-columns: minmax(200px, 300px) 1fr auto; gap: 0.75rem; margin-bottom: 0.85rem; align-items: center;">
                <div>
                    <label style="display: block; font-size: 0.72rem; font-weight: 600; color: var(--text-muted); margin-bottom: 0.2rem;">Filtrar por Taller</label>
                    <select id="saas-audit-workshop-filter" onchange="window.renderAuditLogsTable()" style="width: 100%; padding: 0.38rem 0.5rem; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; font-size: 0.78rem;">
                        <option value="">Cargando talleres...</option>
                    </select>
                </div>
                <div>
                    <label style="display: block; font-size: 0.72rem; font-weight: 600; color: var(--text-muted); margin-bottom: 0.2rem;">Buscar en el Registro</label>
                    <div style="position: relative;">
                        <input type="text" id="saas-audit-search" oninput="window.renderAuditLogsTable()" placeholder="Buscar por usuario, rol, campo modificado o descripción..." style="width: 100%; padding: 0.38rem 0.5rem 0.38rem 1.85rem; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; font-size: 0.78rem;">
                        <i class="fa-solid fa-magnifying-glass" style="position: absolute; left: 0.6rem; top: 50%; transform: translateY(-50%); color: var(--text-muted); font-size: 0.72rem;"></i>
                    </div>
                </div>
                <div style="text-align: right; padding-top: 0.9rem;">
                    <span id="saas-audit-counter" style="font-size: 0.76rem; color: var(--text-secondary); font-weight: 600;">Cargando...</span>
                </div>
            </div>

            <div id="saas-audit-logs-container">
                <div style="text-align: center; color: var(--text-muted); padding: 3rem;">
                    <i class="fa-solid fa-circle-notch fa-spin" style="font-size: 2.5rem; color: var(--primary); margin-bottom: 1rem;"></i>
                    <div>Cargando registros de auditoría...</div>
                </div>
            </div>
        </div>
    `;
}

function renderAuditLogsTable() {
    const container = document.getElementById('saas-audit-logs-container');
    const counter = document.getElementById('saas-audit-counter');
    if (!container) return;

    const logs = window.saasAllAuditLogsList || [];
    const workshopFilter = (document.getElementById('saas-audit-workshop-filter')?.value || '').trim();
    const searchTerm = (document.getElementById('saas-audit-search')?.value || '').trim().toLowerCase();

    const filtered = logs.filter(item => {
        if (workshopFilter && item.workshopId !== workshopFilter) return false;
        if (searchTerm) {
            const searchStr = `${item.workshopName || ''} ${item.usuario?.nombre || ''} ${item.usuario?.rol || ''} ${item.usuario?.email || ''} ${item.resumen || ''} ${item.accion || ''} ${JSON.stringify(item.cambios || {})}`.toLowerCase();
            if (!searchStr.includes(searchTerm)) return false;
        }
        return true;
    });

    if (counter) {
        counter.textContent = `${filtered.length} de ${logs.length} eventos`;
    }

    if (filtered.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; color: var(--text-muted); padding: 3rem; background: var(--bg-base); border-radius: 6px; border: 1px dashed var(--border-color);">
                <i class="fa-solid fa-folder-open" style="font-size: 2.5rem; margin-bottom: 0.75rem;"></i>
                <div style="font-weight: 600;">No se encontraron registros de auditoría</div>
                <div style="font-size: 0.85rem; margin-top: 0.25rem;">No hay cambios registrados que coincidan con los filtros seleccionados.</div>
            </div>
        `;
        return;
    }

    let html = `
        <div class="table-responsive" style="border: 1px solid var(--border-color); border-radius: 6px; overflow-x: auto; background: var(--bg-card); width: 100%;">
            <table class="saas-table" style="width: 100%; border-collapse: collapse; text-align: left; font-size: 0.78rem;">
                <thead>
                    <tr style="background: rgba(255, 255, 255, 0.03); border-bottom: 1px solid var(--border-color); color: var(--text-muted); font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.04em;">
                        <th style="padding: 0.35rem 0.6rem; font-weight: 600; white-space: nowrap; width: 140px;">Fecha / Hora</th>
                        <th style="padding: 0.35rem 0.6rem; font-weight: 600; white-space: nowrap; width: 160px;">Taller</th>
                        <th style="padding: 0.35rem 0.6rem; font-weight: 600; white-space: nowrap; width: 200px;">Usuario</th>
                        <th style="padding: 0.35rem 0.6rem; font-weight: 600; white-space: nowrap; width: 110px;">Rol</th>
                        <th style="padding: 0.35rem 0.6rem; font-weight: 600; white-space: nowrap; width: 150px;">Módulo</th>
                        <th style="padding: 0.35rem 0.6rem; font-weight: 600;">Descripción del Cambio</th>
                        <th style="padding: 0.35rem 0.6rem; font-weight: 600; text-align: center; width: 75px; white-space: nowrap;">Detalle</th>
                    </tr>
                </thead>
                <tbody>
    `;

    filtered.forEach((log, idx) => {
        const d = log.timestamp ? new Date(log.timestamp) : null;
        const dateStr = d ? `${d.toLocaleDateString('es-SV')} ${d.toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'N/A';

        const userRole = log.usuario?.rol || 'Administrador';
        const userName = log.usuario?.nombre || 'Desconocido';
        const userEmail = log.usuario?.email ? `<span style="color: var(--text-muted); font-size: 0.7rem; margin-left: 0.3rem;">(${escapeHtml(log.usuario.email)})</span>` : '';
        const rowBg = idx % 2 === 1 ? 'background: rgba(255, 255, 255, 0.015);' : '';

        html += `
            <tr style="border-bottom: 1px solid var(--border-color); ${rowBg} line-height: 1.25; transition: background 0.15s ease;" onmouseover="this.style.background='rgba(255, 255, 255, 0.04)'" onmouseout="this.style.background='${idx % 2 === 1 ? 'rgba(255, 255, 255, 0.015)' : 'transparent'}'">
                <td style="padding: 0.28rem 0.6rem; white-space: nowrap; color: var(--text-secondary); font-family: monospace; font-size: 0.74rem;">
                    ${dateStr}
                </td>
                <td style="padding: 0.28rem 0.6rem; color: var(--text-primary); font-weight: 500; white-space: nowrap; font-size: 0.76rem;">
                    ${escapeHtml(log.workshopName || 'Taller')}
                </td>
                <td style="padding: 0.28rem 0.6rem; color: var(--text-primary); white-space: nowrap; font-size: 0.76rem;">
                    <span>${escapeHtml(userName)}</span>${userEmail}
                </td>
                <td style="padding: 0.28rem 0.6rem; color: var(--text-secondary); font-size: 0.74rem; white-space: nowrap;">
                    ${escapeHtml(userRole)}
                </td>
                <td style="padding: 0.28rem 0.6rem; color: var(--text-secondary); font-size: 0.74rem; white-space: nowrap;">
                    ${escapeHtml(log.modulo || 'General')}
                </td>
                <td style="padding: 0.28rem 0.6rem; color: var(--text-primary); font-size: 0.76rem; line-height: 1.25;">
                    ${escapeHtml(log.resumen || 'Actualización de datos')}
                </td>
                <td style="padding: 0.28rem 0.6rem; text-align: center; white-space: nowrap;">
                    <button onclick="window.viewAuditLogDetail('${log.id}')" style="padding: 0.15rem 0.45rem; font-size: 0.68rem; border: 1px solid var(--border-color); border-radius: 3px; background: rgba(255,255,255,0.05); color: var(--text-primary); cursor: pointer; transition: all 0.15s ease;" onmouseover="this.style.background='var(--primary)'; this.style.borderColor='var(--primary)';" onmouseout="this.style.background='rgba(255,255,255,0.05)'; this.style.borderColor='var(--border-color)';">
                        Ver Diff
                    </button>
                </td>
            </tr>
        `;
    });

    html += `
                </tbody>
            </table>
        </div>
    `;
    container.innerHTML = html;
};

function viewAuditLogDetail(logId) {
    const log = (window.saasAuditLogsData || {})[logId];
    if (!log) {
        showToast("No se encontró el registro de auditoría", "warning");
        return;
    }

    const modal = document.createElement('div');
    modal.className = 'custom-modal active';
    modal.id = 'audit-log-detail-modal';
    modal.style.zIndex = '9999';
    modal.style.position = 'fixed';
    modal.style.top = '0';
    modal.style.left = '0';
    modal.style.width = '100vw';
    modal.style.height = '100vh';
    modal.style.backgroundColor = 'rgba(0, 0, 0, 0.55)';
    modal.style.display = 'flex';
    modal.style.justifyContent = 'center';
    modal.style.alignItems = 'center';

    const dateStr = log.timestamp ? new Date(log.timestamp).toLocaleString('es-SV', { dateStyle: 'full', timeStyle: 'medium' }) : 'N/A';
    const cambios = log.cambios || {};
    const changeKeys = Object.keys(cambios);

    let diffHtml = '';
    if (changeKeys.length > 0) {
        diffHtml = `
            <table style="width: 100%; border-collapse: collapse; font-size: 0.8rem; margin-top: 0.75rem; border: 1px solid var(--border-color); border-radius: 6px; overflow: hidden;">
                <thead>
                    <tr style="background: rgba(0,0,0,0.05); border-bottom: 1px solid var(--border-color); font-size: 0.72rem; text-transform: uppercase;">
                        <th style="padding: 0.4rem 0.65rem; text-align: left; width: 28%;">Campo Modificado</th>
                        <th style="padding: 0.4rem 0.65rem; text-align: left; width: 36%; color: #c0392b;">
                            <i class="fa-solid fa-circle-minus"></i> Valor Anterior (Antes)
                        </th>
                        <th style="padding: 0.4rem 0.65rem; text-align: left; width: 36%; color: #27ae60;">
                            <i class="fa-solid fa-circle-plus"></i> Valor Nuevo (Después)
                        </th>
                    </tr>
                </thead>
                <tbody>
        `;

        function formatAuditVal(val, isNew) {
            if (val === null || val === undefined) {
                return isNew 
                    ? '<span style="color: #c0392b; font-style: italic;">(eliminado)</span>' 
                    : '<span style="color: var(--text-muted); font-style: italic;">(no definido / default)</span>';
            }
            if (typeof val === 'boolean') {
                return `<span style="font-weight: 600;">${val ? 'Verdadero (Sí)' : 'Falso (No)'}</span>`;
            }
            if (typeof val === 'object') {
                if (Array.isArray(val)) {
                    if (val.length === 0) return '<span style="color: var(--text-muted); font-style: italic;">(lista vacía)</span>';
                    return escapeHtml(val.join(', '));
                }
                const keys = Object.keys(val);
                if (keys.length === 0) return '<span style="color: var(--text-muted); font-style: italic;">(objeto vacío)</span>';
                return '<div style="display: flex; flex-direction: column; gap: 0.25rem;">' +
                    keys.map(key => {
                        const subVal = val[key];
                        const subDisplay = (typeof subVal === 'object' && subVal !== null) ? JSON.stringify(subVal) : String(subVal);
                        return `<div><strong style="color: var(--text-primary);">${escapeHtml(key)}:</strong> <span>${escapeHtml(subDisplay)}</span></div>`;
                    }).join('') +
                '</div>';
            }
            const str = String(val);
            if (!str.trim()) return '<span style="color: var(--text-muted); font-style: italic;">(vacío)</span>';
            return escapeHtml(str);
        }

        changeKeys.forEach(k => {
            const item = cambios[k];
            const isPair = item && typeof item === 'object' && ('antes' in item || 'despues' in item);
            const beforeVal = isPair ? formatAuditVal(item.antes, false) : formatAuditVal(item, false);
            const afterVal = isPair ? formatAuditVal(item.despues, true) : '-';

            let fieldLabel = k;
            if (k === 'formato_presupuesto') fieldLabel = 'Formato de Impresión Presupuesto';
            if (k === 'mostrar_iva_presupuesto') fieldLabel = 'Desglosar IVA en Presupuesto';
            if (k === 'tipo_comision') fieldLabel = 'Modelo de Comisiones';
            if (k === 'color_presupuesto') fieldLabel = 'Color de Encabezado PDF';
            if (k === 'features') fieldLabel = 'Funciones / Features del Taller';
            if (k === 'roles_anteriores' || k === 'roles_nuevos') fieldLabel = 'Permisos por Rol';

            diffHtml += `
                <tr style="border-bottom: 1px solid var(--border-color);">
                    <td style="padding: 0.4rem 0.65rem; font-weight: 600; color: var(--text-primary); font-size: 0.78rem;">${escapeHtml(fieldLabel)}</td>
                    <td style="padding: 0.4rem 0.65rem; background: rgba(231, 76, 60, 0.08); color: #c0392b; font-family: monospace; font-size: 0.78rem;">
                        ${beforeVal}
                    </td>
                    <td style="padding: 0.4rem 0.65rem; background: rgba(46, 204, 113, 0.08); color: #27ae60; font-family: monospace; font-size: 0.78rem; font-weight: 600;">
                        ${afterVal}
                    </td>
                </tr>
            `;
        });

        diffHtml += `
                </tbody>
            </table>
        `;
    } else {
        diffHtml = `
            <div style="padding: 1rem; background: var(--bg-base); border-radius: 6px; color: var(--text-muted); font-size: 0.85rem;">
                No se grabó un diff estructurado para esta acción.
            </div>
        `;
    }

    modal.innerHTML = `
        <div class="modal-wrapper" style="max-width: 850px; width: 95%; max-height: 85vh; display: flex; flex-direction: column; background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 10px; box-shadow: 0 10px 40px rgba(0,0,0,0.3);">
            <div class="modal-header" style="display: flex; justify-content: space-between; align-items: center; padding: 1.25rem 1.5rem; border-bottom: 1px solid var(--border-color);">
                <div>
                    <h3 style="margin: 0; font-family: 'Outfit', sans-serif; font-size: 1.2rem; color: var(--text-primary); display: flex; align-items: center; gap: 0.5rem;">
                        <i class="fa-solid fa-shield-halved" style="color: var(--primary);"></i> Detalle de Auditoría
                    </h3>
                    <span style="font-size: 0.78rem; color: var(--text-muted);">${dateStr}</span>
                </div>
                <button class="modal-close" style="background: none; border: none; font-size: 1.75rem; cursor: pointer; color: var(--text-muted); line-height: 1;">&times;</button>
            </div>
            <div class="modal-body" style="flex: 1; overflow-y: auto; padding: 1.5rem; background: var(--bg-body);">
                <!-- Metadata Grid -->
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 0.75rem; margin-bottom: 1.25rem; background: var(--bg-card); padding: 1rem; border-radius: 8px; border: 1px solid var(--border-color);">
                    <div>
                        <div style="font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; font-weight: 600;">Taller</div>
                        <div style="font-size: 0.9rem; font-weight: 700; color: var(--text-primary);">${escapeHtml(log.workshopName || 'N/A')}</div>
                        <div style="font-size: 0.72rem; color: var(--text-muted);">${escapeHtml(log.workshopId || '')}</div>
                    </div>
                    <div>
                        <div style="font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; font-weight: 600;">Usuario en Sesión</div>
                        <div style="font-size: 0.9rem; font-weight: 700; color: var(--text-primary);">${escapeHtml(log.usuario?.nombre || 'Desconocido')}</div>
                        <div style="font-size: 0.75rem; color: #e74c3c; font-weight: 600;">Rol: ${escapeHtml(log.usuario?.rol || 'Administrador')}</div>
                    </div>
                    <div>
                        <div style="font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; font-weight: 600;">Cuenta Firebase</div>
                        <div style="font-size: 0.85rem; color: var(--text-secondary);">${escapeHtml(log.usuario?.email || 'N/A')}</div>
                        <div style="font-size: 0.72rem; color: var(--text-muted);">ID: ${escapeHtml(log.usuario?.id || 'Sin ID')}</div>
                    </div>
                    <div>
                        <div style="font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; font-weight: 600;">Módulo</div>
                        <div style="font-size: 0.85rem; font-weight: 600; color: var(--primary);">${escapeHtml(log.modulo || 'General')}</div>
                        <div style="font-size: 0.72rem; color: var(--text-muted);">${escapeHtml(log.accion || '')}</div>
                    </div>
                </div>

                <!-- Resumen -->
                <div style="padding: 0.85rem 1rem; background: rgba(52, 152, 219, 0.1); border-left: 4px solid var(--primary); border-radius: 4px; margin-bottom: 1.25rem;">
                    <div style="font-size: 0.78rem; font-weight: 700; color: var(--primary); text-transform: uppercase; margin-bottom: 0.2rem;">Resumen de la Operación</div>
                    <div style="font-size: 0.88rem; color: var(--text-primary); font-weight: 500;">${escapeHtml(log.resumen || '')}</div>
                </div>

                <!-- Diff Table -->
                <h4 style="margin: 0 0 0.5rem 0; font-family: 'Outfit', sans-serif; font-size: 0.95rem; color: var(--text-primary); display: flex; align-items: center; gap: 0.35rem;">
                    <i class="fa-solid fa-code-compare" style="color: var(--primary);"></i> Cambios Exactos Realizados (Antes vs. Después)
                </h4>
                ${diffHtml}

                ${log.userAgent ? `
                    <div style="margin-top: 1.25rem; font-size: 0.72rem; color: var(--text-muted); word-break: break-all;">
                        <strong>Navegador / Dispositivo:</strong> ${escapeHtml(log.userAgent)}
                    </div>
                ` : ''}
            </div>
            <div class="modal-footer" style="padding: 0.85rem 1.5rem; border-top: 1px solid var(--border-color); display: flex; justify-content: flex-end;">
                <button class="btn btn-secondary close-btn" style="padding: 0.45rem 1rem; font-size: 0.85rem;">Cerrar</button>
            </div>
        </div>
    `;

    const close = () => { modal.remove(); };
    modal.querySelector('.modal-close').addEventListener('click', close);
    modal.querySelector('.close-btn').addEventListener('click', close);
    document.body.appendChild(modal);
};
