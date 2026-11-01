import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';

/** Build logs: one append-only file per deployment, plus live fan-out for SSE subscribers. */
export class BuildLogs extends EventEmitter {
  constructor(private dir: string) {
    super();
    this.setMaxListeners(0);
    fs.mkdirSync(dir, { recursive: true });
  }

  private file = (id: number) => path.join(this.dir, `${id}.log`);

  append(id: number, line: string) {
    const l = `${new Date().toISOString().slice(11, 19)} ${line}\n`;
    fs.appendFileSync(this.file(id), l);
    this.emit(`line:${id}`, l);
  }

  read(id: number) {
    try { return fs.readFileSync(this.file(id), 'utf8'); } catch { return ''; }
  }

  end(id: number) {
    this.emit(`end:${id}`);
  }
}
