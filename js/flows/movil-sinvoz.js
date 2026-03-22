/* ── FLOW · MÓVIL SIN VOZ ── */
/* Depende de: window.AppAPI (callAI), window.AppUtils (renderTrail) */

const USE_ANTHROPIC = true;
const N8N_URL = 'https://n8n.perualerta.com';

// callAI local (legacy inline — usamos AppAPI si está disponible)
async function callAI(prompt, maxTokens=500){
  return window.AppAPI.callAI(prompt, maxTokens);
}

// ── ESTADO ──────────────────────────────────────────
const S={
  cif:'',nombre:'',linea:'',telAlternativo:'',
  // GCG
  esGCG:false, gcgNota:'', gcgProblema:'', gcgTipificacion:'', gcgTelContacto:'', gcgHoraDesde:'', gcgHoraHasta:'',
  estadoLinea:'',   // alta_activa | condicional | baja | suspension
  conectadoVLR:null,
  estadoTerminal:'', // det | busy | idle
  estadoEIR:'',      // black | white | unspec
  estadoBAOC:'',     // active | inactive
  ts11Provisionado:null,
  hayRestriccionHDM:null,
  hayRestriccionATOS:null,
  pruebaCruzadaRealizada:false,
  noCoopera:false, pasoNoCoopera:'',
  trail:[], historialPasos:[], resultado:'', motivoFin:''
};

// ── TIMER ────────────────────────────────────────────
let timerInterval=null,timerStart=null;
function iniciarTimer(){timerStart=Date.now();timerInterval=setInterval(()=>{const e=Math.floor((Date.now()-timerStart)/1000);const el=document.getElementById('call-timer');if(el){el.textContent=`${String(Math.floor(e/60)).padStart(2,'0')}:${String(e%60).padStart(2,'0')}`;el.style.color=e>=480?'var(--red)':'var(--amber)';}},1000);}
function resetTimer(){if(timerInterval)clearInterval(timerInterval);const el=document.getElementById('call-timer');if(el){el.textContent='00:00';el.style.color='var(--amber)';}}

// ── IMÁGENES "VER CÓMO HACERLO" ─────────────────────
const IMAGENES = {
  'hdm-estado-linea':   { src: '/img/movil/movil_1.png',      title: 'HDM — Estado de línea',                   foot: 'HDM › Servicios Móviles › Diagnóstico › Global' },
  'atos-suspension1': { src: '/img/movil/atos-suspension1.png', title: 'ATOS — Restricciones y suspensiones',      foot: 'ATOS › Ficha cliente › Servicios › Restricciones' },
  'atos-suspension2':    { src: '/img/movil/atos-suspension2.png',    title: 'ATOS — Consulta suspensión/rehabilitación', foot: 'ATOS › Suspensión-Rehabilitación' },
  'hdm-vlr-msc':        { src: '/img/movil/hdm-vlr-msc.png',        title: 'HDM — Estado VLR y MSC',                   foot: 'HDM › Servicios Móviles › Datos en Red › Estado HLR' },
  'hdm-estado-hlr':     { src: '/img/movil/hdm-estado-hlr.png',     title: 'HDM — Estado terminal HLR',                foot: 'HDM › Servicios Móviles › Datos en Red › Estado HLR' },
  'hdm-diagnostico':    { src: '/img/movil/hdm-diagnostico.png',    title: 'HDM — Diagnóstico Global › Ejecutar',      foot: 'HDM › Servicios Móviles › Diagnóstico › Global › Ejecutar' },
  'hdm-reset-3g':       { src: '/img/movil/hdm-reset-3g.png',       title: 'HDM — Reset 3G',                           foot: 'HDM › Servicios Móviles › Datos en Red › Estado HLR' },
  'hdm-reset-4g':       { src: '/img/movil/hdm-reset-4g.png',       title: 'HDM — Reset 4G (HADAX)',                   foot: 'HDM › Pruebas HADAX › A.T Movil › HSS › RESET USUARIO LTE (01)' },
  'hdm-serv-perm':      { src: '/img/movil/hdm-serv-perm.png',      title: 'HDM — Servicios Permanentes TS11-1',       foot: 'HDM › Servicios Móviles › Datos en Red › Servicios Permanentes' },
  'hdm-eir':            { src: '/img/movil/hdm-eir.png',            title: 'HDM — Estado EIR (lista robados)',          foot: 'HDM › Servicios Móviles › Diagnóstico › Global › Actualizar' },
  'hdm-baoc':           { src: '/img/movil/hdm-baoc.png',           title: 'HDM — BAOC (restricción salientes)',        foot: 'HDM › Datos en Red › Estado HLR › Grupos Servicios Básicos' },
  'hlrweb':             { src: '/img/movil/hlrweb.png',             title: 'HLRWEB — Desactivar suspensión',            foot: 'HLRWEB › Gestión de restricciones' },
  'arte-egrim':         { src: '/img/movil/arte-egrim.png',         title: 'Arte — Generar avería EGRIM',               foot: 'Arte › Gestión de averías › Nueva avería' },
  'egrim-directo':      { src: '/img/movil/egrim-directo.png',      title: 'EGRIM — Plataforma directa',                foot: 'EGRIM › Tipo Boletín: Reclamación › Red: COMÚN INTERNA' },
  'codigos-red':        { src: '/img/movil/codigos-red.png',        title: 'Códigos de red Movistar — Restricciones',   foot: 'Secuencias de activación/desactivación de restricciones' },
};

function abrirImgModal(key){
  const img=IMAGENES[key];if(!img)return;
  document.getElementById('img-modal-title').textContent=img.title;
  document.getElementById('img-modal-foot').textContent=img.foot;
  const body=document.getElementById('img-modal-body');
  // Intenta cargar la imagen; si falla muestra placeholder
  body.innerHTML=`<img src="${img.src}" alt="${img.title}" onerror="this.parentNode.innerHTML='<div class=\\'img-placeholder\\'><div class=\\'img-placeholder-icon\\'>📷</div><div>Imagen pendiente: ${img.src}</div><div style=\\'font-size:10px;opacity:.6\\'>Sube la captura al repositorio en esa ruta</div></div>'" />`;
  document.getElementById('img-modal').classList.remove('hidden');
}
function cerrarImgModal(){document.getElementById('img-modal').classList.add('hidden');}
document.addEventListener('keydown',e=>{if(e.key==='Escape')cerrarImgModal();});

function btnComo(key){
  return`<button class="btn-como" onclick="abrirImgModal('${key}')">Ver cómo hacerlo</button>`;
}

