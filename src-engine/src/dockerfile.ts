import fs from 'node:fs';
import path from 'node:path';

export interface BuildPlan {
  kind: 'dockerfile' | 'next' | 'node' | 'static-build' | 'static';
  port: number;
  /** Generated Dockerfile contents; null when the repo ships its own. */
  dockerfile: string | null;
}

// Every generated build sources the project's env (BuildKit secret "env") so VITE_*/NEXT_PUBLIC_* work at build time.
const WITH_ENV = `if [ -f /run/secrets/env ]; then set -a; . /run/secrets/env; set +a; fi`;
const NGINX_CONF = `server { listen 8080; root /usr/share/nginx/html; location / { try_files $uri $uri/ /index.html; } }`;
const NGINX = 'nginxinc/nginx-unprivileged:1.29-alpine';

export function planBuild(dir: string, projectPort: number | null): BuildPlan {
  const has = (f: string) => fs.existsSync(path.join(dir, f));

  if (has('Dockerfile')) {
    const expose = fs.readFileSync(path.join(dir, 'Dockerfile'), 'utf8').match(/^\s*EXPOSE\s+(\d+)/im);
    return { kind: 'dockerfile', port: projectPort ?? (expose ? Number(expose[1]) : 3000), dockerfile: null };
  }

  if (has('package.json')) {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    const scripts = pkg.scripts ?? {};
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    const pm = has('pnpm-lock.yaml') ? 'pnpm' : has('yarn.lock') ? 'yarn' : 'npm';
    const install = pm === 'npm' ? (has('package-lock.json') ? 'npm ci' : 'npm install') : `${pm} install`;
    const build = scripts.build ? ` && ${pm} run build` : '';

    if (deps.next || scripts.start) {
      return {
        kind: deps.next ? 'next' : 'node',
        port: projectPort ?? 3000,
        dockerfile: [
          'FROM node:24-alpine',
          'RUN corepack enable',
          'WORKDIR /app',
          'RUN chown node:node /app',
          'USER node',
          'COPY --chown=node:node . .',
          `RUN --mount=type=secret,id=env,uid=1000 sh -c '${WITH_ENV}; ${install}${build}'`,
          'ENV NODE_ENV=production PORT=3000',
          'EXPOSE 3000',
          'CMD ["npm", "start"]',
        ].join('\n'),
      };
    }

    if (scripts.build) {
      const pick = `d=; for c in dist build out; do [ -d "$c" ] && d=$c && break; done; [ -n "$d" ] || { echo "build produced no dist/, build/ or out/ directory" >&2; exit 1; }; cp -r "$d" /out`;
      return {
        kind: 'static-build',
        port: 8080,
        dockerfile: [
          'FROM node:24-alpine AS build',
          'RUN corepack enable',
          'WORKDIR /app',
          'COPY . .',
          `RUN --mount=type=secret,id=env sh -c '${WITH_ENV}; ${install}${build}; ${pick}'`,
          `FROM ${NGINX}`,
          ...nginxConf(),
          'COPY --from=build /out /usr/share/nginx/html',
          'EXPOSE 8080',
        ].join('\n'),
      };
    }
  }

  if (has('index.html')) {
    return {
      kind: 'static',
      port: 8080,
      dockerfile: [`FROM ${NGINX}`, ...nginxConf(), 'COPY . /usr/share/nginx/html', 'EXPOSE 8080'].join('\n'),
    };
  }

  throw new Error('Cannot detect how to build this repo: add a Dockerfile, a package.json with build/start scripts, or an index.html');
}

const nginxConf = () => ['USER root', `RUN printf '%s\\n' '${NGINX_CONF}' > /etc/nginx/conf.d/default.conf`, 'USER 101'];

/** Shell-sourceable env file for the build secret. Keys are validated on input. */
export const envFile = (env: Record<string, string>) =>
  Object.entries(env).map(([k, v]) => `${k}='${v.replace(/'/g, `'\\''`)}'`).join('\n') + '\n';
