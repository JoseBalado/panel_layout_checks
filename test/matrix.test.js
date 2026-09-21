import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const executeFile = promisify(execFile);
const projectDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const matrixScript = path.join(projectDirectory, 'src', 'matrix.js');

test('filters a dry-run matrix by scenario', async () => {
    const { stdout } = await executeFile(process.execPath, [matrixScript, '--dry-run', '--scenario', 'single-ready']);

    assert.match(stdout, /Layout matrix: 25 captures/);
    assert.match(stdout, /Would run single-ready\/en/);
    assert.doesNotMatch(stdout, /Would run dual-charging\//);
});

test('rejects an unknown matrix scenario and lists available names', async () => {
    await assert.rejects(
        executeFile(process.execPath, [matrixScript, '--dry-run', '--scenario', 'missing']),
        ({ stderr }) => {
            assert.match(stderr, /scenario not found: missing/);
            assert.match(stderr, /Available scenarios: single-ready/);
            return true;
        }
    );
});
