/* ================= CONTROL EN VIVO (cámara, CLAHE, calidad, deltas y HITL) ================= */
let stream = null;
let shots = { in: null, out: null };
let liveBusy = false;
let pairSaved = false;
let lastPairEventId = null;
let lastInferencePayload = null;
let lastQualityTick = 0;

function syncAiControls() {
  const th = $('theta-sel');
  if (th) th.value = Number(cfg.theta).toFixed(2);
  const cl = $('clahe-chk');
  if (cl) cl.checked = Boolean(cfg.clahe);
  const pt = $('punto-sel');
  if (pt) pt.value = cfg.punto;
}

function setTheta(v) {
  cfg.theta = Number(v);
  saveCfg();
  notify(`Sensibilidad ajustada a ${cfg.theta.toFixed(2)}`);
  if (shots.in && shots.out) {
    compare(false);
  }
}

function toggleClahe(on) {
  cfg.clahe = Boolean(on);
  saveCfg();
  notify('Mejora de luz (CLAHE): ' + (cfg.clahe ? 'activada' : 'desactivada'));
}

function setPunto(v) {
  cfg.punto = v;
  saveCfg();
}

async function startCamera() {
  if (stream) {
    notify('La cámara ya está activa.');
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 1280, height: 720 },
      audio: false
    });
    const v = $('live-video');
    v.srcObject = stream;
    v.style.display = 'block';
    $('cam-ph').style.display = 'none';
    $('live-tag').style.display = 'block';
    $('counts').style.display = 'block';
    const qh = $('quality-hud');
    if (qh) qh.style.display = 'flex';
    const stopBtn = $('btn-stop-cam');
    if (stopBtn) stopBtn.style.display = 'inline-flex';
    notify('Cámara activa');
    loadModel();
    v.onloadedmetadata = () => liveLoop();
  } catch (e) {
    notify('No se pudo acceder a la cámara: ' + e.message + ' (usa Chrome/Edge o sube fotos)');
  }
}

function stopCamera() {
  if (stream) {
    stream.getTracks().forEach(t => t.stop());
    stream = null;
  }
  const v = $('live-video');
  if (v) {
    v.srcObject = null;
    v.style.display = 'none';
  }
  const ov = $('overlay');
  if (ov) {
    ov.getContext('2d').clearRect(0, 0, ov.width, ov.height);
  }
  $('cam-ph').style.display = 'block';
  $('live-tag').style.display = 'none';
  $('counts').style.display = 'none';
  const qh = $('quality-hud');
  if (qh) qh.style.display = 'none';
  const stopBtn = $('btn-stop-cam');
  if (stopBtn) stopBtn.style.display = 'none';
  notify('Cámara detenida');
}

async function liveLoop() {
  const v = $('live-video');
  const ov = $('overlay');
  while (stream) {
    if (v.videoWidth && $('control').classList.contains('active')) {
      const now = performance.now();
      // Actualiza filtro de calidad en vivo cada ~900 ms
      if (now - lastQualityTick > 900) {
        lastQualityTick = now;
        try {
          const q = checkQuality(v);
          const qh = $('quality-hud');
          if (qh) {
            const cls = q.ok ? 'ok' : q.status === 'dark' || q.status === 'bright' ? 'bad' : 'warn';
            qh.innerHTML = `<span class="tag ${cls}">Calidad: ${esc(q.label)}</span><span>Brillo ${q.mean}/255 · Contraste ${q.std}</span>`;
          }
        } catch (e) {}
      }

      if (model && !liveBusy) {
        liveBusy = true;
        try {
          const p = await model.detect(v);
          ov.width = v.videoWidth;
          ov.height = v.videoHeight;
          const c = ov.getContext('2d');
          c.clearRect(0, 0, ov.width, ov.height);
          c.lineWidth = 3;
          c.font = '16px Segoe UI';
          let np = 0;
          let nb = 0;

          p.forEach(o => {
            if (o.class === 'person' && o.score > 0.45) {
              np++;
              c.strokeStyle = c.fillStyle = '#42f5a1';
              c.strokeRect(...o.bbox);
              c.fillText('persona ' + Math.round(o.score * 100) + '%', o.bbox[0] + 4, Math.max(16, o.bbox[1] - 5));
            } else if (['backpack', 'handbag', 'suitcase'].includes(o.class) && o.score > 0.38) {
              nb++;
              c.strokeStyle = c.fillStyle = '#ff9a3c';
              c.strokeRect(...o.bbox);
              c.fillText('bulto', o.bbox[0] + 4, Math.max(16, o.bbox[1] - 5));
            }
          });

          $('counts').textContent = `Personas: ${np} · Bultos: ${nb}`;
        } catch (e) {}
        liveBusy = false;
      }
    }
    await new Promise(r => setTimeout(r, 250));
  }
}

