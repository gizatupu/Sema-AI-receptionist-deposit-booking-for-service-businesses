import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const webDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const serverDir = resolve(webDir, '..', 'server')
const port = process.env.PORT || '12000'

if (!existsSync(resolve(webDir, 'dist', 'index.html'))) {
  console.log('No build found - building the client first...')
  const build = spawnSync('npm', ['run', 'build'], { cwd: webDir, stdio: 'inherit' })
  if (build.status !== 0) process.exit(build.status ?? 1)
}

const python = process.env.PYTHON || 'python3'
console.log(`Sema on http://localhost:${port}`)
const api = spawn(python, ['-m', 'uvicorn', 'main:app', '--host', '0.0.0.0', '--port', port], {
  cwd: serverDir,
  stdio: 'inherit',
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => api.kill(signal))
}
api.on('exit', (code) => process.exit(code ?? 0))
