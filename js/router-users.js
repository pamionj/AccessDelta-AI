/* ================= navegación y selectores ================= */
document.querySelectorAll('nav button').forEach(b =>
  b.addEventListener('click', () => go(b.dataset.page))
);

function go(p) {
  document.querySelectorAll('.page').forEach(s => s.classList.toggle('active', s.id === p));
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.dataset.page === p));
  if (p === 'registro') renderReg();
  if (p === 'metricas') renderMetrics();
  if (p === 'usuarios') renderUsers();
  window.scrollTo(0, 0);
}

function fillSelectors() {
  const ops = users.filter(u => u.rol !== 'Visita' && u.estado === 'Activo');
  $('operador').innerHTML = ops
    .map(u => `<option value="${u.id}">${esc(u.nombre)} · ${esc(u.rol)}</option>`)
    .join('');
  if (!operador || !ops.find(u => u.id == operador)) operador = ops[0]?.id;
  $('operador').value = operador;

  const cur = $('persona-sel').value;
  $('persona-sel').innerHTML =
    '<option value="0">Sin identificar</option>' +
    users
      .filter(u => u.rol === 'Visita')
      .map(
        u =>
          `<option value="${u.id}">${code(u.id)} · ${esc(u.nombre)}${
            u.estado === 'Bloqueado' ? ' (BLOQUEADO)' : ''
          }</option>`
      )
      .join('');
  if (cur) $('persona-sel').value = cur;
}

function setOperador(v) {
  operador = +v;
  save(K.op, operador);
}

const opName = () => users.find(u => u.id == operador)?.nombre || 'Operador';

/* ================= REGISTRO ================= */
let regPage = 0;
const PS = 40;

function filtered() {
  const q = $('f-q').value.trim().toLowerCase();
  const t = $('f-tipo').value;
  const r = $('f-res').value;
  const d = +$('f-rango').value;
  const since = d === 0 ? 0 : (d === 1 ? new Date().setHours(0, 0, 0, 0) : Date.now() - d * 864e5);

  return events
    .filter(
      e =>
        e.ts >= since &&
        (!t || e.tipo === t) &&
        (!r || e.resultado === r) &&
        (!q || (e.nombre + ' ' + code(e.pid) + ' ' + e.detalle + ' ' + e.alerta + ' ' + e.punto).toLowerCase().includes(q))
    )
    .sort((a, b) => b.ts - a.ts);
}

function stCls(r) {
  return r === 'OK' ? 'ok' : r === 'Alerta' ? 'alert' : 'rev';
}

function renderReg() {
  const list = filtered();
  const pages = Math.max(1, Math.ceil(list.length / PS));
  regPage = Math.min(regPage, pages - 1);
  const pend = events.filter(e => e.resultado === 'Alerta').length;

  $('reg-kpis').innerHTML = [
    ['Eventos guardados', events.length, 'ingresos y egresos'],
    ['Filtrados', list.length, 'según los filtros'],
    ['Alertas pendientes', pend, 'esperan revisión humana', 'bad'],
    ['Último evento', events.length ? fmtDT(Math.max(...events.map(e => e.ts))) : '—', 'fecha y hora']
  ]
    .map(
      k =>
        `<div class="card kpi"><div class="l">${k[0]}</div><div class="v ${k[3] || ''}" ${
          String(k[1]).length > 8 ? 'style="font-size:18px"' : ''
        }>${k[1]}</div><div class="n">${k[2]}</div></div>`
    )
    .join('');

  $('reg-count').textContent = `${list.length} EVENTOS`;
  $('reg-body').innerHTML =
    list
      .slice(regPage * PS, regPage * PS + PS)
      .map(e => {
        const confPct = Math.round((e.conf ?? 0) * 100);
        const confHtml = confPct === 0 ? '<span class="bad">0% (sin det.)</span>' : confPct + '%';
        const hasThumb = e.thumbIn || e.thumbOut || e.thumb ? ' 📷' : '';
        return `<tr class="clk" onclick="toggleDet(${e.id})"><td>${fmtDT(e.ts)}</td><td><span class="st ${
          e.tipo === 'Ingreso' ? 'in' : 'rev'
        }">${e.tipo}</span></td><td>${code(e.pid)} ${esc(e.nombre)}</td><td>${esc(e.punto)}</td><td>${esc(
          e.prenda
        )}</td><td>${e.bulto ? 'Sí' : 'No'}</td><td>${e.personas}</td><td>${confHtml}</td><td>${
          e.sim == null ? '—' : e.sim + '%'
        }</td><td><span class="st ${stCls(e.resultado)}">${
          e.resultado === 'Alerta' ? 'Alerta pendiente' : e.resultado
        }</span></td><td>${esc(e.alerta ? e.alerta + ' · ' : '')}${esc(e.detalle)}${hasThumb}</td></tr><tr class="det" id="det-${
          e.id
        }" style="display:none"><td colspan="11">${detHTML(e)}</td></tr>`;
      })
      .join('') ||
    '<tr><td colspan="11" class="ph" style="text-align:center;padding:24px;color:var(--muted)">Sin eventos para este filtro.</td></tr>';

  $('reg-pg').textContent = `Página ${regPage + 1} de ${pages}`;
}