async function processShot(kind, cv) {
  const t0 = performance.now();
  await loadModel();

  // 1. Filtro de calidad previo a preprocesamiento
  const qRaw = checkQuality(cv);
  let claheApplied = false;

  // 2. Normalización CLAHE en canal L si está activada
  if (cfg.clahe) {
    applyCLAHE(cv);
    claheApplied = true;
  }
  const qPost = claheApplied ? checkQuality(cv) : qRaw;

  // 3. Inferencia COCO-SSD + extracción colorimétrica CIELAB
  const a = await analyze(cv);
  drawOverlay(cv.getContext('2d'), a);
  const thumb = makeThumb(cv);

  cv.style.display = 'block';
  $('ph-' + kind).style.display = 'none';

  const ms = Math.round(performance.now() - t0);
  shots[kind] = { a, qRaw, qPost, claheApplied, thumb, ts: Date.now(), ms };
  pairSaved = false;
  lastPairEventId = null;

  const bag = a.bags === null ? 'n/d' : a.bags > 0 ? 'sí' : 'no';
  const hatTxt =
    a.hat?.detected === null
      ? 'n/d'
      : a.hat?.detected
        ? `<span class="warn"><b>Sí</b> (${Math.round(a.hat.prob * 100)}%)</span>`
        : 'No';
  const qTagCls = qRaw.ok ? 'ok' : qRaw.status === 'flat' ? 'warn' : 'bad';
  const qBadge = `<span class="tag ${qTagCls}">${esc(qRaw.label)}</span>`;
  const claheBadge = claheApplied ? ' <span class="tag">CLAHE</span>' : '';
  const persTxt = a.count === null ? 'n/d' : a.count === 0 ? '<span class="bad">0 (sin detección)</span>' : a.count;

  $('info-' + kind).innerHTML = `${new Date().toLocaleTimeString('es-CL')} · ${ms} ms ${qBadge}${claheBadge}<br>Gorro: ${hatTxt} · Torso: ${sw(
    a.upper[0]
  )}<br>Piernas: ${a.lower ? sw(a.lower) : 'no visibles'} · Mochila: ${bag} · Personas: ${persTxt}`;

  if (!qRaw.ok) {
    notify(`⚠ ${kind === 'in' ? 'Ingreso' : 'Egreso'}: ${qRaw.reason}`);
  } else {
    notify((kind === 'in' ? 'Ingreso' : 'Egreso') + ' capturado');
  }

  if (shots.in && shots.out) {
    compare(true);
  } else {
    $('result').innerHTML = `<div class="ph">Falta la captura de ${shots.in ? 'EGRESO' : 'INGRESO'}.</div>`;
  }
}

function capture(kind) {
  const v = $('live-video');
  if (!stream || !v.videoWidth) {
    notify('Primero activa la cámara (o sube una foto).');
    return;
  }
  const cv = $('cv-' + kind);
  cv.width = v.videoWidth;
  cv.height = v.videoHeight;
  cv.getContext('2d').drawImage(v, 0, 0);
  processShot(kind, cv);
}

