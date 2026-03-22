/* ── FLOW · FTTH NO SINCRONIZA ── */
/* Depende de: window.AppAPI (callAI) */

async function callAI(prompt, maxTokens=500){
  return window.AppAPI.callAI(prompt, maxTokens);
}

const S={cif:'',nombre:'',linea:'',telContacto:'',horaDesde:'',horaHasta:'',esLineaFija:false,equipoIntegrado:null,telAlternativo:'',estadoGPON:'',estadoOLT:'',estadoAutofind:'',noCoopera:false,pasoNoCoopera:'',trail:[],historialPasos:[],resultado:'',motivoFin:''};

// Timer de llamada
let timerInterval=null, timerStart=null;
function iniciarTimer(){
  timerStart=Date.now();
  timerInterval=setInterval(()=>{
    const e=Math.floor((Date.now()-timerStart)/1000);
    const el=document.getElementById('call-timer');
    if(el){ el.textContent=`${String(Math.floor(e/60)).padStart(2,'0')}:${String(e%60).padStart(2,'0')}`;
      el.style.color=e>=480?'var(--red)':'var(--amber)'; }
  },1000);
}
function resetTimer(){
  if(timerInterval)clearInterval(timerInterval);
  const el=document.getElementById('call-timer');
  if(el){el.textContent='00:00';el.style.color='var(--amber)';}
}

// ══════════════════════════════════════════════════
// ÁRBOL FTTH — NO SINCRONIZA (15 pasos)
// ══════════════════════════════════════════════════
const pasos={
  // ── 3 CAMPOS OBLIGATORIOS ──────────────────────
  1:{tipo:'v',tag:'VALIDACIÓN',tagCls:'tag-v',
    pregunta:'¿Existe incidencia masiva o afectación activa en la zona?',
    hint:'Consultar en Magia y Arte. Si hay afectación activa, informar al cliente sin intervenir.',
    tool:'Magia / Arte',si:'info:masiva',no:2},

  2:{tipo:'v',tag:'VALIDACIÓN',tagCls:'tag-v',
    pregunta:'¿El cliente tiene órdenes pendientes o incidencias abiertas?',
    hint:'Verificar en Magia: órdenes en curso, incidencias previas abiertas. Si las hay, derivar a Comercial.',
    tool:'Magia',si:'comercial:orden_pendiente',no:3},

  3:{tipo:'v',tag:'VALIDACIÓN',tagCls:'tag-v',
    pregunta:'¿La línea está en estado de baja o suspensión?',
    hint:'Verificar en Magia el estado de la línea. Si está en baja o suspendida, derivar a Comercial.',
    tool:'Magia',si:'comercial:linea_en_baja',no:4},

  // ── LUCES DEL ROUTER ───────────────────────────
  4:{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',
    pregunta:'¿Las luces del router están encendidas?',
    hint:'Pedir al cliente que observe el router físicamente. Panel de referencia de luces a continuación.',
    especial:'luces_router',si:5,no:'4b'},

  '4b':{tipo:'a',tag:'ACCIÓN CLIENTE',tagCls:'tag-a',
    pregunta:'Indicar al cliente que verifique la alimentación eléctrica: cable enchufado correctamente, regleta encendida, toma de corriente funcional.',
    hint:'Si confirma corriente pero no hay luces → posible avería de hardware → apertura SAM.',
    ok:'4c'},

  '4c':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',
    pregunta:'¿El router enciende tras verificar la alimentación eléctrica?',
    hint:'Si no enciende con corriente garantizada, el equipo está averiado.',
    si:5,no:'sam:router_sin_luz'},

  // ── PLATAFORMA ─────────────────────────────────
  5:{tipo:'v',tag:'VALIDACIÓN MAGIA',tagCls:'tag-v',
    pregunta:'¿El puerto GPON o la tarjeta OLT están en estado DISABLED?',
    hint:'Comprobar en Magia. DISABLED indica que la plataforma ha desactivado el puerto — requiere apertura SAM.',
    tool:'Magia',si:'sam:gpon_disabled',no:6,
    onSi:()=>{S.estadoGPON='disabled';S.estadoOLT='disabled';},
    onNo:()=>{S.estadoGPON='enabled';S.estadoOLT='enabled';}},

  6:{tipo:'v',tag:'VALIDACIÓN MAGIA',tagCls:'tag-v',
    pregunta:'¿La ONT se encuentra en estado AUTOFIND?',
    hint:'AUTOFIND = la ONT busca sincronismo con la OLT pero no lo consigue. Indica problema de sincronismo que requiere SAM.',
    tool:'Magia',si:'sam:autofind',no:7,
    onSi:()=>{S.estadoAutofind='si';},
    onNo:()=>{S.estadoAutofind='no';}},

  // ── LÍNEA FIJA ─────────────────────────────────
  7:{tipo:'v',tag:'VERIFICACIÓN CRÍTICA',tagCls:'tag-warn',
    pregunta:'¿El cliente está llamando desde la misma línea fija afectada?',
    hint:'IMPORTANTE: Si llama desde la línea afectada, NO hacer reinicio eléctrico ni reset — se cortaría la llamada.',
    si:'7b',no:8,
    onSi:()=>{S.esLineaFija=true;},
    onNo:()=>{S.esLineaFija=false;}},

  // ── LÍNEA FIJA → NÚMERO ALTERNATIVO ───────────
  '7b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',
    pregunta:'¿El cliente puede facilitarnos un número alternativo (móvil u otro fijo) para devolverle la llamada y realizar las pruebas?',
    hint:'El cliente llama desde la línea afectada — NO hacer reinicio ni reset. Necesitamos un número alternativo para llamarle y realizar las pruebas directamente en el router sin riesgo de cortar la llamada.',
    especial:'opciones_linea_fija'},

  // ── EQUIPO ─────────────────────────────────────
  8:{tipo:'v',tag:'VERIFICACIÓN OPERADOR',tagCls:'tag-v',
    pregunta:'¿El cliente dispone de equipo integrado HGU?',
    hint:'Verificar en Magia → PS/Equipos o INTI → P/S. HGU = ONT y router en un solo dispositivo.',
    tool:'Magia / INTI',si:9,no:9,
    onSi:()=>{S.equipoIntegrado=true;},
    onNo:()=>{S.equipoIntegrado=false;}},

  // ── RE-REGISTER ────────────────────────────────
  9:{tipo:'a',tag:'ACCIÓN TÉCNICA',tagCls:'tag-a',
    pregunta:'Realizar prueba interna de sincronismo desde Magia/HDM. Esperar aproximadamente 1 minuto completo.',
    hint:'En el speech NO mencionar "Re-register". Decir: "voy a realizar una prueba de sincronismo desde nuestros sistemas, tardará aproximadamente 1 minuto". No mencionar herramientas internas.',
    tool:'Magia / HDM',ok:'9b'},

  '9b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',
    pregunta:'¿El router sincroniza tras la prueba de sincronismo?',
    hint:'Verificar en Magia si la ONT aparece como registrada. Preguntar al cliente si la luz PON o INTERNET ha cambiado.',
    si:'resuelto:re_register',no:10},

  // ── REINICIO ELÉCTRICO ─────────────────────────
  10:{tipo:'a',tag:'ACCIÓN CLIENTE',tagCls:'tag-a',
    pregunta:'Reinicio eléctrico del router: desenchufar el cable de alimentación de la toma de corriente, esperar 15 segundos, volver a enchufarlo. Esperar 1 minuto completo.',
    hint:'Solo si el cliente NO llama desde la línea afectada. Si llama desde la fija afectada, este paso ya fue saltado.',
    ok:'10b'},

  '10b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',
    pregunta:'¿El router sincroniza tras el reinicio eléctrico?',
    hint:'Esperar 1 minuto completo. Preguntar por la luz PON o INTERNET del router.',
    si:'resuelto:reinicio_electrico',no:11},

  // ── TIPO EQUIPO → RESET ────────────────────────
  11:{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',
    pregunta:'¿El equipo es integrado HGU (ONT y router en un solo dispositivo)?',
    hint:'Si ya se verificó en paso 8, usar ese dato. HGU → reset 15 segundos. ONT independiente → reset 21 segundos.',
    especial:'opciones_equipo'},

  // ── RESET HGU ──────────────────────────────────
  12:{tipo:'a',tag:'ACCIÓN CLIENTE',tagCls:'tag-a',
    pregunta:'Reset de fábrica HGU: localizar el orificio marcado como RESET en la parte trasera del router, presionar con un objeto fino durante 15 segundos, soltar y esperar 2 minutos completos.',
    hint:'Advertir al cliente que perderá la configuración WiFi personalizada. El router volverá a configuración de fábrica Movistar.',
    ok:'12b'},

  '12b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',
    pregunta:'¿El router sincroniza tras el reset de fábrica?',
    hint:'Esperar 2 minutos. Preguntar si la luz PON o INTERNET se pone fija (azul o verde según modelo).',
    si:'resuelto:reset_hgu',no:'sam:no_sincroniza_post_reset'},

  // ── RESET ONT (independiente) ──────────────────
  13:{tipo:'a',tag:'ACCIÓN CLIENTE',tagCls:'tag-a',
    pregunta:'Reset de fábrica ONT: localizar el orificio RESET en la ONT (la caja donde conecta el cable de fibra óptica), presionar con un objeto fino durante 21 segundos, soltar y esperar 2 minutos.',
    hint:'La ONT es el dispositivo pequeño donde termina el cable de fibra. Es diferente del router WiFi. Tras el reset, esperar 2 minutos completos.',
    ok:'13b'},

  '13b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',
    pregunta:'¿El router sincroniza tras el reset de la ONT?',
    hint:'Esperar 2 minutos. La luz PON de la ONT debe quedar fija en verde o azul.',
    si:'resuelto:reset_ont',no:'sam:no_sincroniza_post_reset'},
};

