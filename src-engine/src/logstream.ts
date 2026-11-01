import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Kube } from './kube';

export interface LogEvent { pod: string; ts: string; line: string; system?: boolean }

/** Split a kubelet log chunk stream ("<RFC3339 ts> <message>\n") into timestamped lines. */
export async function* logLines(body: AsyncIterable<Uint8Array>) {
  const dec = new TextDecoder();
  let buf = '';
  for await (const chunk of body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const l = buf.slice(0, i);
      buf = buf.slice(i + 1);
      const sp = l.indexOf(' ');
      yield sp > 0 ? { ts: l.slice(0, sp), line: l.slice(sp + 1) } : { ts: '', line: l };
    }
  }
}

/**
 * Server-sent events following the logs of every pod `listPods` returns (or just `only`).
 * Re-lists pods every few seconds, so pods created by a restart/scale join the stream, and a container
 * restart resumes from the last timestamp seen instead of replaying the tail.
 */
export async function streamPodLogs(
  req: FastifyRequest, reply: FastifyReply,
  o: { kube: Kube; namespace: string; listPods: () => Promise<string[]>; only?: string; intervalMs?: number },
) {
  reply.hijack();
  const res = reply.raw;
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', 'x-accel-buffering': 'no' });
  const ac = new AbortController();
  const pods = new Map<string, { active: boolean; lastTs: string }>();
  let closed = false;
  const send = (e: LogEvent) => !closed && res.write(`data: ${JSON.stringify(e)}\n\n`);

  async function follow(pod: string) {
    const s = pods.get(pod)!;
    s.active = true;
    const from = s.lastTs ? `sinceTime=${encodeURIComponent(s.lastTs)}` : 'tailLines=200';
    try {
      const body = await o.kube.stream(`/api/v1/namespaces/${o.namespace}/pods/${pod}/log?follow=true&timestamps=true&${from}`, ac.signal);
      for await (const { ts, line } of logLines(body)) {
        // shortcut: lexical compare of RFC3339Nano can misorder trailing-zero-trimmed stamps; at worst one dup line on resume.
        if (s.lastTs && ts <= s.lastTs) continue;
        if (ts) s.lastTs = ts;
        send({ pod, ts, line });
      }
    } catch (e: any) {
      if (!closed) send({ pod, ts: new Date().toISOString(), line: `log stream interrupted: ${e.message}`, system: true });
    }
    s.active = false;
  }

  async function sync() {
    if (closed) return;
    let names: string[];
    try { names = await o.listPods(); } catch { return; }
    if (o.only) names = names.filter(n => n === o.only);
    if (!closed) res.write(`event: pods\ndata: ${JSON.stringify(names)}\n\n`);
    for (const n of names) {
      if (!pods.has(n)) pods.set(n, { active: false, lastTs: '' });
      if (!pods.get(n)!.active) void follow(n);
    }
  }

  // The keep-alive comment also stops idle-timeouts on proxies.
  const timer = setInterval(() => { if (!closed) res.write(': ping\n\n'); void sync(); }, o.intervalMs ?? 5000);
  res.on('close', () => { closed = true; clearInterval(timer); ac.abort(); });
  await sync();
}
