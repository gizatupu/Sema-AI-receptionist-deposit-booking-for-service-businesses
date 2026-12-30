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

const depsOk = spawnSync(python, ['-c', 'import fastapi, uvicorn, httpx'], { cwd: serverDir }).status === 0
if (!depsOk) {
  console.log('Installing server dependencies...')
  const install = spawnSync(python, ['-m', 'pip', 'install', '-r', 'requirements.txt'], {
    cwd: serverDir,
    stdio: 'inherit',
  })
  if (install.status !== 0) process.exit(install.status ?? 1)
}

const listen = (p) =>
  spawn(python, ['-m', 'uvicorn', 'main:app', '--host', '0.0.0.0', '--port', p], {
    cwd: serverDir,
    stdio: 'inherit',
  })

console.log(`Sema on http://localhost:${port}`)
const children = [listen(port)]
if (process.env.SECOND_PORT) {
  console.log(`Also on http://localhost:${process.env.SECOND_PORT}`)
  children.push(listen(process.env.SECOND_PORT))
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => children.forEach((child) => child.kill(signal)))
}
children.forEach((child) => child.on('exit', (code) => process.exit(code ?? 0)))