function detHTML(e) {
  const thumbs = [];
  if (e.thumbIn) thumbs.push(`<div class="ev-thumb"><img src="${e.thumbIn}" alt="Ingreso"><span>INGRESO</span></div>`);
  if (e.thumbOut) thumbs.push(`<div class="ev-thumb"><img src="${e.thumbOut}" alt="Egreso"><span>EGRESO</span></div>`);
  if (!e.thumbIn && !e.thumbOut && e.thumb) {
    thumbs.push(`<div class="ev-thumb"><img src="${e.thumb}" alt="${esc(e.tipo)}"><span>${esc(e.tipo.toUpperCase())}</span></div>`);
  }

  const extras = [];
  if (e.gorro != null) extras.push(`gorro: ${e.gorro ? 'Sí' : 'No'}`);
  if (e.theta != null) extras.push(`sensibilidad = ${Number(e.theta).toFixed(2)}`);
  if (e.clahe != null) extras.push(`mejora de luz: ${e.clahe ? 'activada' : 'desactivada'}`);
  if (e.quality) extras.push(`luz: ${esc(e.quality)}`);

  const deltasHtml = e.deltaSummary
    ? `<div class="note" style="margin-top:4px">Detalle de riesgo: <b>${esc(e.deltaSummary)}</b></div>`
    : '';

  return `<div class="ev-detail">
    <div class="ev-meta">
      <b>Evento #${e.id}</b> · origen: ${e.origen === 'real' ? 'captura real' : 'dato de ejemplo'} · latencia ${e.ms} ms · confianza ${Math.round((e.conf ?? 0) * 100)}%${
        e.permanencia ? ` · permanencia ${e.permanencia} min` : ''
      }${extras.length ? ' · ' + extras.join(' · ') : ''}<br>
      ${esc(e.detalle)}
      ${deltasHtml}
      ${e.revisor ? `<br>Revisado por <b>${esc(e.revisor)}</b>: <span class="tag ${e.nota === 'Confirmada' ? 'bad' : 'ok'}">${esc(e.nota)}</span>` : ''}
      ${
        e.resultado === 'Alerta'
          ? `<div class="tools" style="margin-top:8px"><button class="sm danger" onclick="event.stopPropagation();reviewEv(${e.id},'Confirmada')">⚠ Confirmar discrepancia</button><button class="sm okbtn" onclick="event.stopPropagation();reviewEv(${e.id},'Falso positivo')">✓ Descartar (falso positivo)</button></div>`
          : ''
      }
    </div>
    ${thumbs.length ? `<div class="ev-thumbs">${thumbs.join('')}</div>` : ''}
  </div>`;
}

