import { spawn } from 'node:child_process';

/**
 * Spawn a process without a shell (safe argument passing, no Windows quoting issues).
 * Resolves { code, stdout, stderr }. Never rejects on non-zero exit; use runOk for that.
 */
export function run(cmd, args = [], opts = {}) {
  const { cwd, env, onStdoutLine, onStderrLine, maxBuffer = 8 * 1024 * 1024, timeoutMs } = opts;
  return new Promise((resolve) => {
    let stdout = '', stderr = '', outBuf = '', errBuf = '';
    let child;
    try {
      child = spawn(cmd, args, { cwd, env: env ? { ...process.env, ...env } : process.env, windowsHide: true });
    } catch (err) {
      resolve({ code: -1, stdout: '', stderr: String(err.message || err) });
      return;
    }
    let timer = null;
    if (timeoutMs) timer = setTimeout(() => { try { child.kill(); } catch { /* ignore */ } }, timeoutMs);
    const lines = (chunk, buf, fn) => {
      buf += chunk;
      let i;
      while ((i = buf.search(/\r?\n|\r/)) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + (buf[i] === '\r' && buf[i + 1] === '\n' ? 2 : 1));
        if (fn) fn(line);
      }
      return buf;
    };
    child.stdout.on('data', (d) => {
      const s = d.toString();
      if (stdout.length < maxBuffer) stdout += s;
      outBuf = lines(s, outBuf, onStdoutLine);
    });
    child.stderr.on('data', (d) => {
      const s = d.toString();
      stderr += s;
      if (stderr.length > maxBuffer) stderr = stderr.slice(-maxBuffer / 2);
      errBuf = lines(s, errBuf, onStderrLine);
    });
    child.on('error', (err) => { if (timer) clearTimeout(timer); resolve({ code: -1, stdout, stderr: stderr + String(err.message || err) }); });
    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      if (outBuf && onStdoutLine) onStdoutLine(outBuf);
      if (errBuf && onStderrLine) onStderrLine(errBuf);
      resolve({ code, stdout, stderr });
    });
  });
}

export async function runOk(cmd, args, opts) {
  const r = await run(cmd, args, opts);
  if (r.code !== 0) {
    const tail = (r.stderr || r.stdout || '').trim().split(/\r?\n/).slice(-15).join('\n');
    throw new Error(`${cmd} exited with code ${r.code}\n${tail}`);
  }
  return r;
}

/** Locate an executable on PATH. Returns the first path or null. */
export async function which(cmd) {
  const r = process.platform === 'win32' ? await run('where', [cmd]) : await run('which', [cmd]);
  if (r.code !== 0) return null;
  const first = r.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)[0];
  return first || null;
}
