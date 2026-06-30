// =========================================================
// Musical Fever — Nueva Nota · Lógica principal
// Estado, buscador de productos, tabla de artículos,
// totales y descuento
// =========================================================

// ── Estado ─────────────────────────────────────────────
let items       = [];
let discountPct = 0;
let clientRuc   = '';
let clientNombre = '';

// Catálogo — se carga en tiempo real desde Firebase (Stock)
let PRODUCTS = [];
watchProducts(list => {
  PRODUCTS = list;
  if (document.activeElement === document.getElementById('productSearch')) {
    onProductSearchInput();
  }
});

let suggestionIndex    = -1;
let currentSuggestions = [];

// ── Init: leer parámetros de URL ────────────────────────
(function init() {
  const params = new URLSearchParams(window.location.search);
  clientRuc    = params.get('ruc')    || '';
  clientNombre = params.get('nombre') || '';
  document.getElementById('displayRuc').textContent    = clientRuc    || '—';
  document.getElementById('displayNombre').textContent = clientNombre || 'Sin cliente asignado';

  const year = new Date().getFullYear();
  const num  = `NP-${year}-` + String(Math.floor(Math.random() * 900) + 100).padStart(3, '0');
  document.getElementById('notaNumber').textContent = num;
  document.getElementById('pNotaNum').textContent   = num;
  document.getElementById('pFecha').textContent     = new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
  document.getElementById('pYear').textContent      = year;
})();

// ── Buscador inteligente de productos ──────────────────
function onProductSearchInput() {
  const q = document.getElementById('productSearch').value.toLowerCase().trim();
  document.getElementById('selectedProductCode').value = '';
  document.getElementById('addPrice').value            = '';
  document.getElementById('stockHint').style.display   = 'none';

  currentSuggestions = PRODUCTS.filter(p =>
    !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)
  );
  suggestionIndex = -1;
  renderSuggestions();
}

function renderSuggestions() {
  const box = document.getElementById('productSuggestions');
  if (currentSuggestions.length === 0) {
    box.innerHTML = `<div class="suggestion-empty">No se encontraron productos.</div>`;
    box.style.display = 'block';
    return;
  }
  box.innerHTML = currentSuggestions.map((p, i) => {
    const stockClass  = p.stock > 6 ? 'stock-green' : 'stock-red';
    const highlighted = i === suggestionIndex ? 'highlighted' : '';
    return `
      <div class="suggestion-item ${highlighted}" onmousedown="selectProduct('${p.code}')">
        <div class="suggestion-main">
          <span class="suggestion-name">${p.name}</span>
          <span class="suggestion-code">${p.code}</span>
        </div>
        <div class="suggestion-meta">
          <span class="suggestion-price">S/ ${fmt(p.price)}</span>
          <span class="suggestion-stock ${stockClass}">${p.stock} en stock</span>
        </div>
      </div>
    `;
  }).join('');
  box.style.display = 'block';
}

function selectProduct(code) {
  const p = PRODUCTS.find(x => x.code === code);
  if (!p) return;
  document.getElementById('productSearch').value       = `${p.name} (${p.code})`;
  document.getElementById('selectedProductCode').value = p.code;
  document.getElementById('addPrice').value            = p.price;
  document.getElementById('productSuggestions').style.display = 'none';

  const hint     = document.getElementById('stockHint');
  const hintText = document.getElementById('stockHintText');
  hint.style.display = 'flex';
  hint.className     = 'stock-hint';
  if (p.stock <= 0) {
    hint.classList.add('danger');
    hintText.textContent = 'Sin stock disponible';
  } else if (p.stock > 6) {
    hint.classList.add('ok');
    hintText.textContent = `${p.stock} unidades disponibles`;
  } else {
    hint.classList.add('danger');
    hintText.textContent = `Solo quedan ${p.stock} en stock`;
  }
}

function onProductSearchBlur() {
  setTimeout(() => {
    document.getElementById('productSuggestions').style.display = 'none';
  }, 100);
}

document.getElementById('productSearch').addEventListener('keydown', function(e) {
  const box = document.getElementById('productSuggestions');
  if (box.style.display === 'none' || currentSuggestions.length === 0) return;

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    suggestionIndex = Math.min(suggestionIndex + 1, currentSuggestions.length - 1);
    renderSuggestions();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    suggestionIndex = Math.max(suggestionIndex - 1, 0);
    renderSuggestions();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (suggestionIndex >= 0 && currentSuggestions[suggestionIndex]) {
      selectProduct(currentSuggestions[suggestionIndex].code);
    }
  } else if (e.key === 'Escape') {
    box.style.display = 'none';
  }
});

