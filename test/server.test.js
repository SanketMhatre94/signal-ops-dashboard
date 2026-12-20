import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { readFileSync } from 'node:fs'

test('Java serves the page and the original dataset, with only the declared routes exposed', {timeout: 20000}, async t => {
  const server = spawn('java', ['Signal.java'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit']
  })
  t.after(() => server.kill())
  const output = createInterface({input: server.stdout})
  const url = await new Promise((resolve, reject) => {
    server.on('error', reject)
    server.on('exit', code => reject(Error('Java exited with ' + code)))
    output.on('line', line => {
      const address = line.match(/http:\/\/127\.0\.0\.1:\d+/)
      if (address) resolve(address[0])
    })
  })
  const api = await fetch(url + '/api/usage')
  assert.equal(api.status, 200)
  assert.match(api.headers.get('content-type'), /application\/json/)
  assert.deepEqual(await api.json(), JSON.parse(readFileSync(new URL('../data/service-usage.json', import.meta.url))))
  assert.match(await (await fetch(url)).text(), /Service overview/)
  for (const path of ['app.js', 'metrics.js', 'clean.js', 'chart.js', 'style.css', 'mark.svg']) {
    assert.equal((await fetch(url + '/' + path, {method:'HEAD'})).status, 200)
  }
  assert.equal((await fetch(url + '/Signal.java')).status, 404)
  assert.equal((await fetch(url + '/api/usage', {method:'POST'})).status, 405)
})
