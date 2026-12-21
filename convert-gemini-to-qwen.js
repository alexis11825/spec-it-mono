#!/usr/bin/env node

/**
 * Gemini to Qwen CLI Extension Converter
 * 
 * Converts Gemini CLI extensions to Qwen CLI format automatically.
 * 
 * Usage: node convert-gemini-to-qwen.js <source-dir> <output-dir>
 * 
 * Example: node convert-gemini-to-qwen.js "./Gemini Extensions/extensions/gemini-kit" "./qwen-kit"
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, readdirSync, statSync } from 'fs';
import { join, resolve, dirname, relative } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ==================== Utility Functions ====================

function ensureDir(dirPath) {
  if (!existsSync(dirPath)) {
    mkdirSync(dirPath, { recursive: true });
  }
}

function readJson(filePath) {
  const content = readFileSync(filePath, 'utf-8');
  return JSON.parse(content);
}

function writeJson(filePath, data) {
  writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf-8');
}

function readFile(filePath) {
  return readFileSync(filePath, 'utf-8');
}

function writeFile(filePath, content) {
  writeFileSync(filePath, content, 'utf-8');
}

function copyFile(source, target) {
  copyFileSync(source, target);
}

function listDir(dirPath) {
  return readdirSync(dirPath);
}

function isDirectory(dirPath, itemName) {
  return statSync(join(dirPath, itemName)).isDirectory();
}

// ==================== Conversion Functions ====================

/**
 * Convert gemini-extension.json to qwen-extension.json
 */
function convertExtensionManifest(sourceDir, outputDir) {
  const geminiManifestPath = join(sourceDir, 'gemini-extension.json');
  
  if (!existsSync(geminiManifestPath)) {
    console.log('⚠️  No gemini-extension.json found, skipping manifest conversion');
    return null;
  }

  const geminiManifest = readJson(geminiManifestPath);
  
  const qwenManifest = {
    name: geminiManifest.name,
    version: geminiManifest.version,
    description: geminiManifest.description || 'Converted from Gemini CLI extension',
    entry: geminiManifest.contextFileName ? `./${geminiManifest.contextFileName}` : './SKILL.md',
    capabilities: ['file_read', 'file_write', 'llm_call', 'plan_execution'],
    dependencies: {},
    metadata: {
      author: geminiManifest.author || 'Converted from Gemini',
      license: geminiManifest.license || 'Apache-2.0',
      homepage: geminiManifest.homepage || '',
      convertedFrom: 'gemini-cli',
      conversionDate: new Date().toISOString()
    }
  };

  // If there are MCP servers, note them in metadata
  if (geminiManifest.mcpServers) {
    qwenManifest.metadata.mcpServersConverted = {
      note: 'MCP servers converted to Qwen agents/skills',
      originalConfig: geminiManifest.mcpServers
    };
  }

  const outputPath = join(outputDir, 'qwen-extension.json');
  writeJson(outputPath, qwenManifest);
  console.log('✅ Converted: gemini-extension.json → qwen-extension.json');
  
  return qwenManifest;
}

/**
 * Convert GEMINI.md to SKILL.md
 */
