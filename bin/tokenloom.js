#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */
'use strict';

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const DEFAULT_PORT = 3141;
const DEFAULT_HOST = '127.0.0.1';
const ROOT_DIR = path.resolve(__dirname, '..');

function getVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    return pkg.version || '0.1.0';
  } catch {
    return '0.1.0';
  }
}

function getStorePath() {
  if (process.env.TOKENLOOM_STORE_PATH) {
    return path.resolve(process.env.TOKENLOOM_STORE_PATH);
  }
  return path.join(os.homedir(), '.tokenloom', 'store.json');
}

function isStateless() {
  return (
    process.env.VERCEL === '1' ||
    process.env.VERCEL === 'true' ||
    process.env.TOKENLOOM_STATELESS === '1' ||
    process.env.TOKENLOOM_STATELESS === 'true'
  );
}

function getDefaultTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function ensureStoreInitialized(storePath) {
  if (fs.existsSync(storePath)) {
    return false;
  }
  const dir = path.dirname(storePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const initial = {
    version: 1,
    settings: {
      defaultPort: DEFAULT_PORT,
      timezone: getDefaultTimezone(),
      routingStrategy: 'free-first',
    },
    providers: [],
    apiKeys: [],
    usageEvents: [],
    dailyRollups: [],
    requestLogs: [],
  };
  const tmpPath = `${storePath}.tmp.${process.pid}`;
  fs.writeFileSync(tmpPath, JSON.stringify(initial, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, storePath);
  if (process.platform !== 'win32') {
    try {
      fs.chmodSync(storePath, 0o600);
    } catch {
      // Ignore on filesystems without POSIX permissions
    }
  }
  return true;
}

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--port' || arg === '-p') {
      flags.port = argv[++i];
    } else if (arg.startsWith('--port=')) {
      flags.port = arg.slice('--port='.length);
    } else if (arg === '--host' || arg === '-H') {
      flags.host = argv[++i];
    } else if (arg.startsWith('--host=')) {
      flags.host = arg.slice('--host='.length);
    } else if (arg === '--no-open') {
      flags.noOpen = true;
    } else if (arg === '--dev') {
      flags.dev = true;
    } else if (arg === '--help' || arg === '-h') {
      flags.help = true;
    } else if (arg === '--version' || arg === '-v') {
      flags.version = true;
    } else {
      positionals.push(arg);
    }
  }
  return { command: positionals[0] || 'start', flags };
}

function printHelp() {
  console.log(`TokenLoom v${getVersion()} — Unified LLM Gateway & Analytics Dashboard

Usage:
  tokenloom start [options]   Start local gateway and dashboard (default)
  tokenloom status            Show local store, providers, and unified keys
  tokenloom --help            Show this help message
  tokenloom --version         Show version

Options:
  -p, --port <port>           Port to bind (default: ${DEFAULT_PORT})
  -H, --host <host>           Host to bind (default: ${DEFAULT_HOST})
      --no-open               Do not open browser automatically
      --dev                   Run Next.js in development mode
`);
}

function printStatus() {
  const version = getVersion();
  if (isStateless()) {
    console.log(`TokenLoom v${version}`);
    console.log('Mode:        vercel-demo (stateless)');
    console.log('Store:       Disabled in stateless mode');
    return;
  }

  const storePath = getStorePath();
  console.log(`TokenLoom v${version}`);
  console.log(`Mode:        local`);
  console.log(`Store path:  ${storePath}`);

  if (!fs.existsSync(storePath)) {
    console.log('Store state: Not initialized yet (run `tokenloom start` to initialize)');
    console.log(`Default URL: http://localhost:${DEFAULT_PORT}/v1`);
    return;
  }

  let data;
  try {
    data = JSON.parse(fs.readFileSync(storePath, 'utf8'));
  } catch (err) {
    console.error(`Error reading store.json: ${err.message}`);
    process.exitCode = 1;
    return;
  }

  const providers = Array.isArray(data.providers) ? data.providers : [];
  const apiKeys = Array.isArray(data.apiKeys) ? data.apiKeys : [];
  const events = Array.isArray(data.usageEvents) ? data.usageEvents : [];
  const rollups = Array.isArray(data.dailyRollups) ? data.dailyRollups : [];

  const connected = providers.filter((p) => p.enabled && (p.status === 'connected' || p.status === 'partial'));
  let totalTokens = 0;
  let totalRequests = events.length;
  for (const ev of events) {
    totalTokens += (ev.inputTokens || 0) + (ev.outputTokens || 0);
  }
  for (const r of rollups) {
    totalRequests += r.requests || 0;
    totalTokens += (r.inputTokens || 0) + (r.outputTokens || 0);
  }

  const port = (data.settings && data.settings.defaultPort) || DEFAULT_PORT;
  console.log(`Store state: Ready`);
  console.log(`Default URL: http://localhost:${port}/v1`);
  console.log(`Providers:   ${connected.length} connected / ${providers.length} configured`);
  for (const p of providers) {
    const modelCount = Array.isArray(p.models) ? p.models.length : 0;
    console.log(`  - ${p.name} [${p.id}] (${p.tier}, ${p.status || 'not_connected'}, ${modelCount} models)`);
  }
  console.log(`Unified keys: ${apiKeys.length} active`);
  for (const k of apiKeys) {
    console.log(`  - ${k.name}: ${k.prefix}••••${k.last4}`);
  }
  console.log(`Usage total: ${totalRequests} requests, ${(totalTokens / 1_000_000).toFixed(2)}M tokens (${totalTokens.toLocaleString()} exact)`);
}