// ── ÁRBOL MÓVIL — SIN VOZ ────────────────────────────
const pasos={

  1:{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',
    pregunta:'¿Existen más numeraciones de la empresa afectadas en la zona?',
    hint:'Preguntar al cliente si hay más compañeros/líneas del contrato con el mismo problema.',
    si:'info:masiva_movil',no:2},

  2:{tipo:'v',tag:'VALIDACIÓN HDM',tagCls:'tag-hdm',
    pregunta:'Consultar contactos anteriores en ATOS. Comprobar ESTADO LÍNEA en HDM: Servicios Móviles → Diagnóstico → Global.',
    hint:'Ver el estado actual de la línea. Si la fecha de instalación está en BLANCO → transferir a Comercial.',
    tool:'HDM + ATOS',especial:'opciones_estado_linea',
    imgKey:'hdm-estado-linea'},

  // ── FLUJO CONDICIONAL (solo tráfico) ──
  '2-condicional':{tipo:'v',tag:'VALIDACIÓN ATOS',tagCls:'tag-atos',
    pregunta:'Línea en estado CONDICIONAL. Verificar restricciones en ATOS: filtro ficha de cliente → pestaña Servicios → buscar "Servicios de Restricciones".',
    hint:'Hacer doble clic en cualquier servicio y filtrar por Restricciones. Aparecerán si existen.',
    tool:'ATOS',imgKey:'atos-suspension1',si:'2-restriccion',no:'2-suspension'},

  '2-restriccion':{tipo:'v',tag:'VALIDACIÓN ATOS',tagCls:'tag-atos',
    pregunta:'Hay restricciones. Consultar en ATOS: Suspensión-Rehabilitación. Verificar si tiene solo fecha de suspensión o también fecha de Rehabilitación en BD.',
    hint:'Importante: fijarse si consta solo la fecha de suspensión en BD o tiene ya fecha de Rehabilitación BD.',
    tool:'ATOS',imgKey:'atos-suspension2',si:'comercial:suspension_restriccion',no:'2-suspension'},

  '2-suspension':{tipo:'v',tag:'VALIDACIÓN HDM',tagCls:'tag-hdm',
    pregunta:'Verificar si en el estado de línea aparece alguno de estos estados críticos.',
    hint:'Si aparece cualquiera de estos → transferir a Comercial sin continuar pruebas.',
    especial:'estados_criticos'},

  // ── FLUJO ALTA ACTIVA ──
  3:{tipo:'v',tag:'VALIDACIÓN HDM',tagCls:'tag-hdm',
    pregunta:'Línea ALTA ACTIVA. Comprobar que está conectado a un VLR y MSC en HDM: Servicios Móviles → Datos en Red → Estado HLR. El Valor 34 indica registro correcto en red nacional.',
    hint:'Si el valor es 34 = conectado correctamente. Cualquier otro valor = problema de registro en red.',
    tool:'HDM',imgKey:'hdm-vlr-msc',si:4,no:'3-no-vlr',
    onSi:()=>{S.conectadoVLR=true;},onNo:()=>{S.conectadoVLR=false;}},

  // ── NO CONECTADO A VLR/MSC ──
  '3-no-vlr':{tipo:'v',tag:'VALIDACIÓN HDM',tagCls:'tag-hdm',
    pregunta:'No conectado a VLR/MSC. Verificar estado del terminal en HDM: Servicios Móviles → Datos en Red → Estado HLR.',
    hint:'El estado del terminal indica qué está pasando con el dispositivo físicamente.',
    tool:'HDM',imgKey:'hdm-estado-hlr',especial:'opciones_estado_terminal'},

  '3a-reset':{tipo:'a',tag:'ACCIÓN HDM',tagCls:'tag-hdm',
    pregunta:'Refrescar información en HDM: Diagnóstico → Global → pulsar EJECUTAR. Luego realizar Reset 3G y Reset 4G desde HDM. Indicar al cliente que reinicie el terminal para que se apliquen los cambios.',
    hint:'Reset 3G: Servicios Móvil → Datos en Red → Estado HLR. Reset 4G: Pruebas HADAX → A.T Movil → HSS → RESET USUARIO LTE (01). Indicaciones para el cliente: Android: desliza desde arriba → toca ✈️ Modo Avión para desactivar si está activo → luego Reiniciar desde el menú de apagado. iOS: Ajustes → Modo Avión → desactivar si está activo → luego reiniciar (iPhone X+: mantener botón lateral + volumen → deslizar).',
    tool:'HDM',imgKey:'hdm-reset-3g',ok:'3a-reset-resultado'},

  '3a-reset-resultado':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',
    pregunta:'¿El cliente puede realizar llamadas tras el reset y reinicio del terminal?',
    hint:'Confirmar con el cliente después de que el terminal haya arrancado completamente.',
    si:'resuelto:reset_hdm',no:'3a-cruzada'},

  '3a-cruzada':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',
    pregunta:'¿El cliente dispone de otro terminal para probar la tarjeta SIM?',
    hint:'Si usa eSIM, preguntar si tiene otra SIM de respaldo disponible.',
    si:'cruzada:no_vlr',no:'egrim:sin_cruzada'},

  // ── SÍ CONECTADO A VLR/MSC ──
  4:{tipo:'v',tag:'VALIDACIÓN HDM',tagCls:'tag-hdm',
    pregunta:'Comprobar en HDM (Datos en Red → Servicios Permanentes) que tiene provisionado TS11-1. En HLR el campo HRL VALOR tiene que salir TS11-1 PROVISIONADO.',
    hint:'TS11-1 es el servicio de telefonía básica. Sin este servicio provisionado, la línea no puede emitir ni recibir llamadas.',
    tool:'HDM',imgKey:'hdm-serv-perm',si:5,no:'comercial:ts11_no_provisionado'},

  5:{tipo:'v',tag:'VALIDACIÓN HDM',tagCls:'tag-hdm',
    pregunta:'Revisar suspensiones en HDM: Datos en Red → Servicios Permanentes. ¿Hay alguna suspensión o restricción activa?',
    hint:'Verificar si hay suspensiones activas en HDM independientemente de lo que aparezca en ATOS.',
    tool:'HDM',imgKey:'atos-restricciones',si:'5-suspension',no:6,
    onSi:()=>{S.hayRestriccionHDM=true;},onNo:()=>{S.hayRestriccionHDM=false;}},

  '5-suspension':{tipo:'v',tag:'VALIDACIÓN ATOS',tagCls:'tag-atos',
    pregunta:'Hay suspensión en HDM. ¿Aparece también esta suspensión en ATOS?',
    hint:'Si aparece en ATOS → transferir a Comercial. Si NO aparece en ATOS → podemos desactivarla desde HLRWEB.',
    tool:'ATOS',imgKey:'atos-suspension',si:'comercial:suspension_atos',no:'5-hlrweb',
    onSi:()=>{S.hayRestriccionATOS=true;},onNo:()=>{S.hayRestriccionATOS=false;}},

  '5-hlrweb':{tipo:'a',tag:'ACCIÓN HLRWEB',tagCls:'tag-hdm',
    pregunta:'Suspensión en HDM pero NO en ATOS. Desactivar la suspensión desde HLRWEB y comprobar.',
    hint:'Usar HLRWEB para desactivar la restricción o suspensión que aparece en HDM pero no en ATOS.',
    tool:'HLRWEB',imgKey:'hlrweb',ok:'5-hlrweb-resultado'},

  '5-hlrweb-resultado':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',
    pregunta:'¿El cliente puede realizar llamadas tras desactivar la suspensión en HLRWEB?',
    hint:'Confirmar con el cliente.',
    si:'resuelto:suspension_desactivada',no:6},

  6:{tipo:'v',tag:'VALIDACIÓN HDM',tagCls:'tag-hdm',
    pregunta:'Verificar Estado EIR en HDM: Servicios Móviles → Diagnóstico → Global → pulsar Actualizar. ¿Cuál es el estado EIR del terminal?',
    hint:'EIR = Equipment Identity Register. Comprueba si el terminal está en lista negra (robado/bloqueado).',
    tool:'HDM',imgKey:'hdm-eir',especial:'opciones_eir'},

  7:{tipo:'v',tag:'VALIDACIÓN HDM',tagCls:'tag-hdm',
    pregunta:'Comprobar en HDM el estado de la restricción de salientes del usuario: Datos en Red → Estado HLR → Grupos de Servicios Básicos y Suplementarios → BAOC.',
    hint:'BAOC = Barring of All Outgoing Calls. Si está ACTIVE-OP, la restricción bloquea todas las llamadas salientes.',
    tool:'HDM',imgKey:'hdm-baoc',especial:'opciones_baoc'},

  '7-desactivar-baoc':{tipo:'a',tag:'ACCIÓN CLIENTE',tagCls:'tag-a',
    pregunta:'BAOC activo. Indicar al cliente cómo desactivar la restricción desde el menú del terminal o mediante códigos de red Movistar. La clave de restricción por defecto es 0000.',
    hint:'Si no la modificó el cliente, la clave es "0000". Códigos: ver imagen. Si no puede mediante códigos, usar HLRWEB.',
    imgKey:'codigos-red',ok:'7-baoc-resultado'},

  '7-baoc-resultado':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',
    pregunta:'¿El cliente puede realizar llamadas tras desactivar la restricción BAOC?',
    hint:'',si:'resuelto:baoc_desactivado',no:'7-reset-post-baoc'},

  '7-reset-post-baoc':{tipo:'a',tag:'ACCIÓN HDM',tagCls:'tag-hdm',
    pregunta:'Restricción desactivada pero sin funcionamiento. Realizar Reset 3G y Reset 4G desde HDM. Indicar al cliente que reinicie el terminal.',
    hint:'Reset 3G: Estado HLR. Reset 4G: HADAX → HSS → RESET USUARIO LTE (01).',
    tool:'HDM',imgKey:'hdm-reset-4g',ok:'7-reset-resultado'},

  '7-reset-resultado':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',
    pregunta:'¿El cliente puede realizar llamadas tras el reset y reinicio?',
    hint:'',si:'resuelto:reset_post_baoc',no:'7-cruzada'},

  '7-cruzada':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',
    pregunta:'¿El cliente dispone de otro terminal para probar la tarjeta SIM?',
    hint:'Si usa eSIM, preguntar si tiene SIM física de respaldo.',
    si:'cruzada:sin_voz',no:'egrim:sin_cruzada'},
};

const ordenPasos=[1,2,'2-condicional','2-restriccion','2-suspension',3,'3-no-vlr','3a-reset','3a-reset-resultado','3a-cruzada',4,5,'5-suspension','5-hlrweb','5-hlrweb-resultado',6,7,'7-desactivar-baoc','7-baoc-resultado','7-reset-post-baoc','7-reset-resultado','7-cruzada'];

const motivoLabels={
  masiva_movil:'Múltiples líneas afectadas en la zona — posible incidencia de red',
  comercial_fecha_instalacion:'Fecha de instalación en blanco — transferir a Comercial',
  suspension_restriccion:'Línea con suspensión o restricción activa — transferir a Comercial',
  estado_critico:'Estado crítico de línea (baja/suspensión por robo o impago/prevención/suplantación) — transferir a Comercial',
  ts11_no_provisionado:'Servicio TS11-1 no provisionado — transferir a Comercial',
  suspension_atos:'Suspensión confirmada en ATOS — transferir a Comercial',
  suspension_desactivada:'Llamadas restablecidas tras desactivar suspensión en HLRWEB',
  reset_hdm:'Llamadas restablecidas tras Reset 3G/4G en HDM y reinicio del terminal',
  baoc_desactivado:'Llamadas restablecidas tras desactivar restricción BAOC',
  reset_post_baoc:'Llamadas restablecidas tras reset HDM y reinicio del terminal',
  prueba_cruzada_pendiente:'Prueba cruzada SIM en otro terminal — pendiente verificación de resultado',
  prueba_cruzada_ok:'Prueba cruzada exitosa — SIM funciona en otro terminal — problema en terminal del cliente',
  prueba_cruzada_nok:'Prueba cruzada fallida — SIM no funciona en otro terminal — EGRIM de cobertura',
  egrim_generado:'Avería EGRIM generada — escalada a equipo técnico de red',
  egrim_cobertura:'Avería EGRIM de cobertura — incidencia de red en la zona',
  sin_cruzada:'Avería EGRIM — sin prueba cruzada disponible — incidencia de red en la zona',
  no_colabora_pruebas:'Cliente no colabora con las pruebas — EGRIM sin prueba cruzada. ADVERTENCIA: cargo en facturación si incidencia no es de Movistar',
};

// ── HELPERS ──────────────────────────────────────────
function numV(id){const i=ordenPasos.indexOf(id);return i>=0?i+1:'—';}
function showScreen(id){['screen-init','screen-step','screen-result','screen-tipif'].forEach(s=>document.getElementById(s).classList.add('hidden'));document.getElementById(id).classList.remove('hidden');}
function validarCampos(){let ok=true;[['cif','f-cif'],['nombre','f-nombre'],['linea','f-linea']].forEach(([id,fid])=>{const inp=document.getElementById(id),fld=document.getElementById(fid);if(!inp.value.trim()){fld.classList.add('has-error');inp.classList.add('error');ok=false;}else{fld.classList.remove('has-error');inp.classList.remove('error');}});return ok;}

function iniciarArbol(){
  if(!validarCampos())return;
  S.cif=document.getElementById('cif').value.trim();
  S.nombre=document.getElementById('nombre').value.trim();
  S.linea=document.getElementById('linea').value.trim();
  document.getElementById('sc-cif').textContent=S.cif;
  document.getElementById('sc-nombre').textContent=S.nombre;
  document.getElementById('sc-linea').textContent=S.linea;
  document.getElementById('sidebar-client').classList.remove('hidden');
  document.getElementById('h-client-name').textContent=S.nombre;
  document.getElementById('h-client-name').classList.remove('hidden');
  iniciarTimer();renderPaso(1);
}

// ── RENDER PASO ──────────────────────────────────────
function renderPaso(id){
  const p=pasos[id];if(!p)return;
  const idx=ordenPasos.indexOf(id);
  const pct=idx>=0?Math.round(((idx+1)/ordenPasos.length)*100):50;
  document.getElementById('progress-fill').style.width=pct+'%';
  document.getElementById('step-counter').textContent=idx>=0?`${idx+1} / ${ordenPasos.length}`:'—';
  showScreen('screen-step');

  const toolH=p.tool?`<div class="tool-chip ${p.tool.includes('HDM')?'hdm':p.tool.includes('ATOS')?'atos':p.tool.includes('Arte')?'arte':''}">${p.tool}</div>`:'';
  const comoH=p.imgKey?btnComo(p.imgKey):'';
  const speechH=p.tipo!=='v'?`<div class="speech-wrap"><button class="btn-speech" onclick="generarSpeechPaso('${id}')">◎ &nbsp;GENERAR SPEECH</button><div id="so-${id}" style="display:none"></div></div>`:'';

  document.getElementById('step-content').innerHTML=`
    <div class="step-meta"><span class="step-type-tag ${p.tagCls}">${p.tag}</span>${toolH}</div>
    <div class="step-q">${p.pregunta}</div>
    ${p.hint?`<div class="step-hint">${p.hint}</div>`:''}
    ${comoH}
    ${p.especial?renderEspecial(id,p.especial):''}
    ${speechH}
  `;

  const scroll=document.getElementById('step-scroll');if(scroll)scroll.scrollTop=0;
  const retH=S.historialPasos.length>0?`<button class="btn-ret" onclick="retroceder()">← Retroceder</button>`:'';
  let botonesH='';

  if(p.especial){botonesH='';}
  else if(p.si!==undefined&&p.no!==undefined){
    botonesH=`<button class="btn-action btn-no" onclick="responder('${id}','no')">✗ &nbsp;No</button><button class="btn-action btn-si" onclick="responder('${id}','si')">✓ &nbsp;Sí</button>`;
  }
  else if(p.ok!==undefined){
    botonesH=`<button class="btn-action btn-ok" onclick="responder('${id}','ok')">Hecho, continuar →</button>`;
  }

  document.getElementById('step-footer').innerHTML=`${retH}<div class="btns-main">${botonesH}</div>`;
}

