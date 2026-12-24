module.exports = async function () {
  // El servidor lo gestiona Nx (serve como dependencia del target e2e) o el
  // stack local; no se mata el puerto para no tumbar procesos ajenos a la prueba.
  console.log(globalThis.__TEARDOWN_MESSAGE__ ?? '\nTearing down...\n');
};