function openBrowser(url) {
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    // Ignore browser launch failures
  }
}

function waitForServerAndOpen(checkUrl, openUrl) {
  let attempts = 0;
  const maxAttempts = 40;
  const timer = setInterval(() => {
    attempts++;
    const req = http.get(checkUrl, (res) => {
      res.resume();
      clearInterval(timer);
      openBrowser(openUrl);
    });
    req.on('error', () => {
      if (attempts >= maxAttempts) {
        clearInterval(timer);
      }
    });
    req.end();
  }, 500);
  timer.unref();
}

function startServer(flags) {
  const port = Number.parseInt(flags.port || process.env.TOKENLOOM_PORT || String(DEFAULT_PORT), 10);
  if (!Number.isFinite(port) || port <= 0 || port > 65535) {
    console.error(`Invalid port: ${flags.port}`);
    process.exit(1);
  }
  const host = (flags.host || process.env.TOKENLOOM_HOST || DEFAULT_HOST).trim();
  const displayHost = host === '127.0.0.1' || host === '0.0.0.0' ? 'localhost' : host;

  const storePath = getStorePath();
  const created = ensureStoreInitialized(storePath);

  const hasBuild = fs.existsSync(path.join(ROOT_DIR, '.next', 'BUILD_ID'));
  const nextSubcommand = flags.dev || !hasBuild ? 'dev' : 'start';

  let nextBin;
  try {
    nextBin = require.resolve('next/dist/bin/next', { paths: [ROOT_DIR] });
  } catch {
    console.error('Next.js runtime not found. Run `npm install` in the TokenLoom directory first.');
    process.exit(1);
  }

  console.log('');
  console.log(`TokenLoom v${getVersion()} (${nextSubcommand} mode)`);
  console.log(`  Dashboard: http://${displayHost}:${port}`);
  console.log(`  Base URL:  http://${displayHost}:${port}/v1`);
  console.log(`  Binding:   ${host}:${port}`);
  console.log(`  Store:     ${storePath}${created ? ' (initialized)' : ''}`);
  console.log('');

  const env = {
    ...process.env,
    TOKENLOOM_PORT: String(port),
    TOKENLOOM_HOST: host,
    PORT: String(port),
  };

  const child = spawn(
    process.execPath,
    [nextBin, nextSubcommand, '-p', String(port), '-H', host],
    {
      cwd: ROOT_DIR,
      env,
      stdio: 'inherit',
    },
  );

  if (!flags.noOpen && !process.env.CI) {
    const checkHost = host === '0.0.0.0' ? '127.0.0.1' : host;
    waitForServerAndOpen(`http://${checkHost}:${port}/api/health`, `http://${displayHost}:${port}`);
  }

  const forwardSignal = (signal) => {
    if (!child.killed) {
      child.kill(signal);
    }
  };
  process.on('SIGINT', () => forwardSignal('SIGINT'));
  process.on('SIGTERM', () => forwardSignal('SIGTERM'));

  child.on('exit', (code) => {
    process.exit(code ?? 0);
  });
}

function main() {
  const { command, flags } = parseArgs(process.argv.slice(2));
  if (flags.help || command === 'help') {
    printHelp();
    return;
  }
  if (flags.version || command === 'version') {
    console.log(getVersion());
    return;
  }
  if (command === 'status') {
    printStatus();
    return;
  }
  if (command === 'start') {
    startServer(flags);
    return;
  }
  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exit(1);
}

main();