// ── ESPECIALES ───────────────────────────────────────
function renderEspecial(id,tipo){

  if(tipo==='opciones_estado_linea') return`<div class="opciones">
    <button class="opcion-btn" style="background:rgba(46,204,113,.07);border-color:rgba(46,204,113,.25);" onclick="responderEstadoLinea('${id}','alta_activa')">
      <span class="opcion-label" style="color:var(--green);">✓ ALTA ACTIVA</span>
      <span class="opcion-sub">Línea activa sin restricciones administrativas — continuar diagnóstico técnico</span>
    </button>
    <button class="opcion-btn" style="background:rgba(245,166,35,.05);border-color:rgba(245,166,35,.2);" onclick="responderEstadoLinea('${id}','condicional')">
      <span class="opcion-label" style="color:var(--amber);">⡄ CONDICIONAL (solo tráfico)</span>
      <span class="opcion-sub">Verificar restricciones y suspensiones en ATOS</span>
    </button>
    <button class="opcion-btn" style="background:transparent;border-color:var(--border2);" onclick="terminarComercial('comercial_fecha_instalacion')">
      <span class="opcion-label" style="color:var(--text2);">✗ Fecha instalación en BLANCO</span>
      <span class="opcion-sub">Transferir a Comercial — línea no instalada correctamente</span>
    </button>
    <div class="no-coopera-divider">tipo de gestión</div>
    <button class="opcion-btn" style="background:rgba(96,165,250,.07);border-color:rgba(96,165,250,.28);" onclick="iniciarFlujoGCG('${id}')">
      <span class="opcion-label" style="color:#93c5fd;">👤 GCG / Movistar Acceso</span>
      <span class="opcion-sub">El GCG gestiona en nombre del cliente — EGRIM directo sin pruebas técnicas</span>
    </button>
    <div style="background:rgba(251,191,36,.05);border:1px solid rgba(251,191,36,.15);border-radius:8px;padding:9px 12px;font-family:var(--mono);font-size:10px;color:rgba(251,191,36,.65);line-height:1.6;">
      ⚠ <strong style="color:rgba(251,191,36,.8)">Movistar Plus:</strong> Obligatorio realizar todas las pruebas antes de generar EGRIM.
    </div>
  </div>`;

  if(tipo==='estados_criticos') return`
    <div class="estado-grid">
      <div class="estado-item"><span class="estado-badge estado-apagado">SUSPENSIÓN PÉRDIDA/ROBO</span><span class="estado-desc">→ Transferir a Comercial</span></div>
      <div class="estado-item"><span class="estado-badge estado-apagado">SUSPENSIÓN FALTA DE PAGO</span><span class="estado-desc">→ Transferir a Comercial</span></div>
      <div class="estado-item"><span class="estado-badge estado-apagado">BAJA DEFINITIVA / BAJA TEMPORAL</span><span class="estado-desc">→ Transferir a Comercial</span></div>
      <div class="estado-item"><span class="estado-badge estado-apagado">PREVENCIÓN / SUPLANTACIÓN</span><span class="estado-desc">→ Transferir a Comercial</span></div>
    </div>
    <div class="opciones" style="margin-top:12px">
      <button class="opcion-btn opcion-btn-rojo" onclick="terminarComercial('estado_critico')">
        <span class="opcion-label">✗ Sí aparece alguno de estos estados</span>
        <span class="opcion-sub">Transferir a Comercial</span>
      </button>
      <button class="opcion-btn opcion-btn-verde" onclick="responderOpc('${id}','Sin estado crítico',3)">
        <span class="opcion-label">✓ No aparece ninguno — línea limpia</span>
        <span class="opcion-sub">Continuar con diagnóstico técnico en HDM</span>
      </button>
    </div>`;

  if(tipo==='opciones_estado_terminal') return`
    <div class="estado-grid" style="margin-bottom:12px">
      <div class="estado-item">
        <span class="estado-badge estado-apagado">DET · APAGADO / MODO AVIÓN</span>
        <span class="estado-desc"><strong>El terminal está apagado o en modo avión.</strong> Asesorar al cliente a encenderlo o desactivar el modo avión.</span>
      </div>
      <div class="estado-item">
        <span class="estado-badge estado-busy">BUSY · OCUPADO</span>
        <span class="estado-desc"><strong>Terminal ocupado.</strong> Indicar al cliente que reinicie el terminal. Si continúa → prueba cruzada con otra SIM.</span>
      </div>
      <div class="estado-item">
        <span class="estado-badge estado-idle">IDLE · LIBRE</span>
        <span class="estado-desc"><strong>Terminal libre pero sin voz.</strong> Verificar servicios 4G: SVA, Movistar 4G, Servicio Avanzado.</span>
      </div>
    </div>
    <div class="opciones">
      <button class="opcion-btn opcion-btn-amber" onclick="responderOpc('${id}','DET — Apagado/Modo avión','3a-reset')"><span class="opcion-label">DET — Apagado o modo avión</span><span class="opcion-sub">Asesorar encender / desactivar modo avión → refrescar → reset si persiste</span></button>
      <button class="opcion-btn opcion-btn-amber" onclick="responderOpc('${id}','BUSY — Terminal ocupado','3a-reset')"><span class="opcion-label">BUSY — Ocupado</span><span class="opcion-sub">Reiniciar terminal → refrescar → reset 3G/4G si persiste</span></button>
      <button class="opcion-btn opcion-btn-verde" onclick="responderOpc('${id}','IDLE — Libre','3a-reset')"><span class="opcion-label">IDLE — Libre</span><span class="opcion-sub">Verificar servicios 4G/SVA → refrescar diagnóstico → reset</span></button>
    </div>`;

  if(tipo==='opciones_eir') return`
    <div class="estado-grid" style="margin-bottom:12px">
      <div class="estado-item" style="background:rgba(240,82,82,.06);border-color:rgba(240,82,82,.18);"><span class="estado-badge" style="background:rgba(240,82,82,.1);color:#e07070;border:1px solid rgba(240,82,82,.2);">BLACK</span><span class="estado-desc">Terminal en lista negra (robado/bloqueado). Transferir a Comercial.</span></div>
      <div class="estado-item" style="background:rgba(46,204,113,.05);border-color:rgba(46,204,113,.15);"><span class="estado-badge" style="background:rgba(46,204,113,.08);color:#5aba80;border:1px solid rgba(46,204,113,.18);">WHITE</span><span class="estado-desc">Terminal no bloqueado. Continuar con las pruebas.</span></div>
      <div class="estado-item" style="background:rgba(245,166,35,.05);border-color:rgba(245,166,35,.15);"><span class="estado-badge" style="background:rgba(245,166,35,.08);color:#c89030;border:1px solid rgba(245,166,35,.18);">UNSPEC</span><span class="estado-desc">No se puede obtener resultado. Continuar con las pruebas igualmente.</span></div>
    </div>
    <div class="opciones">
      <button class="opcion-btn" style="background:rgba(240,82,82,.06);border-color:rgba(240,82,82,.2);" onclick="terminarComercial('estado_critico')"><span class="opcion-label" style="color:#e07070;">✗ BLACK — Terminal en lista negra</span><span class="opcion-sub">Transferir a Comercial</span></button>
      <button class="opcion-btn" style="background:rgba(46,204,113,.05);border-color:rgba(46,204,113,.18);" onclick="responderOpc('${id}','EIR: WHITE — no bloqueado',7)"><span class="opcion-label" style="color:#5aba80;">✓ WHITE — No bloqueado</span><span class="opcion-sub">Continuar verificando restricción BAOC</span></button>
      <button class="opcion-btn" style="background:transparent;border-color:var(--border2);" onclick="responderOpc('${id}','EIR: UNSPEC — sin resultado',7)"><span class="opcion-label" style="color:var(--text2);">— UNSPEC — Sin resultado</span><span class="opcion-sub">Continuar verificando restricción BAOC</span></button>
    </div>`;

  if(tipo==='opciones_baoc') return`
    <div class="estado-grid" style="margin-bottom:12px">
      <div class="estado-item"><span class="estado-badge estado-activo">ACTIVE-OP</span><span class="estado-desc"><strong>Restricción de salientes activada.</strong> Desactivar mediante códigos de terminal o HLRWEB.</span></div>
      <div class="estado-item"><span class="estado-badge estado-inactivo">NO ACTIVE-OP</span><span class="estado-desc"><strong>Sin restricción de salientes.</strong> Continuar con reset 3G/4G.</span></div>
    </div>
    <div class="opciones">
      <button class="opcion-btn opcion-btn-rojo" onclick="responderOpc('${id}','BAOC: ACTIVE-OP — restricción activa','7-desactivar-baoc')"><span class="opcion-label">ACTIVE-OP — Restricción activa</span><span class="opcion-sub">Desactivar restriction → reiniciar → reset si persiste</span></button>
      <button class="opcion-btn opcion-btn-verde" onclick="responderOpc('${id}','BAOC: No activo','7-reset-post-baoc')"><span class="opcion-label">NO ACTIVE-OP — Sin restricción</span><span class="opcion-sub">Realizar reset 3G/4G y reinicio del terminal</span></button>
    </div>`;

  return'';
}

