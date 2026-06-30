// =========================================================
// Musical Fever — Historial Logic
// Filtros, scroll infinito, Firebase, auto-limpieza 60 días
// =========================================================

// ── Estado global ──────────────────────────────────────
let ordersCache    = [];
let filteredOrders = [];
let displayedCount = 0;
const BATCH_SIZE   = 20;

// ── Auto-limpieza: elimina pedidos con más de 60 días ──
function autoCleanOldOrders(orders) {
  // watchOrders ya filtra por 60 días desde Firebase, así que
  // en condiciones normales esta lista estará vacía. Si llegara
  // algún registro antiguo (datos legacy), lo borramos en segundo
  // plano en lotes de 5 para no saturar la red del dispositivo.
  const cutoff = Date.now() - 60 * 24 * 60 * 60 * 1000;
  const stale  = orders.filter(o => (o.timestamp || 0) < cutoff);
  if (stale.length === 0) return;

  // Diferir 3 segundos para que la UI ya esté pintada
  setTimeout(() => {
    const batch = stale.splice(0, 5);
    batch.forEach(o => { refOrders.child(o.id).remove().catch(() => {}); });
  }, 3000);

  const msg = document.getElementById('cleanupToast');
  if (msg) {
    msg.textContent = `🧹 ${stale.length} registro${stale.length > 1 ? 's' : ''} antiguo${stale.length > 1 ? 's' : ''} eliminado${stale.length > 1 ? 's' : ''} automáticamente`;
    msg.style.display = 'block';
    setTimeout(() => { msg.style.display = 'none'; }, 4000);
  }
}