function toggleDet(id) {
  const r = $('det-' + id);
  if (!r) return;
  r.style.display = r.style.display === 'none' ? 'table-row' : 'none';
}

function reviewEv(id, nota) {
  const e = events.find(x => x.id === id);
  if (!e) return;
  e.resultado = 'Revisado';
  e.nota = nota;
  e.revisor = opName();
  persist();
  renderReg();
  notify('Alerta marcada: ' + nota);
}

function exportCSV() {
  const rows = [
    ['id', 'fecha_hora', 'tipo', 'codigo', 'persona', 'punto', 'prenda', 'bulto', 'personas', 'confianza', 'similitud', 'theta', 'resultado', 'alerta', 'detalle', 'revisor', 'nota']
  ].concat(
    filtered().map(e => [
      e.id,
      new Date(e.ts).toISOString(),
      e.tipo,
      code(e.pid),
      e.nombre,
      e.punto,
      e.prenda,
      e.bulto ? 'si' : 'no',
      e.personas,
      e.conf,
      e.sim ?? '',
      e.theta ?? '',
      e.resultado,
      e.alerta,
      e.detalle,
      e.revisor,
      e.nota
    ])
  );
  const csv = rows.map(r => r.map(v => '"' + String(v).replaceAll('"', '""') + '"').join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = 'access-delta-ai-registro.csv';
  a.click();
  notify('CSV de auditoría exportado');
}

function resetDemo() {
  if (!confirm('Se reemplazarán usuarios y eventos por los datos de ejemplo. ¿Continuar?')) return;
  const s = seedData();
  users = s.users;
  events = s.ev;
  persist();
  fillSelectors();
  renderReg();
  notify('Datos de ejemplo restablecidos');
}

function clearAll() {
  if (!confirm('Se borrarán TODOS los eventos guardados. ¿Continuar?')) return;
  events = [];
  persist();
  renderReg();
  notify('Registro vacío');
}

/* ================= gráficos SVG ================= */
const C = { in: '#42f5a1', out: '#ffbf5b', red: '#ff5574', cy: '#28d7e5', bl: '#5ca8ff' };

function niceMax(v) {
  const raw = Math.max(1, v) / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  return [1, 2, 2.5, 5, 10].find(k => k * mag >= raw) * mag * 4;
}

function axes(W, H, L, B, T, max, ticks = 4, min = 0, fmt = null) {
  let s = '';
  const rg = Math.max(0.0001, max - min);
  for (let i = 0; i <= ticks; i++) {
    const y = T + (H - T - B) * (1 - i / ticks);
    const val = min + (rg * i) / ticks;
    const lbl = fmt ? fmt(val) : +(val.toFixed(max < 10 ? 1 : 0));
    s += `<line x1="${L}" x2="${W - 6}" y1="${y}" y2="${y}" stroke="#1d3b50" stroke-width="1"/><text x="${L - 6}" y="${y + 3}" text-anchor="end">${lbl}</text>`;
  }
  return s;
}

function barChart(labels, series, { max, skip = 1, fmt = null } = {}) {
  const W = 620;
  const H = 250;
  const L = 38;
  const B = 26;
  const T = 10;
  const n = Math.max(1, labels.length);
  max = niceMax(max || Math.max(1, ...series.flatMap(s => s.values)));
  const gw = (W - L - 6) / n;
  const bw = Math.max(2, (gw * 0.8) / series.length);
  let s = axes(W, H, L, B, T, max, 4, 0, fmt);

  labels.forEach((lb, i) => {
    series.forEach((se, j) => {
      const v = se.values[i] ?? 0;
      const h = Math.max(0, ((H - T - B) * v) / max);
      const x = L + i * gw + gw * 0.1 + j * bw;
      s += `<rect x="${x}" y="${H - B - h}" width="${Math.max(1, bw - 1)}" height="${h}" rx="2" fill="${se.color}"><title>${lb} · ${se.name}: ${fmt ? fmt(v) : v}</title></rect>`;
    });
    if (i % skip === 0) {
      s += `<text x="${L + i * gw + gw / 2}" y="${H - 8}" text-anchor="middle">${lb}</text>`;
    }
  });

  return `<svg class="ch" viewBox="0 0 ${W} ${H}">${s}</svg>` + legend(series);
}

function lineChart(labels, series, { max, min = 0, fmt = v => Math.round(v) } = {}) {
  const W = 620;
  const H = 250;
  const L = 40;
  const B = 26;
  const T = 12;
  const n = Math.max(1, labels.length);
  const allVals = series.flatMap(s => s.values).filter(v => v != null);
  max = max ?? niceMax(Math.max(1, ...allVals));
  const rg = Math.max(0.0001, max - min);
  let s = axes(W, H, L, B, T, max, 4, min, fmt);
  const X = i => L + (W - L - 14) * (n === 1 ? 0.5 : i / (n - 1));
  // Clamp de Y dentro del área visible para evitar que la curva se salga del eje
  const Y = v => {
    const clamped = Math.max(min, Math.min(max, v));
    return H - B - ((H - T - B) * (clamped - min)) / rg;
  };

  labels.forEach((lb, i) => {
    s += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${lb}</text>`;
  });

  series.forEach(se => {
    const pts = se.values.map((v, i) => (v == null ? null : [i, v])).filter(Boolean);
    const dashAttr = se.dash ? ` stroke-dasharray="${se.dash}"` : '';
    s +=
      `<polyline fill="none" stroke="${se.color}" stroke-width="2.4"${dashAttr} points="${pts
        .map(([i, v]) => X(i) + ',' + Y(v))
        .join(' ')}"/>` +
      pts
        .map(
          ([i, v]) =>
            `<circle cx="${X(i)}" cy="${Y(v)}" r="3.6" fill="${se.color}"><title>${labels[i]} · ${se.name}: ${fmt(v)}</title></circle>`
        )
        .join('');
  });

  return `<svg class="ch" viewBox="0 0 ${W} ${H}">${s}</svg>` + legend(series);
}

