import { registerHooks } from 'node:module';

// Stub de 'server-only' solo para el entorno de verificación con Node puro.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') {
      return {
        shortCircuit: true,
        format: 'module',
        url: 'data:text/javascript;charset=utf-8,export default {}%3B',
      };
    }
    return nextResolve(specifier, context);
  },
});
