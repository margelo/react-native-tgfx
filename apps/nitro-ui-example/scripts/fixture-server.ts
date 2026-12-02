import { ASSETS } from '../tests/assets.generated'

const port = Number(process.argv[2] ?? 18474)
const files = new Map<string, Buffer>()
for (const [name, data] of Object.entries(ASSETS)) files.set(`/${name}`, Buffer.from(data, 'base64'))

Bun.serve({
  hostname: '127.0.0.1',
  port: port,
  fetch(request) {
    const body = files.get(decodeURIComponent(new URL(request.url).pathname))
    return body === undefined ? new Response('Not found', { status: 404 }) : new Response(body)
  },
})
console.log(`Serving ${files.size} fixtures on http://127.0.0.1:${port}`)
