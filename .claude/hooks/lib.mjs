// Shared helpers for the harness hooks. No dependencies, Node only.
import { readFileSync, existsSync } from 'node:fs';
import { join, relative, isAbsolute, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = process.env.CLAUDE_PROJECT_DIR
  ? resolve(process.env.CLAUDE_PROJECT_DIR)
  : fileURLToPath(new URL('../..', import.meta.url));

export const SPECS = join(ROOT, 'specs');

export function readStdinJson() {
  try {
    const raw = readFileSync(0, 'utf8');
    return raw.trim() ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function readJson(path, fallback = null) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return fallback;
  }
}

export function readText(path, fallback = '') {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return fallback;
  }
}

export function harnessConfig() {
  return readJson(join(ROOT, '.claude', 'harness.json'), {}) ?? {};
}

/** Path relative to the project root, with forward slashes. null if the path is outside the project
 *  (including another drive on Windows, where path.relative returns an absolute path). */
export function relPath(p) {
  if (!p) return null;
  const abs = isAbsolute(p) ? p : join(ROOT, p);
  const rel = relative(ROOT, abs);
  if (!rel || isAbsolute(rel) || rel.startsWith('..')) return rel === '' ? '' : null;
  return rel.split('\\').join('/');
}

export function activeFeatureId() {
  const id = readText(join(SPECS, '.active')).trim();
  return id || null;
}

export function features() {
  const data = readJson(join(SPECS, 'features.json'), { features: [] });
  return Array.isArray(data?.features) ? data.features : [];
}

export function approvals(featureId) {
  return readJson(join(SPECS, featureId, '.approvals.json'), {}) ?? {};
}

export function git(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

export function fileExists(...parts) {
  return existsSync(join(...parts));
}

/** Blocking error: stderr is fed back to Claude as the reason. */
export function block(message) {
  process.stderr.write(message.trim() + '\n');
  process.exit(2);
}