// ── RESPONDER ────────────────────────────────────────
function pushTrail(id,resp){
  const p=pasos[id];const lbl=p.pregunta.length>60?p.pregunta.substring(0,60)+'…':p.pregunta;
  S.historialPasos.push({pasoId:id,trailLength:S.trail.length});
  S.trail.push({paso:numV(id),label:lbl,respuesta:resp});renderTrail();
}
function responder(id,resp){
  const p=pasos[id];
  if(resp==='si'&&p.onSi)p.onSi();if(resp==='no'&&p.onNo)p.onNo();
  pushTrail(id,resp);navegarA(resp==='si'?p.si:resp==='no'?p.no:p.ok);
}
function responderOpc(id,etiqueta,siguiente){
  S.historialPasos.push({pasoId:id,trailLength:S.trail.length});
  S.trail.push({paso:numV(id),label:etiqueta,respuesta:'ok'});renderTrail();
  if(typeof siguiente==='number'||typeof siguiente==='string')renderPaso(siguiente);
}
function responderEstadoLinea(id,estado){
  S.estadoLinea=estado;
  S.historialPasos.push({pasoId:id,trailLength:S.trail.length});
  S.trail.push({paso:numV(id),label:`Estado línea: ${estado.toUpperCase()}`,respuesta:'ok'});renderTrail();
  if(estado==='alta_activa') renderPaso(3);
  else if(estado==='condicional') renderPaso('2-condicional');
}
function navegarA(sig){
  if(typeof sig==='string'){
    if(sig.startsWith('info:'))         terminarInfo(sig.split(':')[1]);
    else if(sig.startsWith('comercial:'))terminarComercial(sig.split(':')[1]);
    else if(sig.startsWith('resuelto:')) terminarResuelto(sig.split(':')[1]);
    else if(sig.startsWith('cruzada:'))  abrirModalContacto(sig.split(':')[1]);
    else if(sig.startsWith('egrim:'))    terminarEGRIM(sig.split(':')[1]);
    else renderPaso(sig);
  } else renderPaso(sig);
}
// ── FLUJO GCG ────────────────────────────────────────
const PROBLEMAS_GCG = [
  { id:'sin_voz',    icon:'📵', label:'No emite / recibe llamadas', sub:'Sin servicio de voz' },
  { id:'sin_datos',  icon:'📶', label:'No navega datos',             sub:'Sin conectividad de datos' },
  { id:'roaming',    icon:'🌍', label:'Servicio de roaming',         sub:'Problemas en el extranjero' },
  { id:'sin_sms',    icon:'💬', label:'No envía SMS',                sub:'Mensajes no enviados' },
  { id:'cobertura',  icon:'📡', label:'Cobertura',                   sub:'Sin señal o señal débil' },
];

function iniciarFlujoGCG(pasoId){
  S.esGCG = true;
  S.historialPasos.push({pasoId, trailLength:S.trail.length});
  S.trail.push({paso:numV(pasoId), label:'GCG / Movistar Acceso — gestión directa', respuesta:'ok'});
  renderTrail();
  renderPasoGCG_Nota();
}

function renderPasoGCG_Nota(){
  showScreen('screen-step');
  document.getElementById('step-content').innerHTML=`
    <div class="step-meta">
      <span class="step-type-tag tag-p" style="color:#93c5fd;border-color:rgba(96,165,250,.3);background:rgba(96,165,250,.08);">GCG</span>
    </div>
    <div class="step-q">¿Qué problema reporta el GCG?</div>
    <div class="step-hint">El GCG es el asesor personal del cliente. Escribe exactamente lo que te indica sobre el problema del cliente final.</div>
    <div class="gcg-panel">
      <div class="gcg-header">
        <span class="gcg-icon">👤</span>
        <div>
          <div class="gcg-title">Gestión GCG / Movistar Acceso</div>
          <div class="gcg-sub">EGRIM directo — sin pruebas técnicas con el cliente</div>
        </div>
      </div>
      <div class="gcg-field">
        <label>Descripción del problema (lo que indica el GCG) *</label>
        <textarea class="gcg-textarea" id="gcg-nota-input" placeholder="Ej: El cliente indica que desde hace 3 días no puede realizar ni recibir llamadas en su línea móvil..."></textarea>
      </div>
      <button class="btn-gcg-continuar" onclick="gcgContinuarAProblema()">Continuar → Seleccionar tipo de problema</button>
    </div>`;
  document.getElementById('step-footer').innerHTML=`
    <button class="btn-ret" onclick="retroceder()">← Retroceder</button>
    <div class="btns-main"></div>`;
  document.getElementById('step-scroll').scrollTop=0;
}

function gcgContinuarAProblema(){
  const nota = document.getElementById('gcg-nota-input')?.value.trim()||'';
  S.gcgNota = nota;
  renderPasoGCG_Problema();
}

function renderPasoGCG_Problema(){
  showScreen('screen-step');
  const botonesProblema = PROBLEMAS_GCG.map(p=>`
    <button class="problema-btn" id="pb-${p.id}" onclick="seleccionarProblema('${p.id}')">
      <span class="problema-icon">${p.icon}</span>
      <div>
        <div class="problema-label">${p.label}</div>
        <div class="problema-sub">${p.sub}</div>
      </div>
    </button>`).join('');

  document.getElementById('step-content').innerHTML=`
    <div class="step-meta">
      <span class="step-type-tag tag-p" style="color:#93c5fd;border-color:rgba(96,165,250,.3);background:rgba(96,165,250,.08);">GCG · TIPO PROBLEMA</span>
    </div>
    <div class="step-q">¿Cuál es el tipo de incidencia?</div>
    <div class="step-hint">Selecciona el tipo de problema que reporta el GCG para el cliente final.</div>
    <div class="gcg-panel">
      <div class="problema-grid">${botonesProblema}</div>
      <div id="gcg-tipif-section" style="display:none">
        <div style="height:1px;background:var(--border2);margin:4px 0 12px;"></div>
        <div class="gcg-tipif-area">
          <div class="gcg-tipif-label">Tipificación del operador *</div>
          <textarea class="gcg-tipif-input" id="gcg-tipif-input" placeholder="Escribe aquí la descripción de la incidencia tal como la tipificarías..."></textarea>
          <div class="gcg-tipif-actions">
            <button class="btn-ai-mejorar" id="btn-ai-mejorar" onclick="mejorarConIA()">✦ Mejorar con IA</button>
            <button class="btn-gcg-egrim" id="btn-gcg-egrim" onclick="abrirModalEgrimGcg()" disabled>Generar EGRIM →</button>
          </div>
          <div id="ai-preview-area"></div>
        </div>
      </div>
    </div>`;
  document.getElementById('step-footer').innerHTML=`
    <button class="btn-ret" onclick="renderPasoGCG_Nota()">← Retroceder</button>
    <div class="btns-main"></div>`;
  document.getElementById('step-scroll').scrollTop=0;

  // Si ya había nota, rellenar
  if(S.gcgNota && document.getElementById('gcg-nota-input')){
    document.getElementById('gcg-nota-input').value=S.gcgNota;
  }

  // Activar botón EGRIM cuando hay texto en tipificación
  setTimeout(()=>{
    const ta=document.getElementById('gcg-tipif-input');
    if(ta) ta.addEventListener('input',()=>{
      const btn=document.getElementById('btn-gcg-egrim');
      if(btn) btn.disabled=!ta.value.trim();
    });
  },100);
}

function seleccionarProblema(id){
  // Marcar seleccionado
  document.querySelectorAll('.problema-btn').forEach(b=>b.classList.remove('selected'));
  const btn=document.getElementById(`pb-${id}`);
  if(btn) btn.classList.add('selected');
  S.gcgProblema = id;
  // Mostrar sección tipificación
  const sec=document.getElementById('gcg-tipif-section');
  if(sec){
    sec.style.display='block';
    // Prellenar si vuelve
    const ta=document.getElementById('gcg-tipif-input');
    if(ta&&S.gcgTipificacion) ta.value=S.gcgTipificacion;
    setTimeout(()=>sec.scrollIntoView({behavior:'smooth',block:'nearest'}),100);
  }
  const btn2=document.getElementById('btn-gcg-egrim');
  const ta=document.getElementById('gcg-tipif-input');
  if(btn2&&ta) btn2.disabled=!ta.value.trim();
}

async function mejorarConIA(){
  const ta=document.getElementById('gcg-tipif-input');
  const btn=document.getElementById('btn-ai-mejorar');
  if(!ta||!btn) return;
  const texto=ta.value.trim();
  if(!texto){alert('Escribe la tipificación antes de mejorar con IA.');return;}
  S.gcgTipificacion=texto;
  btn.disabled=true; btn.innerHTML='<span class="spinner" style="border-top-color:var(--movil)"></span> Mejorando...';
  const problema=PROBLEMAS_GCG.find(p=>p.id===S.gcgProblema);
  const prompt=`Eres un experto en tipificación de incidencias de Movistar Empresas. Mejora y estructura esta tipificación de un operador de soporte técnico móvil.\n\nCONTEXTO:\n- Tipo de incidencia: ${problema?.label||S.gcgProblema}\n- Notas del GCG: ${S.gcgNota||'Sin notas adicionales'}\n- Cliente: ${S.nombre} / CIF: ${S.cif} / Línea: ${S.linea}\n\nTIPIFICACIÓN DEL OPERADOR:\n${texto}\n\nINSTRUCCIONES:\n- Mantén toda la información del operador, no inventes datos.\n- Estructura el texto de forma clara y profesional.\n- Usa terminología técnica correcta de Movistar (VLR, MSC, HLR, TS11-1, etc.) solo si el operador las menciona.\n- Añade que la gestión fue realizada a través de GCG / Movistar Acceso.\n- Texto corrido con " / ". Máximo 4 frases. Tercera persona formal.\n- No incluyas título ni etiquetas.`;
  try{
    const txt=await callAI(prompt,400);
    const area=document.getElementById('ai-preview-area');
    if(area) area.innerHTML=`
      <div class="ai-mejora-preview" id="ai-mejora-text">${txt}</div>
      <div class="ai-mejora-btns">
        <button class="btn-usar-ia" onclick="usarMejoraIA()">✓ Usar esta versión</button>
        <button class="btn-descartar-ia" onclick="descartarMejoraIA()">✗ Mantener la mía</button>
      </div>`;
  } catch(e){
    const area=document.getElementById('ai-preview-area');
    if(area) area.innerHTML=`<div style="font-family:var(--mono);font-size:11px;color:var(--red);padding:8px 0">Error: ${e.message}</div>`;
  }
  btn.disabled=false; btn.innerHTML='✦ Mejorar con IA';
}

function usarMejoraIA(){
  const txt=document.getElementById('ai-mejora-text')?.textContent||'';
  const ta=document.getElementById('gcg-tipif-input');
  if(ta){ta.value=txt;S.gcgTipificacion=txt;}
  const area=document.getElementById('ai-preview-area');
  if(area) area.innerHTML='';
  const btn=document.getElementById('btn-gcg-egrim');
  if(btn) btn.disabled=!txt.trim();
}
function descartarMejoraIA(){
  const area=document.getElementById('ai-preview-area');
  if(area) area.innerHTML='';
}

function abrirModalEgrimGcg(){
  const ta=document.getElementById('gcg-tipif-input');
  S.gcgTipificacion=ta?.value.trim()||S.gcgTipificacion;
  if(!S.gcgTipificacion){alert('Escribe la tipificación antes de continuar.');return;}
  document.getElementById('modal-egrim-gcg').classList.remove('hidden');
}
function cerrarModalGcg(){document.getElementById('modal-egrim-gcg').classList.add('hidden');}

