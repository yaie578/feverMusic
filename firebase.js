// =========================================================
// Musical Fever — Conexión a Firebase Realtime Database
// =========================================================

const firebaseConfig = {
  apiKey: "AIzaSyCWxTtfXUV8FCc_99Skw2B88AWyTAXPOk8",
  authDomain: "basefv-74ae2.firebaseapp.com",
  databaseURL: "https://basefv-74ae2-default-rtdb.firebaseio.com",
  projectId: "basefv-74ae2",
  storageBucket: "basefv-74ae2.firebasestorage.app",
  messagingSenderId: "661313542815",
  appId: "1:661313542815:web:a2f75d995e2d88b11520aa",
  measurementId: "G-X8BPM4GZH1"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();

const refProducts = db.ref('products');
const refClients  = db.ref('clients');
const refOrders   = db.ref('orders');

// =========================================================
// PRODUCTOS
// =========================================================

// Tiempo real solo en Stock y Nueva Nota — donde el usuario
// necesita ver cambios al instante (otro vendedor edita stock).
function watchProducts(callback) {
  refProducts.on('value', snapshot => {
    const val = snapshot.val() || {};
    const list = Object.keys(val).map(code => ({ code, ...val[code] }));
    callback(list);
  });
}

function saveProduct(code, data) {
  return refProducts.child(code).set(data);
}

function deleteProduct(code) {
  return refProducts.child(code).remove();
}

async function decrementStock(items) {
  const updates = {};
  for (const item of items) {
    const snap = await refProducts.child(item.code).child('stock').get();
    const current = snap.val() || 0;
    updates[`${item.code}/stock`] = Math.max(0, current - item.qty);
  }
  return refProducts.update(updates);
}

// =========================================================
// CLIENTES
// =========================================================

// Tiempo real en Pedidos — la lista de clientes debe estar
// siempre actualizada mientras el usuario trabaja.
function watchClients(callback) {
  refClients.on('value', snapshot => {
    const val = snapshot.val() || {};
    const list = Object.keys(val).map(ruc => ({ ruc, ...val[ruc] }));
    callback(list);
  });
}

function saveClient(ruc, data) {
  return refClients.child(ruc).set(data);
}

function deleteClient(ruc) {
  return refClients.child(ruc).remove();
}

function getClient(ruc) {
  return refClients.child(ruc).get().then(snap => snap.val());
}

// =========================================================
// PEDIDOS / HISTORIAL
// =========================================================

// Una sola lectura al abrir la página — los pedidos del
// historial no cambian mientras el usuario los consulta,
// no tiene sentido mantener un socket abierto escuchando.
// Esto elimina la conexión permanente más costosa de la app.
function watchOrders(callback) {
  const cutoff = Date.now() - 60 * 24 * 60 * 60 * 1000; // 60 días
  refOrders
    .orderByChild('timestamp')
    .startAt(cutoff)
    .once('value', snapshot => {
      const val = snapshot.val() || {};
      const list = Object.keys(val)
        .map(id => ({ id, ...val[id] }))
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      callback(list);
    });
}

function saveOrder(orderData) {
  const newRef = refOrders.push();
  return newRef.set({ ...orderData, timestamp: Date.now() }).then(() => newRef.key);
}

// =========================================================
// SEED — Solo se ejecuta una vez en la vida del proyecto.
// Usa meta/seeded como bandera permanente.
// =========================================================

const refMeta = db.ref('meta/seeded');

const SEED_PRODUCTS = {
  'GTR-001':   { name: "Guitarra Electroacústica Yamaha", desc: "APX600 · Natural",            price: 890,  stock: 12, category: 'cuerdas' },
  'BAJO-002':  { name: "Bajo Eléctrico Fender",            desc: "Player Precision · Sunburst", price: 2150, stock: 2,  category: 'cuerdas' },
  'BATK-003':  { name: "Batería Acústica Pearl",           desc: "Export EXX · 5 piezas",       price: 3400, stock: 7,  category: 'percusion' },
  'FLAUT-004': { name: "Flauta Traversa Jupiter",          desc: "JFL700 · Plata",              price: 680,  stock: 15, category: 'viento' },
  'ACC-005':   { name: "Cuerdas Guitarra D'Addario",       desc: "EJ16 · Phosphor Bronze 12-53",price: 38,   stock: 4,  category: 'accesorios' }
};

const SEED_CLIENTS = {
  '20601234567': { nombre: "Instrumentos del Sur S.A.C.", ciudad: 'Lima' },
  '20512986754': { nombre: "Melody Center E.I.R.L.",      ciudad: 'Arequipa' },
  '20489001234': { nombre: "Sonido Andino S.A.",          ciudad: 'Cusco' },
  '20345678901': { nombre: "Ritmo Norte S.A.C.",          ciudad: 'Trujillo' },
  '20778123456': { nombre: "Clave Musical S.R.L.",        ciudad: 'Lima' },
  '20612398741': { nombre: "Percusión Total E.I.R.L.",    ciudad: 'Piura' },
  '20411987654': { nombre: "Armonía del Norte S.A.C.",    ciudad: 'Lima' }
};

async function seedIfEmpty() {
  try {
    const seededSnap = await refMeta.get();
    if (seededSnap.exists()) return;
    const [productsSnap, clientsSnap] = await Promise.all([
      refProducts.get(),
      refClients.get()
    ]);
    if (!productsSnap.exists()) await refProducts.set(SEED_PRODUCTS);
    if (!clientsSnap.exists()) await refClients.set(SEED_CLIENTS);
    await refMeta.set(true);
  } catch (err) {
    console.error('Seed error:', err);
  }
}

seedIfEmpty();