const ordenPasos=[1,2,3,4,'4b','4c',5,6,7,'7b',8,9,'9b',10,'10b',11,12,'12b',13,'13b'];

const motivoLabels={
  masiva:'Afectación general activa en la zona',
  orden_pendiente:'Orden pendiente o incidencia abierta — derivar a Comercial',
  linea_en_baja:'Línea en estado de baja o suspensión — derivar a Comercial',
  gpon_disabled:'Puerto GPON / OLT en estado DISABLED',
  autofind:'ONT en estado AUTOFIND',
  router_sin_luz:'Router sin alimentación o avería de hardware — apertura SAM',
  re_register:'Router sincroniza tras prueba interna de sincronismo',
  reinicio_electrico:'Router sincroniza tras reinicio eléctrico',
  reset_hgu:'Router sincroniza tras reset de fábrica del HGU (15s)',
  reset_ont:'Router sincroniza tras reset de fábrica de la ONT (21s)',
  no_sincroniza_post_reset:'No sincroniza tras reinicio y reset — apertura SAM',
  no_sincroniza_linea_fija_sin_pruebas:'No sincroniza — cliente llama desde línea fija afectada, ninguna prueba posible sin cortar la comunicación',
  linea_fija_devolver_llamada:'Cliente llama desde línea fija afectada — se gestionará devolución de llamada a número alternativo para realizar pruebas en el router',
  linea_fija_solo_remoto:'Cliente llama desde línea fija afectada sin número alternativo — solo pruebas remotas de plataforma',
  no_colabora_pruebas:'Cliente no colabora con las pruebas — SAM directo. ADVERTENCIA: Si el técnico valida que la incidencia no pertenece a Movistar, se generará cargo en facturación',
};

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
  iniciarTimer();
  renderPaso(1);
}

function renderPaso(id){
  const p=pasos[id];if(!p)return;
  const idx=ordenPasos.indexOf(id);
  const pct=Math.round(((idx+1)/ordenPasos.length)*100);
  document.getElementById('progress-fill').style.width=pct+'%';
  document.getElementById('step-counter').textContent=`${idx+1} / ${ordenPasos.length}`;
  showScreen('screen-step');

  const toolH=p.tool?`<div class="tool-chip">${p.tool}</div>`:'';
  // Alerta crítica en paso 7
  const alertaPaso7=String(id)==='7'?`<div class="alerta-fija"><div class="alerta-fija-title">VERIFICACIÓN CRÍTICA</div><div class="alerta-fija-text">Si el cliente llama desde la línea afectada, NO realizar reinicio eléctrico ni reset de fábrica — se cortaría la llamada.</div></div>`:'';
  // Alerta persistente en pasos con riesgo de corte
  const alertaFija=S.esLineaFija&&p.ok!==undefined&&[9,'9b',10,'10b',12,'12b',13,'13b'].includes(id)?`<div class="alerta-fija"><div class="alerta-fija-title">LÍNEA FIJA AFECTADA — PRECAUCIÓN</div><div class="alerta-fija-text">El cliente llama desde la línea afectada. La prueba de sincronismo, el reinicio eléctrico y el reset de fábrica <strong style="color:var(--red)">cortarían la llamada</strong>. Valorar apertura SAM directa.</div></div>`:'';

  const speechH=p.tipo!=='v'?`<div class="speech-wrap"><button class="btn-speech" onclick="generarSpeechPaso('${id}')">◎ &nbsp;GENERAR SPEECH</button><div id="so-${id}" style="display:none"></div></div>`:'';

  document.getElementById('step-content').innerHTML=`
    <div class="step-meta"><span class="step-type-tag ${p.tagCls}">${p.tag}</span>${toolH}</div>
    ${alertaPaso7}${alertaFija}
    <div class="step-q">${p.pregunta}</div>
    ${p.hint?`<div class="step-hint">${p.hint}</div>`:''}
    ${p.especial?renderEspecial(id,p.especial):''}
    ${speechH}
  `;

  const scroll=document.getElementById('step-scroll');if(scroll)scroll.scrollTop=0;
  const retH=S.historialPasos.length>0?`<button class="btn-ret" onclick="retroceder()">← Retroceder</button>`:'';
  let botonesH='';

  if(p.especial==='opciones_equipo'){botonesH='';}
  else if(p.especial==='luces_router'&&p.si!==undefined&&p.no!==undefined){
    botonesH=`<button class="btn-action btn-no" onclick="responder('${id}','no')">✗ &nbsp;No</button><button class="btn-action btn-si" onclick="responder('${id}','si')">✓ &nbsp;Sí</button>`;
  }
  else if(p.si!==undefined&&p.no!==undefined){
    botonesH=`<button class="btn-action btn-no" onclick="responder('${id}','no')">✗ &nbsp;No</button><button class="btn-action btn-si" onclick="responder('${id}','si')">✓ &nbsp;Sí</button>`;
  }
  else if(p.ok!==undefined){
    // Paso 9 (Re-register) con línea fija: NO se puede ejecutar — cortaría la llamada
    if(String(id)==='9' && S.esLineaFija){
      botonesH=`
        <button class="btn-action" style="background:rgba(245,166,35,.12);border-color:rgba(245,166,35,.4);color:var(--amber);font-size:12px;min-width:auto;padding:0 18px;height:48px;gap:6px;" onclick="samLineaFijaReregister()">
          ⚠ No ejecutar — Abrir SAM directo
        </button>`;
    } else {
      botonesH=`<button class="btn-action btn-ok" onclick="responder('${id}','ok')">Hecho, continuar →</button>`;
    }
  }

  document.getElementById('step-footer').innerHTML=`${retH}<div class="btns-main">${botonesH}</div>`;
}

