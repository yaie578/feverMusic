/* ══════════════════════════════════════
   stock.js — Lógica de inventario
   ══════════════════════════════════════ */

let productsCache = [];

function fmtPrice(n) {
  return n.toLocaleString('es-PE', { minimumFractionDigits: n % 1 === 0 ? 0 : 2 });
}

/* ── Render: lista de cards ── */
function renderProducts() {
  const list = document.getElementById('productList');
  list.innerHTML = productsCache.map(p => {
    const search = `${p.code} ${p.name} ${p.category}`.toLowerCase();
    const stockClass = p.stock <= 6 ? 'stock-low' : 'stock-ok';
    const escapedName = (p.name || '').replace(/'/g, "\\'");
    return `
      <div class="product-card" data-search="${search}" data-cat="${p.category}">
        <div class="pc-top">
          <div class="pc-code-wrap">
            <span class="pc-lbl">Código:</span>
            <span class="pc-code">${p.code}</span>
          </div>
          <button class="btn-icon-edit" title="Editar"
            onclick="openEditStock('${p.code}','${escapedName}','${p.stock}','${p.price}','${p.category}')">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
              stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          </button>
        </div>
        <div class="pc-mid">
          <div class="pc-name-wrap">
            <span class="pc-lbl">Prdto:</span>
            <span class="pc-name">${p.name}</span>
          </div>
          ${p.desc ? `<div class="pc-desc">${p.desc}</div>` : ''}
        </div>
        <div class="pc-bot">
          <div class="pc-bot-item">
            <span class="pc-lbl">Cantidad:</span>
            <span class="pc-qty ${stockClass}">${p.stock}</span>
          </div>
          <div class="pc-bot-item">
            <span class="pc-lbl">Precio:</span>
            <span class="pc-price">S/ ${fmtPrice(p.price)}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  const tbody = document.getElementById('productTableBody');
  tbody.innerHTML = productsCache.map(p => {
    const search = `${p.code} ${p.name} ${p.category}`.toLowerCase();
    const stockClass = p.stock <= 6 ? 'stock-low' : 'stock-ok';
    const escapedName = (p.name || '').replace(/'/g, "\\'");
    return `
      <tr data-search="${search}">
        <td class="pt-code">${p.code}</td>
        <td>
          <div class="pt-name">${p.name}</div>
          ${p.desc ? `<div class="pt-desc">${p.desc}</div>` : ''}
        </td>
        <td class="pt-price">S/ ${fmtPrice(p.price)}</td>
        <td class="pt-qty ${stockClass}">${p.stock}</td>
        <td>
          <button class="btn btn-ghost btn-sm" title="Editar"
            onclick="openEditStock('${p.code}','${escapedName}','${p.stock}','${p.price}','${p.category}')">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
              stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
            Editar
          </button>
        </td>
      </tr>
    `;
  }).join('');

  updateStats();
  filterStock();
}

/* ── Stats ── */
function updateStats() {
  const total = productsCache.length;
  const low   = productsCache.filter(p => p.stock <= 6).length;
  const value = productsCache.reduce((sum, p) => sum + (p.price * p.stock), 0);
  document.getElementById('statTotal').textContent = total;
  document.getElementById('statLow').textContent   = low;
  document.getElementById('statValue').textContent = `S/ ${value.toLocaleString('es-PE', { maximumFractionDigits: 0 })}`;
}

/* ── Firebase listener ── */
watchProducts(list => {
  productsCache = list.sort((a, b) => a.code.localeCompare(b.code));
  renderProducts();
});

/* ── Modales ── */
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

/* ── Editar ── */
let editingCode = '';

function openEditStock(code, name, stock, price, cat) {
  editingCode = code;
  document.getElementById('editModalTitle').textContent = name;
  document.getElementById('editModalCode').textContent  = code;
  document.getElementById('editCode').value  = code;
  document.getElementById('editName').value  = name;
  document.getElementById('editStock').value = stock;
  document.getElementById('editPrice').value = price;
  openModal('editModal');
}

function saveStock() {
  const name  = document.getElementById('editName').value.trim();
  const stock = parseInt(document.getElementById('editStock').value)   || 0;
  const price = parseFloat(document.getElementById('editPrice').value) || 0;

  if (!name) return alert('El nombre no puede estar vacío.');

  const existing = productsCache.find(p => p.code === editingCode) || {};
  saveProduct(editingCode, {
    name,
    desc: existing.desc || '',
    price,
    stock,
    category: existing.category || 'general'
  }).then(() => closeModal('editModal'))
    .catch(err => alert('Error al guardar: ' + err.message));
}

function deleteCurrentProduct() {
  if (!editingCode) return;
  if (!confirm(`¿Eliminar el producto ${editingCode}? Esta acción no se puede deshacer.`)) return;
  deleteProduct(editingCode)
    .then(() => closeModal('editModal'))
    .catch(err => alert('No se pudo eliminar el producto: ' + err.message));
}

/* ── Agregar ── */
function addProduct() {
  const name  = document.getElementById('addName').value.trim();
  const code  = document.getElementById('addCode').value.trim().toUpperCase();
  const stock = parseInt(document.getElementById('addStock').value)   || 0;
  const price = parseFloat(document.getElementById('addPrice').value) || 0;

  if (!name || !code) return alert('Completa nombre y código.');
  if (productsCache.some(p => p.code === code))
    return alert(`Ya existe un producto con el código ${code}.`);

  saveProduct(code, { name, desc: '', price, stock, category: 'general' })
    .then(() => {
      closeModal('addModal');
      ['addName','addCode','addStock','addPrice'].forEach(id => {
        document.getElementById(id).value = '';
      });
    })
    .catch(err => alert('Error al registrar: ' + err.message));
}

/* ── Filtro búsqueda ── */
function filterStock() {
  const q = document.getElementById('searchInput').value.toLowerCase().trim();
  const cards = document.querySelectorAll('#productList .product-card');
  const rows  = document.querySelectorAll('#productTableBody tr');
  let visible = 0;
  cards.forEach(card => {
    const match = !q || card.dataset.search.includes(q);
    card.style.display = match ? '' : 'none';
    if (match) visible++;
  });
  let visibleRows = 0;
  rows.forEach(row => {
    const match = !q || row.dataset.search.includes(q);
    row.style.display = match ? '' : 'none';
    if (match) visibleRows++;
  });
  visible = Math.max(visible, visibleRows);
  document.getElementById('emptyState').style.display  = visible === 0 ? 'block' : 'none';
  document.getElementById('footerInfo').textContent = `${visible} producto${visible !== 1 ? 's' : ''}`;
}

/* ── Teclado ── */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.open')
      .forEach(m => closeModal(m.id));
  }
});