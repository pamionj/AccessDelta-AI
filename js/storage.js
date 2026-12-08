/* ================= helpers generales ================= */
const $ = id => document.getElementById(id);

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

function notify(m) {
  const t = $('toast');
  if (!t) return;
  t.textContent = m;
  t.classList.add('show');
  clearTimeout(notify.t);
  notify.t = setTimeout(() => t.classList.remove('show'), 3000);
}

const pad = n => String(n).padStart(2, '0');

const fmtDT = ts => {
  const d = new Date(ts);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

/* ================= almacenamiento y configuración ================= */
const K = {
  ev: 'fs_v5_events',
  us: 'fs_v5_users',
  op: 'fs_v5_op',
  cfg: 'fs_v5_cfg'
};
const mem = {};

function load(k, def) {
  try {
    const v = localStorage.getItem(k);
    return v ? JSON.parse(v) : (k in mem ? mem[k] : def);
  } catch (e) {
    return k in mem ? mem[k] : def;
  }
}

function save(k, v) {
  mem[k] = v;
  try {
    localStorage.setItem(k, JSON.stringify(v));
    const c = $('save-chip');
    if (c) {
      c.textContent = '● Guardado ' + new Date().toLocaleTimeString('es-CL');
      c.className = 'chip ok';
    }
  } catch (e) {
    // Si localStorage supera cuota por miniaturas, limpia miniaturas más antiguas y reintenta
    if (k === K.ev && Array.isArray(v)) {
      let trimmed = false;
      for (let i = v.length - 1; i >= 0; i--) {
        if (v[i].thumbIn || v[i].thumbOut || v[i].thumb) {
          delete v[i].thumbIn;
          delete v[i].thumbOut;
          delete v[i].thumb;
          trimmed = true;
          try {
            localStorage.setItem(k, JSON.stringify(v));
            const c = $('save-chip');
            if (c) {
              c.textContent = '● Guardado ' + new Date().toLocaleTimeString('es-CL');
              c.className = 'chip ok';
            }
            return;
          } catch (_) {}
        }
      }
      if (!trimmed) {
        const c = $('save-chip');
        if (c) {
          c.textContent = '● Solo en memoria';
          c.className = 'chip warn';
        }
      }
    } else {
      const c = $('save-chip');
      if (c) {
        c.textContent = '● Solo en memoria';
        c.className = 'chip warn';
      }
    }
  }
}

/* Configuración interactiva alineada a EV04 */
const DEFAULT_CFG = {
  theta: 0.20,
  clahe: true,
  punto: 'Esclusa Norte'
};

let cfg = Object.assign({}, DEFAULT_CFG, load(K.cfg, {}));

function saveCfg() {
  save(K.cfg, cfg);
}

/* ================= datos de ejemplo ================= */
function rng(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NOMBRES = [
  'Camila', 'Javiera', 'Valentina', 'Fernanda', 'Constanza', 'Daniela',
  'Paula', 'Carolina', 'Francisca', 'Macarena', 'Sofía', 'Andrea',
  'Matías', 'Benjamín', 'Sebastián', 'Diego', 'Felipe', 'Nicolás',
  'Cristóbal', 'Joaquín', 'Ignacio', 'Rodrigo', 'Pablo', 'Gonzalo'
];

const APELL = [
  'Muñoz', 'Rojas', 'Díaz', 'Pérez', 'Soto', 'Contreras', 'Silva',
  'Martínez', 'Sepúlveda', 'Morales', 'Rodríguez', 'Fuentes', 'Araya',
  'Vargas', 'Tapia', 'Reyes', 'Gutiérrez', 'Castillo', 'Espinoza', 'Vera'
];

const PRENDAS = ['negro', 'azul', 'gris', 'verde', 'burdeo', 'rojo', 'azul marino', 'gris oscuro'];

function seedData() {
  const r = rng(2026);
  const pick = a => a[Math.floor(r() * a.length)];
  const users = [];
  let id = 1;

  const mk = (rol, n) => {
    for (let i = 0; i < n; i++) {
      users.push({
        id: id++,
        nombre: `${pick(NOMBRES)} ${pick(APELL)} ${pick(APELL)}`,
        rol,
        estado: 'Activo',
        notas: '',
        creado: Date.now() - Math.floor(r() * 90) * 864e5
      });
    }
  };

  mk('Visita', 24);
  mk('Funcionario', 4);
  mk('Administrador', 1);
  users[3].estado = 'Bloqueado';
  users[3].notas = 'Bloqueada por intento de ingreso con bulto no declarado.';

  const vis = users.filter(u => u.rol === 'Visita');
  const ops = users.filter(u => u.rol !== 'Visita');
  const ev = [];
  let eid = 1;
  const now = Date.now();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let d = 6; d >= 0; d--) {
    const base = today.getTime() - d * 864e5;
    const n = d === 0 ? 14 : 24 + Math.floor(r() * 14);
    for (let k = 0; k < n; k++) {
      const u = pick(vis);
      const tin = base + (8 * 60 + Math.floor(r() * 570)) * 6e4;
      if (tin > now - 3e5) continue;

      const stay = 40 + Math.floor(r() * 140);
      const tout = tin + stay * 6e4;
      const pr = pick(PRENDAS);
      const bulto = r() < 0.55;
      const pers = r() < 0.07 ? 2 : 1;
      const vid = eid;

      ev.push({
        id: eid++,
        ts: tin,
        pid: u.id,
        nombre: u.nombre,
        tipo: 'Ingreso',
        punto: 'Ingreso principal',
        prenda: pr,
        bulto,
        personas: pers,
        conf: +(0.9 + r() * 0.09).toFixed(3),
        ms: Math.round(600 + r() * 800),
        resultado: 'OK',
        alerta: '',
        sim: null,
        detalle: `Registrado: prenda ${pr}, bulto ${bulto ? 'sí' : 'no'}`,
        revisor: '',
        nota: '',
        origen: 'demo',
        visita: vid
      });

      if (tout > now) continue;

      let res = 'OK';
      let al = '';
      let det = 'Atributos coincidentes';
      let sim = Math.round(88 + r() * 11);
      let pr2 = pr;
      let b2 = bulto;
      let p2 = pers;

      if (r() < 0.12) {
        const t = r();
        if (t < 0.4) {
          al = 'Cambio de vestimenta';
          pr2 = pick(PRENDAS.filter(x => x !== pr));
          det = `Prenda ${pr} → ${pr2}`;
          sim = Math.round(35 + r() * 30);
        } else if (t < 0.7 && bulto) {
          al = 'Bulto no coincidente';
          b2 = false;
          det = 'Mochila/bolso presente al ingreso y ausente al egreso';
          sim = Math.round(50 + r() * 20);
        } else {
          al = 'Diferencia de conteo';
          p2 = pers === 2 ? 1 : pers;
          if (pers === 1) {
            const prev = ev.find(e => e.id === vid);
            prev.personas = 2;
            prev.detalle += ' · 2 personas';
          }
          p2 = 1;
          det = 'Ingresaron 2 personas, egresó 1';
          sim = Math.round(30 + r() * 25);
        }
        res = 'Alerta';
        if (r() < 0.7) {
          res = 'Revisado';
        }
      }

      const rev = res === 'Revisado';
      const conf = r() < 0.45;
      ev.push({
        id: eid++,
        ts: tout,
        pid: u.id,
        nombre: u.nombre,
        tipo: 'Egreso',
        punto: pick(['Egreso norte', 'Egreso norte', 'Control interno 01']),
        prenda: pr2,
        bulto: b2,
        personas: p2,
        conf: +(0.88 + r() * 0.11).toFixed(3),
        ms: Math.round(600 + r() * 900),
        resultado: res,
        alerta: al,
        sim,
        detalle: det,
        revisor: rev ? pick(ops).nombre : '',
        nota: rev ? (conf ? 'Confirmada' : 'Falso positivo') : '',
        origen: 'demo',
        visita: vid,
        permanencia: stay
      });
    }
  }

  ev.sort((a, b) => b.ts - a.ts);
  return { users, ev };
}

/* ================= estado global persistente ================= */
let users = load(K.us, null);
let events = load(K.ev, null);

if (!users || !events) {
  const s = seedData();
  users = s.users;
  events = s.ev;
  save(K.us, users);
  save(K.ev, events);
}

let operador = load(K.op, null);

function nextEid() {
  return events.reduce((m, e) => Math.max(m, e.id), 0) + 1;
}

function nextUid() {
  return users.reduce((m, e) => Math.max(m, e.id), 0) + 1;
}

const code = id => '#' + String(id).padStart(3, '0');

function persist() {
  save(K.ev, events);
  save(K.us, users);
}

/* ================= estado actual de cada persona ================= */
function lastEvent(pid) {
  return events.filter(e => e.pid === pid).sort((a, b) => b.ts - a.ts)[0];
}