function confirmarEgrimGcg(){
  const tel=document.getElementById('gcg-tel-contacto').value.trim();
  const fld=document.getElementById('f-gcg-tel');
  if(!tel){
    fld.classList.add('has-error');
    document.getElementById('gcg-tel-contacto').classList.add('error');
    return;
  }
  fld.classList.remove('has-error');
  document.getElementById('gcg-tel-contacto').classList.remove('error');
  S.gcgTelContacto=tel;
  S.gcgHoraDesde=document.getElementById('gcg-hora-desde').value;
  S.gcgHoraHasta=document.getElementById('gcg-hora-hasta').value;
  cerrarModalGcg();
  mostrarEgrimGcg();
}

function mostrarEgrimGcg(){
  S.resultado='egrim';S.motivoFin='gcg_egrim_directo';
  S.trail.push({paso:'→',label:`EGRIM GCG: ${PROBLEMAS_GCG.find(p=>p.id===S.gcgProblema)?.label||S.gcgProblema}`,respuesta:'no'});
  renderTrail();
  document.getElementById('progress-fill').style.width='100%';
  document.getElementById('step-counter').textContent='✓';
  showScreen('screen-tipif');

  const problema=PROBLEMAS_GCG.find(p=>p.id===S.gcgProblema);

  // Construir descripción EGRIM completa
  const descripcion=`${S.nombre} / CIF ${S.cif} / Línea ${S.linea}. ${S.gcgTipificacion} Gestión realizada a través de GCG / Movistar Acceso. Tel. contacto: ${S.gcgTelContacto} / Disponibilidad: ${S.gcgHoraDesde}–${S.gcgHoraHasta}.`;

  document.getElementById('screen-tipif').innerHTML=`
    <div class="tipif-card">
      <div class="tipif-hdr">
        <span class="tipif-label" style="color:#fb923c;">PLANTILLA AVERÍA EGRIM · GCG</span>
        <button class="btn-copy-tipif" id="btn-egrim-gcg-copy" onclick="copiarEgrimGcg()">Copiar</button>
      </div>
      <div class="tipif-body" id="egrim-gcg-body" style="font-size:12.5px;line-height:2.1;font-family:var(--mono);">
<span style="color:var(--text3)">Servicio:</span>        Emisión de llamadas
<span style="color:var(--text3)">Red:</span>             COMÚN INTERNA
<span style="color:var(--text3)">Tipo Boletín:</span>    Reclamación
<span style="color:var(--text3)">Presentación:</span>    No emite
<span style="color:var(--text3)">Grupo:</span>           Servicios Básicos (automático)

<span style="color:var(--text3)">Descripción:</span>
${descripcion}

<span style="color:var(--text3)">Desde cuándo:</span>   ___________
<span style="color:var(--text3)">Tecnología:</span>     ___ 2G  ___ 3G  ___ 4G
<span style="color:var(--text3)">Dirección:</span>      ___________
      </div>
    </div>
    <div style="margin-top:16px;display:flex;flex-direction:column;gap:10px;">
      <button class="btn-result amber" onclick="generarTipificacionGCG()">✦ Generar tipificación IA →</button>
      <div id="tipif-gcg-ia" style="display:none;margin-top:4px"></div>
      <button class="btn-result muted" onclick="renderPasoGCG_Problema()">← Retroceder</button>
      <button class="btn-nueva" onclick="nuevaGestion()">← Nueva gestión</button>
    </div>`;
}

function copiarEgrimGcg(){
  const el=document.getElementById('egrim-gcg-body');if(!el)return;
  navigator.clipboard.writeText(el.innerText).then(()=>{
    const b=document.getElementById('btn-egrim-gcg-copy');
    if(b){b.textContent='¡Copiado!';b.classList.add('copied');setTimeout(()=>{b.textContent='Copiar';b.classList.remove('copied');},2000);}
  });
}

async function generarTipificacionGCG(){
  const cont=document.getElementById('tipif-gcg-ia');if(!cont)return;
  cont.style.display='block';
  cont.innerHTML=`<div class="tipif-card"><div class="tipif-hdr"><span class="tipif-label">AI AGENT · TIPIFICACIÓN GCG</span></div><div class="tipif-body"><div class="loading-row"><div class="spinner"></div>Generando...</div></div></div>`;
  const problema=PROBLEMAS_GCG.find(p=>p.id===S.gcgProblema);
  const prompt=`Tipificación Movistar Empresas — MÓVIL GESTIÓN GCG. Texto corrido con " / ". Sin etiquetas ni título. Empieza con nombre del cliente.\nDATOS: ${S.nombre} / CIF ${S.cif} / Línea ${S.linea}\nGESTIÓN: GCG / Movistar Acceso — avería EGRIM directa sin pruebas técnicas\nPROBLEMA: ${problema?.label||S.gcgProblema}\nDESCRIPCIÓN OPERADOR: ${S.gcgTipificacion}\nCONTACTO: ${S.gcgTelContacto} / ${S.gcgHoraDesde}–${S.gcgHoraHasta}\nREGLAS: Máximo 3 frases. Terminología técnica móvil si procede. Sin mencionar herramientas internas. Tercera persona formal. Mencionar que la gestión fue realizada por GCG/Movistar Acceso.`;
  try{
    const txt=await callAI(prompt,500);
    cont.innerHTML=`<div class="tipif-card"><div class="tipif-hdr"><span class="tipif-label">AI AGENT · TIPIFICACIÓN GCG</span><button class="btn-copy-tipif" id="btn-copy-gcg-tipif" onclick="copiarTipifGCG()">Copiar</button></div><div class="tipif-body" id="gcg-tipif-body-ia">${txt}</div></div>`;
  } catch(e){
    cont.innerHTML=`<div style="font-family:var(--mono);font-size:11px;color:var(--red);padding:8px">Error: ${e.message}</div>`;
  }
}

function copiarTipifGCG(){
  const el=document.getElementById('gcg-tipif-body-ia');if(!el)return;
  navigator.clipboard.writeText(el.textContent).then(()=>{
    const b=document.getElementById('btn-copy-gcg-tipif');
    if(b){b.textContent='¡Copiado!';b.classList.add('copied');setTimeout(()=>{b.textContent='Copiar';b.classList.remove('copied');},2000);}
  });
}

// ── RETROCEDER (override para GCG) ────────────────────
function retroceder(){
  if(!S.historialPasos.length)return;
  const ant=S.historialPasos.pop();S.trail=S.trail.slice(0,ant.trailLength);
  S.resultado='';S.motivoFin='';renderTrail();renderPaso(ant.pasoId);
}
function renderTrail(){
  const list=document.getElementById('trail-list'),empty=document.getElementById('sidebar-empty'),count=document.getElementById('sidebar-count');
  if(S.trail.length===0){list.classList.add('hidden');empty.classList.remove('hidden');count.classList.remove('visible');return;}
  list.classList.remove('hidden');empty.classList.add('hidden');
  count.textContent=S.trail.length;count.classList.add('visible');
  list.innerHTML=S.trail.map(item=>{
    let bc='badge-ok',bl='HECHO';
    if(item.respuesta==='si'){bc='badge-si';bl='SÍ';}
    if(item.respuesta==='no'){bc='badge-no';bl='NO';}
    return`<div class="trail-item"><span class="trail-num">${String(item.paso).padStart(2,'0')}</span><span class="trail-q">${item.label}</span><span class="trail-badge ${bc}">${bl}</span></div>`;
  }).join('');
  list.scrollTop=list.scrollHeight;
}

// ── RESULTADOS ───────────────────────────────────────
function finalizarTrail(tipo,motivo,resp){
  S.resultado=tipo;S.motivoFin=motivo;
  const label=tipo==='resuelto'?`Resuelto · ${motivoLabels[motivo]||motivo}`:tipo==='comercial'?`Comercial · ${motivoLabels[motivo]||motivo}`:tipo==='info'?`Info · ${motivoLabels[motivo]||motivo}`:`EGRIM · ${motivoLabels[motivo]||motivo}`;
  S.trail.push({paso:'→',label,respuesta:resp||'ok'});renderTrail();
  document.getElementById('progress-fill').style.width='100%';
  document.getElementById('step-counter').textContent='✓';
}

function terminarResuelto(motivo){
  finalizarTrail('resuelto',motivo,'si');showScreen('screen-result');
  const retH=S.historialPasos.length>0?`<button class="btn-result muted" onclick="retroceder()">← Retroceder</button>`:'';
  document.getElementById('screen-result').innerHTML=`
    <div class="result-card result-ok">
      <div class="result-title">Incidencia resuelta ✓</div>
      <div class="result-desc">${motivoLabels[motivo]||motivo}</div>
      <div class="result-actions">
        <button class="btn-result primary" onclick="generarTipificacion()">Generar tipificación →</button>
        <button class="btn-result amber" onclick="generarSpeechCierre()">◎ Speech de cierre + encuesta</button>
        <div id="speech-cierre-out" style="display:none;margin-top:8px"></div>
        ${retH}
      </div>
    </div>`;
}

function terminarComercial(motivo){
  finalizarTrail('comercial',motivo,'ok');showScreen('screen-result');
  const retH=S.historialPasos.length>0?`<button class="btn-result muted" onclick="retroceder()">← Retroceder</button>`:'';
  document.getElementById('screen-result').innerHTML=`
    <div class="result-card result-comercial">
      <div class="result-title">Derivar a Comercial</div>
      <div class="result-desc">${motivoLabels[motivo]||motivo}</div>
      <div class="result-actions">
        <button class="btn-result primary" onclick="generarTipificacion()">Generar tipificación →</button>
        <button class="btn-result amber" onclick="generarSpeechComercial()">◎ Speech para el cliente</button>
        <div id="speech-comercial-out" style="display:none;margin-top:8px"></div>
        ${retH}
      </div>
    </div>`;
}

function terminarInfo(motivo){
  finalizarTrail('info',motivo,'ok');showScreen('screen-result');
  const retH=S.historialPasos.length>0?`<button class="btn-result muted" onclick="retroceder()">← Retroceder</button>`:'';
  document.getElementById('screen-result').innerHTML=`
    <div class="result-card result-cruzada" style="border-color:rgba(245,166,35,.28)">
      <div class="result-title" style="color:var(--amber)">Informar al cliente</div>
      <div class="result-desc">${motivoLabels[motivo]||motivo}</div>
      <div class="result-actions">
        <button class="btn-result primary" onclick="generarTipificacion()">Generar tipificación →</button>
        ${retH}
      </div>
    </div>`;
}

