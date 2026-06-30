// ── Cargadores diferidos (lazy) ────────────────────────
function loadScript(url) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${url}"]`)) { resolve(); return; }
    const s = document.createElement('script');
    s.src = url; s.onload = resolve; s.onerror = reject;
    document.head.appendChild(s);
  });
}

// =========================================================
// Musical Fever — Nueva Nota · Acciones
// Construir printable, exportar imagen, exportar Excel,
// confirmar y guardar pedido en Firebase
// =========================================================

// ── Construir área de impresión ─────────────────────────
function buildPrintable() {
  document.getElementById('pNombre').textContent = clientNombre || '—';
  document.getElementById('pRuc').textContent    = clientRuc    || '—';

  const subtotal = items.reduce((s, i) => s + i.subtotal, 0);
  const discAmt  = subtotal * (discountPct / 100);
  const total    = subtotal - discAmt;

  document.getElementById('pBody').innerHTML = items.map(item => `
    <tr>
      <td style="font-family:monospace;font-size:11px;color:#64748b">${item.code}</td>
      <td>${item.name}</td>
      <td class="right" style="font-family:monospace">S/ ${fmt(item.price)}</td>
      <td class="right" style="font-family:monospace">${item.qty}</td>
      <td class="right" style="font-family:monospace;font-weight:600">S/ ${fmt(item.subtotal)}</td>
    </tr>
  `).join('');

  let totalsHtml = `<div class="print-total-row"><span>Subtotal</span><span>S/ ${fmt(subtotal)}</span></div>`;
  if (discountPct > 0) {
    totalsHtml += `<div class="print-total-row" style="color:#059669"><span>Descuento (${discountPct}%)</span><span>−S/ ${fmt(discAmt)}</span></div>`;
  }
  totalsHtml += `<div class="print-total-row final"><span>TOTAL</span><span style="color:#2563EB">S/ ${fmt(total)}</span></div>`;
  document.getElementById('pTotals').innerHTML = totalsHtml;
}

// ── Exportar como imagen (comparte en móvil, descarga en web) ──
async function exportImage() {
  if (items.length === 0) return alert('Agrega artículos antes de exportar.');
  await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
  buildPrintable();
  const el      = document.getElementById('printable');
  el.style.left = '0';
  el.style.top  = '0';
  const notaNum  = document.getElementById('notaNumber').textContent;
  const fileName = `nota-pedido-${notaNum}.png`;

  html2canvas(el, { scale: 2, backgroundColor: '#ffffff' }).then(canvas => {
    el.style.left = '-9999px';

    canvas.toBlob(async blob => {
      if (!blob) return alert('No se pudo generar la imagen de la nota.');
      const file = new File([blob], fileName, { type: 'image/png' });

      try {
        if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
          await navigator.share({ files: [file], title: `Nota de Pedido ${notaNum}`, text: `Nota de Pedido ${notaNum} — Musical Fever` });
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }

      try {
        const link    = document.createElement('a');
        link.download = fileName;
        link.href     = canvas.toDataURL('image/png');
        link.click();
      } catch (err2) {
        alert('No se pudo descargar la imagen: ' + (err2 && err2.message ? err2.message : 'error desconocido'));
      }
    }, 'image/png');
  }).catch(err => {
    el.style.left = '-9999px';
    alert('No se pudo generar la imagen de la nota: ' + (err && err.message ? err.message : 'error desconocido'));
  });
}

// ── Exportar como Excel ─────────────────────────────────
async function exportExcel() {
  if (items.length === 0) return alert('Agrega artículos antes de exportar.');
  await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
  const subtotal = items.reduce((s, i) => s + i.subtotal, 0);
  const discAmt  = subtotal * (discountPct / 100);
  const total    = subtotal - discAmt;
  const notaNum  = document.getElementById('notaNumber').textContent;
  const fileName = `nota-pedido-${notaNum}.xlsx`;

  const data = [
    ['CORPORACIÓN FEVER S.A.C. — NOTA DE PEDIDO'],
    [`Número: ${notaNum}`],
    [`Fecha: ${new Date().toLocaleDateString('es-PE')}`],
    [`Cliente: ${clientNombre || '—'}`],
    [`RUC: ${clientRuc || '—'}`],
    [],
    ['Código', 'Producto', 'Precio Unit. (S/)', 'Cantidad', 'Subtotal (S/)'],
    ...items.map(i => [i.code, i.name, i.price, i.qty, i.subtotal]),
    [],
    ['', '', '', 'Subtotal', subtotal],
  ];
  if (discountPct > 0) data.push(['', '', '', `Descuento (${discountPct}%)`, -discAmt]);
  data.push(['', '', '', 'TOTAL', total]);

  const ws     = XLSX.utils.aoa_to_sheet(data);
  ws['!cols']  = [{ wch: 12 }, { wch: 36 }, { wch: 16 }, { wch: 10 }, { wch: 14 }];
  const wb     = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Nota de Pedido');

  try {
    const xlsxArray = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob       = new Blob([xlsxArray], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const file       = new File([blob], fileName, { type: blob.type });

    if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
      await navigator.share({ files: [file], title: `Nota de Pedido ${notaNum}`, text: `Nota de Pedido ${notaNum} — Corporación Fever S.A.C.` });
      return;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
  }

  XLSX.writeFile(wb, fileName);
}

// ── Confirmar y guardar pedido ──────────────────────────
function confirmOrder() {
  if (!clientRuc || !clientNombre) return alert('Asigna un cliente antes de confirmar.');
  if (items.length === 0)          return alert('Agrega al menos un artículo.');

  const btn = document.querySelector('[onclick="confirmOrder()"]');
  if (btn) { btn.disabled = true; btn.textContent = 'Confirmando…'; }

  const subtotal = items.reduce((s, i) => s + i.subtotal, 0);
  const discAmt  = subtotal * (discountPct / 100);
  const total    = subtotal - discAmt;
  const now      = new Date();

  const orderData = {
    numero:       document.getElementById('notaNumber').textContent,
    ruc:          clientRuc,
    cliente:      clientNombre,
    fecha:        now.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: '2-digit' }),
    hora:         now.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
    items:        items.map(i => ({ code: i.code, name: i.name, price: i.price, qty: i.qty })),
    subtotal,
    descuentoPct: discountPct,
    total
  };

  saveOrder(orderData)
    .then(() => decrementStock(items.map(i => ({ code: i.code, qty: i.qty }))))
    .then(() => {
      alert(`✓ Pedido ${orderData.numero} confirmado correctamente.`);
      window.location.href = 'pedidos.html';
    })
    .catch(err => {
      alert('No se pudo confirmar el pedido: ' + err.message);
      if (btn) { btn.disabled = false; btn.textContent = 'Confirmar pedido'; }
    });
}