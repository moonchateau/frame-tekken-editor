import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJSON, deepMerge, exists } from './util.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const P = {
  root: ROOT,
  config: path.join(ROOT, 'config'),
  defaults: path.join(ROOT, 'config', 'defaults.json'),
  localConfig: path.join(ROOT, 'config', 'local.json'),
  toolchain: path.join(ROOT, 'config', 'toolchain.json'),
  styles: path.join(ROOT, 'styles'),
  knowledge: path.join(ROOT, 'knowledge', 'tekken8'),
  glossary: path.join(ROOT, 'knowledge', 'tekken8', 'glossary.json'),
  characters: path.join(ROOT, 'knowledge', 'tekken8', 'characters.json'),
  notationAssets: path.join(ROOT, 'assets', 'notation'),
  fonts: path.join(ROOT, 'assets', 'fonts'),
  schemas: path.join(ROOT, 'schemas'),
  tools: path.join(ROOT, 'tools'),
  docs: path.join(ROOT, 'docs'),
  gallery: path.join(ROOT, 'docs', 'style-gallery'),
};

let _cfg = null;
export function config() {
  if (!_cfg) _cfg = deepMerge(readJSON(P.defaults), exists(P.localConfig) ? readJSON(P.localConfig) : {});
  return _cfg;
}

export function projectsDir() {
  const d = process.env.FE_PROJECTS_DIR || config().projectsDir || 'projects';
  return path.isAbsolute(d) ? d : path.join(ROOT, d);
}

export function cacheDir() {
  const d = process.env.FE_CACHE_DIR || config().cacheDir || '.cache';
  return path.isAbsolute(d) ? d : path.join(ROOT, d);
}

/** Accepts a slug (folder name under projects/) or a path to a project folder. */
export function resolveProjectDir(slugOrPath) {
  if (!slugOrPath) throw new Error('Missing project slug. Usage: fe <command> <slug>');
  if (path.isAbsolute(slugOrPath) || slugOrPath.includes('/') || slugOrPath.includes('\\')) {
    return path.resolve(slugOrPath);
  }
  return path.join(projectsDir(), slugOrPath);
}

export function projectPaths(dir) {
  return {
    dir,
    footage: path.join(dir, 'footage'),
    projectJson: path.join(dir, 'project.json'),
    editJson: path.join(dir, 'edit.json'),
    brief: path.join(dir, 'brief.md'),
    notes: path.join(dir, 'notes.md'),
    transcriptDir: path.join(dir, 'transcript'),
    transcriptJson: path.join(dir, 'transcript', 'transcript.json'),
    transcriptTxt: path.join(dir, 'transcript', 'transcript.txt'),
    transcriptSrt: path.join(dir, 'transcript', 'transcript.srt'),
    work: path.join(dir, 'work'),
    audio: path.join(dir, 'work', 'audio16k.wav'),
    cards: path.join(dir, 'work', 'cards'),
    frames: path.join(dir, 'work', 'frames'),
    sheets: path.join(dir, 'work', 'sheets'),
    stills: path.join(dir, 'work', 'stills'),
    renderWork: path.join(dir, 'work', 'render'),
    scanJson: path.join(dir, 'work', 'scan.json'),
    scanMd: path.join(dir, 'work', 'scan.md'),
    validation: path.join(dir, 'work', 'validation.json'),
    transcribeStatus: path.join(dir, 'work', 'transcribe.status.json'),
    output: path.join(dir, 'output'),
  };
}