function terminarEGRIM(motivo){
  finalizarTrail('egrim',motivo,'no');showScreen('screen-result');
  const retH=S.historialPasos.length>0?`<button class="btn-result muted" onclick="retroceder()">← Retroceder</button>`:'';
  document.getElementById('screen-result').innerHTML=`
    <div class="result-card result-egrim">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap;">
        <div style="background:rgba(251,146,60,.12);border:1px solid rgba(251,146,60,.35);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:#fb923c;letter-spacing:.1em;">AVERÍA EGRIM</div>
        <div style="background:rgba(240,82,82,.12);border:1px solid rgba(240,82,82,.3);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--red);letter-spacing:.1em;">REC · ESCALADA</div>
      </div>
      <div class="result-title">Generar avería EGRIM</div>
      <div class="result-desc">${motivoLabels[motivo]||motivo}<br><br>
        <strong style="color:var(--amber)">Primero intentar desde Arte. Si falla, generar desde plataforma EGRIM directamente.</strong>
      </div>
      <div class="result-actions">
        <button class="btn-result primary" onclick="mostrarPlantillaEGRIM()">Ver plantilla EGRIM →</button>
        <button class="btn-result amber" onclick="generarTipificacion()">Generar tipificación</button>
        <button class="btn-result" style="border-color:rgba(251,146,60,.35);color:#fb923c" onclick="abrirImgModal('arte-egrim')">📷 Ver cómo hacerlo en Arte</button>
        <button class="btn-result" style="border-color:rgba(251,146,60,.35);color:#fb923c" onclick="abrirImgModal('egrim-directo')">📷 Ver cómo hacerlo en EGRIM directo</button>
        ${retH}
      </div>
    </div>`;
}

function terminarNoCoopera(paso){
  S.noCoopera=true;S.pasoNoCoopera=paso;
  finalizarTrail('egrim','no_colabora_pruebas','no');showScreen('screen-result');
  const retH=S.historialPasos.length>0?`<button class="btn-result muted" onclick="retroceder()">← Retroceder</button>`:'';
  document.getElementById('screen-result').innerHTML=`
    <div class="result-card result-egrim">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap;">
        <div style="background:rgba(245,166,35,.12);border:1px solid var(--amber);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--amber);letter-spacing:.1em;">CLIENTE NO COLABORA</div>
        <div style="background:rgba(251,146,60,.12);border:1px solid rgba(251,146,60,.35);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:#fb923c;letter-spacing:.1em;">EGRIM SIN PRUEBAS</div>
      </div>
      <div class="result-title">EGRIM — Sin pruebas realizadas</div>
      <div class="result-desc">El cliente no ha colaborado con las pruebas de diagnóstico.<br><br>
        <div style="background:rgba(245,166,35,.08);border:1px solid rgba(245,166,35,.3);border-left:4px solid var(--amber);border-radius:8px;padding:12px 14px;margin:10px 0;">
          <div style="font-family:var(--mono);font-size:10px;font-weight:700;color:var(--amber);margin-bottom:5px;">⚠ INFORMAR AL CLIENTE</div>
          <div style="font-size:13px;color:#f0c87a;line-height:1.6;">Si el técnico/equipo de red valida que la incidencia no pertenece a Movistar, se generará un cargo adicional en la facturación. El cliente debe ser informado antes de generar la avería.</div>
        </div>
      </div>
      <div class="result-actions">
        <button class="btn-result amber" onclick="generarSpeechAvisoCoste()">◎ Speech de aviso de coste al cliente</button>
        <div id="speech-aviso-coste-out" style="display:none;margin-top:8px"></div>
        <button class="btn-result primary" style="margin-top:4px" onclick="mostrarPlantillaEGRIM()">Ver plantilla EGRIM →</button>
        <button class="btn-result amber" onclick="generarTipificacion()">Generar tipificación</button>
        ${retH}
      </div>
    </div>`;
}

// ── PRUEBA CRUZADA ───────────────────────────────────
function abrirModalContacto(contexto){
  S._contextoPost=contexto;
  document.getElementById('modal-contacto').classList.remove('hidden');
}
function cerrarModalContacto(){document.getElementById('modal-contacto').classList.add('hidden');}
function confirmarPruebaCruzada(){
  const tel=document.getElementById('tel-alternativo').value.trim();
  const fld=document.getElementById('f-tel-alt');
  if(!tel){fld.classList.add('has-error');document.getElementById('tel-alternativo').classList.add('error');return;}
  fld.classList.remove('has-error');
  document.getElementById('tel-alternativo').classList.remove('error');
  S.telAlternativo=tel;S.pruebaCruzadaRealizada=true;
  cerrarModalContacto();
  finalizarTrail('cruzada','prueba_cruzada_pendiente','ok');
  showScreen('screen-result');
  document.getElementById('screen-result').innerHTML=`
    <div class="result-card result-cruzada">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;flex-wrap:wrap;">
        <div style="background:rgba(245,166,35,.15);border:1px solid rgba(245,166,35,.4);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--amber);letter-spacing:.1em;">PRUEBA CRUZADA</div>
        <div style="background:rgba(245,166,35,.1);border:1px solid rgba(245,166,35,.3);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--amber);letter-spacing:.1em;">DEVOLVER LLAMADA</div>
      </div>
      <div class="result-title" style="color:var(--amber)">Prueba cruzada programada</div>
      <div class="result-desc">
        El cliente va a probar la SIM en otro terminal. Se cerrará la llamada y se le contactará en el número alternativo para verificar el resultado.<br><br>
        <div style="background:var(--surface2);border:1px solid var(--border2);border-radius:8px;padding:12px 16px;margin:12px 0;font-family:var(--mono);">
          <div style="font-size:9px;color:var(--text3);letter-spacing:.08em;text-transform:uppercase;margin-bottom:6px;">Número de contacto</div>
          <div style="font-size:18px;font-weight:700;color:var(--amber);">${tel}</div>
        </div>
        <strong style="color:var(--amber)">Si funciona en otro terminal</strong> → problema en el terminal del cliente, no en la línea.<br>
        <strong style="color:var(--red)">Si no funciona en otro terminal</strong> → problema en la SIM/línea → generar EGRIM de cobertura.
      </div>
      <div class="result-actions">
        <button class="btn-result primary" onclick="generarTipificacion()">Generar tipificación →</button>
        <button class="btn-result amber" onclick="generarSpeechCruzada()">◎ Speech de cierre con prueba cruzada</button>
        <div id="speech-cruzada-out" style="display:none;margin-top:8px"></div>
      </div>
      <div style="margin-top:16px;padding-top:16px;border-top:1px solid rgba(245,166,35,.2);">
        <div style="font-family:var(--mono);font-size:10px;color:var(--text3);letter-spacing:.08em;text-transform:uppercase;margin-bottom:10px;">Resultado de la prueba cruzada</div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button class="btn-result" style="flex:1;min-width:140px;border-color:rgba(46,204,113,.4);" onclick="confirmarPruebaCruzadaOK()">
            <span style="font-size:16px;margin-right:6px;">✓</span> Funcionó — Terminal defectuoso
          </button>
          <button class="btn-result" style="flex:1;min-width:140px;border-color:rgba(240,82,82,.4);color:var(--red);" onclick="confirmarPruebaCruzadaNOK()">
            <span style="font-size:16px;margin-right:6px;">✗</span> No funcionó — EGRIM Cobertura
          </button>
        </div>
      </div>
      <button class="btn-result muted" style="margin-top:12px;" onclick="nuevaGestion()">← Nueva gestión</button>
    </div>`;
}

// Confirmar prueba cruzada OK — funciona en otro terminal
function confirmarPruebaCruzadaOK(){
  finalizarTrail('resuelto','prueba_cruzada_ok','si');
  showScreen('screen-result');
  document.getElementById('screen-result').innerHTML=`
    <div class="result-card result-ok">
      <div class="result-title">Prueba cruzada exitosa ✓</div>
      <div class="result-desc">El cliente confirma que la SIM funciona en otro terminal. El problema está en el terminal del cliente, no en la línea de Movistar.</div>
      <div class="result-actions">
        <button class="btn-result primary" onclick="generarTipificacion()">Generar tipificación →</button>
        <button class="btn-result amber" onclick="generarSpeechCierre()">◎ Speech de cierre + encuesta</button>
        <div id="speech-cierre-out" style="display:none;margin-top:8px"></div>
      </div>
    </div>`;
}

// Confirmar prueba cruzada NOK — no funciona en otro terminal → EGRIM de cobertura
function confirmarPruebaCruzadaNOK(){
  S.resultado='egrim';
  S.motivoFin='prueba_cruzada_nok';
  S.trail.push({paso:'→',label:'EGRIM Cobertura: prueba cruzada fallida — SIM sin servicio en otro terminal',respuesta:'no'});
  renderTrail();
  document.getElementById('progress-fill').style.width='100%';
  document.getElementById('step-counter').textContent='✓';
  showScreen('screen-result');
  document.getElementById('screen-result').innerHTML=`
    <div class="result-card result-egrim">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap;">
        <div style="background:rgba(251,146,60,.12);border:1px solid rgba(251,146,60,.35);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:#fb923c;letter-spacing:.1em;">AVERÍA EGRIM</div>
        <div style="background:rgba(240,82,82,.12);border:1px solid rgba(240,82,82,.3);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--red);letter-spacing:.1em;">COBERTURA</div>
      </div>
      <div class="result-title">EGRIM de Cobertura</div>
      <div class="result-desc">
        La prueba cruzada confirma que la SIM no funciona en otro terminal. Incidencia de red/cobertura en la zona del cliente.<br><br>
        <strong style="color:var(--amber)">Primero intentar desde Arte. Si falla, generar desde plataforma EGRIM directamente.</strong>
      </div>
      <div class="result-actions">
        <button class="btn-result primary" onclick="mostrarPlantillaEGRIM()">Ver plantilla EGRIM →</button>
        <button class="btn-result amber" onclick="generarTipificacion()">Generar tipificación</button>
        <button class="btn-result" style="border-color:rgba(251,146,60,.35);color:#fb923c" onclick="abrirImgModal('arte-egrim')">📷 Ver cómo hacerlo en Arte</button>
        <button class="btn-result" style="border-color:rgba(251,146,60,.35);color:#fb923c" onclick="abrirImgModal('egrim-directo')">📷 Ver cómo hacerlo en EGRIM directo</button>
      </div>
    </div>`;
}

