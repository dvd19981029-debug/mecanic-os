/**
 * Mecanic OS - Configuración: Pestaña Empleados y Planilla
 */

import {
    saveDatabase,
    calculateElSalvadorPeriodPayroll,
    getActiveUser
} from '../../../app.js?v=103';

import { showToast, html, safe, hashPassword } from '../../utils.js?v=72';

export function getEmpleadosHtml(ctx) {
    const { db } = ctx;
    return `
        <div class="glass-card">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
                <h3>Catálogo de Técnicos / Empleados</h3>
                <button class="btn btn-primary" id="btn-add-tecnico" style="padding:0.4rem 0.8rem; font-size:0.8rem;"><i class="fa-solid fa-user-plus"></i> Nuevo Empleado</button>
            </div>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>Nombre</th>
                            <th>Especialidad</th>
                            <th>Salario Base</th>
                            <th>Comisiones (% Serv / % Rep)</th>
                            <th>Acción</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${safe(db.tecnicos.map(t => `
                            <tr>
                                <td><strong>${t.Nombre_Completo}</strong></td>
                                <td>${t.Especialidad || 'Mecánico General'}</td>
                                <td>$ ${parseFloat(t.Salario_Base).toFixed(2)}</td>
                                <td>${t.Comision_Servicios !== undefined ? t.Comision_Servicios : 10}% / ${t.Comision_Productos !== undefined ? t.Comision_Productos : 0}%</td>
                                <td>
                                    <div style="display:flex; gap:0.35rem;">
                                        <button class="btn btn-secondary btn-payroll" data-id="${t.Tecnico_ID}" style="padding:0.25rem 0.5rem; font-size:0.75rem;"><i class="fa-solid fa-calculator"></i> Planilla</button>
                                        <button class="btn btn-secondary btn-expediente" data-id="${t.Tecnico_ID}" style="padding:0.25rem 0.5rem; font-size:0.75rem;"><i class="fa-solid fa-folder-open"></i> Expediente</button>
                                        <button class="btn btn-secondary btn-edit-tecnico" data-id="${t.Tecnico_ID}" style="padding:0.25rem 0.5rem; font-size:0.75rem;"><i class="fa-solid fa-pen"></i></button>
                                        <button class="btn btn-secondary btn-delete-tecnico" data-id="${t.Tecnico_ID}" style="padding:0.25rem 0.5rem; font-size:0.75rem; color:var(--danger);"><i class="fa-solid fa-trash"></i></button>
                                    </div>
                                </td>
                            </tr>
                        `).join(''))}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

export function bindEmpleadosTab(container, ctx) {
    const { db, refresh } = ctx;
    container.innerHTML = getEmpleadosHtml(ctx);

    const populateEmployeeRolesDropdown = (selectedRoleValue = 'Técnico') => {
        const accesoSelector = document.getElementById('tecnico-acceso');
        if (accesoSelector) {
            const allRoles = ['Administrador', 'Técnico', 'Recepcionista', ...(db.custom_roles || [])];
            accesoSelector.innerHTML = allRoles.map(r => `<option value="${r}">${r}</option>`).join('');
            accesoSelector.value = selectedRoleValue;
        }
    };

    // Bind Payroll & Expediente buttons
    document.querySelectorAll('.btn-payroll').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-id');
            const t = db.tecnicos.find(x => x.Tecnico_ID === id);
            const sumBonos = (t.Bonos || []).reduce((sum, b) => sum + parseFloat(b.Monto || 0), 0);
            openPayrollCalculation(t, sumBonos, ctx);
        });
    });

    document.querySelectorAll('.btn-expediente').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-id');
            const t = db.tecnicos.find(x => x.Tecnico_ID === id);
            openExpedienteModal(t, ctx);
        });
    });

    async function resolveEmployeePin(t) {
        if (!t) return '1234';
        if (t.Pin) return t.Pin;
        if (t.Contraseña) {
            if (t.Contraseña.length !== 64 || !/^[0-9a-fA-F]{64}$/.test(t.Contraseña)) {
                return t.Contraseña;
            }
            const targetHash = t.Contraseña.toLowerCase();
            const hash1234 = await hashPassword("1234");
            if (hash1234 === targetHash) {
                t.Pin = '1234';
                return '1234';
            }
            for (let i = 0; i <= 9999; i++) {
                const pinStr = i.toString().padStart(4, '0');
                const h = await hashPassword(pinStr);
                if (h === targetHash) {
                    t.Pin = pinStr;
                    return pinStr;
                }
            }
        }
        return t.Pin || '1234';
    }

    // Edit Employee button
    document.querySelectorAll('.btn-edit-tecnico').forEach(btn => {
        btn.addEventListener('click', async () => {
            const id = btn.getAttribute('data-id');
            const t = db.tecnicos.find(x => x.Tecnico_ID === id);
            if (t) {
                document.getElementById('tecnico-modal-title').textContent = 'Editar Empleado';
                document.getElementById('tecnico-id').value = t.Tecnico_ID;
                document.getElementById('tecnico-nombre').value = t.Nombre_Completo || '';
                document.getElementById('tecnico-email').value = t.Email || '';
                document.getElementById('tecnico-telefono').value = t.Telefono || '';
                document.getElementById('tecnico-especialidad').value = t.Especialidad || 'Mecánico General';
                populateEmployeeRolesDropdown(t.Nivel_Acceso || 'Técnico');
                document.getElementById('tecnico-salario').value = t.Salario_Base || 365;

                const passInput = document.getElementById('tecnico-pass');
                const eyeIcon = document.getElementById('tecnico-pass-eye-icon');
                if (passInput) passInput.type = 'password';
                if (eyeIcon) eyeIcon.className = 'fa-solid fa-eye';
                const pin = await resolveEmployeePin(t);
                if (passInput) passInput.value = pin;

                document.getElementById('tecnico-comision-servicios').value = t.Comision_Servicios !== undefined ? t.Comision_Servicios : 10;
                document.getElementById('tecnico-comision-productos').value = t.Comision_Productos !== undefined ? t.Comision_Productos : 0;
                document.getElementById('tecnico-modal').classList.add('active');
            }
        });
    });

    // Delete Employee button
    document.querySelectorAll('.btn-delete-tecnico').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-id');
            const activeUser = getActiveUser();
            if (activeUser && activeUser.Tecnico_ID === id) {
                showToast("No puedes eliminar al usuario activo", "warning");
                return;
            }
            if (confirm("¿Está seguro de que desea eliminar a este empleado del catálogo?")) {
                const currentDb = window.getDatabase();
                currentDb.tecnicos = currentDb.tecnicos.filter(x => x.Tecnico_ID !== id);
                saveDatabase(currentDb);
                showToast("Empleado eliminado del catálogo", "success");
                refresh();
            }
        });
    });

    // Add Employee button
    document.getElementById('btn-add-tecnico').addEventListener('click', () => {
        document.getElementById('tecnico-modal-title').textContent = 'Registrar Empleado';
        document.getElementById('tecnico-id').value = '';
        document.getElementById('tecnico-nombre').value = '';
        document.getElementById('tecnico-email').value = '';
        document.getElementById('tecnico-telefono').value = '';
        document.getElementById('tecnico-especialidad').value = 'Mecánico General';
        populateEmployeeRolesDropdown('Técnico');
        document.getElementById('tecnico-salario').value = '365';
        
        const passInput = document.getElementById('tecnico-pass');
        const eyeIcon = document.getElementById('tecnico-pass-eye-icon');
        if (passInput) {
            passInput.type = 'password';
            passInput.value = '1234';
        }
        if (eyeIcon) eyeIcon.className = 'fa-solid fa-eye';

        document.getElementById('tecnico-comision-servicios').value = '10';
        document.getElementById('tecnico-comision-productos').value = '0';
        document.getElementById('tecnico-modal').classList.add('active');
    });

    // Bind Eye Icon Password Toggle
    const togglePassBtn = document.getElementById('btn-toggle-tecnico-pass');
    if (togglePassBtn) {
        togglePassBtn.addEventListener('click', () => {
            const passInput = document.getElementById('tecnico-pass');
            const eyeIcon = document.getElementById('tecnico-pass-eye-icon');
            if (passInput) {
                const isPass = passInput.type === 'password';
                passInput.type = isPass ? 'text' : 'password';
                if (eyeIcon) {
                    eyeIcon.className = isPass ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
                }
            }
        });
    }

    // Bind Employee Form Submit
    const tecnicoForm = document.getElementById('tecnico-form');
    tecnicoForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('tecnico-id').value;
        const nombre = document.getElementById('tecnico-nombre').value.trim();
        const email = document.getElementById('tecnico-email').value.trim();
        const telefono = document.getElementById('tecnico-telefono').value.trim();
        const especialidad = document.getElementById('tecnico-especialidad').value.trim();
        const acceso = document.getElementById('tecnico-acceso').value;
        const salarioInput = document.getElementById('tecnico-salario');
        const pass = document.getElementById('tecnico-pass').value;
        const comisionServicios = parseFloat(document.getElementById('tecnico-comision-servicios').value) || 0;
        const comisionProductos = parseFloat(document.getElementById('tecnico-comision-productos').value) || 0;

        if (!nombre) {
            showToast("Por favor, ingrese el nombre completo del empleado", "danger");
            document.getElementById('tecnico-nombre').focus();
            return;
        }
        if (!email || !email.includes('@')) {
            showToast("Por favor, ingrese un correo electrónico válido", "danger");
            document.getElementById('tecnico-email').focus();
            return;
        }
        if (!telefono) {
            showToast("Por favor, ingrese el teléfono de contacto", "danger");
            document.getElementById('tecnico-telefono').focus();
            return;
        }
        if (salarioInput.value === "" || parseFloat(salarioInput.value) < 0) {
            showToast("Por favor, ingrese un salario base válido", "danger");
            salarioInput.focus();
            return;
        }
        if (!pass) {
            showToast("Por favor, ingrese la contraseña de acceso", "danger");
            document.getElementById('tecnico-pass').focus();
            return;
        }

        const salario = parseFloat(salarioInput.value || 365);
        
        const currentDb = window.getDatabase();
        if (id) {
            const t = currentDb.tecnicos.find(x => x.Tecnico_ID === id);
            if (t) {
                t.Nombre_Completo = nombre;
                t.Email = email;
                t.Telefono = telefono;
                t.Especialidad = especialidad;
                t.Nivel_Acceso = acceso;
                t.Salario_Base = salario;
                if (pass) {
                    t.Contraseña = await hashPassword(pass);
                    t.Pin = pass;
                }
                t.Comision_Servicios = comisionServicios;
                t.Comision_Productos = comisionProductos;
            }
            showToast("Datos de empleado actualizados", "success");
        } else {
            const newId = `TEC-CS-${new Date().toISOString().slice(2,10).replace(/-/g,'')}-${Math.floor(100000 + Math.random() * 900000)}`;
            const hashedPass = await hashPassword(pass);
            currentDb.tecnicos.push({
                Tecnico_ID: newId,
                Nombre_Completo: nombre,
                Email: email,
                Telefono: telefono,
                Especialidad: especialidad,
                Nivel_Acceso: acceso,
                Salario_Base: salario,
                Contraseña: hashedPass,
                Pin: pass,
                Comision_Servicios: comisionServicios,
                Comision_Productos: comisionProductos,
                Incapacidades: [],
                Vacaciones: [],
                Bonos: []
            });
            showToast("Nuevo empleado registrado con éxito", "success");
        }
        saveDatabase(currentDb);
        document.getElementById('tecnico-modal').classList.remove('active');
        refresh();
    });

    // Bind Cancel and Close triggers for employee modal
    const closeTecnicoModal = () => {
        document.getElementById('tecnico-modal').classList.remove('active');
    };
    document.getElementById('close-tecnico-modal').addEventListener('click', closeTecnicoModal);
    document.getElementById('btn-cancel-tecnico').addEventListener('click', closeTecnicoModal);

}

// Expediente (Vacaciones, Incapacidades, Bonos) modal logic
export function openExpedienteModal(tech, ctx = {}) {
    const { db = window.getDatabase() } = ctx;
    const modal = document.getElementById('expediente-modal');
    const content = document.getElementById('expediente-content');
    
    let activeTab = 'incapacidades';
    
    function renderExpedienteTabs() {
        let listHTML = '';
        let formHTML = '';
        
        if (activeTab === 'incapacidades') {
            listHTML = (tech.Incapacidades || []).length === 0
                ? '<p style="color:var(--text-muted); font-size:0.85rem; padding:1rem 0; text-align:center;">No hay incapacidades registradas</p>'
                : `<table style="width:100%; font-size:0.85rem; border-collapse:collapse; margin-top:0.5rem;">
                    <thead><tr style="background-color:var(--bg-input);"><th style="padding:0.5rem;">Inicio</th><th style="padding:0.5rem;">Fin</th><th style="padding:0.5rem;">Días</th><th style="padding:0.5rem;">Diagnóstico</th><th style="padding:0.5rem;">Ref. ISSS</th></tr></thead>
                    <tbody>
                        ${safe(tech.Incapacidades.map(inc => {
                            const diff = Math.ceil((new Date(inc.Fin) - new Date(inc.Inicio)) / (1000 * 60 * 60 * 24)) + 1;
                            return `<tr><td style="padding:0.5rem;">${inc.Inicio}</td><td style="padding:0.5rem;">${inc.Fin}</td><td style="padding:0.5rem;">${diff} días</td><td style="padding:0.5rem;">${inc.Diagnostico}</td><td style="padding:0.5rem;">${inc.RefISSS || 'N/A'}</td></tr>`;
                        }).join(''))}
                    </tbody>
                   </table>`;
                   
            formHTML = `
                <form id="expediente-form-add" style="margin-top:1rem; display:flex; flex-direction:column; gap:0.75rem; border-top:1px solid var(--border-color); padding-top:1rem;">
                    <h4 style="color:var(--primary);">Registrar Incapacidad Médica</h4>
                    <div class="form-row">
                        <div class="form-group"><label>Fecha Inicio</label><input type="date" id="exp-inc-start" required></div>
                        <div class="form-group"><label>Fecha Fin</label><input type="date" id="exp-inc-end" required></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>Diagnóstico / Motivo</label><input type="text" id="exp-inc-diag" placeholder="Ej. Accidente, Gripe..." required></div>
                        <div class="form-group"><label>Número de Licencia ISSS</label><input type="text" id="exp-inc-ref" placeholder="Certificado #"></div>
                    </div>
                    <button type="submit" class="btn btn-primary" style="width:fit-content; align-self:flex-end;"><i class="fa-solid fa-save"></i> Registrar Incapacidad</button>
                </form>
            `;
        } else if (activeTab === 'vacaciones') {
            listHTML = (tech.Vacaciones || []).length === 0
                ? '<p style="color:var(--text-muted); font-size:0.85rem; padding:1rem 0; text-align:center;">No hay vacaciones registradas</p>'
                : `<table style="width:100%; font-size:0.85rem; border-collapse:collapse; margin-top:0.5rem;">
                    <thead><tr style="background-color:var(--bg-input);"><th style="padding:0.5rem;">Inicio</th><th style="padding:0.5rem;">Fin</th><th style="padding:0.5rem;">Días</th><th style="padding:0.5rem;">Detalles</th></tr></thead>
                    <tbody>
                        ${safe(tech.Vacaciones.map(v => {
                            const diff = Math.ceil((new Date(v.Fin) - new Date(v.Inicio)) / (1000 * 60 * 60 * 24)) + 1;
                            return `<tr><td style="padding:0.5rem;">${v.Inicio}</td><td style="padding:0.5rem;">${v.Fin}</td><td style="padding:0.5rem;">${diff} días</td><td style="padding:0.5rem;">${v.Detalles || 'Período regular'}</td></tr>`;
                        }).join(''))}
                    </tbody>
                   </table>`;
                   
            formHTML = `
                <form id="expediente-form-add" style="margin-top:1rem; display:flex; flex-direction:column; gap:0.75rem; border-top:1px solid var(--border-color); padding-top:1rem;">
                    <h4 style="color:var(--primary);">Registrar Vacaciones Tomadas</h4>
                    <div class="form-row">
                        <div class="form-group"><label>Fecha Inicio</label><input type="date" id="exp-vac-start" required></div>
                        <div class="form-group"><label>Fecha Fin</label><input type="date" id="exp-vac-end" required></div>
                    </div>
                    <div class="form-group"><label>Comentarios / Prima Vacacional (30%)</label><input type="text" id="exp-vac-notes" placeholder="Ej. Con prima 30% cancelada..."></div>
                    <button type="submit" class="btn btn-primary" style="width:fit-content; align-self:flex-end;"><i class="fa-solid fa-save"></i> Registrar Vacación</button>
                </form>
            `;
        } else {
            listHTML = (tech.Bonos || []).length === 0
                ? '<p style="color:var(--text-muted); font-size:0.85rem; padding:1rem 0; text-align:center;">No hay bonos o extras registrados</p>'
                : `<table style="width:100%; font-size:0.85rem; border-collapse:collapse; margin-top:0.5rem;">
                    <thead><tr style="background-color:var(--bg-input);"><th style="padding:0.5rem;">Fecha</th><th style="padding:0.5rem;">Monto</th><th style="padding:0.5rem;">Concepto</th></tr></thead>
                    <tbody>
                        ${safe(tech.Bonos.map(b => `<tr><td style="padding:0.5rem;">${new Date(b.Fecha).toLocaleDateString('es-SV')}</td><td style="padding:0.5rem; font-weight:700; color:var(--cyan);">$ ${parseFloat(b.Monto).toFixed(2)}</td><td style="padding:0.5rem;">${b.Concepto}</td></tr>`).join(''))}
                    </tbody>
                   </table>`;
                   
            formHTML = `
                <form id="expediente-form-add" style="margin-top:1rem; display:flex; flex-direction:column; gap:0.75rem; border-top:1px solid var(--border-color); padding-top:1rem;">
                    <h4 style="color:var(--primary);">Registrar Extra / Bono / Comisión</h4>
                    <div class="form-row">
                        <div class="form-group"><label>Monto del Pago Extra ($)</label><input type="number" id="exp-bon-monto" min="0.01" step="0.01" required></div>
                        <div class="form-group"><label>Concepto del Pago</label><input type="text" id="exp-bon-concepto" placeholder="Ej. Comisión por labor, Bono trimestral" required></div>
                    </div>
                    <button type="submit" class="btn btn-primary" style="width:fit-content; align-self:flex-end;"><i class="fa-solid fa-save"></i> Registrar Pago Extra</button>
                </form>
            `;
        }
        
        content.innerHTML = html`
            <div style="margin-top:1rem; display:flex; flex-direction:column; gap:1rem;">
                <div>
                    <strong style="font-size:1.15rem; color:var(--cyan);">${tech.Nombre_Completo}</strong>
                    <p style="font-size:0.8rem; color:var(--text-secondary);">Historial Laboral del Taller</p>
                </div>
                
                <div style="display:flex; border-bottom:1px solid var(--border-color); gap:0.5rem; padding-bottom:0.25rem;">
                    <button class="btn ${activeTab === 'incapacidades' ? 'btn-primary' : 'btn-secondary'}" id="tab-inc" style="padding:0.4rem 0.8rem; font-size:0.8rem;"><i class="fa-solid fa-bed-pulse"></i> Incapacidades</button>
                    <button class="btn ${activeTab === 'vacaciones' ? 'btn-primary' : 'btn-secondary'}" id="tab-vac" style="padding:0.4rem 0.8rem; font-size:0.8rem;"><i class="fa-solid fa-umbrella-beach"></i> Vacaciones</button>
                    <button class="btn ${activeTab === 'bonos' ? 'btn-primary' : 'btn-secondary'}" id="tab-bon" style="padding:0.4rem 0.8rem; font-size:0.8rem;"><i class="fa-solid fa-hand-holding-dollar"></i> Bonos y Extras</button>
                </div>
                
                <div class="table-container" style="max-height:220px; overflow-y:auto; border:1px solid var(--border-color); border-radius:var(--radius-sm);">
                    ${safe(listHTML)}
                </div>
                
                ${safe(formHTML)}
            </div>
        `;
        
        document.getElementById('tab-inc').addEventListener('click', () => { activeTab = 'incapacidades'; renderExpedienteTabs(); });
        document.getElementById('tab-vac').addEventListener('click', () => { activeTab = 'vacaciones'; renderExpedienteTabs(); });
        document.getElementById('tab-bon').addEventListener('click', () => { activeTab = 'bonos'; renderExpedienteTabs(); });
        
        const formAdd = document.getElementById('expediente-form-add');
        if (formAdd) {
            formAdd.addEventListener('submit', (e) => {
                e.preventDefault();
                
                if (activeTab === 'incapacidades') {
                    const start = document.getElementById('exp-inc-start').value;
                    const end = document.getElementById('exp-inc-end').value;
                    const diag = document.getElementById('exp-inc-diag').value;
                    const ref = document.getElementById('exp-inc-ref').value;
                    
                    tech.Incapacidades.unshift({ Inicio: start, Fin: end, Diagnostico: diag, RefISSS: ref });
                    showToast("Incapacidad registrada en expediente", "success");
                } else if (activeTab === 'vacaciones') {
                    const start = document.getElementById('exp-vac-start').value;
                    const end = document.getElementById('exp-vac-end').value;
                    const notes = document.getElementById('exp-vac-notes').value;
                    
                    tech.Vacaciones.unshift({ Inicio: start, Fin: end, Detalles: notes });
                    showToast("Vacaciones registradas en expediente", "success");
                } else {
                    const amt = parseFloat(document.getElementById('exp-bon-monto').value);
                    const conc = document.getElementById('exp-bon-concepto').value;
                    
                    tech.Bonos.unshift({ Fecha: Date.now(), Monto: amt, Concepto: conc });
                    showToast("Bono/Comisión extra registrado", "success");
                }
                
                saveDatabase(db);
                renderExpedienteTabs();
            });
        }
    }
    
    renderExpedienteTabs();
    modal.classList.add('active');

    const closeExpBtn = document.getElementById('close-expediente-modal');
    if (closeExpBtn) {
        closeExpBtn.onclick = () => modal.classList.remove('active');
    }
    modal.onclick = (e) => {
        if (e.target === modal) modal.classList.remove('active');
    };
}

export function openPayrollCalculation(tech, initialBonos = 0, ctx = {}) {
    const { db = window.getDatabase(), refresh = () => {} } = ctx;
    const payrollContent = document.getElementById('payroll-content');
    
    function updateCalcView(sal, bonos) {
        const calc = calculateElSalvadorPeriodPayroll(sal, bonos, 'M');
        payrollContent.innerHTML = html`
            <div style="display:flex; flex-direction:column; gap:1.25rem; margin-top:1rem;">
                <div>
                    <strong style="font-size:1.1rem; color:var(--primary);">${tech.Nombre_Completo}</strong>
                    <p style="font-size:0.8rem; color:var(--text-secondary);">${tech.Especialidad || 'Mecánico'} • ${tech.Nivel_Acceso}</p>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>Salario Base ($)</label>
                        <input type="number" id="calc-salario-base" value="${sal}" step="50" min="365">
                    </div>
                    <div class="form-group">
                        <label>Bonos / Extras / Comisiones ($)</label>
                        <input type="number" id="calc-bonos" value="${bonos}" step="10" min="0">
                    </div>
                </div>
                
                <div style="border-top:1px solid var(--border-color); padding-top:1rem;">
                    <h4 style="margin-bottom:0.75rem; color:var(--text-secondary);">Deducciones de Ley (Empleado)</h4>
                    <table style="width:100%; font-size:0.85rem; border:none; margin-bottom:1rem;">
                        <tr style="border:none;"><td style="padding:0.35rem 0; border:none;">Ingresos Totales:</td><td style="text-align:right; font-weight:600; border:none;">$ ${calc.totalGravado.toFixed(2)}</td></tr>
                        <tr style="border:none;"><td style="padding:0.35rem 0; border:none;">ISSS Seguro Social (3.0%):</td><td style="text-align:right; color:var(--danger); border:none;">- $ ${calc.isssEmployee.toFixed(2)}</td></tr>
                        <tr style="border:none;"><td style="padding:0.35rem 0; border:none;">AFP Pensiones (7.25%):</td><td style="text-align:right; color:var(--danger); border:none;">- $ ${calc.afpEmployee.toFixed(2)}</td></tr>
                        <tr style="border:none;"><td style="padding:0.35rem 0; border:none;">Impuesto Renta Retención (ISR):</td><td style="text-align:right; color:var(--danger); border:none;">- $ ${calc.isr.toFixed(2)}</td></tr>
                        <tr style="border:none; font-weight:bold; font-size:1rem; border-top:1px solid var(--border-color);"><td style="padding:0.5rem 0; border:none;">Salario Neto a Recibir:</td><td style="text-align:right; color:var(--success); border:none;">$ ${calc.netSalary.toFixed(2)}</td></tr>
                    </table>
                </div>
                
                <div style="border-top:1px solid var(--border-color); padding-top:1rem; background-color:rgba(255,255,255,0.01); padding:1rem; border-radius:var(--radius-md);">
                    <h4 style="margin-bottom:0.5rem; color:var(--text-secondary);">Aportaciones Patronales (Costo Taller)</h4>
                    <table style="width:100%; font-size:0.85rem; border:none; margin-bottom:0.5rem;">
                        <tr style="border:none;"><td style="padding:0.25rem 0; border:none;">ISSS Patronal (7.50%):</td><td style="text-align:right; border:none;">$ ${calc.isssEmployer.toFixed(2)}</td></tr>
                        <tr style="border:none;"><td style="padding:0.25rem 0; border:none;">AFP Patronal (8.75%):</td><td style="text-align:right; border:none;">$ ${calc.afpEmployer.toFixed(2)}</td></tr>
                        <tr style="border:none;"><td style="padding:0.25rem 0; border:none;">INSAFORP (1.00%):</td><td style="text-align:right; border:none;">$ ${calc.insaforp.toFixed(2)}</td></tr>
                        <tr style="border:none; font-weight:bold; border-top:1px solid var(--border-color);"><td style="padding:0.5rem 0; border:none;">Costo Mensual Total:</td><td style="text-align:right; color:var(--cyan); border:none;">$ ${calc.employerCost.toFixed(2)}</td></tr>
                    </table>
                </div>
                
                <div style="display:flex; justify-content:flex-end; gap:1rem; margin-top:1rem;">
                    <button class="btn btn-secondary" id="btn-calc-close">Cerrar</button>
                    <button class="btn btn-primary" id="btn-calc-save-sal"><i class="fa-solid fa-floppy-disk"></i> Guardar Salario Base</button>
                </div>
            </div>
        `;
        
        document.getElementById('calc-salario-base').addEventListener('change', (e) => {
            const s = parseFloat(e.target.value || 0);
            updateCalcView(s, parseFloat(document.getElementById('calc-bonos').value || 0));
        });
        document.getElementById('calc-bonos').addEventListener('change', (e) => {
            const b = parseFloat(e.target.value || 0);
            updateCalcView(parseFloat(document.getElementById('calc-salario-base').value || 0), b);
        });
        
        document.getElementById('btn-calc-close').addEventListener('click', () => {
            document.getElementById('payroll-modal').classList.remove('active');
        });
        
        document.getElementById('btn-calc-save-sal').addEventListener('click', () => {
            const s = parseFloat(document.getElementById('calc-salario-base').value || 0);
            tech.Salario_Base = s;
            saveDatabase(db);
            showToast("Salario base actualizado para planilla", "success");
            document.getElementById('payroll-modal').classList.remove('active');
            refresh();
        });
    }
    
    updateCalcView(tech.Salario_Base, initialBonos);
    const pModal = document.getElementById('payroll-modal');
    if (pModal) {
        pModal.classList.add('active');
        const closePayBtn = document.getElementById('close-payroll-modal');
        if (closePayBtn) {
            closePayBtn.onclick = () => pModal.classList.remove('active');
        }
        pModal.onclick = (e) => {
            if (e.target === pModal) pModal.classList.remove('active');
        };
    }
}