function noCooperaBtn(paso){
  return`<div class="no-coopera-divider">alternativa</div>
  <button class="opcion-btn opcion-btn-nocoopera" onclick="terminarNoCoopera('${paso}')">
    <span class="opcion-label">⚠ Cliente no quiere / no puede realizar la prueba → SAM directo</span>
    <span class="opcion-sub">El técnico avisará del posible cargo en facturación si la incidencia no es de Movistar</span>
  </button>`;
}

function renderEspecial(id,tipo){
  if(tipo==='opciones_linea_fija') return`<div class="opciones">
    <button class="opcion-btn opcion-btn-verde" onclick="responderLineaFijaSi('${id}')">
      <span class="opcion-label">✓ Sí — facilita número alternativo</span>
      <span class="opcion-sub">Anotar el número, generar tipificación y devolver la llamada para realizar pruebas en el router</span>
    </button>
    <button class="opcion-btn opcion-btn-rojo" onclick="responderLineaFijaNo('${id}')">
      <span class="opcion-label">✗ No — sin número alternativo</span>
      <span class="opcion-sub">Continuar solo con pruebas remotas de plataforma desde Magia/HDM</span>
    </button>
    <button class="opcion-btn opcion-btn-nocoopera" onclick="samDirectoLineaFija('${id}')">
      <span class="opcion-label">🔴 Cliente exige SAM ya / no acepta alternativas</span>
      <span class="opcion-sub">Apertura SAM directa — se informa al cliente del posible coste si la incidencia no es de Movistar</span>
    </button>
  </div>
  <div id="campo-tel-alternativo" style="display:none;margin-top:12px;">
    <div style="display:flex;gap:10px;align-items:flex-end;">
      <div style="flex:1;">
        <label style="font-family:var(--mono);font-size:9px;font-weight:600;color:var(--text3);letter-spacing:.07em;text-transform:uppercase;display:block;margin-bottom:6px;">Número alternativo *</label>
        <input type="tel" id="tel-alternativo" placeholder="6XX XXX XXX" style="background:var(--surface2);border:1px solid var(--border2);border-radius:8px;padding:12px 14px;color:var(--text);font-family:var(--mono);font-size:14px;outline:none;width:100%;transition:border-color .2s;" oninput="this.style.borderColor='var(--ftth)'">
      </div>
      <button onclick="confirmarTelAlternativo('${id}')" style="height:46px;padding:0 20px;background:var(--ftth);border:none;border-radius:8px;color:#fff;font-family:var(--display);font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap;" onmouseover="this.style.background='#8a5ae0'" onmouseout="this.style.background='var(--ftth)'">Confirmar →</button>
    </div>
  </div>`;

  if(tipo==='luces_router') return`
    <div style="background:var(--bg2);border:1px solid var(--border2);border-radius:10px;overflow:hidden;">
      <div style="padding:9px 14px;border-bottom:1px solid var(--border);font-family:var(--mono);font-size:9px;font-weight:600;color:var(--text3);letter-spacing:.1em;text-transform:uppercase;">Referencia de luces del router</div>
      <div style="padding:12px 14px;display:flex;flex-direction:column;gap:9px;">
        <div style="display:flex;align-items:center;gap:10px;"><span style="width:10px;height:10px;border-radius:50%;background:var(--red);box-shadow:0 0 8px var(--red);flex-shrink:0;display:inline-block;"></span><span style="font-family:var(--mono);font-size:10px;color:var(--text2);flex:1;">PON/INTERNET rojo fijo</span><span style="font-family:var(--mono);font-size:9px;padding:2px 7px;border-radius:4px;background:var(--red-bg);color:var(--red);">Sin sincronismo</span></div>
        <div style="display:flex;align-items:center;gap:10px;"><span style="width:10px;height:10px;border-radius:50%;background:var(--red);flex-shrink:0;display:inline-block;animation:parpadea .6s ease-in-out infinite;"></span><span style="font-family:var(--mono);font-size:10px;color:var(--text2);flex:1;">PON/INTERNET rojo parpadeando</span><span style="font-family:var(--mono);font-size:9px;padding:2px 7px;border-radius:4px;background:var(--amber-bg);color:var(--amber);">Intentando sincronizar</span></div>
        <div style="display:flex;align-items:center;gap:10px;"><span style="width:10px;height:10px;border-radius:50%;background:#60a5fa;box-shadow:0 0 8px #60a5fa;flex-shrink:0;display:inline-block;"></span><span style="font-family:var(--mono);font-size:10px;color:var(--text2);flex:1;">PON/INTERNET azul fijo</span><span style="font-family:var(--mono);font-size:9px;padding:2px 7px;border-radius:4px;background:var(--green-bg);color:var(--green);">Sincronizado OK</span></div>
        <div style="display:flex;align-items:center;gap:10px;"><span style="width:10px;height:10px;border-radius:50%;background:#60a5fa;flex-shrink:0;display:inline-block;animation:parpadea .6s ease-in-out infinite;"></span><span style="font-family:var(--mono);font-size:10px;color:var(--text2);flex:1;">PON/INTERNET azul parpadeando</span><span style="font-family:var(--mono);font-size:9px;padding:2px 7px;border-radius:4px;background:var(--green-bg);color:var(--green);">Transmitiendo datos</span></div>
        <div style="display:flex;align-items:center;gap:10px;"><span style="width:10px;height:10px;border-radius:50%;background:var(--green);box-shadow:0 0 8px var(--green);flex-shrink:0;display:inline-block;"></span><span style="font-family:var(--mono);font-size:10px;color:var(--text2);flex:1;">INTERNET verde fijo (AFR)</span><span style="font-family:var(--mono);font-size:9px;padding:2px 7px;border-radius:4px;background:var(--green-bg);color:var(--green);">Sincronizado OK</span></div>
      </div>
    </div>
    <style>@keyframes parpadea{0%,100%{opacity:1;}50%{opacity:.1;}}</style>`;

  if(tipo==='opciones_equipo') return`<div class="opciones">
    <button class="opcion-btn opcion-btn-verde" onclick="responderOpc('${id}','HGU — equipo integrado',12)">
      <span class="opcion-label">✓ Sí — HGU (equipo integrado)</span>
      <span class="opcion-sub">ONT y router en un solo dispositivo → reset de fábrica 15 segundos</span>
    </button>
    <button class="opcion-btn opcion-btn-rojo" onclick="responderOpc('${id}','ONT + router independientes',13)">
      <span class="opcion-label">✗ No — ONT + router independientes</span>
      <span class="opcion-sub">Dos cajas separadas → reset de la ONT 21 segundos</span>
    </button>
    ${noCooperaBtn('Reset equipo')}
  </div>`;
  return'';
}

