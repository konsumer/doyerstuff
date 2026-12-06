import { Redirect, router } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Character from '../components/Character'
import { Bubble, Button, Input, Pop, T } from '../components/ui'
import { ACTIVITIES } from '../lib/activities'
import { useSession } from '../lib/session'
import { BIRD_COLORS, C } from '../lib/theme'

export default function Welcome() {
  const insets = useSafeAreaInsets()
  const { user, signUp, signIn } = useSession()
  const [step, setStep] = useState<'hi' | 'name' | 'key'>('hi')
  const [name, setName] = useState('')
  const [color, setColor] = useState(BIRD_COLORS[0])
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  if (user) return <Redirect href='/' />

  async function go() {
    if (!name.trim()) return setErr('What should I call you?')
    setBusy(true)
    setErr(null)
    try {
      await signUp(name.trim(), color)
      router.replace('/goal/new')
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  async function login() {
    setBusy(true)
    setErr(null)
    try {
      await signIn(key.trim())
      router.replace('/')
    } catch {
      setErr("That key didn't work. Check it and try again?")
      setBusy(false)
    }
  }

  const waving = { ...ACTIVITIES.find((a) => a.id === 'language')!, prop: '👋' }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24, gap: 20, maxWidth: 520, width: '100%', alignSelf: 'center', justifyContent: 'center' }}>
        {step === 'hi' ? (
          <>
            <Pop>
              <View style={{ alignItems: 'center' }}>
                <Character activity={waving} size={200} mood='happy' />
              </View>
            </Pop>
            <T weight='black' size={34} center color={C.orange}>
              Hi! I'm Doy.
            </T>
            <T weight='bold' size={18} center color={C.ink}>
              Tell me what you want to do every day, and I'll bug you until you do it. Nicely at first.{'\n'}Then… less nicely. 😤
            </T>
            <View style={{ gap: 12, marginTop: 12 }}>
              <Button title='Get started' color='green' onPress={() => setStep('name')} />
              <Button title='I have a key' color='white' onPress={() => setStep('key')} />
            </View>
          </>
        ) : step === 'name' ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Character activity={{ ...waving, prop: '❓', anim: 'bounce' }} size={110} color={color} mood='normal' />
              <Bubble style={{ flex: 1 }}>
                <T weight='bold' size={17}>
                  What should I call you? Your buddies will see this.
                </T>
              </Bubble>
            </View>
            <Input value={name} onChangeText={setName} placeholder='Your name' autoFocus maxLength={30} onSubmitEditing={go} returnKeyType='go' />
            <View>
              <T weight='bold' size={14} color={C.muted} style={{ marginBottom: 8 }}>
                Pick your bird color
              </T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {BIRD_COLORS.map((c) => (
                  <Pressable key={c} onPress={() => setColor(c)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c, borderWidth: 4, borderColor: color === c ? C.ink : C.card }} />
                ))}
              </View>
            </View>
            {err ? (
              <T weight='bold' color={C.red}>
                {err}
              </T>
            ) : null}
            <Button title='Continue' color='green' loading={busy} onPress={go} />
            <Pressable onPress={() => setStep('hi')}>
              <T weight='bold' color={C.muted} center>
                Back
              </T>
            </Pressable>
          </>
        ) : (
          <>
            <T weight='black' size={26} center>
              Welcome back!
            </T>
            <T weight='bold' size={16} center color={C.muted}>
              Paste the secret key from the "Me" tab on your other device.
            </T>
            <Input value={key} onChangeText={setKey} placeholder='XXXXXXXX-xxxx-…' autoCapitalize='none' autoCorrect={false} />
            {err ? (
              <T weight='bold' color={C.red}>
                {err}
              </T>
            ) : null}
            <Button title='Log in' color='green' loading={busy} onPress={login} disabled={!key.trim()} />
            <Pressable onPress={() => setStep('hi')}>
              <T weight='bold' color={C.muted} center>
                Back
              </T>
            </Pressable>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