function legend(series) {
  return `<div class="legend">${series
    .map(s => `<span><i style="background:${s.color}"></i>${s.name}${s.dash ? ' (punteada)' : ''}</span>`)
    .join('')}</div>`;
}

function hbars(items) {
  const mx = Math.max(1, ...items.map(i => i.value));
  return items.length
    ? items
        .map(
          i =>
            `<div class="hb"><span title="${esc(i.label)}">${esc(i.label)}</span><div class="b"><span style="width:${
              (100 * i.value) / mx
            }%;background:${i.color}"></span></div><b>${i.value}</b></div>`
        )
        .join('')
    : '<div class="ph">Sin datos</div>';
}

function donut(items) {
  const tot = items.reduce((a, b) => a + b.value, 0) || 1;
  let acc = 0;
  const R = 60;
  const Cc = 2 * Math.PI * R;
  const arcs = items
    .map(i => {
      const len = (Cc * i.value) / tot;
      const o = -acc;
      acc += len;
      return `<circle r="${R}" cx="90" cy="90" fill="none" stroke="${i.color}" stroke-width="26" stroke-dasharray="${len} ${
        Cc - len
      }" stroke-dashoffset="${o}" transform="rotate(-90 90 90)"><title>${i.label}: ${i.value}</title></circle>`;
    })
    .join('');

  return `<div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap"><svg viewBox="0 0 180 180" style="width:170px"><circle r="${R}" cx="90" cy="90" fill="none" stroke="#193448" stroke-width="26"/>${arcs}<text x="90" y="88" text-anchor="middle" style="font-size:22px;fill:#e9f4fb;font-weight:700">${tot}</text><text x="90" y="104" text-anchor="middle">comparaciones</text></svg><div>${items
    .map(
      i =>
        `<div style="margin:6px 0"><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${i.color};margin-right:8px"></i>${i.label}: <b>${i.value}</b> (${Math.round(
          (100 * i.value) / tot
        )}%)</div>`
    )
    .join('')}</div></div>`;
}

