import { Command } from 'commander';
import { log } from './lib/util.js';

const lazy = (mod, fn) => async (...args) => {
  const m = await import(mod);
  return m[fn](...args);
};

function wrap(fn) {
  return async (...args) => {
    try {
      await fn(...args);
    } catch (err) {
      log.err(err.message || String(err));
      if (process.env.FE_DEBUG) console.error(err.stack);
      process.exitCode = 1;
    }
  };
}

export function buildCli() {
  const program = new Command();
  program
    .name('fe')
    .description('frame-editor: agent-driven overlay editor for Tekken 8 commentary footage.\nTypical flow: new → transcribe → scan → (write notes.md) → draft/edit edit.json → validate → still --cues → render')
    .showHelpAfterError();

  program.command('doctor').description('detect ffmpeg/encoders/python/whisper/GPU/fonts, write config/toolchain.json')
    .action(wrap(lazy('./commands/setup.js', 'doctor')));
  program.command('models').description('download speech models into .cache (off the system drive)')
    .option('--fw <name>', 'faster-whisper model, e.g. medium (default), small, large-v3-turbo. Multilingual only: footage is Indonesian')
    .option('--ggml <name>', 'whisper.cpp ggml model for the ffmpeg engine, e.g. small (multilingual)')
    .action(wrap((o) => lazy('./commands/setup.js', 'models')(o)));

  program.command('new <slug>').description('create/initialize projects/<slug> (folders, brief.md, notes.md, project.json, edit.json) and probe footage')
    .option('--title <title>').option('--style <style>', 'style preset')
    .option('--source <file>', 'footage file to use (referenced in place unless --copy/--move)')
    .option('--copy', 'copy --source into footage/').option('--move', 'move --source into footage/')
    .action(wrap((slug, o) => lazy('./commands/project.js', 'newProject')(slug, o)));
  program.command('list').description('list projects').action(wrap(lazy('./commands/project.js', 'list')));
  program.command('probe <slug>').description('read footage metadata (resolution, fps, duration) into project.json')
    .action(wrap((s) => lazy('./commands/project.js', 'probe')(s)));
  program.command('status <slug>').description('show pipeline progress and the next command to run')
    .action(wrap((s) => lazy('./commands/project.js', 'status')(s)));

  program.command('transcribe <slug>').description('speech-to-text with word timings → transcript/transcript.{txt,json,srt}')
    .option('--engine <e>', 'auto | faster-whisper | ffmpeg').option('--model <m>', 'faster-whisper model (default from config)')
    .option('--ggml <file>', 'ggml model file name for the ffmpeg engine').option('--language <code>', 'e.g. en, ja, id, auto')
    .option('--no-prompt', 'disable the Tekken vocabulary prompt').option('--force', 'redo even if a transcript exists')
    .action(wrap((s, o) => lazy('./commands/transcribe.js', 'transcribe')(s, { ...o, noPrompt: o.prompt === false })));
  program.command('import-transcript <slug> <file>').description('use an existing .srt/.vtt/.json transcript instead')
    .action(wrap((s, f) => lazy('./commands/transcribe.js', 'importTranscript')(s, f)));

  program.command('sheet <slug>').description('contact sheets of timestamped thumbnails (cheap way to look at the footage)')
    .option('--every <sec>', 'seconds between thumbnails', '20').option('--from <t>').option('--to <t>')
    .option('--cols <n>', '', '4').option('--rows <n>', '', '4').option('--width <px>', 'thumbnail width', '480')
    .option('--crop <x,y,w,h>', 'zoom: only this part of the frame (fractions), e.g. the fighters 0.4,0.1,0.5,0.7')
    .action(wrap((s, o) => lazy('./commands/inspect.js', 'sheet')(s, o)));
  program.command('frame <slug>').description('extract one frame; --zones draws HUD/facecam zones + 10% grid')
    .requiredOption('--at <t>', 'time (seconds or m:ss)').option('--zones').option('--height <px>')
    .action(wrap((s, o) => lazy('./commands/inspect.js', 'frame')(s, o)));

  program.command('hits <slug>').description('frame-exact hit times from the practice-mode HUD: candidates + HUD readout sheets (for counters)')
    .option('--from <t>').option('--to <t>').option('--side <p1|p2>', 'side of the attacker (default p1 = left)')
    .option('--every <sec>', 'HUD sheet step', '0.05').option('--threshold <n>', 'detection threshold (default 3; lower = more candidates)')
    .option('--no-sheet', 'candidates only, no HUD sheet').option('--counter <id>', 'also print a counter overlay skeleton from the strong candidates')
    .option('--weak', 'with --counter: include weak candidates too')
    .option('--show-rois', 'draw the HUD regions on one frame (--at) to check them on new footage').option('--at <t>')
    .action(wrap(lazy('./commands/hits.js', 'hits')));
  program.command('sync-moves [characters...]').description('download/update Tekken 8 move lists (frame data, names, properties, clips) from TekkenDocs → knowledge/tekken8/moves/')
    .option('--delay <ms>', 'pause between requests', '400')
    .action(wrap((c, o) => lazy('./commands/moves.js', 'syncMoves')(c, o)));
  program.command('move <character> [query...]').description('look up a move: startup, block, hit, CH, damage, properties, name, video (no query = list all)')
    .option('--card', 'print framedata + notation overlays (moveRef) for edit.json').option('--video', 'download the move clip + a frame sheet (compare with the footage)')
    .option('--json', 'raw JSON')
    .action(wrap((c, q, o) => lazy('./commands/moves.js', 'move')(c, q, o)));
  program.command('scan <slug>').description('find glossary terms, characters, spoken notation, frame-data talk → work/scan.md')
    .action(wrap((s) => lazy('./commands/analyze.js', 'scan')(s)));
  program.command('draft <slug>').description('first-pass edit.json from scan (term + notation cards, all review:true)')
    .option('--merge', 'append to existing overlays').option('--force', 'replace existing overlays').option('--style <style>')
    .action(wrap((s, o) => lazy('./commands/analyze.js', 'draft')(s, o)));

  program.command('validate <slug>').description('check edit.json: schema, timing, glossary ids, reading time, facecam/HUD collisions')
    .action(wrap((s) => lazy('./commands/edit.js', 'validate')(s)));
  program.command('still <slug>').description('preview frames with overlays composited (fast visual QA)')
    .option('--at <times>', 'comma-separated times').option('--cues', 'one still per overlay + QA grid')
    .option('--ids <ids>', 'only these overlay ids').option('--zones', 'draw layout zones').option('--height <px>', '', '1080')
    .action(wrap((s, o) => lazy('./commands/edit.js', 'still')(s, o)));
  program.command('preview <slug>').description('quick low-res video of a range (default first 60 s from --from)')
    .option('--from <t>').option('--to <t>').option('--height <px>').option('--encoder <e>').option('--out <file>')
    .action(wrap((s, o) => lazy('./commands/edit.js', 'preview')(s, o)));
  program.command('render <slug>').description('final render → output/<title>_edited.mp4 (+ chapters.txt, terms.md)')
    .option('--from <t>').option('--to <t>').option('--encoder <e>', 'auto | x264 | qsv | nvenc | amf')
    .option('--crf <n>', 'quality (x264 crf / qsv global_quality)').option('--preset <p>').option('--height <px>', 'output height (downscale)')
    .option('--out <file>').option('--allow-review', 'render even if overlays are still flagged review:true')
    .action(wrap((s, o) => lazy('./commands/edit.js', 'render')(s, o)));

  program.command('styles').description('list style presets').action(wrap(lazy('./commands/lookup.js', 'styles')));
  program.command('gallery').description('render style previews to docs/style-gallery/ (index.html)')
    .option('--style <name>', 'only one style').option('--bg <image>', 'use a real frame as background')
    .action(wrap((o) => lazy('./commands/gallery.js', 'run')(o)));
  program.command('term <query...>').description('search the Tekken 8 glossary (ids for term cards)')
    .option('--long', 'show long descriptions').option('--all', 'list all matches even if exact')
    .action(wrap((q, o) => lazy('./commands/lookup.js', 'term')([].concat(q).join(' '), o)));
  program.command('chars [query]').description('list roster / show one character (stances, aliases)')
    .action(wrap((q) => lazy('./commands/lookup.js', 'chars')(q)));
  program.command('notation <input>').description('render a notation string to PNG to check parsing/icons, e.g. "df1,2" "f,F+2"')
    .option('--style <name>').option('--label <text>').option('--out <file>')
    .action(wrap((i, o) => lazy('./commands/lookup.js', 'notation')(i, o)));
  program.command('fonts').description('list available font families').action(wrap(lazy('./commands/lookup.js', 'fonts')));
  return program;
}
