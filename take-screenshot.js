const puppeteer = require('puppeteer-core');
const fs = require('fs');

// Conectar a una instancia existente de Chrome con depuración remota habilitada
(async () => {
  try {
    // Conectarse al endpoint de depuración remota de Chrome
    const browser = await puppeteer.connect({
      browserURL: 'http://127.0.0.1:9222',
      defaultViewport: null
    });

    // Obtener páginas existentes o crear una nueva
    let page;
    const pages = await browser.pages();
    
    if (pages.length > 0) {
      page = pages[0]; // Usar la primera página disponible
    } else {
      page = await browser.newPage(); // Crear una nueva página si no hay ninguna
      await page.goto('https://www.example.com'); // Ir a una página de ejemplo
    }

    // Tomar captura de pantalla
    const screenshotPath = 'screenshot-from-mcp.png';
    await page.screenshot({ 
      path: screenshotPath,
      fullPage: true
    });

    console.log(`Captura de pantalla guardada en: ${screenshotPath}`);
    
    // Cerrar la conexión
    await browser.disconnect();
  } catch (error) {
    console.error('Error al tomar la captura de pantalla:', error);
  }
})();