/* ================= MÉTRICAS ================= */
function renderMetrics() {
  const d = +$('m-rango').value;
  const since = d === 1 ? new Date().setHours(0, 0, 0, 0) : Date.now() - d * 864e5;
  const ev = events.filter(e => e.ts >= since);
  const ing = ev.filter(e => e.tipo === 'Ingreso');
  const egr = ev.filter(e => e.tipo === 'Egreso');
  const al = egr.filter(e => e.alerta || e.resultado === 'Alerta');
  const rev = al.filter(e => e.resultado === 'Revisado');
  const fp = rev.filter(e => e.nota === 'Falso positivo');
  const perm = egr.map(e => e.permanencia).filter(Boolean);
  const dentro = users.filter(u => u.rol === 'Visita' && lastEvent(u.id)?.tipo === 'Ingreso').length;
  const validConf = ev.filter(e => (e.conf ?? 0) > 0);

  $('m-kpis').innerHTML = [
    ['Movimientos', ev.length, `${ing.length} ingresos · ${egr.length} egresos`],
    ['Personas dentro ahora', dentro, 'ingresos sin egreso'],
    ['Alertas', al.length, `${egr.length ? ((100 * al.length) / egr.length).toFixed(1) : 0}% de los egresos`, 'bad'],
    ['Falsos positivos', rev.length ? Math.round((100 * fp.length) / rev.length) + '%' : '—', `${rev.length} alertas revisadas`, 'warn'],
    ['Permanencia media', perm.length ? Math.round(avg(perm)) + ' min' : '—', 'entre ingreso y egreso'],
    ['Confianza media', validConf.length ? (100 * avg(validConf.map(e => e.conf))).toFixed(1) + '%' : '—', 'detección de atributos'],
    ['Tiempo de proceso', ev.length ? Math.round(avg(ev.map(e => e.ms))) + ' ms' : '—', 'por persona (meta &lt; 1 200 ms)', 'good']
  ]
    .map(k => `<div class="card kpi"><div class="l">${k[0]}</div><div class="v ${k[3] || ''}">${k[1]}</div><div class="n">${k[2]}</div></div>`)
    .join('');

  const hrs = [...Array(24).keys()].filter(h => h >= 7 && h <= 21);
  const byH = t => hrs.map(h => ev.filter(e => e.tipo === t && new Date(e.ts).getHours() === h).length);
  const days = [...Array(d === 1 ? 1 : 7).keys()].map(i => {
    const b = new Date();
    b.setHours(0, 0, 0, 0);
    b.setDate(b.getDate() - (d === 1 ? 0 : 6 - i));
    return b.getTime();
  });
  const dlab = days.map(t => ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][new Date(t).getDay()] + ' ' + new Date(t).getDate());
  const byD = f => days.map(t => ev.filter(e => e.ts >= t && e.ts < t + 864e5 && f(e)).length);
  const types = {};
  al.forEach(e => {
    const k = e.alerta || 'Otra';
    types[k] = (types[k] || 0) + 1;
  });
  const bins = [
    [0, 60, '< 1 h'],
    [60, 90, '1–1,5 h'],
    [90, 120, '1,5–2 h'],
    [120, 150, '2–2,5 h'],
    [150, 999, '> 2,5 h']
  ];
  const cs = egr.filter(e => e.sim != null);
  const okN = cs.filter(e => !e.alerta).length;
  const rvN = cs.filter(e => e.alerta && e.resultado === 'Revisado').length;
  const pdN = cs.filter(e => e.alerta && e.resultado === 'Alerta').length;
  const pts = ev.map(e => e.punto);
  const pc = {};
  pts.forEach(p => {
    pc[p] = (pc[p] || 0) + 1;
  });

  // Corrección: rango Y dinámico para que las capturas reales con baja confianza no se salgan del gráfico
  const confByDay = byD(() => true).map((_, i) => {
    const t = days[i];
    const x = ev.filter(e => e.ts >= t && e.ts < t + 864e5);
    return x.length ? +(100 * avg(x.map(e => e.conf ?? 0))).toFixed(1) : null;
  });
  const nonNullConf = confByDay.filter(v => v != null);
  const dynMinConf = nonNullConf.length
    ? Math.max(0, Math.min(80, Math.floor((Math.min(...nonNullConf) - 8) / 10) * 10))
    : 0;

  $('m-charts').innerHTML = [
    [
      'MOVIMIENTOS POR HORA DEL DÍA',
      barChart(
        hrs.map(h => h + 'h'),
        [
          { name: 'Ingresos', color: C.in, values: byH('Ingreso') },
          { name: 'Egresos', color: C.out, values: byH('Egreso') }
        ],
        { skip: 1 }
      )
    ],
    [
      d === 1 ? 'MOVIMIENTOS DE HOY' : 'MOVIMIENTOS Y ALERTAS POR DÍA',
      lineChart(dlab, [
        { name: 'Ingresos', color: C.in, values: byD(e => e.tipo === 'Ingreso') },
        { name: 'Egresos', color: C.out, dash: '5 4', values: byD(e => e.tipo === 'Egreso') },
        { name: 'Alertas', color: C.red, values: byD(e => e.tipo === 'Egreso' && e.alerta) }
      ])
    ],
    [
      'ALERTAS POR TIPO',
      hbars(
        Object.entries(types)
          .sort((a, b) => b[1] - a[1])
          .map(([k, v]) => ({
            label: k,
            value: v,
            color: k.includes('vestimenta')
              ? C.red
              : k.includes('gorro') || k.includes('cabeza')
                ? '#b77bff'
                : k.includes('Bulto')
                  ? C.out
                  : C.bl
          }))
      )
    ],
    [
      'RESULTADO DE LAS COMPARACIONES',
      donut([
        { label: 'Sin discrepancias', value: okN, color: C.in },
        { label: 'Alertas revisadas', value: rvN, color: C.out },
        { label: 'Alertas pendientes', value: pdN, color: C.red }
      ])
    ],
    [
      'TIEMPO DE PERMANENCIA (INGRESO → EGRESO)',
      barChart(bins.map(b => b[2]), [
        { name: 'Visitas', color: C.cy, values: bins.map(b => perm.filter(p => p >= b[0] && p < b[1]).length) }
      ])
    ],
    [
      'CONFIANZA MEDIA DE DETECCIÓN POR DÍA',
      lineChart(dlab, [{ name: 'Confianza (%)', color: C.bl, values: confByDay }], {
        min: dynMinConf,
        max: 100,
        fmt: v => Math.round(v) + '%'
      })
    ],
    [
      'ACTIVIDAD POR PUNTO DE CONTROL',
      hbars(
        Object.entries(pc)
          .sort((a, b) => b[1] - a[1])
          .map(([k, v]) => ({ label: k, value: v, color: C.cy }))
      )
    ],
    [
      'ÚLTIMAS DETECCIONES',
      `<div class="tw" style="max-height:230px"><table><tbody>${ev
        .slice()
        .sort((a, b) => b.ts - a.ts)
        .slice(0, 8)
        .map(
          e =>
            `<tr><td>${fmtDT(e.ts)}</td><td>${e.tipo}</td><td>${code(e.pid)}</td><td>${esc(e.prenda)}</td><td>${Math.round(
              (e.conf ?? 0) * 100
            )}%</td><td><span class="st ${stCls(e.resultado)}">${e.resultado}</span></td></tr>`
        )
        .join('')}</tbody></table></div>`
    ]
  ]
    .map(c => `<div class="card"><div class="title"><span>${c[0]}</span></div>${c[1]}</div>`)
    .join('');
}

