# AGENTS – playbook for coding assistants
Guía de referencia para cualquiera que tenga que tocar este repo estático,
manteniendo los flujos de diagnóstico y la lambda de Anthropic alineados.

## Quick start (no hay build)
- Cloná el repo y trabajá directo desde la raíz; no existe `package.json` ni
  tooling de bundlers.
- Para servir localmente usá `npx serve .` o cualquier static server simple;
  si necesitás headers dinámicos, `vercel dev` respeta la estructura serverless.
- No hay paso de build ni transpile: editás HTML/CSS/JS plano y recargás.
- Deploy oficial via Vercel (target Node 18); asegurate de que `api/ai.js`
  siga siendo una función serverless.
- No corras comandos fantasma: `npm test`, `npm run build` y similares NO existen.
- Lanza los servers con variables `ANTHROPIC_API_KEY`, `USE_ANTHROPIC`, `N8N_URL`
  seteadas antes de levantar `vercel dev` si necesitás simular los toggles.

### Comandos útiles
```bash
npx serve .

vercel dev
```

## Test strategy (100% manual)
- Declarado explícitamente: **No automated tests** y no hay runner único.
- Cada flujo se valida navegando a su HTML (`index.html`, `ftth-*`, `movil-*`).
- Usá DevTools para inspeccionar storage, network y ramas condicionales.
- Simulá errores desconectando red, cambiando toggles o mockeando respuestas de
  `api/ai.js` directamente en el código cuando haga falta.
- Para una “single test run”: elige la página específica, borra `localStorage`,
  refrescá y seguí el árbol de diagnosis completo verificando textos y assets.
- Documentá en PR qué escenarios manuales tocaste; es la única evidencia.
- Las regresiones se detectan por comparación visual y seguimiento de logs en
  consola; guardá capturas si encontrás desvíos.

## Stack overview & architecture
- Cuatro rutas HTML sirven los flujos FTTH y móvil, todos con CSS inline y
  Google Fonts; no hay SPA tooling, sólo DOM imperativo.
- `img/` aloja todos los recursos gráficos esperados; mantené la estructura y
  usa rutas relativas sin CDN.
- JS embebido usa objetos planos para estado y `localStorage` para feedback o
  persistir decisiones del usuario.
- No existe router; cada página resuelve su árbol de diagnóstico autónomo.
- Backend único: `api/ai.js` (Vercel) que hace fetch contra Anthropic y puede
  alternar contra un webhook `N8N_URL` cuando `USE_ANTHROPIC=false`.
- Flujo de data: páginas llaman a `callAI` -> serverless -> Anthropic/n8n ->
  respuesta estructurada en JSON -> UI actualiza el árbol.
- Variables críticas: `ANTHROPIC_API_KEY`, `USE_ANTHROPIC`, `N8N_URL`; Node 18
  mínimo requerido por la función.
- No hay capas intermedias ni ORM; todo es fetch con `try/catch` y manejo de
  errores estrictamente JSON.

## Style & conventions
- HTML semántico, secciones claras para hero, diagnóstico, acciones y feedback.
- CSS: variables en `:root`, media queries móviles, cero frameworks; repetí los
  tokens existentes antes de inventar nuevos.
- Tipografías vía Google Fonts inyectadas en cada HTML; mantené consistencia.
- JS en camelCase con verbos españoles descriptivos (`iniciarDiagnostico`,
  `registrarRespuesta`), sin clases ni frameworks.
- Estado en objetos planos, preferentemente agrupado por flujo (FTTH, móvil);
  evita mutaciones implícitas.
- `callAI` y cualquier fetch deben envolver `try/catch`, loggear con `console` y
  devolver objetos `{ ok, data, error }` con mensajes legibles.
- Errores expuestos al usuario van en español y con fallback amigable.
- Logs debug se habilitan momentáneamente, luego se limpian; recordá remover
  trazas sensibles antes de mergear.
- Assets nuevos deben documentarse en el mapa de rutas y optimizarse manualmente
  (nada de pipelines automáticas).
- Layout responsive usando flex/grid mínimos; validá en móviles reales cuando
  sea posible.

## API / serverless specifics
- `api/ai.js` usa Node 18+, fetch nativo y la API de Anthropic; no hay SDK.
- Espera `ANTHROPIC_API_KEY` por env; nunca hardcodees valores en repo.
- `USE_ANTHROPIC` conmuta entre llamar a Anthropic directo o reenviar al flujo
  de `N8N_URL`; verificá ambos antes de subir cambios.
