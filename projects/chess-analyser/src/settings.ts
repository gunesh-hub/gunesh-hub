import { useState, useEffect } from 'react'
import type { Level } from './coach'
export const defaults = {
  level: 'Grandmaster' as Level,
  coachVersion: 2,
  practiceHints: false,
  depth: 22,
  time: 6000,
  pv: 3,
  full: true,
  arrows: true,
  tactics: false,
  sound: true,
  theme: 'sage',
  alt: true,
  botLevel: 1,
  botTime: 900,
  auto: true,
  feedback: true,
}
export type Settings = typeof defaults
export const difficulty = ['Beginner', 'Easy', 'Intermediate', 'Advanced', 'Expert', 'Maximum']
export function upgradePrefs(old: Partial<Settings>): Settings {
  const result = { ...defaults, ...old }
  if (!old.coachVersion) result.level = 'Grandmaster'
  return result
}
export function useLocal<T>(name: string, initial: T, migrate?: (old: T) => T) {
  const key = 'chessmaster.v1.' + name
  const [state, set] = useState<T>(() => {
    try {
      const s = localStorage.getItem(key)
      if (!s) return initial
      const value = JSON.parse(s)
      return migrate ? migrate(value) : value
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state))
    } catch {
      window.dispatchEvent(new Event('storageerror'))
    }
  }, [key, state])
  return [state, set] as const
}
let audio: AudioContext | undefined
export function sound(capture = false) {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    const osc = audio.createOscillator(),
      amp = audio.createGain(),
      t = audio.currentTime
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(capture ? 470 : 680, t)
    osc.frequency.exponentialRampToValueAtTime(105, t + 0.065)
    amp.gain.setValueAtTime(0.16, t)
    amp.gain.exponentialRampToValueAtTime(0.001, t + 0.095)
    osc.connect(amp)
    amp.connect(audio.destination)
    osc.start()
    osc.stop(t + 0.1)
  } catch {}
}
