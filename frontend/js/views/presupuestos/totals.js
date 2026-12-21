/**
 * Mecanic OS - Presupuestos: Cálculos de Totales, Impuestos y Utilidades Puras
 */

export function stripProductApplication(desc, prod) {
    if (!desc || typeof desc !== 'string') return desc || '';
    if (!prod || !prod['Aplicación'] || !String(prod['Aplicación']).trim()) return desc;
    const appStr = String(prod['Aplicación']).trim();
    const regex = new RegExp(appStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    if (regex.test(desc)) {
        return desc.replace(regex, '').replace(/\s+/g, ' ').trim();
    }
    return desc;
}

export function numeroALetras(num) {
    const unidades = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];
    const decenas = ['', 'DIEZ', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
    const diezADiecinueve = ['DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISITE', 'DIECIOCHO', 'DIECINUEVE'];
    const veintiunoAVeintinueve = ['VEINTE', 'VEINTIUNO', 'VEINTIDOS', 'VEINTITRES', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISEIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'];
    const centenas = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];

    function convertirGrupo(n) {
        let output = '';
        if (n >= 100) {
            if (n === 100) return 'CIEN ';
            output += centenas[Math.floor(n / 100)] + ' ';
            n %= 100;
        }
        if (n >= 20) {
            if (n >= 20 && n <= 29) {
                output += veintiunoAVeintinueve[n - 20] + ' ';
            } else {
                output += decenas[Math.floor(n / 10)] + ' ';
                n %= 10;
                if (n > 0) {
                    output += 'Y ' + unidades[n] + ' ';
                }
            }
        } else if (n >= 10) {
            output += diezADiecinueve[n - 10] + ' ';
        } else if (n > 0) {
            output += unidades[n] + ' ';
        }
        return output;
    }

    if (num === 0) return 'CERO CON 00/100 DÓLARES';
    
    let entero = Math.floor(num);
    let decimales = Math.round((num - entero) * 100);
    let letras = '';

    if (entero >= 1000000) {
        let millones = Math.floor(entero / 1000000);
        if (millones === 1) {
            letras += 'UN MILLÓN ';
        } else {
            letras += convertirGrupo(millones) + 'MILLONES ';
        }
        entero %= 1000000;
    }

    if (entero >= 1000) {
        let miles = Math.floor(entero / 1000);
        if (miles === 1) {
            letras += 'MIL ';
        } else {
            letras += convertirGrupo(miles) + 'MIL ';
        }
        entero %= 1000;
    }

    if (entero > 0) {
        letras += convertirGrupo(entero);
    }

    const centavos = (decimales < 10 ? '0' : '') + decimales;
    return `${letras.trim()} CON ${centavos}/100 DÓLARES`;
}

/**
 * Motor Central Estandarizado de Totales e Impuestos - Mecanic OS
 */
export function calculateBudgetTotals({
    budget = {},
    products = [],
    labor = [],
    ws = {},
    client = {},
    db = {}
}) {
    const taxRate = parseFloat(budget['% Impuesto'] !== undefined ? budget['% Impuesto'] : 0.13);
    const taxMultiplier = 1 + taxRate;
    const mostrarIva = Boolean(!ws || ws.mostrar_iva_presupuesto !== 'no');
    const preciosConIva = Boolean(ws && ws.features && ws.features.precios_con_iva === true);

    const rawProducts = (products || []).map((p, idx) => {
        const qty = parseFloat(p.Cantidad !== undefined ? p.Cantidad : (p.qty || 1)) || 1;
        const rawUnitPrice = parseFloat(p.PrecioUnitario !== undefined ? p.PrecioUnitario : (p.unitPrice || 0)) || 0;
        const rawLine = Math.round(qty * rawUnitPrice * 100) / 100;
        
        const id = p['ID_Producto DPP'] || p.DPP || `PROD-${idx}`;
        const inventoryProd = db && db.productos ? db.productos.find(x => x['ID_ Producto'] === id) : null;
        const allowDiscount = inventoryProd ? String(inventoryProd.Descuento || '').trim().toUpperCase() !== 'NO' : true;
        
        const itemDisc = allowDiscount ? Math.min(parseFloat(p.Descuento || 0) || 0, rawLine) : 0;
        const baseAfterItem = Math.round((rawLine - itemDisc) * 100) / 100;
        const desc = p.Descripcion || p.description || 'Repuesto / Producto';
        return {
            ...p,
            Descripcion: desc,
            description: desc,
            Cantidad: qty,
            qty,
            PrecioUnitario: rawUnitPrice,
            rawUnitPrice,
            source: p,
            type: 'product',
            index: idx,
            id,
            unitMeasure: p.UnidadMedida || p.unidad || 'Pieza',
            allowDiscount,
            rawLine,
            itemDisc,
            baseAfterItem,
            catDisc: 0,
            globalDisc: 0,
            totalDisc: 0,
            effLine: 0
        };
    });

    const rawLabor = (labor || []).map((l, idx) => {
        const qty = parseFloat(l.Cantidad !== undefined ? l.Cantidad : (l.qty || 1)) || 1;
        const rawUnitPrice = parseFloat(l.PrecioUnitario !== undefined ? l.PrecioUnitario : (l.unitPrice || 0)) || 0;
        const rawLine = Math.round(qty * rawUnitPrice * 100) / 100;
        const itemDisc = Math.min(parseFloat(l.Descuento || 0) || 0, rawLine);
        const baseAfterItem = Math.round((rawLine - itemDisc) * 100) / 100;
        const desc = l.Descripcion || l.description || 'Mano de Obra / Servicio';
        return {
            ...l,
            Descripcion: desc,
            description: desc,
            Cantidad: qty,
            qty,
            PrecioUnitario: rawUnitPrice,
            rawUnitPrice,
            source: l,
            type: 'labor',
            index: idx,
            id: l.ID_ManoObra || l.ID_DetalleMO || `MO-${idx}`,
            unitMeasure: l.UnidadMedida || l.unidad || 'Servicio',
            allowDiscount: true,
            rawLine,
            itemDisc,
            baseAfterItem,
            catDisc: 0,
            globalDisc: 0,
            totalDisc: 0,
            effLine: 0
        };
    });

    const allLines = [...rawProducts, ...rawLabor];
    const sumProdRaw = Math.round(rawProducts.reduce((s, p) => s + p.rawLine, 0) * 100) / 100;
    const sumLabRaw = Math.round(rawLabor.reduce((s, l) => s + l.rawLine, 0) * 100) / 100;
    const rawSubtotal = Math.round((sumProdRaw + sumLabRaw) * 100) / 100;

    const promoId = budget.ID_Promocion || '';
    const promo = (db.promociones || []).find(pr => pr.ID_Promocion === promoId);

    let promoInfo = {
        applied: false,
        id: promoId,
        name: promo ? promo.Nombre : '',
        type: promo ? promo.Tipo : '',
        value: promo ? parseFloat(promo.Valor || 0) : 0,
        label: ''
    };

    if (promo) {
        promoInfo.applied = true;
        if (promo.Tipo === 'desc_mano_obra') {
            const pct = (parseFloat(promo.Valor || 0) || 0) / 100;
            promoInfo.label = `Desc. MO (${promo.Valor}%)`;
            rawLabor.forEach(l => {
                if (l.allowDiscount) {
                    l.catDisc = Math.round(l.baseAfterItem * pct * 100) / 100;
                }
            });
        } else if (promo.Tipo === 'desc_productos') {
            const pct = (parseFloat(promo.Valor || 0) || 0) / 100;
            promoInfo.label = `Desc. Prod (${promo.Valor}%)`;
            rawProducts.forEach(p => {
                if (p.allowDiscount) {
                    p.catDisc = Math.round(p.baseAfterItem * pct * 100) / 100;
                }
            });
        } else if (promo.Tipo === 'monto_fijo') {
            promoInfo.label = `Descuento Fijo ($${parseFloat(promo.Valor || 0).toFixed(2)})`;
        }
    }

    allLines.forEach(l => {
        l.baseAfterCat = Math.round(Math.max(0, l.baseAfterItem - l.catDisc) * 100) / 100;
    });

    const totalBaseAfterCat = Math.round(allLines.reduce((s, l) => s + l.baseAfterCat, 0) * 100) / 100;
    const totalBaseAfterCatEligible = Math.round(allLines.reduce((s, l) => s + (l.allowDiscount ? l.baseAfterCat : 0), 0) * 100) / 100;

    let targetGlobalDisc = 0;
    if (promo && promo.Tipo === 'monto_fijo') {
        targetGlobalDisc = parseFloat(promo.Valor || 0) || 0;
    } else if (!promo && budget.Descuento !== undefined) {
        targetGlobalDisc = parseFloat(budget.Descuento || 0) || 0;
    }
    targetGlobalDisc = Math.min(targetGlobalDisc, totalBaseAfterCatEligible);

    // Prorrateo sin fuga de centavos (Largest Remainder)
    if (targetGlobalDisc > 0 && totalBaseAfterCatEligible > 0) {
        const totalCentsToDistribute = Math.round(targetGlobalDisc * 100);
        let sumBaseCents = 0;

        const allocations = allLines.map((line, idx) => {
            if (!line.allowDiscount) {
                return { idx, baseCents: 0, rem: 0, allocatedCents: 0 };
            }
            const exactCents = (line.baseAfterCat / totalBaseAfterCatEligible) * totalCentsToDistribute;
            const baseCents = Math.floor(exactCents);
            const rem = exactCents - baseCents;
            sumBaseCents += baseCents;
            return { idx, baseCents, rem, allocatedCents: baseCents };
        });

        const deltaCents = totalCentsToDistribute - sumBaseCents;
        const sortedByRem = [...allocations].sort((a, b) => b.rem - a.rem);
        for (let i = 0; i < deltaCents; i++) {
            sortedByRem[i].allocatedCents += 1;
        }

        allocations.forEach(alloc => {
            allLines[alloc.idx].globalDisc = Math.round(alloc.allocatedCents) / 100;
        });
    }

    allLines.forEach(line => {
        line.totalDisc = Math.round((line.itemDisc + line.catDisc + line.globalDisc) * 100) / 100;
        line.effLine = Math.round(Math.max(0, line.rawLine - line.totalDisc) * 100) / 100;
    });

    const nativeTotalDiscount = Math.round(allLines.reduce((s, l) => s + l.totalDisc, 0) * 100) / 100;
    const nativeNetSubtotal = Math.round((rawSubtotal - nativeTotalDiscount) * 100) / 100;

    let taxBase = 0;
    let commercialGross = 0;

    if (preciosConIva) {
        taxBase = Math.round((nativeNetSubtotal / taxMultiplier) * 100) / 100;
        commercialGross = nativeNetSubtotal;
    } else {
        taxBase = nativeNetSubtotal;
        let rawGross = Math.round(nativeNetSubtotal * taxMultiplier * 100) / 100;
        // Reconciliación de decimales periódicos al deflactar entre 1.13
        // Detecta cuando el subtotal proviene de números redondos (ej. $100 / 1.13 = $88.50, $190 / 1.13 = $168.15)
        const exactGross = nativeNetSubtotal * taxMultiplier;
        for (const step of [1.0, 0.50, 0.25, 0.10]) {
            const target = Math.round(exactGross / step) * step;
            if (Math.abs(exactGross - target) < 0.012 && Math.abs(target - rawGross) >= 0.009) {
                rawGross = Math.round(target * 100) / 100;
                break;
            }
        }
        commercialGross = rawGross;
    }

    let percVal = 0;
    let retVal = 0;
    if (client.AplicaPercepcion > 0) {
        percVal = Math.round(taxBase * parseFloat(client.AplicaPercepcion) * 100) / 100;
    }
    const isGranContrib = client['Categoría Contribuyente'] === 'GRANDE' || (client.AplicaRetencion > 0);
    if (isGranContrib && taxBase >= 100.00) {
        const retRate = parseFloat(client.AplicaRetencion || 0.01);
        retVal = Math.round(taxBase * retRate * 100) / 100;
    }

    let displayFactor = 1;
    if (preciosConIva && mostrarIva) {
        displayFactor = 1 / taxMultiplier;
    } else if (!preciosConIva && !mostrarIva) {
        displayFactor = taxMultiplier;
    } else {
        displayFactor = 1;
    }

    function transformLineForDisplay(line) {
        let dispUnitPrice, dispRawLine, dispLineDisc, dispEffLine;

        if (displayFactor === 1) {
            dispUnitPrice = line.rawUnitPrice;
            dispRawLine = line.rawLine;
            dispLineDisc = line.totalDisc;
            dispEffLine = line.effLine;
        } else {
            dispUnitPrice = Math.round(line.rawUnitPrice * displayFactor * 100) / 100;
            dispRawLine = Math.round(dispUnitPrice * line.qty * 100) / 100;
            dispLineDisc = Math.round(line.totalDisc * displayFactor * 100) / 100;
            dispEffLine = Math.round((dispRawLine - dispLineDisc) * 100) / 100;
        }

        return {
            ...line,
            Descripcion: line.Descripcion || line.description || '',
            description: line.Descripcion || line.description || '',
            Cantidad: line.qty,
            qty: line.qty,
            PrecioUnitario: dispUnitPrice,
            unitPrice: dispUnitPrice,
            rawLineTotal: dispRawLine,
            discountAmount: dispLineDisc,
            effectiveLineTotal: dispEffLine
        };
    }

    const displayProducts = rawProducts.map(transformLineForDisplay);
    const displayLabor = rawLabor.map(transformLineForDisplay);

    const sumProducts = Math.round(displayProducts.reduce((s, p) => s + p.rawLineTotal, 0) * 100) / 100;
    const sumLabor = Math.round(displayLabor.reduce((s, l) => s + l.rawLineTotal, 0) * 100) / 100;
    const subtotal = Math.round((sumProducts + sumLabor) * 100) / 100;
    const discount = Math.round((
        displayProducts.reduce((s, p) => s + p.discountAmount, 0) +
        displayLabor.reduce((s, l) => s + l.discountAmount, 0)
    ) * 100) / 100;
    const netSubtotal = Math.round((subtotal - discount) * 100) / 100;

    let iva = 0;
    let grandTotal = 0;

    if (mostrarIva) {
        iva = Math.round((commercialGross - netSubtotal) * 100) / 100;
        grandTotal = Math.round((netSubtotal + iva + percVal - retVal) * 100) / 100;
    } else {
        iva = 0;
        grandTotal = Math.round((netSubtotal + percVal - retVal) * 100) / 100;
    }

    return {
        config: {
            mostrarIva,
            preciosConIva,
            taxRate,
            taxMultiplier,
            displayFactor
        },
        items: {
            products: displayProducts,
            labor: displayLabor,
            all: [...displayProducts, ...displayLabor]
        },
        totals: {
            sumProducts,
            sumLabor,
            subtotal,
            discount,
            netSubtotal,
            taxBase,
            iva,
            percVal,
            retVal,
            grandTotal,
            commercialGross
        },
        promotion: promoInfo
    };
}