function pushTrail(id,resp){
  const p=pasos[id];
  const lbl=p.pregunta.length>60?p.pregunta.substring(0,60)+'…':p.pregunta;
  S.historialPasos.push({pasoId:id,trailLength:S.trail.length});
  S.trail.push({paso:numV(id),label:lbl,respuesta:resp});
  renderTrail();
}

function responder(id,resp){
  const p=pasos[id];
  if(resp==='si'&&p.onSi)p.onSi();
  if(resp==='no'&&p.onNo)p.onNo();
  pushTrail(id,resp);
  const sig=resp==='si'?p.si:resp==='no'?p.no:p.ok;
  navegarA(sig);
}

function responderOpc(id,etiqueta,siguiente){
  S.historialPasos.push({pasoId:id,trailLength:S.trail.length});
  S.trail.push({paso:numV(id),label:etiqueta,respuesta:'ok'});
  renderTrail();
  if(typeof siguiente==='number'||typeof siguiente==='string')renderPaso(siguiente);
}

function responderLineaFijaSi(id){
  // Mostrar campo para anotar el número alternativo
  document.getElementById('campo-tel-alternativo').style.display='block';
  document.getElementById('tel-alternativo').focus();
}

function responderLineaFijaNo(id){
  S.historialPasos.push({pasoId:id,trailLength:S.trail.length});
  S.trail.push({paso:numV(id),label:'Sin número alternativo — pruebas remotas',respuesta:'no'});
  renderTrail();
  renderPaso(8);
}

function samDirectoLineaFija(id){
  S.historialPasos.push({pasoId:id,trailLength:S.trail.length});
  S.trail.push({paso:numV(id),label:'Cliente exige SAM directo — informado de posible coste',respuesta:'no'});
  renderTrail();
  samClienteExige();
}

function samClienteExige(){
  S.resultado='sam';S.motivoFin='sam_cliente_exige_linea_fija';
  document.getElementById('progress-fill').style.width='100%';
  document.getElementById('step-counter').textContent='✓';
  showScreen('screen-result');
  document.getElementById('screen-result').innerHTML=`
    <div class="result-card result-sam">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap;">
        <div style="background:rgba(240,82,82,.12);border:1px solid rgba(240,82,82,.3);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--red);letter-spacing:.1em;">APERTURA SAM</div>
        <div style="background:rgba(245,166,35,.12);border:1px solid rgba(245,166,35,.3);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--amber);letter-spacing:.1em;">CLIENTE INSISTE / LÍNEA FIJA</div>
      </div>
      <div class="result-title">SAM — Apertura por insistencia del cliente</div>
      <div class="result-desc">
        El cliente llama desde la línea afectada y exige apertura de SAM sin facilitar número alternativo ni permitir pruebas de diagnóstico.<br><br>
        <div style="background:rgba(245,166,35,.08);border:1px solid rgba(245,166,35,.3);border-left:4px solid var(--amber);border-radius:8px;padding:12px 14px;margin:10px 0;">
          <div style="font-family:var(--mono);font-size:10px;font-weight:700;color:var(--amber);margin-bottom:5px;letter-spacing:.06em;">⚠ INFORMAR AL CLIENTE ANTES DE ABRIR SAM</div>
          <div style="font-size:13px;color:#f0c87a;line-height:1.6;">Si el técnico asignado valida que la incidencia <strong>no pertenece a Movistar</strong>, se generará un cargo adicional en la facturación. El cliente ha sido informado.</div>
        </div>
      </div>
      <div class="result-actions">
        <button class="btn-result amber" onclick="generarSpeechAvisoCoste()">◎ Speech de aviso de coste al cliente</button>
        <div id="speech-aviso-coste-out" style="display:none;margin-top:8px"></div>
        <button class="btn-result primary" onclick="abrirModal()" style="margin-top:4px">Introducir datos de contacto y abrir SAM →</button>
        ${S.historialPasos.length>0?`<button class="btn-result muted" onclick="retroceder()">← Retroceder</button>`:''}
      </div>
    </div>`;
}

