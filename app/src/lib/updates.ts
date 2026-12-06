import Constants from 'expo-constants'
import * as Updates from 'expo-updates'
import { useEffect, useState } from 'react'
import { AppState, Platform } from 'react-native'

// Two kinds of updates for the native app:
// 1. OTA (expo-updates): new JS/screens download in the background and apply on restart. Most changes are this.
// 2. A new APK: needed when native parts change (the runtime fingerprint changes). CI attaches it to a GitHub
//    release tagged android-<fingerprint>; a sideloaded app can't install itself, so we offer a download.

const enabled = Platform.OS !== 'web' && !__DEV__ && Updates.isEnabled

async function pullOta() {
  if (!enabled) return
  try {
    const r = await Updates.checkForUpdateAsync()
    if (r.isAvailable) await Updates.fetchUpdateAsync()
  } catch {}
}

export interface ApkRelease {
  url: string
  name: string
}

async function newerApk(): Promise<ApkRelease | null> {
  const repo = Constants.expoConfig?.extra?.releases
  if (!enabled || Platform.OS !== 'android' || !repo || !Updates.runtimeVersion) return null
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=10`, { headers: { accept: 'application/vnd.github+json' } })
    const list: Array<{ tag_name: string; name: string; assets: Array<{ name: string; browser_download_url: string }> }> = await res.json()
    const latest = list.find((r) => r.tag_name.startsWith('android-'))
    if (!latest || latest.tag_name === `android-${Updates.runtimeVersion.slice(0, 12)}`) return null
    const apk = latest.assets.find((a) => a.name.endsWith('.apk'))
    return apk ? { url: apk.browser_download_url, name: latest.name } : null
  } catch {
    return null
  }
}

// { restart } when an OTA update is downloaded and waiting; { apk } when a newer APK is out
export function useAppUpdates() {
  const { isUpdatePending } = Updates.useUpdates()
  const [apk, setApk] = useState<ApkRelease | null>(null)
  useEffect(() => {
    if (!enabled) return
    const check = () => {
      pullOta()
      newerApk().then(setApk)
    }
    check()
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check())
    return () => sub.remove()
  }, [])
  return { restartReady: enabled && isUpdatePending, apk, restart: () => Updates.reloadAsync() }
}
