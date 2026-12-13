/* eslint-disable @typescript-eslint/no-require-imports */

// Führt genau eine Spec-Datei über den Angular-Unit-Test-Builder (Vitest) aus.
// Aufruf: node script/test-file.js <spec-pfad> [--update] [--debug]
//   --update  schreibt geänderte Snapshots neu (vitest.update.config.mts)
//   --debug   startet den Builder im Debug-Modus (wartet auf einen Debugger, keine parallelen Dateien)

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const frontendRoot = path.resolve(__dirname, '..');

function fail(message) {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith('--')));
const specArgs = args.filter((arg) => !arg.startsWith('--'));
const unknownFlags = [...flags].filter((flag) => !['--update', '--debug'].includes(flag));

if (unknownFlags.length > 0 || specArgs.length !== 1) {
  fail('Aufruf: node script/test-file.js <spec-pfad> [--update] [--debug]');
}

const specPath = path.resolve(process.env.INIT_CWD ?? process.cwd(), specArgs[0]);

if (!specPath.endsWith('.spec.ts') || !fs.existsSync(specPath)) {
  fail(`Spec-Datei nicht gefunden oder keine .spec.ts: ${specArgs[0]}`);
}

const relativeSpec = path.relative(frontendRoot, specPath).split(path.sep).join('/');
const angularJson = JSON.parse(fs.readFileSync(path.join(frontendRoot, 'angular.json'), 'utf8'));

// Projekt mit test-Target, dessen Wurzelverzeichnis die Spec enthält.
// Leerer root (Single-Project-Setup) bedeutet das Frontend-Verzeichnis selbst.
const projectName = Object.keys(angularJson.projects).find((name) => {
  const project = angularJson.projects[name];
  if (!project.architect?.test) {
    return false;
  }
  const root = project.root ?? '';
  return root === '' ? !relativeSpec.startsWith('..') : relativeSpec === root || relativeSpec.startsWith(`${root}/`);
});

if (!projectName) {
  fail(`Kein Projekt mit test-Target für ${relativeSpec} gefunden`);
}

// include-Muster des Builders sind relativ zum Quellverzeichnis (sourceRoot) des Projekts
const sourceRoot = angularJson.projects[projectName].sourceRoot ?? angularJson.projects[projectName].root;
const include = path.relative(path.join(frontendRoot, sourceRoot), specPath).split(path.sep).join('/');

const ngArgs = [require.resolve('@angular/cli/bin/ng.js'), 'test', projectName, '--include', include, '--watch=false'];
if (flags.has('--update')) {
  ngArgs.push('--runner-config=vitest.update.config.mts');
}
if (flags.has('--debug')) {
  ngArgs.push('--debug');
}

const result = spawnSync(process.execPath, ngArgs, { cwd: frontendRoot, stdio: 'inherit' });
process.exit(result.status ?? 1);
