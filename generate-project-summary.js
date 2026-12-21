const fs = require('fs');
const path = require('path');

/**
 * Script para generar y acumular resúmenes del proyecto
 * 
 * Uso:
 * node generate-project-summary.js "tu resumen aquí"
 */

const SUMMARY_FILE_PATH = path.join(__dirname, 'PROJECT_SUMMARY.md');

// Obtener el contenido del resumen desde los argumentos del comando
const summaryContent = process.argv.slice(2).join(' ');

if (!summaryContent) {
  console.error('Error: Debes proporcionar el contenido del resumen como argumento');
  console.log('Uso: node generate-project-summary.js "tu resumen aquí"');
  process.exit(1);
}

const timestamp = new Date().toISOString();
const formattedSummary = `---
Fecha: ${timestamp}
---

${summaryContent}

---

`;

// Leer el contenido existente o crear un archivo nuevo
let existingContent = '';
if (fs.existsSync(SUMMARY_FILE_PATH)) {
  existingContent = fs.readFileSync(SUMMARY_FILE_PATH, 'utf8');
}

// Escribir el nuevo contenido (nuevo resumen + contenido existente)
const newContent = formattedSummary + existingContent;
fs.writeFileSync(SUMMARY_FILE_PATH, newContent, 'utf8');

console.log(`Resumen agregado exitosamente a ${SUMMARY_FILE_PATH}`);