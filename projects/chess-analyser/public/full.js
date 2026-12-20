// Give Stockfish a single streaming WASM response while hosting the original bytes in twelve static assets.
const getResource = self.fetch.bind(self)
self.fetch = async function (input, init) {
  if (!String(input).endsWith('full.wasm')) return getResource(input, init)
  const parts = Array.from({ length: 12 }, (_, i) =>
    getResource('/engine/sf19-part-' + i + '.bin', { cache: 'force-cache' }),
  )
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for (const part of parts) {
          const response = await part
          if (!response.ok) throw Error('Network file missing')
          const reader = response.body.getReader()
          while (true) {
            const { value, done } = await reader.read()
            if (done) break
            controller.enqueue(value)
          }
        }
        controller.close()
      } catch (error) {
        controller.error(error)
      }
    },
  })
  return new Response(stream, { headers: { 'Content-Type': 'application/wasm' } })
}
importScripts('/engine/single.js')