// ── PLANTILLA EGRIM ──────────────────────────────────
function buildResumenPruebas(){
  const resumen=[];
  S.trail.filter(t=>t.paso!=='→').forEach(t=>{
    const lab=t.label.trim();const r=t.respuesta.toUpperCase();
    if(lab.includes('numeraciones'))           resumen.push('Afectación zona: '+(r==='SI'?'Múltiples líneas reportadas':'Sin afectación masiva confirmada'));
    else if(lab.includes('Estado línea'))      resumen.push('Estado línea HDM: '+(lab.split(':')[1]?.trim()||r));
    else if(lab.includes('VLR y MSC'))         resumen.push('Conectividad VLR/MSC: '+(r==='SI'?'Conectado correctamente':'Sin conexión'));
    else if(lab.includes('TS11-1'))            resumen.push('Servicio TS11-1: '+(r==='SI'?'Provisionado':'No provisionado'));
    else if(lab.includes('suspensiones en HDM'))resumen.push('Suspensión en HDM: '+(r==='SI'?'Detectada':'Sin suspensión'));
    else if(lab.includes('suspensión en A'))   resumen.push('Suspensión en ATOS: '+(r==='SI'?'Confirmada':'No aparece en ATOS'));
    else if(lab.includes('HLRWEB'))            resumen.push('Desactivación suspensión HLRWEB: Ejecutada');
    else if(lab.includes('desactivar la suspe'))resumen.push('Resultado tras HLRWEB: '+(r==='SI'?'Resuelto':'Sin mejora'));
    else if(lab.includes('EIR'))               resumen.push('Estado EIR: '+(lab.includes('WHITE')?'WHITE (no bloqueado)':lab.includes('BLACK')?'BLACK (lista negra)':'UNSPEC'));
    else if(lab.includes('BAOC') && lab.includes('ACTIVE'))resumen.push('BAOC: Activo — restricción salientes activada');
    else if(lab.includes('desactivar la restr'))resumen.push('Resultado tras desactivar BAOC: '+(r==='SI'?'Resuelto':'Sin mejora'));
    else if(lab.includes('Reset') || lab.includes('reset'))resumen.push('Reset 3G/4G HDM + reinicio terminal: Ejecutado');
    else if(lab.includes('reinicio'))          resumen.push('Resultado tras reset: '+(r==='SI'?'Resuelto':'Sin mejora'));
    else if(lab.includes('otro terminal'))     resumen.push('Prueba cruzada SIM: '+(r==='SI'?'Disponible — pendiente resultado':'No disponible'));
  });
  return resumen.length>0?resumen.join('\n'):(S.noCoopera?'El cliente no colaboró con las pruebas de diagnóstico':'Sin pruebas registradas');
}

function esEgrimCobertura(){
  return ['egrim_cobertura','sin_cruzada','prueba_cruzada_nok'].includes(S.motivoFin);
}

function mostrarPlantillaEGRIM(){
  showScreen('screen-tipif');
  const pruebas=buildResumenPruebas();
  const cobertura=esEgrimCobertura();

  if(cobertura){
    // Plantilla EGRIM de cobertura
    document.getElementById('screen-tipif').innerHTML=`
    <div class="tipif-card">
      <div class="tipif-hdr"><span class="tipif-label" style="color:#fb923c;">EGRIM COBERTURA · GCG</span>
        <button class="btn-copy-tipif" id="btn-egrim-copy" onclick="copiarEgrim()">Copiar</button>
      </div>
      <div class="tipif-body" id="egrim-body" style="font-size:12px;line-height:2.1;font-family:var(--mono);">
<span style="color:var(--text3)">Servicio:</span>        Emisión de llamadas
<span style="color:var(--text3)">Red:</span>             COMÚN INTERNA
<span style="color:var(--text3)">Tipo Boletín:</span>    Reclamación
<span style="color:var(--text3)">Presentación:</span>    Avería de cobertura
<span style="color:var(--text3)">Grupo:</span>           Servicios Básicos (automático)

<span style="color:var(--text3)">Empresa:</span>         ${S.nombre} — CIF ${S.cif}
<span style="color:var(--text3)">Línea afectada:</span>  ${S.linea}

<span style="color:var(--text3)">Datos cobertura:</span>
<span style="color:var(--teal)">═══════════════════════════════════════════════</span>
<span style="color:var(--text3)">Líneas móviles afectadas en la zona:</span> _______________
<span style="color:var(--text3)">Dirección (concreta):</span> _______________ / CP: _______
<span style="color:var(--text3)">Descripción avería:</span> ${S.nombre} / CIF ${S.cif} / Línea ${S.linea}. ${pruebas.replace(/\n/g,' / ')}.
<span style="color:var(--text3)">Tecnología afectada:</span>  ___ 2G  ___ 3G  ___ 4G
<span style="color:var(--text3)">Desde cuándo:</span>         _______________
<span style="color:var(--text3)">Cambio terminal/SIM:</span>  ___ SÍ  ___ NO — Especificar: _______________
<span style="color:var(--teal)">───────────────────────────────────────────────</span>
<span style="color:var(--text3)">Pruebas CAT (modo red):</span>
<span style="color:var(--text3)">  2G → Funciona:</span>  ___ SÍ  ___ NO
<span style="color:var(--text3)">  3G → Funciona:</span>  ___ SÍ  ___ NO
<span style="color:var(--text3)">  4G → Funciona:</span>  ___ SÍ  ___ NO
<span style="color:var(--text3)">Funciona fuera de zona:</span> ___ SÍ  ___ NO
<span style="color:var(--teal)">───────────────────────────────────────────────</span>
<span style="color:var(--text3)">Datos HDM / Traffica CCA:</span>
<span style="color:var(--text3)">  LAC:</span>  _________  <span style="color:var(--text3)">CellID:</span> _________
<span style="color:var(--text3)">Tecnología (LAC/CellID):</span> ___ 2G  ___ 3G  ___ 4G
<span style="color:var(--teal)">═══════════════════════════════════════════════</span>

<span style="color:var(--text3)">Nombre/Razón social:</span> ${S.nombre}
<span style="color:var(--text3)">Horario contacto:</span>     ____:_____ a ____:_____
<span style="color:var(--text3)">Tel. contacto:</span>       ${S.telAlternativo||'___________'} (diferente a línea afectada)
      </div>
    </div>
    <div style="background:rgba(251,146,60,.08);border:1px solid rgba(251,146,60,.25);border-radius:10px;padding:14px 16px;margin:14px 0;font-family:var(--mono);font-size:11px;color:#fb923c;line-height:1.7;">
      <strong>⚠ IMPORTANTE:</strong> No abrir avería si el cliente manifiesta no haber tenido servicio nunca en esa zona. Revisar previsiones de cobertura antes de generar.
    </div>
    <div class="speeches-post" id="speeches-post"></div>
    <button class="btn-nueva" onclick="nuevaGestion()">← Nueva gestión</button>`;
  } else {
    // Plantilla EGRIM estándar (emisión de llamadas)
    document.getElementById('screen-tipif').innerHTML=`
    <div class="tipif-card">
      <div class="tipif-hdr"><span class="tipif-label" style="color:#fb923c;">PLANTILLA AVERÍA EGRIM</span>
        <button class="btn-copy-tipif" id="btn-egrim-copy" onclick="copiarEgrim()">Copiar</button>
      </div>
      <div class="tipif-body" id="egrim-body" style="font-size:12.5px;line-height:2;font-family:var(--mono);">
<span style="color:var(--text3)">Servicio:</span>        Emisión de llamadas
<span style="color:var(--text3)">Red:</span>             COMÚN INTERNA
<span style="color:var(--text3)">Tipo Boletín:</span>    Reclamación
<span style="color:var(--text3)">Presentación:</span>    No emite
<span style="color:var(--text3)">Grupo:</span>           Servicios Básicos (automático)

<span style="color:var(--text3)">Empresa:</span>         ${S.nombre} — CIF ${S.cif}
<span style="color:var(--text3)">Línea afectada:</span>  ${S.linea}

<span style="color:var(--text3)">Descripción:</span>
${S.nombre} / CIF ${S.cif} / Línea ${S.linea}. ${pruebas.replace(/\n/g,' / ')}. Tel. contacto: ${S.telAlternativo||'___________'} / Disponibilidad: ${S.telAlternativo?S.gcgHoraDesde+'–'+S.gcgHoraHasta:'___________'}.

${S.noCoopera?'\n⚠ Cliente no colaboró con las pruebas. Informado de posible cargo si incidencia no es de Movistar.':''}

<span style="color:var(--text3)">Desde cuándo:</span>    ___________
<span style="color:var(--text3)">Tecnología:</span>      ___ 2G  ___ 3G  ___ 4G
<span style="color:var(--text3)">Líneas en zona:</span>  ${S.trail[0]?.respuesta?.toUpperCase()==='SI'?'Múltiples líneas afectadas':'Solo esta línea'}
<span style="color:var(--text3)">Dirección:</span>       ___________
<span style="color:var(--text3)">Tel. contacto:</span>   ${S.telAlternativo||'___________'}
<span style="color:var(--text3)">Horario:</span>         ___________
      </div>
    </div>
    <div class="speeches-post" id="speeches-post"></div>
    <button class="btn-nueva" onclick="nuevaGestion()">← Nueva gestión</button>`;
  }
}

function copiarEgrim(){
  const el=document.getElementById('egrim-body');if(!el)return;
  navigator.clipboard.writeText(el.innerText).then(()=>{
    const b=document.getElementById('btn-egrim-copy');
    if(b){b.textContent='¡Copiado!';b.classList.add('copied');setTimeout(()=>{b.textContent='Copiar';b.classList.remove('copied');},2000);}
  });
}

// ── TIPIFICACIÓN AI ──────────────────────────────────
function mostrarTipif(){
  showScreen('screen-tipif');
  document.getElementById('screen-tipif').innerHTML=`<div class="tipif-card"><div class="tipif-hdr"><span class="tipif-label">AI AGENT · MÓVIL · DIAGNÓSTICO</span><button class="btn-copy-tipif" id="btn-copy-tipif" onclick="copiarTipif()">Copiar</button></div><div class="tipif-body" id="tipif-body"><div class="loading-row"><div class="spinner"></div>Generando tipificación...</div></div></div><div class="speeches-post" id="speeches-post"></div><div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;"><button class="btn-result muted" onclick="showScreen('screen-result')">← Retroceder</button><button class="btn-nueva" onclick="nuevaGestion()">← Nueva gestión</button></div>`;
}

function payloadCtx(){return S.trail.filter(t=>t.paso!=='→').map(t=>`${t.label}: ${t.respuesta.toUpperCase()}`).join(' | ');}