/* ================= USUARIOS ================= */
let editId = null;

function renderUsers() {
  const q = $('u-q').value.toLowerCase();
  const r = $('u-rol').value;
  const s = $('u-est').value;
  const list = users.filter(
    u => (!r || u.rol === r) && (!s || u.estado === s) && (!q || (u.nombre + code(u.id)).toLowerCase().includes(q))
  );
  const vis = users.filter(u => u.rol === 'Visita');

  $('u-kpis').innerHTML = [
    ['Usuarios', users.length, 'registrados'],
    ['Visitas', vis.length, 'identidades de visitantes'],
    ['Bloqueados', users.filter(u => u.estado === 'Bloqueado').length, 'con advertencia en control', 'bad'],
    ['Dentro ahora', vis.filter(u => lastEvent(u.id)?.tipo === 'Ingreso').length, 'visitas en el recinto', 'good']
  ]
    .map(k => `<div class="card kpi"><div class="l">${k[0]}</div><div class="v ${k[3] || ''}">${k[1]}</div><div class="n">${k[2]}</div></div>`)
    .join('');

  $('u-count').textContent = `${list.length} USUARIOS`;
  $('u-body').innerHTML =
    list
      .map(u => {
        const le = lastEvent(u.id);
        const mv = events.filter(e => e.pid === u.id);
        const al = mv.filter(e => e.alerta).length;
        return `<tr><td>${code(u.id)}</td><td>${esc(u.nombre)}${
          u.notas ? `<div class="note">${esc(u.notas)}</div>` : ''
        }</td><td>${u.rol}</td><td><span class="st ${u.estado === 'Activo' ? 'ok' : 'alert'}">${u.estado}</span></td><td>${
          u.rol !== 'Visita' ? '—' : le?.tipo === 'Ingreso' ? '<span class="st in">Dentro</span>' : 'Fuera'
        }</td><td>${le ? fmtDT(le.ts) : '—'}</td><td>${mv.length}</td><td>${
          al ? `<span class="bad">${al}</span>` : 0
        }</td><td class="tools"><button class="sm" onclick="editUser(${u.id})">Editar</button><button class="sm" onclick="toggleBlock(${
          u.id
        })">${u.estado === 'Activo' ? 'Bloquear' : 'Activar'}</button><button class="sm danger" onclick="delUser(${
          u.id
        })">Eliminar</button></td></tr>`;
      })
      .join('') || '<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--muted)">Sin usuarios.</td></tr>';
}