function samLineaFijaReregister(){
  S.historialPasos.push({pasoId:9,trailLength:S.trail.length});
  S.trail.push({paso:numV(9),label:'Re-register NO ejecutado — línea fija afectada, cortaría la llamada',respuesta:'no'});
  renderTrail();
  S.resultado='sam';S.motivoFin='no_sincroniza_linea_fija_sin_pruebas';
  document.getElementById('progress-fill').style.width='100%';
  document.getElementById('step-counter').textContent='✓';
  showScreen('screen-result');
  document.getElementById('screen-result').innerHTML=`
    <div class="result-card result-sam">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap;">
        <div style="background:rgba(240,82,82,.12);border:1px solid rgba(240,82,82,.3);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--red);letter-spacing:.1em;">APERTURA SAM</div>
        <div style="background:rgba(245,166,35,.12);border:1px solid rgba(245,166,35,.3);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--amber);letter-spacing:.1em;">LÍNEA FIJA — SIN PRUEBAS POSIBLES</div>
      </div>
      <div class="result-title">Apertura SAM — Línea fija afectada</div>
      <div class="result-desc">
        El cliente llama desde la línea fija afectada y no ha podido facilitar número alternativo. No es posible ejecutar ninguna prueba de sincronismo ni reinicio sin cortar la comunicación.<br><br>
        <div style="background:rgba(240,82,82,.07);border:1px solid rgba(240,82,82,.25);border-left:4px solid var(--red);border-radius:8px;padding:12px 14px;margin:10px 0;">
          <div style="font-family:var(--mono);font-size:10px;font-weight:700;color:var(--red);margin-bottom:5px;letter-spacing:.06em;">PRUEBAS NO REALIZADAS</div>
          <div style="font-size:13px;color:#f0a0a0;line-height:1.6;">Prueba de sincronismo, reinicio eléctrico y reset de fábrica <strong>no ejecutados</strong> — el cliente está llamando desde la misma línea afectada y cualquier intervención cortaría la llamada.</div>
        </div>
      </div>
      <div class="result-actions">
        <button class="btn-result primary" onclick="abrirModal()">Introducir datos de contacto y abrir SAM →</button>
        ${S.historialPasos.length>0?`<button class="btn-result muted" onclick="retroceder()">← Retroceder</button>`:''}
      </div>
    </div>`;
}

function confirmarTelAlternativo(id){
  const tel=document.getElementById('tel-alternativo').value.trim();
  if(!tel){document.getElementById('tel-alternativo').style.borderColor='var(--red)';return;}
  S.telAlternativo=tel;
  S.historialPasos.push({pasoId:id,trailLength:S.trail.length});
  S.trail.push({paso:numV(id),label:`Número alternativo anotado: ${tel}`,respuesta:'si'});
  renderTrail();
  cerrarLlamadaContacto(tel);
}

function cerrarLlamadaContacto(tel){
  S.resultado='gestion_contacto';S.motivoFin='linea_fija_devolver_llamada';
  document.getElementById('progress-fill').style.width='100%';
  document.getElementById('step-counter').textContent='✓';
  showScreen('screen-result');
  document.getElementById('screen-result').innerHTML=`
    <div class="result-card" style="background:rgba(52,212,192,.07);border-color:rgba(52,212,192,.3);max-width:580px;">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;">
        <div style="background:rgba(52,212,192,.15);border:1px solid rgba(52,212,192,.4);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--teal);letter-spacing:.1em;">GESTIÓN PENDIENTE</div>
        <div style="background:rgba(245,166,35,.12);border:1px solid rgba(245,166,35,.3);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--amber);letter-spacing:.1em;">DEVOLVER LLAMADA</div>
      </div>
      <div class="result-title" style="color:var(--teal);">Devolución de llamada programada</div>
      <div class="result-desc">
        El cliente llama desde la línea afectada. Se ha anotado el número alternativo para contactarle y realizar las pruebas directamente en el router.<br><br>
        <div style="background:var(--surface2);border:1px solid var(--border2);border-radius:8px;padding:12px 16px;margin:12px 0;font-family:var(--mono);">
          <div style="font-size:9px;color:var(--text3);letter-spacing:.08em;text-transform:uppercase;margin-bottom:6px;">Número de contacto anotado</div>
          <div style="font-size:18px;font-weight:700;color:var(--teal);">${tel}</div>
        </div>
        <strong style="color:var(--amber);">Próximos pasos:</strong> Generar tipificación, cerrar la llamada actual con speech adecuado y devolver la llamada al número indicado para realizar las pruebas en el router.
      </div>
      <div class="result-actions">
        <button class="btn-result primary" onclick="generarTipificacion()">Generar tipificación →</button>
        <button class="btn-result amber" onclick="generarSpeechCierreContacto()">◎ Speech de cierre con devolución</button>
        <div id="speech-cierre-contacto-out" style="display:none;margin-top:8px"></div>
        <button class="btn-result muted" onclick="nuevaGestion()">← Nueva gestión</button>
      </div>
    </div>`;
}

function navegarA(sig){
  if(typeof sig==='string'){
    if(sig.startsWith('sam:'))terminar('sam',sig.split(':')[1]);
    else if(sig.startsWith('resuelto:'))terminar('resuelto',sig.split(':')[1]);
    else if(sig.startsWith('info:'))terminar('info',sig.split(':')[1]);
    else if(sig.startsWith('comercial:'))terminarComercial(sig.split(':')[1]);
    else renderPaso(sig);
  } else renderPaso(sig);
}