// ── Normalizar texto: quita tildes y pasa a minúsculas ─
function normalize(str) {
  return (str || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// ── Convierte un timestamp a "YYYY-MM-DD" en hora LOCAL ──
// o.fecha se guarda como texto local tipo "26 jun. 26" (no es
// parseable de forma confiable), así que para el filtro de
// rango se usa o.timestamp, leyendo año/mes/día en hora local
// (igual que interpreta el navegador los <input type="date">).
function timestampToYmd(ts) {
  if (!ts) return null;
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm   = String(d.getMonth() + 1).padStart(2, '0');
  const dd   = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// ── Limita el buscador a 11 dígitos SOLO si es numérico ──
// Si el usuario escribe letras (nombre de cliente o nota), no
// se aplica ningún límite y el texto se extiende con normalidad.
function limitSearchInput(input) {
  const val = input.value;
  if (/^\d+$/.test(val) && val.length > 11) {
    input.value = val.slice(0, 11);
  }
}

// ── Muestra/oculta el placeholder "dd/mm/aaaa" de un input fecha ──
// Se le agrega/quita la clase 'has-value' según tenga o no fecha,
// y el CSS oculta el <span> superpuesto cuando hay valor.
function toggleDatePlaceholder(input) {
  input.classList.toggle('has-value', !!input.value);
}

// ── Helper: fecha local -> "YYYY-MM-DD" (para <input type="date">) ──
function dateToInputValue(d) {
  const yyyy = d.getFullYear();
  const mm   = String(d.getMonth() + 1).padStart(2, '0');
  const dd   = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// ── Abrir/cerrar el menú de filtro rápido por fecha ──────
function toggleQuickRange(e) {
  e.stopPropagation();
  document.getElementById('quickRangeMenu').classList.toggle('open');
}

// Cierra el menú si se hace click en cualquier otro lugar de la página
document.addEventListener('click', e => {
  const menu = document.getElementById('quickRangeMenu');
  const btn  = document.getElementById('quickRangeBtn');
  if (menu && menu.classList.contains('open') && !menu.contains(e.target) && e.target !== btn) {
    menu.classList.remove('open');
  }
});

// ── Aplica un rango rápido (hoy / semana / quincena / mes) ──
// Calcula desde/hasta en base a la fecha actual y rellena los
// campos del filtro, manteniendo el día de hoy como límite superior.
function applyQuickRange(tipo) {
  const hoy = new Date();
  let desde = new Date(hoy);

  if (tipo === 'hoy') {
    // desde = hasta = hoy
  } else if (tipo === 'semana') {
    desde.setDate(hoy.getDate() - 6);
  } else if (tipo === 'quincena') {
    desde.setDate(hoy.getDate() - 14);
  } else if (tipo === 'mes') {
    desde.setDate(hoy.getDate() - 29);
  }

  const desdeInput = document.getElementById('filterDesde');
  const hastaInput = document.getElementById('filterHasta');
  desdeInput.value = dateToInputValue(desde);
  hastaInput.value  = dateToInputValue(hoy);
  toggleDatePlaceholder(desdeInput);
  toggleDatePlaceholder(hastaInput);

  document.getElementById('quickRangeMenu').classList.remove('open');
  applyFilters();
}

// ── Aplicar filtros ─────────────────────────────────────
function applyFilters() {
  const rawQ   = (document.getElementById('searchInput').value || '').trim();
  const desde  = document.getElementById('filterDesde').value;
  const hasta  = document.getElementById('filterHasta').value;

  const q = normalize(rawQ);

  // Detectar si la búsqueda parece un RUC (solo dígitos)
  const isRuc = /^\d+$/.test(rawQ);

  filteredOrders = ordersCache.filter(o => {

    // ── Buscador único (cliente / nota / RUC) ──
    if (q) {
      if (isRuc) {
        // Es número: el único límite es el largo del RUC (11 dígitos).
        const rucSlice = rawQ.slice(0, 11);
        if (!(o.ruc || '').includes(rucSlice)) return false;
      } else {
        // Es letra: búsqueda libre, sin límite de longitud, en cliente o nota.
        const matchClient = normalize(o.cliente || '').includes(q);
        const matchNota    = normalize(o.numero || '').includes(q);
        if (!matchClient && !matchNota) return false;
      }
    }

    // ── Filtro rango de fechas (inclusivo) ──
    // Solo aplica si al menos uno de los dos está puesto.
    // No depende del buscador ni de ningún otro campo.
    if (desde || hasta) {
      const ymd = timestampToYmd(o.timestamp);
      if (!ymd) return false;
      if (desde && ymd < desde) return false;
      if (hasta && ymd > hasta) return false;
    }

    return true;
  });

  displayedCount = 0;
  renderBatch();
  updateStats();
}

// ── Renderizar lote ─────────────────────────────────────
function renderBatch() {
  const body = document.getElementById('histBody');
  if (displayedCount === 0) body.innerHTML = '';

  const slice = filteredOrders.slice(displayedCount, displayedCount + BATCH_SIZE);
  displayedCount += slice.length;

  body.insertAdjacentHTML('beforeend', slice.map(o => {
    const escapedId = (o.id || '').replace(/'/g, "\\'");
    return `
      <tr>
        <td data-label="N° Nota"><span class="nota-num">${o.numero}</span></td>
        <td data-label="Cliente"><div class="client-hist">${o.cliente}</div><div class="ruc-hist">${o.ruc}</div></td>
        <td data-label="Fecha"><span class="date-hist">${o.fecha}<br><span style="font-size:10.5px;color:var(--text-3)">${o.hora}</span></span></td>
        <td data-label="Total"><span class="total-hist">S/ ${fmt(o.total)}</span></td>
        <td data-label=""><div style="display:flex;justify-content:flex-end">
          <button class="btn btn-ghost" style="height:28px;font-size:11.5px;padding:0 9px" onclick="verNota('${escapedId}')">Ver</button>
        </div></td>
        <td class="hist-card-mobile">
          <div class="hist-card-top">
            <span class="hist-card-num">${o.numero}</span>
            <span class="hist-card-total">S/ ${fmt(o.total)}</span>
          </div>
          <div class="hist-card-client">${o.cliente}</div>
          <div class="hist-card-ruc">RUC: ${o.ruc}</div>
          <div class="hist-card-bottom">
            <span class="hist-card-date">${o.fecha}</span>
            <button class="btn hist-card-btn" onclick="verNota('${escapedId}')">Ver detalle</button>
          </div>
        </td>
      </tr>
    `;
  }).join(''));

  const empty  = document.getElementById('emptyState');
  const footer = document.getElementById('footerInfo');
  if (empty)  empty.style.display = filteredOrders.length === 0 ? 'block' : 'none';
  if (footer) footer.textContent  = `${filteredOrders.length} nota${filteredOrders.length !== 1 ? 's' : ''}`;
}

// ── Scroll infinito ─────────────────────────────────────
function onScroll() {
  const s = document.documentElement;
  if (s.scrollTop + window.innerHeight >= s.scrollHeight - 200 && displayedCount < filteredOrders.length) {
    renderBatch();
  }
}
window.addEventListener('scroll', onScroll, { passive: true });

// ── Estadísticas ────────────────────────────────────────
function updateStats() {
  const total   = filteredOrders.length;
  const clientes = new Set(filteredOrders.map(o => o.ruc)).size;
  const revenue  = filteredOrders.reduce((s, o) => s + (o.total || 0), 0);
  const el = n => document.getElementById(n);
  if (el('statTotalNotas')) el('statTotalNotas').textContent = total;
  if (el('statClientes'))   el('statClientes').textContent   = clientes;
  if (el('statRevenue'))    el('statRevenue').textContent    = 'S/ ' + fmt(revenue);
}

// ── Suscripción Firebase ────────────────────────────────
watchOrders(list => {
  autoCleanOldOrders(list);
  ordersCache = list; // Firebase ya filtra 60 días en la consulta
  applyFilters();
});

// ── Limpiar filtros ─────────────────────────────────────
function clearFilters() {
  document.getElementById('searchInput').value = '';
  const desde = document.getElementById('filterDesde');
  const hasta = document.getElementById('filterHasta');
  desde.value = '';
  hasta.value = '';
  toggleDatePlaceholder(desde);
  toggleDatePlaceholder(hasta);
  applyFilters();
}

// ── Helper formato número ───────────────────────────────
function fmt(n) {
  return (n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}