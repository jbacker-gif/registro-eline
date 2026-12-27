// Soporte para la prueba de reglas en Node, no para medir impresión.
require.extensions['.css'] = () => {}
global.document = {
  createElement: () => ({
    getContext: () => ({ measureText: (texto) => ({ width: texto.length * 17 }) }),
  }),
}