function editUser(id) {
  editId = id || null;
  const u = users.find(x => x.id === id) || { nombre: '', rol: 'Visita', estado: 'Activo', notas: '' };
  $('dlg-title').textContent = id ? 'Editar usuario ' + code(id) : 'Nuevo usuario';
  $('u-nombre').value = u.nombre;
  $('u-rol-f').value = u.rol;
  $('u-est-f').value = u.estado;
  $('u-notas').value = u.notas || '';
  $('dlg-user').showModal();
}

function saveUser(e) {
  e.preventDefault();
  const o = {
    nombre: $('u-nombre').value.trim(),
    rol: $('u-rol-f').value,
    estado: $('u-est-f').value,
    notas: $('u-notas').value.trim()
  };
  if (!o.nombre) return false;
  if (editId) {
    Object.assign(users.find(x => x.id === editId), o);
  } else {
    users.push({ id: nextUid(), creado: Date.now(), ...o });
  }
  persist();
  $('dlg-user').close();
  fillSelectors();
  renderUsers();
  notify('Usuario guardado');
  return false;
}

function toggleBlock(id) {
  const u = users.find(x => x.id === id);
  u.estado = u.estado === 'Activo' ? 'Bloqueado' : 'Activo';
  persist();
  fillSelectors();
  renderUsers();
  notify(`${u.nombre}: ${u.estado}`);
}

function delUser(id) {
  const u = users.find(x => x.id === id);
  if (!confirm(`¿Eliminar a ${u.nombre}? Sus eventos quedan en el registro.`)) return;
  users = users.filter(x => x.id !== id);
  persist();
  fillSelectors();
  renderUsers();
}
