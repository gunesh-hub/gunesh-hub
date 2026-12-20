import { classifier, detect, recognize, type Gray, type Quad } from './vision'

let predict: ReturnType<typeof classifier> | undefined
self.onmessage = async ({ data }: { data: { image: Gray; corners?: Quad } }) => {
  try {
    const { image, corners } = data
    const { q, found } = corners ? { q: corners, found: true } : detect(image)
    if (!found) {
      self.postMessage({ q })
      return
    }
    if (!predict) {
      const res = await fetch('/vision.bin')
      if (!res.ok) throw Error('Could not load the scanner. Check your connection and rescan.')
      predict = classifier(new Float32Array(await res.arrayBuffer()))
    }
    self.postMessage({ q, cells: recognize(image, q, predict) })
  } catch (e) {
    self.postMessage({ error: (e as Error).message })
  }
}
