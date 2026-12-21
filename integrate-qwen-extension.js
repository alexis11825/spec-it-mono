#!/usr/bin/env node

/**
 * Integrar extensión Qwen al directorio .qwen del proyecto
 * 
 * Este script copia los archivos de la extensión convertida al directorio .qwen
 * manteniendo los existentes y agregando los nuevos.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, readdirSync, statSync, rmSync } from 'fs';
import { join, resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ==================== Utility Functions ====================

function ensureDir(dirPath) {
  if (!existsSync(dirPath)) {
    mkdirSync(dirPath, { recursive: true });
  }
}

function copyRecursive(source, target, stats = { copied: 0, skipped: 0, merged: 0 }) {
  if (!existsSync(source)) return stats;
  
  const items = readdirSync(source);
  
  items.forEach(item => {
    const sourcePath = join(source, item);
    const targetPath = join(target, item);
    
    if (statSync(sourcePath).isDirectory()) {
      if (!existsSync(targetPath)) {
        // Directorio no existe, copiar completo
        mkdirSync(targetPath, { recursive: true });
        copyRecursive(sourcePath, targetPath, stats);
        console.log(`  📁 Nuevo directorio: ${item}/`);
      } else {
        // Directorio existe, hacer merge
        console.log(`  🔄 Mergeando directorio: ${item}/`);
        copyRecursive(sourcePath, targetPath, stats);
        stats.merged++;
      }
    } else {
      if (!existsSync(targetPath)) {
        // Archivo no existe, copiar
        copyFileSync(sourcePath, targetPath);
        console.log(`  ✅ Nuevo archivo: ${item}`);
        stats.copied++;
      } else {
        // Archivo existe,跳过 (mantener existente)
        console.log(`  ⏭️  Saltando (existe): ${item}`);
        stats.skipped++;
      }
    }
  });
  
  return stats;
}

// ==================== Integration Function ====================

function integrateExtension(convertedDir, qwenDir) {
  console.log('🔌 Integrando extensión Qwen-Kit al proyecto\n');
  console.log(`Origen: ${convertedDir}`);
  console.log(`Destino: ${qwenDir}\n`);

  // Validate directories
  if (!existsSync(convertedDir)) {
    console.error(`❌ Error: Directorio de extensión convertida no encontrado: ${convertedDir}`);
    process.exit(1);
  }

  if (!existsSync(qwenDir)) {
    console.log(`⚠️  Directorio .qwen no existe, creando...`);
    mkdirSync(qwenDir, { recursive: true });
  }

  const stats = { copied: 0, skipped: 0, merged: 0 };

  // Step 1: Copy agents
  console.log('🤖 Step 1: Integrando agentes...');
  const sourceAgents = join(convertedDir, 'agents');
  const targetAgents = join(qwenDir, 'agents');
  if (existsSync(sourceAgents)) {
    ensureDir(targetAgents);
    copyRecursive(sourceAgents, targetAgents, stats);
  }
  console.log('');

  // Step 2: Copy commands
  console.log('⚡ Step 2: Integrando comandos...');
  const sourceCommands = join(convertedDir, 'commands');
  const targetCommands = join(qwenDir, 'commands');
  if (existsSync(sourceCommands)) {
    ensureDir(targetCommands);
    copyRecursive(sourceCommands, targetCommands, stats);
  }
  console.log('');

  // Step 3: Copy skills
  console.log('🔄 Step 3: Integrando skills...');
  const sourceSkills = join(convertedDir, 'skills');
  const targetSkills = join(qwenDir, 'skills');
  if (existsSync(sourceSkills)) {
    ensureDir(targetSkills);
    copyRecursive(sourceSkills, targetSkills, stats);
  }
  console.log('');

  // Step 4: Copy main files
  console.log('📄 Step 4: Copiando archivos principales...');
  const mainFiles = ['SKILL.md', 'README.md', 'CHANGELOG.md', 'settings.json'];
  
  mainFiles.forEach(file => {
    const sourcePath = join(convertedDir, file);
    const targetPath = join(qwenDir, file);
    
    if (existsSync(sourcePath)) {
      if (!existsSync(targetPath)) {
        copyFileSync(sourcePath, targetPath);
        console.log(`  ✅ Copiado: ${file}`);
        stats.copied++;
      } else {
        console.log(`  ⏭️  Manteniendo existente: ${file}`);
        stats.skipped++;
      }
    }
  });
  console.log('');

  // Step 5: Update or create extension manifest
  console.log('📝 Step 5: Actualizando manifiesto...');
  const sourceManifest = join(convertedDir, 'qwen-extension.json');
  const targetManifest = join(qwenDir, 'qwen-extension.json');
  
  if (existsSync(sourceManifest)) {
    // Read and update manifest
    const manifest = JSON.parse(readFileSync(sourceManifest, 'utf-8'));
    
    // Update entry point to use SKILL.md
    manifest.entry = './SKILL.md';
    
    // Add integration note
    manifest.metadata = manifest.metadata || {};
    manifest.metadata.integrated = true;
    manifest.metadata.integrationDate = new Date().toISOString();
    manifest.metadata.location = '.qwen/';
    
    writeFileSync(targetManifest, JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
    console.log('  ✅ Manifiesto actualizado: qwen-extension.json');
  }
  console.log('');

  // Summary
  console.log('='.repeat(60));
  console.log('✅ INTEGRACIÓN COMPLETADA');
  console.log('='.repeat(60));
  console.log('\n📊 Estadísticas:');
  console.log(`  ✅ Archivos nuevos copiados: ${stats.copied}`);
  console.log(`  🔄 Directorios mergeados: ${stats.merged}`);
  console.log(`  ⏭️  Archivos existentes mantenidos: ${stats.skipped}`);
  console.log('\n📁 Ubicación: .qwen/');
  console.log('\n✨ Próximos pasos:');
  console.log('  1. Verificar archivos integrados');
  console.log('  2. Probar nuevos comandos con /help');
  console.log('  3. Usar agentes especializados según necesidad\n');
}

// ==================== CLI Interface ====================

const args = process.argv.slice(2);

if (args.length < 1) {
  console.log('Usage: node integrate-qwen-extension.js <converted-dir>');
  console.log('\nExample:');
  console.log('  node integrate-qwen-extension.js qwen-kit-converted');
  process.exit(1);
}

const convertedDir = resolve(args[0]);
const qwenDir = resolve('.qwen');

integrateExtension(convertedDir, qwenDir);
