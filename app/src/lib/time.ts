export function fmtTime(min: number): string {
  const h = Math.floor(min / 60) % 24
  const m = min % 60
  const ampm = h < 12 ? 'AM' : 'PM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`
}

export function fmtLeft(mins: number): string {
  if (mins <= 0) return 'time is up'
  if (mins < 60) return `${mins}m left`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m ? `${h}h ${m}m left` : `${h}h left`
}

export const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

export function fmtDays(days: number): string {
  if (days === 127) return 'Every day'
  if (days === 0b0111110) return 'Weekdays'
  if (days === 0b1000001) return 'Weekends'
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return names.filter((_, i) => days & (1 << i)).join(', ')
}

export function urgency(mins: number | null): 'none' | 'calm' | 'soon' | 'close' | 'panic' {
  if (mins === null) return 'none'
  if (mins > 180) return 'calm'
  if (mins > 60) return 'soon'
  if (mins > 15) return 'close'
  return 'panic'
}
