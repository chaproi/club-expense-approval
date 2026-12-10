// Controlled local Windows argument/command round-trip. No database or network calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const spawn = require('cross-spawn');

assert.equal(process.platform, 'win32', 'This recorded smoke requires a Windows runner.');
const base = path.resolve('.readiness-tmp');
fs.mkdirSync(base, { recursive: true });
const folder = fs.mkdtempSync(path.join(base, 'cross spawn-'));
assert.ok(folder.startsWith(base + path.sep));
const program = path.join(folder, 'readiness-echo.cmd');
const echoScript = path.join(folder, 'echo-args.cjs');
fs.writeFileSync(echoScript, 'console.log(JSON.stringify({args:process.argv.slice(2),fixtureDir:__dirname}));\n');
fs.writeFileSync(program, `@echo off\r\n@"${process.execPath}" "%~dp0echo-args.cjs" %*\r\n`);
const args = ['normal', 'with spaces', 'two\\\\"quotes', 'trailing\\\\',
  'literal%READINESS_TEST%', 'literal!READINESS_TEST!', 'x"& echo UNEXPECTED_READINESS & "y'];
try {
  for (const [label, command] of [
    ['absolute path containing spaces', program],
    ['PATH lookup and batch own-directory expansion', 'readiness-echo.cmd'],
    ['quoted command name', `"${program}"`],
  ]) {
    const result = spawn.sync(command, args, {
      encoding: 'utf8', timeout: 10000,
      env: { ...process.env, PATH: folder + path.delimiter + process.env.PATH,
        READINESS_TEST: 'MUST_NOT_EXPAND', 'READINESS_TEST^': 'MUST_NOT_EXPAND' },
    });
    assert.ok(result.error == null, `${label}: ${result.error}`);
    assert.equal(result.status, 0, `${label}: ${result.stderr}`);
    const actual = JSON.parse(result.stdout.trim());
    assert.deepEqual(actual.args, args, label);
    assert.equal(actual.fixtureDir, folder, label);
    console.log(`PASS ${label}: ${args.length} literal arguments, no injected command, correct batch directory`);
  }
  console.log('3/3 controlled Windows cross-spawn smoke cases passed. No DB or network used.');
} finally {
  fs.unlinkSync(program);
  fs.unlinkSync(echoScript);
  fs.rmdirSync(folder);
}