function retroceder(){
  if(!S.historialPasos.length)return;
  const ant=S.historialPasos.pop();
  S.trail=S.trail.slice(0,ant.trailLength);
  S.resultado='';S.motivoFin='';
  renderTrail();renderPaso(ant.pasoId);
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

function terminar(tipo,motivo){
  S.resultado=tipo;S.motivoFin=motivo;
  S.trail.push({paso:'→',label:tipo==='sam'?`SAM · ${motivoLabels[motivo]||motivo}`:tipo==='resuelto'?`Resuelto · ${motivoLabels[motivo]||motivo}`:`Info · ${motivoLabels[motivo]||motivo}`,respuesta:tipo==='sam'?'no':tipo==='resuelto'?'si':'ok'});
  renderTrail();
  document.getElementById('progress-fill').style.width='100%';
  document.getElementById('step-counter').textContent='✓';
  const retH=S.historialPasos.length>0?`<button class="btn-result muted" onclick="retroceder()">← Retroceder</button>`:'';
  showScreen('screen-result');
  if(tipo==='sam'){
    document.getElementById('screen-result').innerHTML=`<div class="result-card result-sam"><div class="result-title">Apertura SAM</div><div class="result-desc">${motivoLabels[motivo]||motivo}</div><div class="result-actions"><button class="btn-result primary" onclick="abrirModal()">Introducir datos de contacto →</button>${retH}</div></div>`;
  } else if(tipo==='resuelto'){
    document.getElementById('screen-result').innerHTML=`<div class="result-card result-ok"><div class="result-title">Incidencia resuelta ✓</div><div class="result-desc">${motivoLabels[motivo]||motivo}</div><div class="result-actions"><button class="btn-result primary" onclick="generarTipificacion()">Generar tipificación →</button><button class="btn-result amber" onclick="generarSpeechCierre()">◎ Speech de cierre + encuesta</button><div id="speech-cierre-out" style="display:none;margin-top:8px"></div>${retH}</div></div>`;
  } else {
    document.getElementById('screen-result').innerHTML=`<div class="result-card result-info"><div class="result-title">Informar al cliente</div><div class="result-desc">${motivoLabels[motivo]||motivo}</div><div class="result-actions"><button class="btn-result primary" onclick="generarTipificacion()">Generar tipificación →</button><button class="btn-result amber" onclick="generarSpeechMasiva()">◎ Speech para el cliente</button><div id="speech-masiva-out" style="display:none;margin-top:8px"></div>${retH}</div></div>`;
  }
}

function terminarComercial(motivo){
  S.resultado='comercial';S.motivoFin=motivo;
  S.trail.push({paso:'→',label:`Comercial · ${motivoLabels[motivo]||motivo}`,respuesta:'ok'});
  renderTrail();
  document.getElementById('progress-fill').style.width='100%';document.getElementById('step-counter').textContent='✓';
  showScreen('screen-result');
  const retH=S.historialPasos.length>0?`<button class="btn-result muted" onclick="retroceder()">← Retroceder</button>`:'';
  document.getElementById('screen-result').innerHTML=`<div class="result-card result-comercial"><div class="result-title">Derivar a Área Comercial</div><div class="result-desc">${motivoLabels[motivo]||motivo}</div><div class="result-actions"><button class="btn-result primary" onclick="generarTipificacionComercial()">Generar tipificación →</button><button class="btn-result amber" onclick="generarSpeechComercial()">◎ Speech para el cliente</button><div id="speech-comercial-out" style="display:none;margin-top:8px"></div>${retH}</div></div>`;
}

function terminarNoCoopera(pasoLabel){
  S.noCoopera=true;S.pasoNoCoopera=pasoLabel;S.resultado='sam';S.motivoFin='no_colabora_pruebas';
  S.trail.push({paso:'→',label:`SAM · Cliente no colabora (${pasoLabel})`,respuesta:'no'});
  renderTrail();
  document.getElementById('progress-fill').style.width='100%';document.getElementById('step-counter').textContent='✓';
  showScreen('screen-result');
  const retH=S.historialPasos.length>0?`<button class="btn-result muted" onclick="retroceder()">← Retroceder</button>`:'';
  document.getElementById('screen-result').innerHTML=`
    <div class="result-card result-sam">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
        <div style="background:rgba(245,166,35,.15);border:1px solid rgba(245,166,35,.4);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--amber);letter-spacing:.1em;">CLIENTE NO COLABORA</div>
        <div style="background:rgba(240,82,82,.12);border:1px solid rgba(240,82,82,.3);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--red);letter-spacing:.1em;">APERTURA SAM</div>
      </div>
      <div class="result-title">SAM — Cliente no colabora</div>
      <div class="result-desc">El cliente no ha podido o no ha querido realizar las pruebas de diagnóstico. Se procede con apertura de SAM.<br><br><strong style="color:var(--amber)">⚠ AVISO IMPORTANTE:</strong> Si el técnico asignado valida que la incidencia no pertenece a Movistar, se generará un cargo en la facturación del cliente. Debe quedar registrado en la tipificación.</div>
      <div class="result-actions"><button class="btn-result primary" onclick="abrirModal()">Introducir datos de contacto →</button>${retH}</div>
    </div>`;
}

function abrirModal(){document.getElementById('modal-sam').classList.remove('hidden');}
function cerrarModal(){document.getElementById('modal-sam').classList.add('hidden');}
function toggleHorario(v){document.getElementById('horario-fields').classList.toggle('hidden',!v);}
function confirmarSAM(){
  const tel=document.getElementById('tel-contacto').value.trim();
  const fld=document.getElementById('f-tel');
  if(!tel){fld.classList.add('has-error');document.getElementById('tel-contacto').classList.add('error');return;}
  fld.classList.remove('has-error');document.getElementById('tel-contacto').classList.remove('error');
  S.telContacto=tel;
  const ha=document.getElementById('toggle-horario').checked;
  S.horaDesde=ha?document.getElementById('hora-desde').value:'';
  S.horaHasta=ha?document.getElementById('hora-hasta').value:'';
  cerrarModal();generarTipificacion();
  setTimeout(()=>generarSpeechSAM(),300);
  setTimeout(()=>generarSpeechEncuesta('sam'),900);
}

function mostrarTipif(){
  showScreen('screen-tipif');
  document.getElementById('screen-tipif').innerHTML=`<div class="tipif-card"><div class="tipif-hdr"><span class="tipif-label">AI AGENT · FTTH · RAG SUPABASE</span><button class="btn-copy-tipif" id="btn-copy-tipif" onclick="copiarTipif()">Copiar</button></div><div class="tipif-body" id="tipif-body"><div class="loading-row"><div class="spinner"></div>Generando tipificación...</div></div></div><div class="speeches-post" id="speeches-post"></div><button class="btn-nueva" onclick="nuevaGestion()">← Nueva gestión</button>`;
}

function payloadCtx(){return{recorrido:S.trail.filter(t=>t.paso!=='→').map(t=>`${t.label}: ${t.respuesta.toUpperCase()}`).join(' | ')};}

async function generarTipificacion(){
  mostrarTipif();
  const equipo=S.equipoIntegrado===true?'FTTH HGU integrado':S.equipoIntegrado===false?'FTTH ONT + router independientes':'FTTH';
  const gponStr=S.estadoGPON?`GPON y OLT en estado ${S.estadoGPON.toUpperCase()}.`:'';
  const autofindStr=S.estadoAutofind==='si'?'ONT en estado AUTOFIND.':S.estadoAutofind==='no'?'ONT sin autofind.':'';
  const obligatorios=S.resultado==='info'&&S.motivoFin==='masiva'?'Afectación activa en zona confirmada':'Sin incidencias masivas en zona / Sin órdenes pendientes / Sin línea en baja';
  const res=S.resultado==='sam'?`APERTURA SAM: ${motivoLabels[S.motivoFin]||S.motivoFin}`:S.resultado==='resuelto'?`RESUELTA: ${motivoLabels[S.motivoFin]||S.motivoFin}`:S.resultado==='gestion_contacto'?`GESTIÓN PENDIENTE — DEVOLUCIÓN DE LLAMADA: Se ha anotado número alternativo ${S.telAlternativo} para contactar al cliente y realizar pruebas en el router. Cliente llama desde línea fija afectada`:`INFO/AFECTACIÓN: ${motivoLabels[S.motivoFin]||S.motivoFin}`;
  const extra=S.resultado==='info'&&S.motivoFin==='masiva'?' / Noprocede@masiva':'';
  const contacto=S.telContacto?` / Contacto: ${S.telContacto}`+(S.horaDesde&&S.horaHasta?` · Disponibilidad: ${S.horaDesde}–${S.horaHasta}`:''):'';
  const ctx=payloadCtx();
  const noCooperaStr=S.noCoopera?`IMPORTANTE: El cliente se negó a realizar las pruebas en el paso "${S.pasoNoCoopera}". Incluir que el cliente no colaboró y que si el técnico valida que la incidencia no pertenece a Movistar se generará cargo en facturación.`:'';
  const prompt=`Tipificación SAM FTTH Movistar — NO SINCRONIZA. Texto corrido con " / ". Sin etiquetas ni título. Empieza con nombre del cliente.\nDATOS: ${S.nombre} / CIF ${S.cif} / Línea sin sincronismo / ${equipo} / ${obligatorios} / ${gponStr} ${autofindStr}\nDIAGNÓSTICO: ${ctx.recorrido}\nRESULTADO: ${res}${contacto}${extra}\n${noCooperaStr}\nREGLAS: Máximo 3 frases. Terminología FTTH (ONT, GPON, OLT, HGU). Re-register → escribir solo "prueba interna de sincronismo" nunca la herramienta. Sin Magia/HDM/INTI. Tercera persona formal. Si cliente no cooperó, mencionarlo explícitamente.`;
  try{const txt=await callAI(prompt,600);document.getElementById('tipif-body').textContent=txt;}
  catch(e){document.getElementById('tipif-body').textContent=`Error: ${e.message}`;}
}

async function generarTipificacionComercial(){
  mostrarTipif();
  const motDesc=S.motivoFin==='linea_en_baja'?'Línea en estado de baja o suspensión':'Orden pendiente o incidencia abierta requiere gestión comercial';
  const prompt=`Tipificación derivación Comercial Movistar FTTH No sincroniza. Texto corrido " / ". Sin etiquetas.\n${S.nombre} / CIF ${S.cif} / Línea FTTH ${S.linea} / Sin sincronismo / ${motDesc} / Sin masivas en zona / Noprocede@Cex`;
  try{const txt=await callAI(prompt,400);document.getElementById('tipif-body').textContent=txt;}
  catch(e){document.getElementById('tipif-body').textContent=`Error: ${e.message}`;}
}

function copiarTipif(){const el=document.getElementById('tipif-body');if(!el)return;navigator.clipboard.writeText(el.textContent).then(()=>{const b=document.getElementById('btn-copy-tipif');b.textContent='¡Copiado!';b.classList.add('copied');setTimeout(()=>{b.textContent='Copiar';b.classList.remove('copied');},2000);});}

function showSpeechIn(elId,texto,regenFn){const el=document.getElementById(elId);if(!el)return;const uid=elId.replace(/[^a-z0-9]/gi,'_');el.style.display='block';el.innerHTML=`<div class="speech-output" id="st_${uid}">${texto}</div><div class="speech-actions"><button class="speech-action-btn" id="sc_${uid}" onclick="cpSpeech('st_${uid}','sc_${uid}')">Copiar texto</button><button class="speech-action-btn" onclick="${regenFn}">↺ Regenerar</button></div>`;}
function cpSpeech(tId,bId){const el=document.getElementById(tId);if(!el)return;navigator.clipboard.writeText(el.textContent).then(()=>{const b=document.getElementById(bId);b.textContent='¡Copiado!';b.classList.add('copied');setTimeout(()=>{b.textContent='Copiar texto';b.classList.remove('copied');},2000);});}
function loadingInSpeech(elId){const el=document.getElementById(elId);if(!el)return;el.style.display='block';el.innerHTML=`<div class="speech-output"><div class="loading-row"><div class="spinner"></div>Generando speech...</div></div>`;}

async function generarSpeechPaso(pasoId){
  const elId=`so-${pasoId}`;loadingInSpeech(elId);
  const p=pasos[pasoId];
  const ctx=S.trail.length>0?S.trail.map(t=>`${t.label}: ${t.respuesta.toUpperCase()}`).join(' | '):'Inicio.';
  const prompt=`Speech agente Movistar — cliente empresarial FTTH No sincroniza.\nCLIENTE: ${S.nombre} | Línea: ${S.linea}\nCONTEXTO: ${ctx}\nPASO: "${p.pregunta}"\nNOTA: ${p.hint}\nREGLAS OBLIGATORIAS:\n- Sin saludo inicial.\n- Siempre "router", nunca ONT/cajita/aparato/dispositivo.\n- Sin diminutivos.\n- Re-register → "voy a realizar una prueba de sincronismo desde nuestros sistemas, tardará aproximadamente 1 minuto".\n- Reinicio eléctrico → "desenchufe el cable de alimentación del router de la toma de corriente, espere 15 segundos, vuelva a enchufarlo y espere 1 minuto completo".\n- Reset fábrica HGU → "localice el orificio marcado como Reset en la parte trasera del router, presione con un objeto fino durante 15 segundos".\n- Reset ONT → "localice el orificio Reset en la caja pequeña donde conecta el cable de fibra, presione durante 21 segundos".\n- NUNCA decir masiva → "afectación en la zona".\n- Tono formal empático. Cliente empresarial.\n- Si es pregunta: terminar con la pregunta.\n- Máximo 3 frases. Solo el texto a decir.`;
  try{const txt=await callAI(prompt,350);showSpeechIn(elId,txt,`generarSpeechPaso('${pasoId}')`);}
  catch(e){const el=document.getElementById(elId);if(el)el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechSAM(){
  const cont=document.getElementById('speeches-post');if(!cont)return;
  const blkViejo=document.getElementById('blk-sam');if(blkViejo)blkViejo.remove();
  const blk=document.createElement('div');blk.id='blk-sam';
  blk.innerHTML=`<div class="tipif-card"><div class="tipif-hdr"><span class="tipif-label">SPEECH · APERTURA SAM</span><button class="btn-copy-tipif" onclick="generarSpeechSAM()">↺ Regenerar</button></div><div class="tipif-body" id="body-sam"><div class="loading-row"><div class="spinner"></div>Generando...</div></div></div>`;
  cont.appendChild(blk);
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const bodySam=document.getElementById('body-sam');if(!bodySam)return;
  const horario=S.horaDesde&&S.horaHasta?`entre las ${S.horaDesde} y las ${S.horaHasta}`:'en el plazo acordado';
  const noCoopStr=S.noCoopera?' El cliente no colaboró con las pruebas. Si el técnico valida que la incidencia no es de Movistar, podría generarse cargo en facturación.':'';
  const prompt=`Speech apertura SAM — agente Movistar cliente empresarial FTTH No sincroniza.\nCLIENTE: ${S.nombre} | Tel: ${S.telContacto} | Disponibilidad: ${horario}${noCoopStr}\nIncluir: 1) Apertura incidencia "código XXXXXXXX" 2) Técnico en primeras 24h (máx 48h) 3) No realizar configuraciones manuales hasta visita 4) Empatía 5) "¿Desea alguna otra consulta?"\nREGLAS: Sin saludo. Formal empático. Sin tecnicismos. Máximo 4-5 frases.`;
  try{const txt=await callAI(prompt,450);bodySam.textContent=txt;}
  catch(e){bodySam.textContent=`Error: ${e.message}`;}
}

async function generarSpeechEncuesta(tipoForzado){
  const cont=document.getElementById('speeches-post');if(!cont)return;
  const blkViejo=document.getElementById('blk-encuesta');if(blkViejo)blkViejo.remove();
  const blk=document.createElement('div');blk.id='blk-encuesta';
  blk.innerHTML=`<div class="tipif-card"><div class="tipif-hdr"><span class="tipif-label">SPEECH · ENCUESTA DE SATISFACCIÓN</span><button class="btn-copy-tipif" onclick="generarSpeechEncuesta('${tipoForzado||S.resultado}')">↺ Regenerar</button></div><div class="tipif-body" id="body-encuesta"><div class="loading-row"><div class="spinner"></div>Generando...</div></div></div>`;
  cont.appendChild(blk);
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const bodyEl=document.getElementById('body-encuesta');if(!bodyEl)return;
  const tipo=tipoForzado||S.resultado;
  const ctx=tipo==='resuelto'?'Incidencia de sincronismo resuelta.':tipo==='sam'?'SAM abierta para visita técnica.':'Cliente informado.';
  const prompt=`Speech cierre + encuesta — agente Movistar.\nCLIENTE: ${S.nombre} | CONTEXTO: ${ctx}\nIncluir: 1) Solicitar correo para encuesta 2) "recibirá encuesta del remitente Calidad, primera pregunta valorará mi atención, escala 1 al 5, su valoración es muy importante" 3) "¿Desea alguna otra consulta? Gracias por su llamada, buenos días/tardes."\nREGLAS: Sin saludo. Cálido profesional. Máximo 4 frases.`;
  try{const txt=await callAI(prompt,400);bodyEl.textContent=txt;}
  catch(e){bodyEl.textContent=`Error: ${e.message}`;}
}

async function generarSpeechCierre(){
  const el=document.getElementById('speech-cierre-out');if(!el)return;
  loadingInSpeech('speech-cierre-out');generarTipificacion();
  setTimeout(()=>generarSpeechEncuesta('resuelto'),900);
  const prompt=`Speech confirmación resolución FTTH No sincroniza — agente Movistar.\nCLIENTE: ${S.nombre}. Confirmar que el router ha recuperado el sincronismo y el servicio está restablecido.\nREGLAS: Sin saludo. Cálido profesional. Máximo 2 frases.`;
  try{const txt=await callAI(prompt,200);showSpeechIn('speech-cierre-out',txt,'generarSpeechCierre()');}
  catch(e){el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechCierreContacto(){
  const el=document.getElementById('speech-cierre-contacto-out');if(!el)return;
  loadingInSpeech('speech-cierre-contacto-out');
  const prompt=`Speech cierre de llamada para devolver llamada — agente Movistar FTTH.\nCLIENTE: ${S.nombre} | Línea: ${S.linea} | Número alternativo anotado: ${S.telAlternativo}\nSITUACIÓN: El cliente llama desde la línea fija que tiene sin servicio. Para realizar las pruebas en el router (reinicio, reset) necesitamos que no esté usando la línea. Le hemos pedido un número alternativo.\nIncluir: 1) Explicar que para realizar las pruebas necesitamos que la línea quede libre 2) Confirmar que le llamaremos en breve al número alternativo facilitado 3) Agradecimiento y despedida cordial.\nREGLAS: Sin saludo. Formal empático. Sin tecnicismos. Máximo 3 frases. Solo el texto a decir.`;
  try{const txt=await callAI(prompt,300);showSpeechIn('speech-cierre-contacto-out',txt,'generarSpeechCierreContacto()');}
  catch(e){el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechAvisoCoste(){
  const el=document.getElementById('speech-aviso-coste-out');if(!el)return;
  loadingInSpeech('speech-aviso-coste-out');
  const prompt=`Speech aviso coste adicional — agente Movistar FTTH No sincroniza.\nCLIENTE: ${S.nombre} | Línea: ${S.linea}\nSITUACIÓN: El cliente llama desde la línea fija afectada y exige SAM sin pruebas. Informarle del posible coste.\nIncluir: 1) Se abre incidencia con visita técnica 2) Si el técnico valida que la incidencia no pertenece a Movistar se generará cargo adicional en facturación 3) Preguntar si desea continuar.\nREGLAS: Sin saludo. Formal empático. No amenazante. Sin tecnicismos. Máximo 4 frases.`;
  try{const txt=await callAI(prompt,350);showSpeechIn('speech-aviso-coste-out',txt,'generarSpeechAvisoCoste()');}
  catch(e){el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechMasiva(){
  const el=document.getElementById('speech-masiva-out');if(!el)return;loadingInSpeech('speech-masiva-out');
  const prompt=`Speech afectación zona — agente Movistar.\nCLIENTE: ${S.nombre}. NUNCA decir masiva. Usar "afectación en la zona / incidencia general en el área". Equipo técnico trabaja en ello. Sin tiempos concretos. El cliente no necesita hacer nada. Formal empático. Máximo 3 frases.`;
  try{const txt=await callAI(prompt,300);showSpeechIn('speech-masiva-out',txt,'generarSpeechMasiva()');}
  catch(e){el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechComercial(){
  const el=document.getElementById('speech-comercial-out');if(!el)return;loadingInSpeech('speech-comercial-out');
  const prompt=`Speech derivación Comercial — agente Movistar.\nCLIENTE: ${S.nombre}. Gestión pendiente → Área Comercial. Si pregunta motivo: "el Área Comercial le dará información". Número: 1489#2. Transferir. Sin saludo. Formal empático. Máximo 4 frases.`;
  try{const txt=await callAI(prompt,300);showSpeechIn('speech-comercial-out',txt,'generarSpeechComercial()');}
  catch(e){el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

function nuevaGestion(){
  Object.assign(S,{cif:'',nombre:'',linea:'',telContacto:'',horaDesde:'',horaHasta:'',esLineaFija:false,equipoIntegrado:null,telAlternativo:'',estadoGPON:'',estadoOLT:'',estadoAutofind:'',noCoopera:false,pasoNoCoopera:'',trail:[],historialPasos:[],resultado:'',motivoFin:''});
  ['cif','nombre','linea'].forEach(id=>document.getElementById(id).value='');
  ['f-cif','f-nombre','f-linea'].forEach(fid=>{const f=document.getElementById(fid);f.classList.remove('has-error');f.querySelector('input').classList.remove('error');});
  document.getElementById('tel-contacto').value='';
  document.getElementById('toggle-horario').checked=false;
  document.getElementById('horario-fields').classList.add('hidden');
  document.getElementById('hora-desde').value='09:00';
  document.getElementById('hora-hasta').value='14:00';
  document.getElementById('sidebar-client').classList.add('hidden');
  document.getElementById('sidebar-empty').classList.remove('hidden');
  document.getElementById('trail-list').classList.add('hidden');
  document.getElementById('trail-list').innerHTML='';
  document.getElementById('sidebar-count').classList.remove('visible');
  document.getElementById('h-client-name').classList.add('hidden');
  document.getElementById('progress-fill').style.width='0%';
  document.getElementById('step-counter').textContent='—';
  resetTimer();
  showScreen('screen-init');
}
