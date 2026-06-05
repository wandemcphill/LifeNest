import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  unlinkSync,
} from 'node:fs'
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const checkOnly = args.includes('--check')

function readOption(name) {
  const index = args.indexOf(name)
  if (index < 0) {
    return null
  }

  const value = args[index + 1]
  if (!value || value.startsWith('--')) {
    fail(`${name} requires a value`)
  }

  return value
}

function resolveFromRoot(path) {
  return isAbsolute(path) ? path : resolve(root, path)
}

if (args.includes('--help')) {
  console.log(`
Usage: node scripts/sync-claude-screenshots.mjs [--check] [--source DIR] [--target DIR]

Defaults:
  source: apps/mobile/test/goldens
  target: docs/claude/screenshots

Environment:
  LIFENEST_SCREENSHOT_SOURCE_DIR
  LIFENEST_CLAUDE_SCREENSHOT_DIR
`.trim())
  process.exit(0)
}

const sourceDir = resolveFromRoot(
  readOption('--source') ??
    process.env.LIFENEST_SCREENSHOT_SOURCE_DIR ??
    'apps/mobile/test/goldens',
)
const targetDir = resolveFromRoot(
  readOption('--target') ??
    process.env.LIFENEST_CLAUDE_SCREENSHOT_DIR ??
    'docs/claude/screenshots',
)

function fail(message) {
  console.error(message)
  process.exit(1)
}

function displayPath(path) {
  const localPath = relative(root, path)
  return localPath && !localPath.startsWith('..') ? localPath : path
}

function pngFiles(dir) {
  if (!existsSync(dir)) {
    return []
  }

  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.png'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b))
}

function sameFile(sourcePath, targetPath) {
  return existsSync(targetPath) &&
    readFileSync(sourcePath).equals(readFileSync(targetPath))
}

function compareScreenshots(sourceFiles, targetFiles) {
  const expected = new Set(sourceFiles)
  const actual = new Set(targetFiles)

  return {
    missing: sourceFiles.filter((name) => !actual.has(name)),
    stale: targetFiles.filter((name) => !expected.has(name)),
    mismatched: sourceFiles.filter((name) => {
      const sourcePath = resolve(sourceDir, name)
      const targetPath = resolve(targetDir, name)
      return existsSync(targetPath) && !sameFile(sourcePath, targetPath)
    }),
  }
}

function hasDifferences(result) {
  return result.missing.length > 0 ||
    result.stale.length > 0 ||
    result.mismatched.length > 0
}

function printDifferences(result) {
  if (result.missing.length > 0) {
    console.error(`Missing Claude screenshots: ${result.missing.join(', ')}`)
  }

  if (result.stale.length > 0) {
    console.error(`Stale Claude screenshots: ${result.stale.join(', ')}`)
  }

  if (result.mismatched.length > 0) {
    console.error(`Claude screenshots differ from mobile goldens: ${result.mismatched.join(', ')}`)
  }
}

if (!existsSync(sourceDir)) {
  fail(`Mobile golden source folder not found: ${displayPath(sourceDir)}`)
}

const sourceFiles = pngFiles(sourceDir)
if (sourceFiles.length === 0) {
  fail(`No mobile golden PNGs found in ${displayPath(sourceDir)}`)
}

if (!existsSync(targetDir)) {
  if (checkOnly) {
    fail(`Claude screenshot folder not found: ${displayPath(targetDir)}`)
  }

  mkdirSync(targetDir, { recursive: true })
}

let targetFiles = pngFiles(targetDir)
let comparison = compareScreenshots(sourceFiles, targetFiles)

if (checkOnly && hasDifferences(comparison)) {
  printDifferences(comparison)
  console.error('Run `npm run sync:claude-screenshots` to refresh the Claude screenshot folder.')

  process.exit(1)
}

let copied = 0
let removed = 0
if (!checkOnly) {
  for (const name of comparison.stale) {
    unlinkSync(resolve(targetDir, name))
    removed += 1
  }

  for (const name of sourceFiles) {
    const sourcePath = resolve(sourceDir, name)
    const targetPath = resolve(targetDir, name)
    if (!sameFile(sourcePath, targetPath)) {
      copyFileSync(sourcePath, targetPath)
      copied += 1
    }
  }

  targetFiles = pngFiles(targetDir)
  comparison = compareScreenshots(sourceFiles, targetFiles)
  if (hasDifferences(comparison)) {
    printDifferences(comparison)
    process.exit(1)
  }
}

console.log(
  `${checkOnly ? 'Verified' : 'Synced'} ${sourceFiles.length} Claude screenshot PNGs from ${displayPath(sourceDir)} to ${displayPath(targetDir)}.`,
)
if (!checkOnly) {
  console.log(`Updated ${copied} file${copied === 1 ? '' : 's'} and removed ${removed} stale file${removed === 1 ? '' : 's'}.`)
}

for (const name of sourceFiles) {
  const size = statSync(resolve(targetDir, name)).size
  console.log(`- ${name} (${size} bytes)`)
}
