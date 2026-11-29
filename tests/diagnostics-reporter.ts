import type { FullConfig, FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { appendFileSync } from 'node:fs';

export default class DiagnosticsReporter implements Reporter {
  private readonly file = process.env.PLAYWRIGHT_JSON_REPORT?.replace(/results\.json$/, 'lifecycle.log');

  private write(event: string, details = '') {
    const line = `[${new Date().toISOString()}] ${event}${details ? ` ${details}` : ''}`;
    process.stdout.write(`${line}\n`);
    if (this.file) appendFileSync(this.file, `${line}\n`, { encoding: 'utf8' });
  }

  onBegin(config: FullConfig) {
    this.write('suite.begin', `workers=${config.workers} projects=${config.projects.map((project) => project.name).join(',')}`);
  }

  onTestBegin(test: TestCase) {
    this.write('test.begin', `worker=${test.parent.project()?.name ?? 'unknown'} title=${JSON.stringify(test.titlePath())}`);
  }

  onTestEnd(test: TestCase, result: TestResult) {
    this.write('test.end', `status=${result.status} durationMs=${result.duration} title=${JSON.stringify(test.titlePath())}`);
  }

  onEnd(result: FullResult) {
    this.write('suite.end', `status=${result.status}`);
  }

  async onExit() {
    this.write('reporter.exit');
  }
}