// ── Agregar artículo ────────────────────────────────────
function addItem() {
  const code = document.getElementById('selectedProductCode').value;
  if (!code) return alert('Selecciona un producto de la lista de sugerencias.');
  const p = PRODUCTS.find(x => x.code === code);
  if (!p)   return alert('Selecciona un producto de la lista de sugerencias.');

  const qty   = parseInt(document.getElementById('addQty').value)   || 1;
  const price = parseFloat(document.getElementById('addPrice').value) || 0;
  const stock = p.stock;

  if (qty > stock) return alert(`Stock insuficiente. Disponible: ${stock} unidades.`);

  const existing = items.find(i => i.code === code);
  if (existing) {
    if (existing.qty + qty > stock) {
      return alert(`Stock insuficiente. Ya tienes ${existing.qty} en el pedido. Disponible: ${stock}.`);
    }
    existing.qty += qty;
    existing.subtotal = existing.qty * existing.price;
  } else {
    items.push({ code: p.code, name: p.name, price, qty, subtotal: qty * price, maxStock: stock });
  }

  renderItems();
  recalc();
  document.getElementById('productSearch').value       = '';
  document.getElementById('selectedProductCode').value = '';
  document.getElementById('addQty').value              = 1;
  document.getElementById('addPrice').value            = '';
  document.getElementById('stockHint').style.display   = 'none';
}

// ── Renderizar tabla de artículos ───────────────────────
function renderItems() {
  const body  = document.getElementById('prodBody');
  const table = document.getElementById('prodTable');
  const empty = document.getElementById('emptyProducts');
  const count = document.getElementById('itemCount');

  count.textContent = items.length;

  if (items.length === 0) {
    table.style.display = 'none';
    empty.style.display = 'block';
    return;
  }
  table.style.display = '';
  empty.style.display = 'none';

  body.innerHTML = items.map((item, idx) => `
    <tr>
      <td data-label="Código"><span style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-3)">${item.code}</span></td>
      <td data-label="Producto"><div class="prod-name">${item.name}</div></td>
      <td class="right" data-label="P. Unit."><span class="price-mono">S/ ${fmt(item.price)}</span></td>
      <td style="text-align:center" data-label="Cantidad">
        <div class="qty-control" style="justify-content:center">
          <button class="qty-btn" onclick="changeQty(${idx},-1)">−</button>
          <input class="qty-input" type="number" value="${item.qty}" min="1" max="${item.maxStock}"
            onchange="setQty(${idx},this.value)">
          <button class="qty-btn" onclick="changeQty(${idx},1)">+</button>
        </div>
      </td>
      <td class="right" data-label="Subtotal"><span class="subtotal-mono">S/ ${fmt(item.subtotal)}</span></td>
      <td data-label="" style="width:32px;text-align:center;padding:0 4px">
        <button class="btn-remove" onclick="removeItem(${idx})" title="Eliminar">
          <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </td>
    </tr>
  `).join('');
}

function changeQty(idx, delta) {
  const item   = items[idx];
  const newQty = item.qty + delta;
  if (newQty < 1) return;
  if (newQty > item.maxStock) return alert(`Stock máximo: ${item.maxStock}`);
  item.qty      = newQty;
  item.subtotal = item.qty * item.price;
  renderItems();
  recalc();
}

function setQty(idx, val) {
  const item = items[idx];
  let q = parseInt(val) || 1;
  if (q < 1) q = 1;
  if (q > item.maxStock) { q = item.maxStock; alert(`Stock máximo: ${item.maxStock}`); }
  item.qty      = q;
  item.subtotal = item.qty * item.price;
  renderItems();
  recalc();
}

function removeItem(idx) {
  items.splice(idx, 1);
  renderItems();
  recalc();
}

// ── Recalcular totales ──────────────────────────────────
function recalc() {
  const subtotal = items.reduce((s, i) => s + i.subtotal, 0);
  const discAmt  = subtotal * (discountPct / 100);
  const total    = subtotal - discAmt;

  document.getElementById('sumSubtotal').textContent = `S/ ${fmt(subtotal)}`;
  document.getElementById('sumTotal').textContent    = `S/ ${fmt(total)}`;

  if (discountPct > 0 && subtotal > 0) {
    document.getElementById('discountRow').style.display  = 'flex';
    document.getElementById('discPctLabel').textContent   = discountPct;
    document.getElementById('sumDiscount').textContent    = `− S/ ${fmt(discAmt)}`;
    document.getElementById('discSaving').style.display   = 'block';
    document.getElementById('discSaving').textContent     = `Ahorro: S/ ${fmt(discAmt)}`;
  } else {
    document.getElementById('discountRow').style.display  = 'none';
    document.getElementById('discSaving').style.display   = 'none';
  }
}

// ── Descuento ───────────────────────────────────────────
function setDiscount(pct, el) {
  document.querySelectorAll('.disc-pill').forEach(p => p.classList.remove('active'));
  if (discountPct === pct) {
    discountPct = 0;
    document.getElementById('discInput').value = '';
  } else {
    el.classList.add('active');
    discountPct = pct;
    document.getElementById('discInput').value = pct;
  }
  recalc();
}

function onDiscountInput() {
  document.querySelectorAll('.disc-pill').forEach(p => p.classList.remove('active'));
  discountPct = parseFloat(document.getElementById('discInput').value) || 0;
  if (discountPct > 100) discountPct = 100;
  recalc();
}

// ── Helpers de modal ────────────────────────────────────
function openModal(id) {
  document.getElementById(id).classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeModal(id) {
  document.getElementById(id).classList.remove('open');
  document.body.style.overflow = '';
}
function outsideClose(e, id) {
  if (e.target === document.getElementById(id)) closeModal(id);
}

// ── Helper formato número ───────────────────────────────
function fmt(n) {
  return n.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ── Escape global ───────────────────────────────────────
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.open').forEach(m => closeModal(m.id));
  }
});