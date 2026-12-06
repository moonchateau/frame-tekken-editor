import path from 'node:path';
import { config, resolveProjectDir, projectPaths } from './paths.js';
import { readJSON, writeJSON, exists, listFiles, isVideoFile, fileSize, deepMerge } from './util.js';
import { ffprobe, mediaInfo } from './ffmpeg.js';

/** Find the footage file: project.json "source" wins, else the largest video in footage/. */
export function findSource(paths, project) {
  if (project?.source) {
    const p = path.isAbsolute(project.source) ? project.source : path.join(paths.dir, project.source);
    if (exists(p)) return p;
    throw new Error(`project.json "source" not found: ${project.source}`);
  }
  const vids = [...listFiles(paths.footage, isVideoFile), ...listFiles(paths.dir, isVideoFile)];
  if (!vids.length) return null;
  return vids.sort((a, b) => fileSize(b) - fileSize(a))[0];
}

export function relToProject(paths, p) {
  return path.relative(paths.dir, p).split(path.sep).join('/');
}

/**
 * Load a project context: paths, project.json, edit.json, resolved layout, media info.
 * opts.requireSource: throw if no footage.
 */
export async function loadProject(slugOrPath, { requireSource = true, probe = true } = {}) {
  const dir = resolveProjectDir(slugOrPath);
  if (!exists(dir)) throw new Error(`Project folder not found: ${dir}\nCreate it with: fe new ${path.basename(dir)}`);
  const paths = projectPaths(dir);
  const project = exists(paths.projectJson) ? readJSON(paths.projectJson) : {};
  const edit = exists(paths.editJson) ? readJSON(paths.editJson) : null;
  const source = findSource(paths, project);
  if (!source && requireSource) throw new Error(`No footage found. Put the video in ${paths.footage}`);

  let media = project.media || null;
  if (source && probe && (!media || media._sourceSize !== fileSize(source) || media._source !== relToProject(paths, source))) {
    media = { ...mediaInfo(await ffprobe(source)), _source: relToProject(paths, source), _sourceSize: fileSize(source) };
    project.media = media;
    project.source = project.source || relToProject(paths, source);
    writeJSON(paths.projectJson, project);
  }
  const layout = deepMerge(config().layout, project.layout || {});
  delete layout._comment;
  return { slug: path.basename(dir), dir, paths, project, edit, source, media, layout };
}

export function saveProject(ctx) { writeJSON(ctx.paths.projectJson, ctx.project); }
export function saveEdit(ctx, edit) { ctx.edit = edit; writeJSON(ctx.paths.editJson, edit); }

export function emptyEdit(style) {
  return {
    $schema: '../../schemas/edit.schema.json',
    version: 1,
    style: style || config().defaultStyle,
    overlays: [],
  };
}

export function loadTranscript(ctx) {
  if (!exists(ctx.paths.transcriptJson)) return null;
  return readJSON(ctx.paths.transcriptJson);
}