- Manejo de CORS lo da Vercel; si necesitás headers extra, agrégalos manualmente
  en la respuesta JSON.
- Las peticiones devuelven JSON estructurado (`{ result, metadata, error }`),
  mantené el shape y documentá campos nuevos.
- Incluí `retry`/`timeout` básicos si tocás el fetch; nada de librerías extras.
- Para debugging local sin Anthropic podés mockear la respuesta en caliente o
  setear `USE_ANTHROPIC=false` + exponer un endpoint dev en `n8n`.
- Registro de feedback via `localStorage` sincroniza con la UI; no lo toques sin
  actualizar instrucciones en esta guía.

## Cursor / Copilot status
- `No Cursor/Copilot rules present` actualmente; si en el futuro agregamos
  snippets/guardrails, documentalo acá inmediatamente.
- Los agentes deben verificar periódicamente si apareció `.cursor/rules` o
  `.github/copilot-instructions`; mientras no existan, seguí esta guía.

## Contribution checklist
- [ ] Confirmá qué flujo (FTTH no sincroniza, FTTH no navega, móvil sin voz,
      etc.) editás y replicá naming en español.
- [ ] Actualizá assets en `img/` y registrá la ruta utilizada dentro del HTML.
- [ ] Revisá `:root` para ver si el token ya existe antes de agregar otro.
- [ ] Probá ambos toggles (`USE_ANTHROPIC`, `N8N_URL`) y documentá los resultados.
- [ ] Validá manualmente en desktop + mobile, borrando `localStorage` entre
      pruebas para evitar estados sucios.
- [ ] Revisa que los fetch tengan `try/catch`, mensajes claros y estructura JSON
      consistente con lo existente.
- [ ] Controlá que `localStorage` sólo guarde feedback esperado; no metas PII.
- [ ] Asegurate de que cada rama del árbol de diagnóstico tiene copy español y
      assets correctos.
- [ ] Ejecutá `npx serve .` o `vercel dev` y navegá todas las páginas tocadas
      antes de abrir PR.
- [ ] Documentá en el PR qué escenarios manuales cubriste y cualquier toggle
      utilizado.

## Manual verification steps recomendados
- FTTH no sincroniza: seguí el árbol hasta la rama final, confirmando iconos y
  textos guía.
- FTTH no navega: fuerza errores de conectividad para ver mensajes fallback.
- Móvil sin voz: cambia entre SIMs, verifica que el flujo muestre pasos de prueba
  de señal.
- Index landing: chequeá que los accesos a los flujos mantengan estilos y
  respuestas.
- LocalStorage: borralo entre escenarios (`Application > Storage`) para validar
  onboarding fresco.
- API responses: inspeccioná el payload en Network, confirma que los campos
  extra tengan default UI.
- Anthropic key: con toggles activos, verifica que la llamada real tenga header
  `x-api-key` y redacte prompt según expectativas.
- N8N fallback: poné `USE_ANTHROPIC=false`, apunta `N8N_URL` a un mock y valida
  que el UI interprete la respuesta sin romper estilos.
- Assets: carga cada imagen nueva manualmente para asegurarte de que la ruta sea
  relativa y de que no haya 404.
- Responsiveness: usa DevTools para viewport 320px–768px y asegura que no haya
  scroll horizontal.

## Recursos mentales
- Recordá que esto es HTML/JS plano: cualquier tendencia a meter frameworks
  rompen el scope; mantené la simplicidad.
- Las decisiones deben documentarse acá mismo o en PRs; no existe wiki externa.
- Siempre preferí comprensión del árbol de diagnosis antes de codear: entendé
  la historia FTTH/móvil, luego tocá el DOM; primero fundamentos, después código.

## FAQ rápida
- ¿Puedo añadir tooling nuevo? Sólo si justificás el costo y lo documentás acá;
  default absoluto es cero tooling.
- ¿Qué pasa si necesito datos sample? Mockealos inline, nunca expongas PII ni
  claves reales en el repo.
- ¿Se aceptan frameworks CSS? No. Replicá los tokens existentes o definí nuevos
  en `:root`, manteniendo responsividad manual.
