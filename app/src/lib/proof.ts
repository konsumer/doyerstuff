import * as ImagePicker from 'expo-image-picker'
import { Platform } from 'react-native'

export interface Picked {
  uri: string
  type: string
  name: string
  file?: File
}

// Grab a photo or short video as proof. On the web this opens the file picker, which offers the camera on phones.
export async function pickProof(camera = false): Promise<Picked | null> {
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images', 'videos'], quality: 0.6, videoMaxDuration: 30, allowsEditing: false }
  if (Platform.OS !== 'web') {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) return null
  }
  const res = camera && Platform.OS !== 'web' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts)
  if (res.canceled || !res.assets?.length) return null
  const a = res.assets[0]
  const type = a.mimeType ?? (a.type === 'video' ? 'video/mp4' : 'image/jpeg')
  return { uri: a.uri, type, name: a.fileName ?? (type.startsWith('video') ? 'proof.mp4' : 'proof.jpg'), file: a.file }
}

export function proofForm(p: Picked): FormData {
  const form = new FormData()
  if (Platform.OS === 'web' && p.file) form.append('proof', p.file, p.name)
  else form.append('proof', { uri: p.uri, name: p.name, type: p.type } as any)
  return form
}
