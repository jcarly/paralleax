import { execFileSync } from 'node:child_process';

export function printContainerStartupDiagnostics(name) {
  try {
    const state = execFileSync(
      'docker',
      [
        'inspect',
        '--format',
        '{{.State.Status}} (exit {{.State.ExitCode}}): {{.State.Error}}',
        name,
      ],
      { encoding: 'utf8' },
    ).trim();
    process.stderr.write(`Container ${name}: ${state}\n`);
    const logs = execFileSync('docker', ['logs', '--tail', '80', name], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const diagnostics = logs
      .split('\n')
      .filter((line) =>
        /docker-entrypoint|\[(?:emerg|alert|crit|error)\]|Permission denied|not found|must be|are required/i.test(
          line,
        ),
      );
    if (diagnostics.length > 0) {
      process.stderr.write(`${diagnostics.join('\n')}\n`);
    }
  } catch {
    process.stderr.write(`Container ${name} startup diagnostics were unavailable.\n`);
  }
}
