/**
 * Mecanic OS - Configuration View Module
 */

import {
    getWorkshopConfig,
    getActiveUser
} from '../../app.js?v=100';

import { html } from '../utils.js?v=72';

import { bindTallerTab } from './configuracion/taller_tab.js?v=10';
import { bindEmpleadosTab } from './configuracion/empleados_tab.js?v=10';
import { bindProductosTab } from './configuracion/productos_tab.js?v=10';
import { bindServiciosTab, bindPromocionesTab } from './configuracion/servicios_promos_tab.js?v=10';
import { renderChecklistConfig } from './configuracion/checklist.js?v=10';
import { renderMarcasModelosConfig } from './configuracion/marcas_modelos.js?v=10';

// Configuration active tab state
let activeConfigTab = 'taller';

export function renderConfiguracion(container, queryParams) {
    const activeUser = typeof getActiveUser === 'function' ? getActiveUser() : null;
    const roleName = activeUser ? activeUser.Nivel_Acceso || "Mecánico" : "Mecánico";
    const searchRole = roleName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const isAdmin = searchRole === "administrador";
    const db = window.getDatabase();
    if (queryParams && queryParams.tab) {
        activeConfigTab = queryParams.tab;
    }

    const ws = getWorkshopConfig(db);

    // Initialize techs properties if missing
    db.tecnicos.forEach(t => {
        if (t.Salario_Base === undefined) {
            t.Salario_Base = t.Tecnico_ID.includes('181025') ? 1200 : 750;
        }
        if (!t.Incapacidades) t.Incapacidades = [];
        if (!t.Vacaciones) t.Vacaciones = [];
        if (!t.Bonos) t.Bonos = [];
    });

    // Render outer structure
    container.innerHTML = html`
        <div style="display:flex; flex-direction:column; gap:1.5rem;">
            <div class="saas-tabs-container" style="margin-bottom: 0.5rem;">
                <button class="saas-tab-btn ${activeConfigTab === 'taller' ? 'active' : ''}" data-tab="taller"><i class="fa-solid fa-sliders"></i> Taller y Roles</button>
                <button class="saas-tab-btn ${activeConfigTab === 'vehiculos_catalogo' ? 'active' : ''}" data-tab="vehiculos_catalogo"><i class="fa-solid fa-car"></i> Marcas y Modelos</button>
                <button class="saas-tab-btn ${activeConfigTab === 'empleados' ? 'active' : ''}" data-tab="empleados"><i class="fa-solid fa-users-gear"></i> Empleados</button>
                <button class="saas-tab-btn ${activeConfigTab === 'productos' ? 'active' : ''}" data-tab="productos"><i class="fa-solid fa-boxes-stacked"></i> Repuestos / Productos</button>
                <button class="saas-tab-btn ${activeConfigTab === 'servicios' ? 'active' : ''}" data-tab="servicios"><i class="fa-solid fa-screwdriver-wrench"></i> Servicios / Mano de Obra</button>
                <button class="saas-tab-btn ${activeConfigTab === 'promociones' ? 'active' : ''}" data-tab="promociones"><i class="fa-solid fa-tags"></i> Promociones</button>
                <button class="saas-tab-btn ${activeConfigTab === 'checklist' ? 'active' : ''}" data-tab="checklist"><i class="fa-solid fa-list-check"></i> Formulario de Ingreso</button>
            </div>
            
            <div id="config-tab-content-area">
                <!-- Tab specific HTML goes here -->
            </div>
        </div>
        
        <!-- Payroll Modal -->
        <div id="payroll-modal" class="modal">
            <div class="modal-content glass-card" style="max-width: 600px;">
                <div class="modal-header">
                    <h2>Cálculo de Planilla (Leyes de El Salvador)</h2>
                    <button class="close-modal-btn" id="close-payroll-modal">&times;</button>
                </div>
                <div id="payroll-content">
                    <!-- Dynamic calculation -->
                </div>
            </div>
        </div>

        <!-- Expediente Modal -->
        <div id="expediente-modal" class="modal">
            <div class="modal-content glass-card" style="max-width: 700px; max-height: 90vh; overflow-y: auto;">
                <div class="modal-header">
                    <h2>Expediente Laboral</h2>
                    <button class="close-modal-btn" id="close-expediente-modal">&times;</button>
                </div>
                <div id="expediente-content">
                    <!-- Dynamic content -->
                </div>
            </div>
        </div>

        <!-- Tecnico Modal -->
        <div id="tecnico-modal" class="modal">
            <div class="modal-content glass-card" style="max-width: 500px;">
                <div class="modal-header">
                    <h2 id="tecnico-modal-title">Registrar Empleado</h2>
                    <button class="close-modal-btn" id="close-tecnico-modal">&times;</button>
                </div>
                <form id="tecnico-form" novalidate style="display:flex; flex-direction:column; gap:1rem; margin-top:1rem;">
                    <input type="hidden" id="tecnico-id">
                    <div class="form-group">
                        <label>Nombre Completo</label>
                        <input type="text" id="tecnico-nombre" required placeholder="Nombre y Apellido">
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Email</label>
                            <input type="email" id="tecnico-email" required placeholder="ejemplo@correo.com">
                        </div>
                        <div class="form-group">
                            <label>Teléfono</label>
                            <input type="text" id="tecnico-telefono" required placeholder="7000-0000">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Especialidad</label>
                            <input type="text" id="tecnico-especialidad" placeholder="Mecánico, Electricista, etc.">
                        </div>
                        <div class="form-group">
                            <label>Nivel de Acceso</label>
                            <select id="tecnico-acceso" style="padding:0.6rem; background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-primary); border-radius:4px; height:38px;">
                                <!-- Poblado dinámicamente -->
                            </select>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Salario Base ($)</label>
                            <input type="number" id="tecnico-salario" required min="365" step="1" value="365">
                        </div>
                        <div class="form-group">
                            <label>Contraseña Acceso</label>
                            <div style="position: relative; display: flex; align-items: center;">
                                <input type="password" id="tecnico-pass" required value="1234" style="width: 100%; padding-right: 2.5rem;">
                                <button type="button" id="btn-toggle-tecnico-pass" style="position: absolute; right: 0.5rem; background: none; border: none; color: var(--text-secondary); cursor: pointer; padding: 0.4rem; display: flex; align-items: center; justify-content: center; font-size: 1rem; transition: color 0.2s;" title="Mostrar / Ocultar Contraseña">
                                    <i class="fa-solid fa-eye" id="tecnico-pass-eye-icon"></i>
                                </button>
                            </div>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>% Comisión Servicios (Mano de Obra)</label>
                            <input type="number" id="tecnico-comision-servicios" required min="0" max="100" step="0.1" value="10">
                        </div>
                        <div class="form-group">
                            <label>% Comisión Repuestos (Productos)</label>
                            <input type="number" id="tecnico-comision-productos" required min="0" max="100" step="0.1" value="0">
                        </div>
                    </div>
                    <div style="display:flex; justify-content:flex-end; gap:1rem; margin-top:0.5rem;">
                        <button type="button" class="btn btn-secondary" id="btn-cancel-tecnico">Cancelar</button>
                        <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Guardar</button>
                    </div>
                </form>
            </div>
        </div>

        <!-- Producto Modal -->
        <div id="producto-modal" class="modal">
            <div class="modal-content glass-card" style="max-width: 580px;">
                <div class="modal-header">
                    <h2 id="producto-modal-title">Registrar Producto / Repuesto</h2>
                    <button class="close-modal-btn" id="close-producto-modal">&times;</button>
                </div>
                <form id="producto-form" novalidate style="display:flex; flex-direction:column; gap:1rem; margin-top:1rem;">
                    <input type="hidden" id="producto-original-id">
                    <div class="form-row">
                        <div class="form-group">
                            <label>Código de Producto / Repuesto</label>
                            <input type="text" id="producto-id" required placeholder="Ej. PROD-CS-230722-120000">
                        </div>
                        <div class="form-group">
                            <label><i class="fa-solid fa-barcode"></i> Código de Barra (Barra)</label>
                            <input type="text" id="producto-barra" placeholder="Ej. 750123456789 (Escáner)">
                        </div>
                    </div>
                    <div class="form-group">
                        <label>Descripción / Nombre del Repuesto</label>
                        <input type="text" id="producto-descripcion" required placeholder="Ej. Balatas delanteras">
                    </div>
                    <div class="form-group">
                        <label><i class="fa-solid fa-car-side"></i> Aplicación (Modelos / Vehículos compatibles)</label>
                        <input type="text" id="producto-aplicacion" placeholder="Ej. Toyota Hilux 2.8 / Fortuner 2016-2023">
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Precio Compra ($ Sin IVA)</label>
                            <input type="number" id="producto-precio-compra" required min="0" step="0.01" value="0.00">
                        </div>
                        <div class="form-group">
                            <label>% Ganancia</label>
                            <input type="number" id="producto-ganancia-pct" min="0" step="0.1" placeholder="N/A" style="font-weight:bold; padding:0.6rem; border-radius:6px; border:1px solid var(--border-color);">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label id="lbl-producto-precio-venta">Precio Venta ($ Sin IVA)</label>
                            <input type="number" id="producto-precio-venta" required min="0" step="0.01" value="0.00">
                        </div>
                        <div class="form-group">
                            <label id="lbl-producto-precio-iva">Precio Venta con IVA (13% Auto)</label>
                            <input type="text" id="producto-precio-iva" readonly style="background:rgba(255,255,255,0.05); color:var(--text-muted); padding:0.6rem; border-radius:6px; border:1px solid var(--border-color);">
                        </div>
                    </div>
                    <div class="form-row" style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:0.75rem;">
                        <div class="form-group">
                            <label>Stock Mínimo</label>
                            <input type="number" id="producto-minimos" required min="0" step="1" value="1">
                        </div>
                        <div class="form-group">
                            <label>Presentación / Unidad</label>
                            <input type="text" id="producto-presentacion" required value="Unidad" placeholder="Ej. Unidad, Galón">
                        </div>
                        <div class="form-group">
                            <label>Descuento</label>
                            <select id="producto-descuento" style="padding:0.6rem; border-radius:6px; border:1px solid var(--border-color); background:var(--bg-input); color:var(--text-primary); width:100%;">
                                <option value="SI">SI (Aplica)</option>
                                <option value="NO">NO (Sin desc.)</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-group">
                        <label><i class="fa-solid fa-note-sticky"></i> Notas Producto (Observaciones / Marca)</label>
                        <input type="text" id="producto-notas" placeholder="Ej. MOBIL CK4 / Filtro con válvula check">
                    </div>
                    <div style="margin-top:0.25rem;">
                        <label style="display:flex; align-items:center; gap:0.75rem; cursor:pointer; padding:0.75rem 1rem; border-radius:8px; border:1px solid var(--border-color); background:rgba(255,255,255,0.02); user-select:none;" id="lbl-consumible">
                            <input type="checkbox" id="producto-consumible" style="width:18px; height:18px; accent-color:var(--warning); cursor:pointer;">
                            <div>
                                <div style="font-weight:600; font-size:0.9rem;">🧴 Producto Consumible</div>
                                <div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">Ej: jabones, lubricantes, materiales de limpieza. <strong style="color:var(--warning);">No afecta inventario</strong> cuando se registra una compra.</div>
                            </div>
                        </label>
                    </div>
                    <div style="display:flex; justify-content:flex-end; gap:1rem; margin-top:0.5rem;">
                        <button type="button" class="btn btn-secondary" id="btn-cancel-producto">Cancelar</button>
                        <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Guardar</button>
                    </div>
                </form>
            </div>
        </div>

        <!-- Servicio Modal -->
        <div id="servicio-modal" class="modal">
            <div class="modal-content glass-card" style="max-width: 500px;">
                <div class="modal-header">
                    <h2 id="servicio-modal-title">Registrar Servicio / Mano de Obra</h2>
                    <button class="close-modal-btn" id="close-servicio-modal">&times;</button>
                </div>
                <form id="servicio-form" novalidate style="display:flex; flex-direction:column; gap:1rem; margin-top:1rem;">
                    <input type="hidden" id="servicio-id">
                    <div class="form-group">
                        <label>Descripción del Servicio</label>
                        <input type="text" id="servicio-descripcion" required placeholder="Ej. Cambio de Aceite">
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label id="lbl-servicio-precio">Precio Unitario ($ Sin IVA)</label>
                            <input type="number" id="servicio-precio" required min="0" step="0.01" value="0.00">
                        </div>
                        <div class="form-group">
                            <label>Unidad de Medida</label>
                            <select id="servicio-unidad" style="padding:0.6rem; border-radius:6px; border:1px solid var(--border-color); background:var(--bg-input); color:var(--text-primary);">
                                <option value="Servicio">Servicio</option>
                                <option value="Hora">Hora</option>
                                <option value="Día">Día</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Categoría</label>
                            <select id="servicio-categoria" style="padding:0.6rem; border-radius:6px; border:1px solid var(--border-color); background:var(--bg-input); color:var(--text-primary);">
                                <option value="MO001">Mecánica General</option>
                                <option value="MO002">Electricidad</option>
                                <option value="MO003">Enderezado y Pintura</option>
                                <option value="MO004">Otros Servicios</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Precio Editable en Presupuestos?</label>
                            <select id="servicio-editable" style="padding:0.6rem; border-radius:6px; border:1px solid var(--border-color); background:var(--bg-input); color:var(--text-primary);">
                                <option value="SI">Sí</option>
                                <option value="NO">No</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Aplica IVA?</label>
                            <select id="servicio-iva" style="padding:0.6rem; border-radius:6px; border:1px solid var(--border-color); background:var(--bg-input); color:var(--text-primary);">
                                <option value="SI">Sí</option>
                                <option value="NO">No</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Estado</label>
                            <select id="servicio-estado" style="padding:0.6rem; border-radius:6px; border:1px solid var(--border-color); background:var(--bg-input); color:var(--text-primary);">
                                <option value="Activo">Activo</option>
                                <option value="Inactivo">Inactivo</option>
                            </select>
                        </div>
                    </div>
                    <div style="display:flex; justify-content:flex-end; gap:1rem; margin-top:0.5rem;">
                        <button type="button" class="btn btn-secondary" id="btn-cancel-servicio">Cancelar</button>
                        <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Guardar</button>
                    </div>
                </form>
            </div>
        </div>

        <!-- Promocion Modal -->
        <div id="promocion-modal" class="modal">
            <div class="modal-content glass-card" style="max-width: 500px;">
                <div class="modal-header">
                    <h2 id="promocion-modal-title">Registrar Promoción</h2>
                    <button class="close-modal-btn" id="close-promocion-modal">&times;</button>
                </div>
                <form id="promocion-form" novalidate style="display:flex; flex-direction:column; gap:1rem; margin-top:1rem;">
                    <input type="hidden" id="promocion-id">
                    <div class="form-group">
                        <label>Nombre de la Promoción</label>
                        <input type="text" id="promocion-nombre" required placeholder="Ej. 10% Descuento Mano de Obra">
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Tipo de Promoción</label>
                            <select id="promocion-tipo" style="padding:0.6rem; border-radius:6px; border:1px solid var(--border-color); background:var(--bg-input); color:var(--text-primary);">
                                <option value="desc_mano_obra">% de descuento en Mano de Obra</option>
                                <option value="desc_productos">% de descuento en productos</option>
                                <option value="monto_fijo">Monto Fijo</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Valor</label>
                            <input type="number" id="promocion-valor" required min="0.01" step="0.01" value="0.00">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Fecha de Inicio</label>
                            <input type="date" id="promocion-fecha-inicio" style="padding:0.6rem; border-radius:6px; border:1px solid var(--border-color); background:var(--bg-input); color:var(--text-primary);">
                        </div>
                        <div class="form-group">
                            <label>Fecha de Fin</label>
                            <input type="date" id="promocion-fecha-fin" style="padding:0.6rem; border-radius:6px; border:1px solid var(--border-color); background:var(--bg-input); color:var(--text-primary);">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Estado</label>
                            <select id="promocion-estado" style="padding:0.6rem; border-radius:6px; border:1px solid var(--border-color); background:var(--bg-input); color:var(--text-primary);">
                                <option value="Activo">Activo</option>
                                <option value="Inactivo">Inactivo</option>
                            </select>
                        </div>
                    </div>
                    <div style="display:flex; justify-content:flex-end; gap:1rem; margin-top:0.5rem;">
                        <button type="button" class="btn btn-secondary" id="btn-cancel-promocion">Cancelar</button>
                        <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Guardar</button>
                    </div>
                </form>
            </div>
        </div>
    `;

    const preciosConIva = ws.features && ws.features.precios_con_iva === true;
    if (preciosConIva) {
        const lblVenta = document.getElementById('lbl-producto-precio-venta');
        if (lblVenta) lblVenta.textContent = 'Precio Venta ($ Con IVA)';
        
        const lblIva = document.getElementById('lbl-producto-precio-iva');
        if (lblIva) lblIva.textContent = 'Precio Venta Sin IVA (Calculado)';

        const lblServ = document.getElementById('lbl-servicio-precio');
        if (lblServ) lblServ.textContent = 'Precio Unitario ($ Con IVA)';
    }

    const tabContentArea = document.getElementById('config-tab-content-area');

    // Bind tabs switcher
    container.querySelectorAll('.saas-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            activeConfigTab = btn.getAttribute('data-tab');
            renderConfiguracion(container);
        });
    });


    const ctx = {
        db,
        ws,
        activeUser,
        isAdmin,
        preciosConIva,
        tabContentArea,
        refresh: () => renderConfiguracion(container)
    };

    // Populate Tab Content
    if (activeConfigTab === 'taller') {
        bindTallerTab(tabContentArea, ctx);
    } else if (activeConfigTab === 'empleados') {
        bindEmpleadosTab(tabContentArea, ctx);
    } else if (activeConfigTab === 'productos') {
        bindProductosTab(tabContentArea, ctx);
    } else if (activeConfigTab === 'servicios') {
        bindServiciosTab(tabContentArea, ctx);
    } else if (activeConfigTab === 'promociones') {
        bindPromocionesTab(tabContentArea, ctx);
    } else if (activeConfigTab === 'vehiculos_catalogo') {
        renderMarcasModelosConfig(tabContentArea, db);
    } else if (activeConfigTab === 'checklist') {
        renderChecklistConfig(tabContentArea, db);
    }
}

export { activeConfigTab };
