#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DEFAULT_NPX = 'C:\\Program Files\\nodejs\\npx.cmd';

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function parseArgs(argv) {
  const args = {
    releaseId: argv[2] || 'facet-release-2026-04-22',
    dbName: 'icon-arena-db',
    statePath: null,
    execute: true,
  };

  for (let index = 3; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--db' && argv[index + 1]) {
      args.dbName = argv[index + 1];
      index += 1;
    } else if (token === '--state' && argv[index + 1]) {
      args.statePath = argv[index + 1];
      index += 1;
    } else if (token === '--plan-only') {
      args.execute = false;
    }
  }

  return args;
}

function resolveReleaseDir(releaseId) {
  return path.join(ROOT, 'db', 'facets', 'table-batches', releaseId);
}

function ensureFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required file: ${filePath}`);
  }
}

function loadState(statePath, releaseId, dbName) {
  if (!fs.existsSync(statePath)) {
    return {
      releaseId,
      dbName,
      createdAt: new Date().toISOString(),
      updatedAt: null,
      status: 'ready',
      completedSequences: [],
      lastCompletedSequence: 0,
      completedRows: 0,
      failure: null,
    };
  }

  return readJson(statePath);
}

function saveState(statePath, state) {
  state.updatedAt = new Date().toISOString();
  writeJson(statePath, state);
}

function runWranglerFile({ dbName, filePath }) {
  const command = `"${DEFAULT_NPX}" wrangler d1 execute ${dbName} --remote --file="${filePath}"`;
  const result = spawnSync(command, [], {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: 'pipe',
    shell: true,
  });

  return {
    status: result.status ?? 1,
    stdout: result.stdout || '',
    stderr: result.stderr || '',
    error: result.error ? String(result.error.stack || result.error.message || result.error) : '',
  };
}

function main() {
  const { releaseId, dbName, execute, statePath: customStatePath } = parseArgs(process.argv);
  const releaseDir = resolveReleaseDir(releaseId);
  const planPath = path.join(releaseDir, 'execution-plan.json');
  ensureFile(planPath);

  const plan = readJson(planPath);
  const statePath = customStatePath || path.join(releaseDir, 'execution-state.json');
  const state = loadState(statePath, releaseId, dbName);

  if (!execute) {
    state.status = 'planned';
    state.failure = null;
    saveState(statePath, state);
    console.log(`Plan loaded only: ${releaseId}`);
    console.log(`State file: ${statePath}`);
    return;
  }

  for (const step of plan.steps) {
    if (state.completedSequences.includes(step.sequence)) {
      continue;
    }

    console.log(`RUNNING sequence=${step.sequence} table=${step.table} file=${step.relativePath}`);
    const result = runWranglerFile({ dbName, filePath: step.filePath });

    if (result.status !== 0) {
      state.status = 'failed';
      state.failure = {
        sequence: step.sequence,
        table: step.table,
        kind: step.kind,
        filePath: step.filePath,
        stdout: result.stdout,
        stderr: result.stderr,
        error: result.error,
      };
      saveState(statePath, state);
      process.stdout.write(result.stdout);
      process.stderr.write(result.stderr);
      if (result.error) {
        console.error(result.error);
      }
      process.exitCode = 1;
      return;
    }

    state.completedSequences.push(step.sequence);
    state.lastCompletedSequence = step.sequence;
    state.completedRows += step.rows;
    state.status = 'running';
    state.failure = null;
    saveState(statePath, state);
    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
  }

  state.status = 'completed';
  state.failure = null;
  saveState(statePath, state);
  console.log(`Execution completed: ${releaseId}`);
  console.log(`State file: ${statePath}`);
}

main();
