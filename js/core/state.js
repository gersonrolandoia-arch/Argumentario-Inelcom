/* ── CORE · STATE · Estado global compartido ── */
/* Expuesto en window.AppState (no usado directamente — cada flow define su propio S) */
/* Este archivo existe como referencia de la estructura del objeto S */

(function(){
  // Estado base compartido por los flows diagnósticos
  // Cada flow define su propio const S = { ... } localmente
  // Este módulo no tiene uso en runtime — es documentación de estructura

  window.AppState = {
    // Crear un estado fresco para un flow
    create: function(extra){
      const base = {
        cif:'', nombre:'', linea:'',
        trail:[], historialPasos:[],
        resultado:'', motivoFin:''
      };
      return Object.assign({}, base, extra || {});
    }
  };
})();