async function generarTipificacion(){
  mostrarTipif();
  const ctx=payloadCtx();
  const res=S.resultado==='resuelto'?`RESUELTA: ${motivoLabels[S.motivoFin]||S.motivoFin}`:S.resultado==='comercial'?`DERIVAR A COMERCIAL: ${motivoLabels[S.motivoFin]||S.motivoFin}`:S.resultado==='cruzada'?`PRUEBA CRUZADA PENDIENTE: Se contactará al cliente en ${S.telAlternativo} para verificar resultado. ${motivoLabels[S.motivoFin]||S.motivoFin}`:`AVERÍA EGRIM: ${motivoLabels[S.motivoFin]||S.motivoFin}`;
  const noCoopStr=S.noCoopera?`IMPORTANTE: El cliente no colaboró con las pruebas en el paso "${S.pasoNoCoopera}". Incluir que si el equipo técnico valida que la incidencia no pertenece a Movistar, se generará cargo en facturación.`:'';
  const prompt=`Tipificación Movistar Empresas — MÓVIL SIN VOZ (no emite ni recibe llamadas). Texto corrido con " / ". Sin etiquetas ni título. Empieza con nombre del cliente.\nDATOS: ${S.nombre} / CIF ${S.cif} / Línea móvil ${S.linea} / Sin incidencias masivas verificadas / Sin órdenes pendientes\nDIAGNÓSTICO: ${ctx||'Sin pruebas — cliente no colaboró'}\nRESULTADO: ${res}\n${noCoopStr}\nREGLAS: Máximo 3 frases. Terminología técnica correcta (VLR, MSC, HLR, EIR, BAOC, TS11-1, Reset 3G/4G, EGRIM). Sin Magia. Sin mencionar herramientas internas (HDM, ATOS, HLRWEB → decir "plataforma de gestión"). Tercera persona formal.`;
  try{const txt=await callAI(prompt,600);document.getElementById('tipif-body').textContent=txt;}
  catch(e){document.getElementById('tipif-body').textContent=`Error: ${e.message}`;}
}

function copiarTipif(){const el=document.getElementById('tipif-body');if(!el)return;navigator.clipboard.writeText(el.textContent).then(()=>{const b=document.getElementById('btn-copy-tipif');b.textContent='¡Copiado!';b.classList.add('copied');setTimeout(()=>{b.textContent='Copiar';b.classList.remove('copied');},2000);});}

// ── SPEECHES ─────────────────────────────────────────
function showSpeechIn(elId,texto,regenFn){const el=document.getElementById(elId);if(!el)return;const uid=elId.replace(/[^a-z0-9]/gi,'_');el.style.display='block';el.innerHTML=`<div class="speech-output" id="st_${uid}">${texto}</div><div class="speech-actions"><button class="speech-action-btn" id="sc_${uid}" onclick="cpSpeech('st_${uid}','sc_${uid}')">Copiar texto</button><button class="speech-action-btn" onclick="${regenFn}">↺ Regenerar</button></div>`;}
function cpSpeech(tId,bId){const el=document.getElementById(tId);if(!el)return;navigator.clipboard.writeText(el.textContent).then(()=>{const b=document.getElementById(bId);b.textContent='¡Copiado!';b.classList.add('copied');setTimeout(()=>{b.textContent='Copiar texto';b.classList.remove('copied');},2000);});}
function loadingInSpeech(elId){const el=document.getElementById(elId);if(!el)return;el.style.display='block';el.innerHTML=`<div class="speech-output"><div class="loading-row"><div class="spinner"></div>Generando speech...</div></div>`;}

async function generarSpeechPaso(pasoId){
  const elId=`so-${pasoId}`;loadingInSpeech(elId);
  const p=pasos[pasoId];
  const ctx=S.trail.length>0?S.trail.map(t=>`${t.label}: ${t.respuesta.toUpperCase()}`).join(' | '):'Inicio.';
  const prompt=`Speech agente Movistar — cliente empresarial MÓVIL Sin voz.\nCLIENTE: ${S.nombre} | Línea móvil: ${S.linea}\nCONTEXTO: ${ctx}\nPASO: "${p.pregunta}"\nNOTA INTERNA: ${p.hint}\nREGLAS OBLIGATORIAS:\n- Sin saludo.\n- Formal y empático. Cliente empresarial.\n- NUNCA mencionar herramientas internas: HDM, ATOS, HLRWEB, EGRIM, HLR → decir "nuestros sistemas" o "plataforma de gestión".\n- NUNCA decir "masiva" → decir "incidencia en la zona".\n- Si el hint incluye instrucciones para Android o iOS (reiniciar terminal, activar/desactivar modo avión), SIEMPRE incluirlas en el speech de forma clara y separada por sistema operativo.\n- Si hay acciones que el cliente debe hacer en su terminal, dictarlas paso a paso con claridad.\n- Si es pregunta, terminar con la pregunta.\n- Máximo 4 frases. Solo el texto a decir.`;
  try{const txt=await callAI(prompt,400);showSpeechIn(elId,txt,`generarSpeechPaso('${pasoId}')`);}
  catch(e){const el=document.getElementById(elId);if(el)el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechCierre(){
  const el=document.getElementById('speech-cierre-out');if(!el)return;
  loadingInSpeech('speech-cierre-out');
  generarTipificacion();
  setTimeout(()=>generarSpeechEncuesta('resuelto'),900);
  const prompt=`Speech confirmación resolución MÓVIL — agente Movistar.\nCLIENTE: ${S.nombre}. Confirmar que el servicio de voz ha quedado restablecido en la línea móvil.\nREGLAS: Sin saludo. Cálido profesional. Máximo 2 frases.`;
  try{const txt=await callAI(prompt,200);showSpeechIn('speech-cierre-out',txt,'generarSpeechCierre()');}
  catch(e){el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechComercial(){
  const el=document.getElementById('speech-comercial-out');if(!el)return;loadingInSpeech('speech-comercial-out');
  const prompt=`Speech derivación Comercial — agente Movistar MÓVIL.\nCLIENTE: ${S.nombre}. Línea móvil ${S.linea}. ${motivoLabels[S.motivoFin]||S.motivoFin}. Derivar a Comercial. Número: 1489#2. Sin saludo. Formal empático. Máximo 3 frases.`;
  try{const txt=await callAI(prompt,300);showSpeechIn('speech-comercial-out',txt,'generarSpeechComercial()');}
  catch(e){el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechCruzada(){
  const el=document.getElementById('speech-cruzada-out');if(!el)return;loadingInSpeech('speech-cruzada-out');
  const prompt=`Speech cierre para prueba cruzada — agente Movistar MÓVIL.
CLIENTE: ${S.nombre} | Línea: ${S.linea} | Número contacto: ${S.telAlternativo}
SITUACIÓN: Se ha realizado el diagnóstico posible (Reset 3G/4G + reinicio del terminal). Para descartar el terminal como causa del problema, el cliente va a probar su tarjeta SIM en otro dispositivo. Nosotros le llamaremos al número alternativo para verificar el resultado.
El cliente puede necesitar asesoramiento para reiniciar su terminal si está apagado o en modo avión:
- Android: Desliza desde arriba → toca ✈️ Modo Avión para desactivar si está activo → luego apagar y encender o reiniciar desde el menú.
- iOS: Ajustes → Modo Avión → desactivar si está activo → luego reiniciar (iPhone X+: mantener botón lateral + volumen → deslizar).

Incluir: 1) Agradecer la colaboración 2) Explicar que le llamaremos al número alternativo una vez haga la prueba 3) Despedida cordial.
REGLAS: Sin saludo. Formal empático. Máximo 4 frases.`;
  try{const txt=await callAI(prompt,400);showSpeechIn('speech-cruzada-out',txt,'generarSpeechCruzada()');}
  catch(e){el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechAvisoCoste(){
  const el=document.getElementById('speech-aviso-coste-out');if(!el)return;loadingInSpeech('speech-aviso-coste-out');
  const prompt=`Speech aviso coste adicional — agente Movistar MÓVIL.\nCLIENTE: ${S.nombre} | Línea: ${S.linea}\nSITUACIÓN: El cliente no ha colaborado con las pruebas de diagnóstico y exige generación de avería. Hay que informarle del posible coste si la incidencia no es de Movistar.\nIncluir: 1) Se va a generar avería técnica con escalado a equipo de red 2) Si el equipo técnico valida que la incidencia no pertenece a Movistar, se generará cargo adicional en facturación 3) Preguntar si desea continuar con este conocimiento.\nREGLAS: Sin saludo. Formal empático. No amenazante. Sin tecnicismos. Máximo 4 frases.`;
  try{const txt=await callAI(prompt,350);showSpeechIn('speech-aviso-coste-out',txt,'generarSpeechAvisoCoste()');}
  catch(e){el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechEncuesta(tipo){
  const cont=document.getElementById('speeches-post');if(!cont)return;
  const blkViejo=document.getElementById('blk-encuesta');if(blkViejo)blkViejo.remove();
  const blk=document.createElement('div');blk.id='blk-encuesta';
  blk.innerHTML=`<div class="tipif-card"><div class="tipif-hdr"><span class="tipif-label">SPEECH · ENCUESTA DE SATISFACCIÓN</span><button class="btn-copy-tipif" onclick="generarSpeechEncuesta('${tipo}')">↺ Regenerar</button></div><div class="tipif-body" id="body-encuesta"><div class="loading-row"><div class="spinner"></div>Generando...</div></div></div>`;
  cont.appendChild(blk);
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const bodyEl=document.getElementById('body-encuesta');if(!bodyEl)return;
  const prompt=`Speech cierre + encuesta — agente Movistar.\nCLIENTE: ${S.nombre} | CONTEXTO: Incidencia de voz móvil resuelta.\nIncluir: 1) Solicitar correo para encuesta 2) "recibirá encuesta del remitente Calidad, primera pregunta valorará mi atención, escala 1 al 5" 3) "¿Desea alguna otra consulta? Gracias por su llamada, buenos días/tardes."\nREGLAS: Sin saludo. Cálido profesional. Máximo 4 frases.`;
  try{const txt=await callAI(prompt,400);bodyEl.textContent=txt;}
  catch(e){bodyEl.textContent=`Error: ${e.message}`;}
}

// ── NUEVA GESTIÓN ────────────────────────────────────
function nuevaGestion(){
  Object.assign(S,{cif:'',nombre:'',linea:'',telAlternativo:'',esGCG:false,gcgNota:'',gcgProblema:'',gcgTipificacion:'',gcgTelContacto:'',gcgHoraDesde:'',gcgHoraHasta:'',estadoLinea:'',conectadoVLR:null,estadoTerminal:'',estadoEIR:'',estadoBAOC:'',ts11Provisionado:null,hayRestriccionHDM:null,hayRestriccionATOS:null,pruebaCruzadaRealizada:false,noCoopera:false,pasoNoCoopera:'',trail:[],historialPasos:[],resultado:'',motivoFin:'',_contextoPost:''});
  ['cif','nombre','linea'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  ['f-cif','f-nombre','f-linea'].forEach(fid=>{const f=document.getElementById(fid);if(f){f.classList.remove('has-error');const inp=f.querySelector('input');if(inp)inp.classList.remove('error');}});
  document.getElementById('tel-alternativo').value='';
  document.getElementById('sidebar-client').classList.add('hidden');
  document.getElementById('sidebar-empty').classList.remove('hidden');
  document.getElementById('trail-list').classList.add('hidden');
  document.getElementById('trail-list').innerHTML='';
  document.getElementById('sidebar-count').classList.remove('visible');
  document.getElementById('h-client-name').classList.add('hidden');
  document.getElementById('progress-fill').style.width='0%';
  document.getElementById('step-counter').textContent='—';
  resetTimer();showScreen('screen-init');
}