function convertMainContext(sourceDir, outputDir, manifest) {
  const contextFileName = manifest?.contextFileName || 'GEMINI.md';
  const geminiContextPath = join(sourceDir, contextFileName);
  
  if (!existsSync(geminiContextPath)) {
    console.log('⚠️  No context file found, skipping');
    return;
  }

  let content = readFile(geminiContextPath);
  
  // Replace Gemini-specific references
  content = content.replace(/# Gemini-Kit/g, '# Qwen-Kit');
  content = content.replace(/Gemini-Kit/g, 'Qwen-Kit');
  content = content.replace(/Gemini/g, 'Qwen');
  content = content.replace(/gemini-kit/g, 'qwen-kit');
  
  // Add frontmatter at the beginning
  const frontmatter = `---
name: ${manifest?.name || 'extension'}
description: ${manifest?.description || 'Converted from Gemini CLI extension'}
version: ${manifest?.version || '1.0.0'}
---

`;

  const skillMdPath = join(outputDir, 'SKILL.md');
  writeFile(skillMdPath, frontmatter + content);
  console.log(`✅ Converted: ${contextFileName} → SKILL.md`);
}

/**
 * Convert agent files with frontmatter
 */
function convertAgents(sourceDir, outputDir) {
  const agentsDir = join(sourceDir, 'agents');
  
  if (!existsSync(agentsDir)) {
    console.log('⚠️  No agents/ directory found, skipping');
    return;
  }

  const outputAgentsDir = join(outputDir, 'agents');
  ensureDir(outputAgentsDir);

  const agentFiles = listDir(agentsDir).filter(f => f.endsWith('.md'));
  
  agentFiles.forEach(agentFile => {
    const sourcePath = join(agentsDir, agentFile);
    const content = readFile(sourcePath);
    
    // Extract agent name from filename
    const agentName = agentFile.replace('.md', '');
    
    // Extract description from first heading or first paragraph
    const descriptionMatch = content.match(/^# (.+)$/m);
    const description = descriptionMatch 
      ? descriptionMatch[1].replace(/ AGENT$/, '').replace(/ AGENT:$/, '')
      : `Agent: ${agentName}`;
    
    // Add frontmatter
    const frontmatter = `---
name: ${agentName}
description: ${description}
color: Automatic Color
---

`;
    
    // Remove existing frontmatter if present
    let cleanedContent = content.replace(/^---[\s\S]*?---\n\n/, '');
    
    // Replace Gemini references
    cleanedContent = cleanedContent.replace(/Gemini/g, 'Qwen');
    
    const outputPath = join(outputAgentsDir, agentFile);
    writeFile(outputPath, frontmatter + cleanedContent);
    console.log(`✅ Converted agent: agents/${agentFile}`);
  });
}

/**
 * Convert commands from .toml to .md format
 */
function convertCommands(sourceDir, outputDir) {
  const commandsDir = join(sourceDir, 'commands');
  
  if (!existsSync(commandsDir)) {
    console.log('⚠️  No commands/ directory found, skipping');
    return;
  }

  const outputCommandsDir = join(outputDir, 'commands');
  ensureDir(outputCommandsDir);

  // Recursive function to process all .toml files in nested directories
  function processCommandDir(currentSourceDir, currentTargetDir) {
    const items = listDir(currentSourceDir);
    
    items.forEach(item => {
      const sourcePath = join(currentSourceDir, item);
      
      if (isDirectory(currentSourceDir, item)) {
        // Create corresponding output directory
        const targetSubDir = join(currentTargetDir, item);
        ensureDir(targetSubDir);
        // Recursively process subdirectory
        processCommandDir(sourcePath, targetSubDir);
      } else if (item.endsWith('.toml')) {
        // Process .toml file
        let content = readFile(sourcePath);
        
        // Parse TOML-like format
        const descriptionMatch = content.match(/description\s*=\s*"([^"]+)"/);
        const description = descriptionMatch ? descriptionMatch[1] : item.replace('.toml', '');
        
        // Extract prompt content (between prompt = """ and """)
        const promptMatch = content.match(/prompt\s*=\s*"""\n([\s\S]*?)"""/);
        let prompt = promptMatch ? promptMatch[1] : content;
        
        // If prompt still contains the raw content (no prompt = """ wrapper found)
        // Clean up any TOML wrapper
        if (prompt === content && content.includes('prompt = ')) {
          // Try alternative extraction - everything after prompt = """
          const altMatch = content.match(/prompt\s*=\s*["']{3}([\s\S]*?)["']{3}/);
          if (altMatch) {
            prompt = altMatch[1];
          }
        }
        
        // Replace {{args}} with {{input}} for Qwen syntax
        prompt = prompt.replace(/\{\{args\}\}/g, '{{input}}');
        
        // Replace Gemini references
        prompt = prompt.replace(/Gemini/g, 'Qwen');
        
        // Remove any remaining TOML-style wrapper artifacts
        prompt = prompt.replace(/^prompt\s*=\s*["']{3}\n?/gm, '');
        prompt = prompt.replace(/\n?["']{3}\s*$/gm, '');
        prompt = prompt.trim();
        
        // Create Markdown with frontmatter
        const commandName = item.replace('.toml', '');
        const mdContent = `---
name: ${commandName}
description: ${description}
---

${prompt}`;
        
        const outputPath = join(currentTargetDir, `${commandName}.md`);
        writeFile(outputPath, mdContent);
        const relativePath = relative(sourceDir, sourcePath);
        console.log(`✅ Converted command: commands/${relativePath} → ${commandName}.md`);
      }
    });
  }

  // Start recursive processing
  processCommandDir(commandsDir, outputCommandsDir);
}

/**
 * Convert workflows to skills
 */
function convertWorkflows(sourceDir, outputDir) {
  const workflowsDir = join(sourceDir, '.agent', 'workflows');
  
  if (!existsSync(workflowsDir)) {
    console.log('⚠️  No .agent/workflows/ directory found, skipping');
    return;
  }

  const outputSkillsDir = join(outputDir, 'skills');
  ensureDir(outputSkillsDir);

  const workflowFiles = listDir(workflowsDir).filter(f => f.endsWith('.md'));
  
  workflowFiles.forEach(workflowFile => {
    const sourcePath = join(workflowsDir, workflowFile);
    const content = readFile(sourcePath);
    
    // Create skill directory
    const skillName = workflowFile.replace('.md', '');
    const skillDir = join(outputSkillsDir, skillName);
    ensureDir(skillDir);
    
    // Replace Gemini references
    let cleanedContent = content.replace(/Gemini/g, 'Qwen');
    
    // Add frontmatter
    const frontmatter = `---
name: ${skillName}
description: Workflow converted from Gemini CLI
version: 1.0.0
---

`;
    
    const outputPath = join(skillDir, 'SKILL.md');
    writeFile(outputPath, frontmatter + cleanedContent);
    console.log(`✅ Converted workflow: .agent/workflows/${workflowFile} → skills/${skillName}/SKILL.md`);
  });
}

/**
 * Copy templates directory as-is
 */
function copyTemplates(sourceDir, outputDir) {
  const templatesDir = join(sourceDir, 'templates');
  
  if (!existsSync(templatesDir)) {
    console.log('⚠️  No templates/ directory found, skipping');
    return;
  }

  const outputTemplatesDir = join(outputDir, 'templates');
  ensureDir(outputTemplatesDir);

  // Recursive copy
  copyRecursive(templatesDir, outputTemplatesDir);
  console.log('✅ Copied: templates/');
}

/**
 * Copy other relevant files
 */
function copyAdditionalFiles(sourceDir, outputDir) {
  const filesToCheck = [
    'README.md',
    'CHANGELOG.md',
    'CONTRIBUTING.md',
    'LICENSE',
    'settings.json'
  ];

  filesToCheck.forEach(file => {
    const sourcePath = join(sourceDir, file);
    if (existsSync(sourcePath)) {
      const content = readFile(sourcePath);
      // Replace Gemini references
      const cleanedContent = content.replace(/Gemini CLI/g, 'Qwen CLI')
                                    .replace(/gemini-kit/g, 'qwen-kit')
                                    .replace(/Gemini-Kit/g, 'Qwen-Kit');
      writeFile(join(outputDir, file), cleanedContent);
      console.log(`✅ Copied and updated: ${file}`);
    }
  });
}

/**
 * Recursively copy a directory
 */
function copyRecursive(source, target) {
  if (!existsSync(source)) return;
  
  const items = listDir(source);
  
  items.forEach(item => {
    const sourcePath = join(source, item);
    const targetPath = join(target, item);
    
    if (isDirectory(source, item)) {
      ensureDir(targetPath);
      copyRecursive(sourcePath, targetPath);
    } else {
      copyFile(sourcePath, targetPath);
    }
  });
}

// ==================== Main Conversion Process ====================

function convertExtension(sourceDir, outputDir) {
  console.log('🚀 Starting Gemini → Qwen CLI Extension Conversion\n');
  console.log(`Source: ${sourceDir}`);
  console.log(`Output: ${outputDir}\n`);

  // Validate source directory
  if (!existsSync(sourceDir)) {
    console.error(`❌ Error: Source directory not found: ${sourceDir}`);
    process.exit(1);
  }

  // Create output directory
  ensureDir(outputDir);

  // Step 1: Convert manifest
  console.log('📝 Step 1: Converting extension manifest...');
  const manifest = convertExtensionManifest(sourceDir, outputDir);

  // Step 2: Convert main context
  console.log('\n📖 Step 2: Converting main context file...');
  convertMainContext(sourceDir, outputDir, manifest);

  // Step 3: Convert agents
  console.log('\n🤖 Step 3: Converting agents...');
  convertAgents(sourceDir, outputDir);

  // Step 4: Convert commands
  console.log('\n⚡ Step 4: Converting commands...');
  convertCommands(sourceDir, outputDir);

  // Step 5: Convert workflows to skills
  console.log('\n🔄 Step 5: Converting workflows to skills...');
  convertWorkflows(sourceDir, outputDir);

  // Step 6: Copy templates
  console.log('\n📦 Step 6: Copying templates...');
  copyTemplates(sourceDir, outputDir);

  // Step 7: Copy additional files
  console.log('\n📄 Step 7: Copying additional files...');
  copyAdditionalFiles(sourceDir, outputDir);

  console.log('\n' + '='.repeat(60));
  console.log('✅ CONVERSION COMPLETE!');
  console.log('='.repeat(60));
  console.log(`\nOutput directory: ${outputDir}`);
  console.log('\nNext steps:');
  console.log('  1. Review the converted files in the output directory');
  console.log('  2. Update qwen-extension.json with correct entry point if needed');
  console.log('  3. Test the extension with Qwen CLI');
  console.log('  4. Update documentation to reflect Qwen-specific features\n');
}

// ==================== CLI Interface ====================

const args = process.argv.slice(2);

if (args.length < 2) {
  console.log('Usage: node convert-gemini-to-qwen.js <source-dir> <output-dir>');
  console.log('\nExample:');
  console.log('  node convert-gemini-to-qwen.js "./Gemini Extensions/extensions/gemini-kit" "./qwen-kit"');
  process.exit(1);
}

const sourceDir = resolve(args[0]);
const outputDir = resolve(args[1]);

convertExtension(sourceDir, outputDir);
