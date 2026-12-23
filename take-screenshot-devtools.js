const axios = require('axios');

// Función para tomar una captura de pantalla usando Chrome DevTools Protocol
async function takeScreenshot() {
  try {
    // Obtener la lista de páginas desde el endpoint de depuración remota
    // nosemgrep: typescript.react.security.react-insecure-request.react-insecure-request -- CDP local de Chrome en 127.0.0.1 (solo desarrollo)
    const response = await axios.get('http://127.0.0.1:9222/json');
    const tabs = response.data;
    
    // Buscar una pestaña adecuada para tomar la captura
    let targetTab = tabs.find(tab => tab.type === 'page');
    
    if (!targetTab) {
      console.log('No se encontraron páginas abiertas en Chrome');
      return;
    }
    
    const webSocketDebuggerUrl = targetTab.webSocketDebuggerUrl;
    console.log('Conectando a:', webSocketDebuggerUrl);
    
    // Importar solo cuando sea necesario
    const WebSocket = (await import('ws')).default;
    
    // Conectar al websocket de DevTools
    const ws = new WebSocket(webSocketDebuggerUrl);
    
    // Esperar a que se establezca la conexión
    await new Promise(resolve => ws.on('open', resolve));
    
    // ID de mensaje para rastrear la solicitud
    let msgId = 1;
    
    // Promesa para manejar la respuesta
    const sendCommand = (method, params = {}) => {
      return new Promise((resolve, reject) => {
        const requestId = msgId++;
        const message = { id: requestId, method, params };
        
        // Escuchar la respuesta
        ws.once('message', (data) => {
          const response = JSON.parse(data);
          if (response.id === requestId) {
            if (response.result) {
              resolve(response.result);
            } else {
              reject(response.error || 'Unknown error');
            }
          }
        });
        
        ws.send(JSON.stringify(message));
      });
    };
    
    // Tomar captura de pantalla
    const screenshotResult = await sendCommand('Page.captureScreenshot', {
      format: 'png'
    });
    
    // Decodificar la imagen desde base64
    const fs = require('fs');
    const buffer = Buffer.from(screenshotResult.data, 'base64');
    
    // Guardar la imagen
    const filename = `screenshot-${Date.now()}.png`;
    fs.writeFileSync(filename, buffer);
    
    console.log(`Captura de pantalla guardada como: ${filename}`);
    
    // Cerrar la conexión
    ws.close();
  } catch (error) {
    console.error('Error al tomar la captura de pantalla:', error.message);
  }
}

// Ejecutar la función
takeScreenshot();