function loadFile(kind, input) {
  const f = input.files[0];
  if (!f) return;
  const img = new Image();
  img.onload = () => {
    const cv = $('cv-' + kind);
    const s = Math.min(1, 640 / img.width);
    cv.width = Math.round(img.width * s);
    cv.height = Math.round(img.height * s);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    URL.revokeObjectURL(img.src);
    processShot(kind, cv);
  };
  img.src = URL.createObjectURL(f);
  input.value = '';
}

function resetShots() {
  shots = { in: null, out: null };
  pairSaved = false;
  lastPairEventId = null;
  lastInferencePayload = null;
  ['in', 'out'].forEach(k => {
    $('cv-' + k).style.display = 'none';
    $('ph-' + k).style.display = 'block';
    $('info-' + k).innerHTML = '';
  });
  $('result').innerHTML =
    '<div class="ph">Captura un ingreso y un egreso: la comparación aparece aquí y se guarda automáticamente.</div>';
}

const mc = p => (p >= 75 ? 'var(--green)' : p >= 50 ? 'var(--amber)' : 'var(--red)');

function row(l, d, p, df, probTxt) {
  return `<div class="row"><div>${l}</div><div>${d}<div class="meter"><span style="width:${p}%;background:${mc(
    p
  )}"></span></div></div><div class="val ${df ? 'bad' : 'good'}">${p}%${
    probTxt ? `<div class="note" style="font-size:9.5px">${probTxt}</div>` : ''
  }</div></div>`;
}

function renderControlWarn() {
  const u = users.find(x => x.id == $('persona-sel').value);
  if (u && u.estado === 'Bloqueado') {
    notify('⚠ ' + u.nombre + ' está BLOQUEADO: derivar a funcionario.');
  }
}

function reviewLive(nota) {
  if (!lastPairEventId) return;
  const e = events.find(x => x.id === lastPairEventId);
  if (!e) return;
  e.resultado = 'Revisado';
  e.nota = nota;
  e.revisor = opName();
  persist();
  notify('Decisión Human-in-the-Loop registrada: ' + nota);
  compare(false);
}

function copyInferenceJSON() {
  if (!lastInferencePayload) return;
  const txt = JSON.stringify(lastInferencePayload, null, 2);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => notify('JSON de ServicioInferencia copiado'));
  } else {
    notify('Copia manual disponible en el bloque JSON.');
  }
}

function downloadInferenceJSON() {
  if (!lastInferencePayload) return;
  const txt = JSON.stringify(lastInferencePayload, null, 2);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json;charset=utf-8;' }));
  a.download = `access-delta-ai-inferencia-${Date.now()}.json`;
  a.click();
  notify('JSON de inferencia descargado');
}

function compare(auto) {
  const i = shots.in;
  const o = shots.out;
  if (!i || !o) {
    notify('Necesitas ingreso y egreso.');
    return;
  }

  const theta = Number(cfg.theta);
  const A = i.a;
  const B = o.a;
  const rows = [];
  const sims = [];
  const diffTxt = [];
  let diffs = 0;
  let tipo = '';

  // Prenda superior
  let bu = { d: 0, k: 0 };
  A.upper.forEach((c, k) => {
    const d = deltaE(c, B.upper[k]);
    if (d > bu.d) bu = { d, k };
  });
  const ua = A.upper[bu.k];
  const ub = B.upper[bu.k];
  const pRopaSup = probColorChange(bu.d, ua.name, ub.name);
  const dU = pRopaSup >= theta;
  const sU = simColor(bu.d);
  sims.push(sU);
  if (dU) {
    diffs++;
    diffTxt.push(`Prenda superior ${ua.name} → ${ub.name}`);
    tipo = tipo || 'Cambio de vestimenta';
  }
  rows.push(
    row(
      'Prenda superior',
      `${sw(ua)} → ${sw(ub)} <span class="note">(dif. color ${bu.d.toFixed(0)})</span>`,
      sU,
      dU,
      `Riesgo ${Math.round(pRopaSup * 100)}%`
    )
  );

  // Prenda inferior (si ambos cuerpos son visibles)
  let pRopaInf = null;
  if (A.lower && B.lower) {
    const d = deltaE(A.lower, B.lower);
    pRopaInf = probColorChange(d, A.lower.name, B.lower.name);
    const df = pRopaInf >= theta;
    const s = simColor(d);
    sims.push(s);
    if (df) {
      diffs++;
      diffTxt.push(`Prenda inferior ${A.lower.name} → ${B.lower.name}`);
      tipo = tipo || 'Cambio de vestimenta';
    }
    rows.push(
      row(
        'Prenda inferior',
        `${sw(A.lower)} → ${sw(B.lower)} <span class="note">(dif. color ${d.toFixed(0)})</span>`,
        s,
        df,
        `Riesgo ${Math.round(pRopaInf * 100)}%`
      )
    );
  }

  // Gorro / accesorio en cabeza (detección Sí/No + cambio ingreso-egreso)
  let pHead = null;
  let dHead = 0;
  const hatIn = A.hat?.detected ?? null;
  const hatOut = B.hat?.detected ?? null;
  const hatPresent = hatIn === true || hatOut === true;
  const hatChanged = hatIn !== null && hatOut !== null && hatIn !== hatOut;

  if (A.head && B.head) {
    const hc = probHeadChange(A.head, B.head);
    dHead = hc.dE;
    if (hatChanged) {
      pHead = 0.96;
    } else if (hatPresent) {
      // Llevar gorro al entrar y salir también representa riesgo de ocultamiento
      pHead = Math.max(0.75, hc.prob);
    } else {
      pHead = hc.prob;
    }

    const dH = hatChanged || hatPresent || pHead >= theta;
    const sH = hatChanged ? 0 : hatPresent ? 40 : simColor(dHead);
    sims.push(sH);

    if (dH) {
      diffs++;
      if (hatChanged) {
        diffTxt.push('Gorro: ' + (hatIn ? 'presente al ingreso y ausente al egreso' : 'ausente al ingreso y presente al egreso'));
        tipo = tipo || 'Cambio de gorro / accesorio';
      } else if (hatPresent) {
        diffTxt.push('Gorro detectado (requiere inspección por riesgo de ocultamiento)');
        tipo = tipo || 'Gorro detectado (inspección)';
      } else {
        diffTxt.push(`Cabeza/gorro ${A.head.name} → ${B.head.name}`);
        tipo = tipo || 'Cambio en cabeza / gorro';
      }
    }

    const lblIn = hatIn === null ? 'n/d' : hatIn ? '<b>Sí</b>' : 'No';
    const lblOut = hatOut === null ? 'n/d' : hatOut ? '<b>Sí</b>' : 'No';
    const hatExtra = hatPresent
      ? ` <span class="note warn">(inspección: posible ocultamiento)</span>`
      : ` <span class="note">(zona cabeza: ${sw(A.head)} → ${sw(B.head)})</span>`;

    rows.push(
      row(
        'Gorro / accesorio',
        `Ingreso: ${lblIn} → Egreso: ${lblOut}${hatExtra}`,
        sH,
        dH,
        `Riesgo ${Math.round(pHead * 100)}%`
      )
    );
  }

  // Mochila / bolso
  let pMochila = null;
  if (A.bags !== null && B.bags !== null) {
    const mismatch = (A.bags > 0) !== (B.bags > 0);
    pMochila = mismatch ? 0.94 : 0.04;
    const df = pMochila >= theta;
    const s = mismatch ? 0 : 100;
    sims.push(s);
    if (df) {
      diffs++;
      diffTxt.push('Bulto: ' + (A.bags > 0 ? 'presente solo al ingreso' : 'presente solo al egreso'));
      tipo = tipo || 'Bulto no coincidente';
    }
    rows.push(
      row(
        'Mochila / bolso',
        `Ingreso: ${A.bags > 0 ? 'sí' : 'no'} → Egreso: ${B.bags > 0 ? 'sí' : 'no'}`,
        s,
        df,
        `Riesgo ${Math.round(pMochila * 100)}%`
      )
    );
  }

  // Cantidad de personas
  let pFlujo = null;
  if (A.count !== null && B.count !== null) {
    const mismatch = A.count !== B.count;
    pFlujo = mismatch ? 0.98 : 0.02;
    const df = pFlujo >= theta;
    const s = mismatch ? 0 : 100;
    sims.push(s);
    if (df) {
      diffs++;
      diffTxt.push(`Personas: ${A.count} → ${B.count}`);
      tipo = 'Diferencia de conteo';
    }
    rows.push(
      row('Personas', `Ingreso: ${A.count} → Egreso: ${B.count}`, s, df, `Riesgo ${Math.round(pFlujo * 100)}%`)
    );
  }

  const pRopaMax = pRopaInf != null ? Math.max(pRopaSup, pRopaInf) : pRopaSup;
  const overall = Math.round(avg(sims));
  const bad = diffs > 0;
  const u = users.find(x => x.id == $('persona-sel').value);
  const pid = +$('persona-sel').value;
  const nm = pid && u ? u.nombre : 'Sin identificar';
  const deltaSummary = `Riesgo ropa ${Math.round(pRopaMax * 100)}% · cabeza/gorro ${
    pHead != null ? Math.round(pHead * 100) + '%' : 'n/d'
  } · bulto ${pMochila != null ? Math.round(pMochila * 100) + '%' : 'n/d'} · personas ${
    pFlujo != null ? Math.round(pFlujo * 100) + '%' : 'n/d'
  }`;

  // Advertencias críticas (bloqueado, 0 personas, baja calidad, encuadre)
  const banners = [];
  if (u && u.estado === 'Bloqueado') {
    banners.push('<div class="alert-banner bad">⚠ <b>Persona BLOQUEADA en el sistema:</b> derivar inmediatamente a funcionario.</div>');
  }
  if (hatPresent) {
    banners.push('<div class="alert-banner bad">🧢 <b>Gorro / accesorio en cabeza detectado:</b> riesgo de ocultamiento de objetos — solicitar retiro para inspección visual.</div>');
  }
  if (A.noPerson || B.noPerson) {
    const cual = A.noPerson && B.noPerson ? 'INGRESO y EGRESO' : A.noPerson ? 'INGRESO' : 'EGRESO';
    banners.push(`<div class="alert-banner warn">⚠ <b>Sin persona detectada en ${cual} (confianza 0%):</b> revisa iluminación, acerca la cámara o activa <b>Mejorar luz (CLAHE)</b> y repite la toma.</div>`);
  }
  if (!i.qRaw.ok || !o.qRaw.ok) {
    banners.push(`<div class="alert-banner warn">💡 <b>Calidad de luz:</b> Ingreso = ${esc(i.qRaw.label)} (brillo ${i.qRaw.mean}/255) · Egreso = ${esc(o.qRaw.label)} (brillo ${o.qRaw.mean}/255). ${cfg.clahe ? 'Se aclaró automáticamente la foto para analizarla mejor.' : 'Sugerencia: activa Mejorar luz (CLAHE).'}</div>`);
  }

  const frame =
    A.bust !== B.bust
      ? '<div class="note warn" style="margin-top:6px">⚠ Encuadre distinto (busto vs cuerpo): repite ambas capturas a la misma distancia.</div>'
      : '';

  // Guardado automático en Registro
  if (auto === true && !pairSaved) {
    pairSaved = true;
    const vid = nextEid();
    const bagIn = A.bags > 0;
    const mk = (k, s) => ({
      ts: s.ts,
      pid,
      nombre: nm,
      tipo: k === 'in' ? 'Ingreso' : 'Egreso',
      punto: `${cfg.punto} (${k === 'in' ? 'ingreso' : 'egreso'})`,
      prenda: s.a.upper[0].name,
      gorro: s.a.hat?.detected ?? null,
      bulto: s.a.bags > 0,
      personas: s.a.count ?? 1,
      // Corrección: si no detectó persona con modelo cargado, guardar 0 (no 0.85)
      conf: +(s.a.score !== null ? s.a.score : 0.85).toFixed(3),
      ms: s.ms,
      theta,
      clahe: s.claheApplied,
      quality: s.qRaw.label,
      origen: 'real'
    });

    const e1 = {
      id: nextEid(),
      ...mk('in', i),
      thumb: i.thumb,
      resultado: 'OK',
      alerta: '',
      sim: null,
      detalle: `Captura real: prenda ${A.upper[0].name}, bulto ${bagIn ? 'sí' : 'no'}, calidad ${i.qRaw.label}`,
      revisor: '',
      nota: '',
      visita: vid
    };
    events.push(e1);

    const e2 = {
      id: nextEid(),
      ...mk('out', o),
      thumbIn: i.thumb,
      thumbOut: o.thumb,
      deltaSummary,
      resultado: bad ? 'Alerta' : 'OK',
      alerta: bad ? tipo : '',
      sim: overall,
      detalle: bad ? diffTxt.join(' · ') : 'Atributos coincidentes',
      revisor: '',
      nota: '',
      visita: vid,
      permanencia: Math.max(0, Math.round((o.ts - i.ts) / 6e4))
    };
    events.push(e2);
    lastPairEventId = e2.id;
    persist();
    notify(bad ? 'Guardado en el registro: alerta pendiente' : 'Guardado en el registro: sin discrepancias');
  }

  // Payload JSON estilo ServicioInferencia (EV04 Sec. 5)
  lastInferencePayload = {
    servicio: 'AccessDeltaAI.ServicioInferencia',
    modelo_version: 'v1-web-coco-ssd-cielab',
    timestamp: new Date().toISOString(),
    punto_control: cfg.punto,
    operador: opName(),
    persona: { id: pid, nombre: nm },
    preprocesamiento: {
      clahe_canal_L: cfg.clahe,
      calidad_in: { estado: i.qRaw.label, brillo: i.qRaw.mean, contraste: i.qRaw.std },
      calidad_out: { estado: o.qRaw.label, brillo: o.qRaw.mean, contraste: o.qRaw.std }
    },
    umbral_theta: theta,
    vector_S_in: {
      gorro: hatIn,
      gorro_confianza: A.hat?.prob ?? 0,
      cabeza_color: A.head ? A.head.name : null,
      prenda_superior: A.upper[0].name,
      prenda_inferior: A.lower ? A.lower.name : null,
      bulto: A.bags === null ? null : A.bags > 0,
      personas: A.count,
      confianza: A.score !== null ? +A.score.toFixed(3) : null
    },
    vector_S_out: {
      gorro: hatOut,
      gorro_confianza: B.hat?.prob ?? 0,
      cabeza_color: B.head ? B.head.name : null,
      prenda_superior: B.upper[0].name,
      prenda_inferior: B.lower ? B.lower.name : null,
      bulto: B.bags === null ? null : B.bags > 0,
      personas: B.count,
      confianza: B.score !== null ? +B.score.toFixed(3) : null
    },
    deltas: {
      dif_color_superior: +bu.d.toFixed(2),
      dif_color_cabeza: +dHead.toFixed(2),
      P_cambio_ropa: pRopaMax,
      P_cambio_cabeza_gorro: pHead,
      P_bulto_no_coincidente: pMochila,
      P_diferencia_flujo: pFlujo
    },
    similitud_global_pct: overall,
    decision: bad ? 'ALERTA_REVISION_HUMANA' : 'PASO_SIN_DISCREPANCIAS',
    latencia_total_ms: i.ms + o.ms
  };

  // Estado HITL del evento recién guardado
  const savedEv = lastPairEventId ? events.find(x => x.id === lastPairEventId) : null;
  let hitlHtml = '';
  if (bad && savedEv) {
    if (savedEv.resultado === 'Revisado') {
      hitlHtml = `<div class="hitl-bar"><span class="tag ${savedEv.nota === 'Confirmada' ? 'bad' : 'ok'}">✓ Decisión HITL: ${esc(
        savedEv.nota
      )}</span><span class="note">por ${esc(savedEv.revisor)}</span></div>`;
    } else {
      hitlHtml = `<div class="hitl-bar">
        <span class="note"><b>Human-in-the-Loop:</b></span>
        <button class="sm danger" onclick="reviewLive('Confirmada')">⚠ Confirmar discrepancia</button>
        <button class="sm okbtn" onclick="reviewLive('Falso positivo')">✓ Autorizar (falso positivo)</button>
      </div>`;
    }
  }

  const svHtml = `<div class="sv-box">
    <b>Resumen de capturas (sensibilidad ${theta.toFixed(2)})</b>
    <div class="sv-grid">
      <div class="sv-col"><b>Ingreso</b><br>Gorro: ${
        hatIn === null ? 'n/d' : hatIn ? '<b>Sí</b>' : 'No'
      } · Prenda: ${esc(A.upper[0].name)}<br>Bulto: ${A.bags === null ? 'n/d' : A.bags > 0 ? 'sí' : 'no'} · Pers: ${
        A.count ?? 'n/d'
      } · Confianza: ${A.score !== null ? Math.round(A.score * 100) + '%' : 'n/d'}</div>
      <div class="sv-col"><b>Egreso</b><br>Gorro: ${
        hatOut === null ? 'n/d' : hatOut ? '<b>Sí</b>' : 'No'
      } · Prenda: ${esc(B.upper[0].name)}<br>Bulto: ${B.bags === null ? 'n/d' : B.bags > 0 ? 'sí' : 'no'} · Pers: ${
        B.count ?? 'n/d'
      } · Confianza: ${B.score !== null ? Math.round(B.score * 100) + '%' : 'n/d'}</div>
    </div>
  </div>`;

  const jsonHtml = `<details class="json-det">
    <summary>▸ Ver datos técnicos en JSON (auditoría)</summary>
    <div class="tools" style="margin-top:8px">
      <button class="sm" onclick="copyInferenceJSON()">Copiar JSON</button>
      <button class="sm" onclick="downloadInferenceJSON()">⇩ Descargar JSON</button>
    </div>
    <pre>${esc(JSON.stringify(lastInferencePayload, null, 2))}</pre>
  </details>`;

  $('result').innerHTML = `${banners.join('')}<div class="verdict ${bad ? 'bad' : 'good'}"><div class="sim"><div class="big ${
    bad ? 'bad' : 'good'
  }">${overall}%</div><div><h2>${
    bad ? '⚠ ' + diffs + ' discrepancia(s): revisión humana' : '✓ Sin discrepancias relevantes'
  }</h2><p>${
    bad
      ? `Nivel de sensibilidad (${theta.toFixed(2)}) superado. La IA propone la alerta y el funcionario decide.`
      : `Sin cambios relevantes con sensibilidad ${theta.toFixed(2)}. No sustituye la validación del funcionario.`
  }</p></div></div>${hitlHtml}</div>${rows.join('')}${frame}${svHtml}${jsonHtml}`;
}

/* ================= inicio ================= */
function updateClock() {
  const el = $('clock');
  if (el) el.textContent = new Date().toLocaleTimeString('es-CL');
}

updateClock();
setInterval(updateClock, 1000);
syncAiControls();
fillSelectors();
renderReg();
