// The activity catalog. Each one pairs a goal with a little animated scene of Doy doing it.
// To add a new built-in activity, add an entry to ACTIVITIES:
//   prop:  an emoji Doy holds/wears (or a drawn prop: 'drumkit' | 'dumbbell')
//   anim:  one of the animation presets in components/Character.tsx
//   spot:  for anim 'wear', where on Doy the prop goes
//   ideas: quick picks in the goal editor; each can swap the prop and preset the wording, schedule and checklist
//   steps: checklist suggestions offered in the editor

import type { CustomActivity } from './api'

export type Anim = 'bounce' | 'drum' | 'strum' | 'run' | 'float' | 'lift' | 'read' | 'wiggle' | 'wear' | 'clean' | 'cook'
export type Remind = 'nag' | 'once'
export type Spot = 'eyes' | 'mouth' | 'head' | 'wing' | 'body' | 'feet' | 'side'

export interface Idea {
  key: string
  label: string
  title: string
  prop?: string
  spot?: Spot
  days?: number
  deadline?: number | null
  steps?: string[]
  remind?: Remind
}

export interface Activity {
  id: string // 'base' or 'base:ideaKey' for a variant
  name: string
  prop: string
  anim: Anim
  color: string // tile background
  title: string // default goal wording, reads after "Don't forget to…"
  spot?: Spot
  deadline?: number | null // default deadline when picked
  remind?: Remind // 'once' for things that need one heads-up, not a nagging afternoon
  ideas?: Idea[]
  steps?: string[]
  custom?: boolean
}

export const ANIMS: Array<{ id: Anim; name: string }> = [
  { id: 'bounce', name: 'Hop' },
  { id: 'wiggle', name: 'Wiggle' },
  { id: 'strum', name: 'Sway' },
  { id: 'drum', name: 'Bang' },
  { id: 'run', name: 'Run' },
  { id: 'lift', name: 'Lift' },
  { id: 'read', name: 'Focus' },
  { id: 'float', name: 'Float' },
  { id: 'wear', name: 'Wear it' },
  { id: 'clean', name: 'Scrub' },
  { id: 'cook', name: 'Cook' }
]

// day bitmasks (bit 0 = Sunday)
const MON_THU = 0b0010010
const WEEKDAYS = 0b0111110
const SAT = 0b1000000
const SUN = 0b0000001

export const ACTIVITIES: Activity[] = [
  { id: 'drums', name: 'Drums', prop: 'drumkit', anim: 'drum', color: '#FFE1C7', title: 'practice your drum fundamentals' },
  {
    id: 'device',
    name: 'Wear device',
    prop: '🦷',
    anim: 'wear',
    spot: 'mouth',
    color: '#DDF3F0',
    title: 'wear your retainer',
    remind: 'once',
    deadline: 23 * 60,
    ideas: [
      { key: 'retainer', label: 'Retainer', title: 'wear your retainer', prop: '🦷', spot: 'mouth', deadline: 23 * 60 },
      { key: 'nightguard', label: 'Night guard', title: 'put in your night guard', prop: '🦷', spot: 'mouth', deadline: 23 * 60 },
      { key: 'brace', label: 'Hand brace', title: 'wear your hand brace', prop: '🖐️', spot: 'wing', deadline: 9 * 60 },
      { key: 'glasses', label: 'Glasses', title: 'wear your glasses', prop: '👓', spot: 'eyes', deadline: 9 * 60 },
      { key: 'hearing', label: 'Hearing aids', title: 'put in your hearing aids', prop: '🦻', spot: 'side', deadline: 10 * 60 },
      { key: 'posture', label: 'Posture brace', title: 'wear your posture brace', prop: '🦺', spot: 'body', deadline: 9 * 60 },
      { key: 'socks', label: 'Compression socks', title: 'put on your compression socks', prop: '🧦', spot: 'feet', deadline: 10 * 60 },
      { key: 'cpap', label: 'CPAP', title: 'use your CPAP tonight', prop: '💤', spot: 'head', deadline: 23 * 60 + 30 },
      { key: 'sensor', label: 'Sensor change', title: 'change your glucose sensor', prop: '🩹', spot: 'wing' }
    ]
  },
  {
    id: 'clean',
    name: 'Cleaning',
    prop: '🧹',
    anim: 'clean',
    color: '#E9F2DA',
    title: 'tidy up for 15 minutes',
    steps: ['Dishes', 'Wipe counters', 'Laundry', 'Vacuum', 'Make the bed', 'Take out trash', 'Bathroom', 'Litter box', 'Change sheets', 'Water plants'],
    ideas: [
      { key: 'tidy', label: 'Daily tidy', title: 'tidy up for 15 minutes', prop: '🧹', steps: ['Dishes', 'Wipe counters', 'Make the bed'] },
      { key: 'kitchen', label: 'Kitchen', title: 'clean the kitchen', prop: '🍽️', steps: ['Dishes', 'Wipe counters', 'Sweep the floor'] },
      { key: 'laundry', label: 'Laundry', title: 'do the laundry', prop: '🧺', steps: ['Wash', 'Dry', 'Fold and put away'] },
      { key: 'bathroom', label: 'Bathroom', title: 'clean the bathroom', prop: '🧽', days: SAT, steps: ['Toilet', 'Sink and mirror', 'Shower', 'Floor'] },
      { key: 'trash', label: 'Trash night', title: 'take out the trash', prop: '🗑️', days: SUN, deadline: 21 * 60, remind: 'once' }
    ]
  },
  {
    id: 'cook',
    name: 'Cooking',
    prop: '🍳',
    anim: 'cook',
    color: '#FFF1CF',
    title: 'cook yourself a real meal',
    steps: ['Plan the meal', 'Get groceries', 'Cook', 'Clean up'],
    ideas: [
      { key: 'dinner', label: 'Dinner', title: 'cook yourself dinner', prop: '🍳', deadline: 20 * 60 },
      { key: 'breakfast', label: 'Breakfast', title: 'make a real breakfast', prop: '🥞', deadline: 10 * 60, remind: 'once' },
      { key: 'lunch', label: 'Pack lunch', title: 'pack your lunch', prop: '🥪', days: WEEKDAYS, deadline: 9 * 60, remind: 'once' },
      { key: 'prep', label: 'Meal prep', title: 'meal prep for the week', prop: '🥘', days: SUN, steps: ['Plan the meals', 'Get groceries', 'Cook', 'Pack containers'] },
      { key: 'recipe', label: 'New recipe', title: 'try a new recipe', prop: '🍝', days: SAT }
    ]
  },
  {
    id: 'diet',
    name: 'Diet',
    prop: '🥗',
    anim: 'bounce',
    color: '#E4F5D8',
    title: 'stick to your eating plan today',
    remind: 'once',
    steps: ['Breakfast logged', 'Lunch logged', 'Dinner logged'],
    ideas: [
      { key: '52', label: '5:2 fast day', title: 'stick to 500 calories (fast day)', prop: '🥗', days: MON_THU, deadline: null },
      { key: '168', label: '16:8 window', title: 'stop eating by 8 PM', prop: '⏰', deadline: 20 * 60 },
      { key: 'nosugar', label: 'No sugar', title: 'skip the sugar today', prop: '🍬', deadline: null },
      { key: 'veggies', label: 'Veggies', title: 'eat 5 servings of veggies', prop: '🥦', deadline: null },
      { key: 'log', label: 'Log meals', title: 'log everything you eat', prop: '📝', deadline: null, steps: ['Breakfast logged', 'Lunch logged', 'Dinner logged', 'Snacks logged'] },
      { key: 'protein', label: 'Protein', title: 'hit your protein goal', prop: '🍗', deadline: null },
      { key: 'nosnack', label: 'No late snacks', title: 'no snacks after dinner', prop: '🌙', deadline: null }
    ]
  },
  { id: 'guitar', name: 'Guitar', prop: '🎸', anim: 'strum', color: '#FFD9D9', title: 'practice guitar' },
  { id: 'trumpet', name: 'Trumpet', prop: '🎺', anim: 'strum', color: '#FFF0C9', title: 'practice trumpet' },
  { id: 'sax', name: 'Saxophone', prop: '🎷', anim: 'strum', color: '#FFE9C2', title: 'practice saxophone' },
  { id: 'violin', name: 'Violin', prop: '🎻', anim: 'strum', color: '#F6E1D3', title: 'practice violin' },
  { id: 'flute', name: 'Flute', prop: '🪈', anim: 'strum', color: '#E3EEF7', title: 'practice flute' },
  { id: 'run', name: 'Running', prop: '👟', anim: 'run', color: '#D7F2FF', title: 'go for a run' },
  { id: 'gym', name: 'Workout', prop: 'dumbbell', anim: 'lift', color: '#E3E7EE', title: 'work out' },
  { id: 'read', name: 'Reading', prop: '📖', anim: 'read', color: '#FFF0C9', title: 'read 20 pages' },
  {
    id: 'vitamins',
    name: 'Meds',
    prop: '💊',
    anim: 'bounce',
    color: '#FFE0E6',
    title: 'take your meds',
    remind: 'once',
    ideas: [
      { key: 'meds', label: 'Meds', title: 'take your meds', prop: '💊' },
      { key: 'vitamins', label: 'Vitamins', title: 'take your vitamins', prop: '💊' },
      { key: 'drops', label: 'Eye drops', title: 'use your eye drops', prop: '💧' },
      { key: 'inhaler', label: 'Inhaler', title: 'use your inhaler', prop: '🫁' },
      { key: 'shot', label: 'Injection', title: 'take your shot', prop: '💉' }
    ]
  },
  { id: 'meditate', name: 'Meditate', prop: '✨', anim: 'float', color: '#E8E4FF', title: 'meditate for 10 minutes' },
  { id: 'piano', name: 'Piano', prop: '🎹', anim: 'drum', color: '#E6E1FF', title: 'practice piano' },
  { id: 'sing', name: 'Singing', prop: '🎤', anim: 'strum', color: '#FFE0F0', title: 'do your vocal warmups' },
  { id: 'walk', name: 'Walk', prop: '🌳', anim: 'run', color: '#DDF5D5', title: 'go for a walk' },
  { id: 'bike', name: 'Cycling', prop: '🚲', anim: 'run', color: '#D9F3EC', title: 'go for a ride' },
  { id: 'stretch', name: 'Stretch', prop: '🧘', anim: 'float', color: '#F1E4FF', title: 'stretch' },
  { id: 'study', name: 'Study', prop: '📚', anim: 'read', color: '#FFE9C2', title: 'study' },
  { id: 'language', name: 'Language', prop: '💬', anim: 'bounce', color: '#D8EEFF', title: 'practice your new language' },
  { id: 'write', name: 'Writing', prop: '✏️', anim: 'wiggle', color: '#FFF3D6', title: 'write 500 words' },
  { id: 'journal', name: 'Journal', prop: '📓', anim: 'read', color: '#F6E6D8', title: 'write in your journal' },
  { id: 'code', name: 'Coding', prop: '💻', anim: 'drum', color: '#DDE6F5', title: 'code for an hour' },
  { id: 'draw', name: 'Drawing', prop: '🎨', anim: 'wiggle', color: '#FFE3D3', title: 'draw something' },
  { id: 'water', name: 'Water', prop: '💧', anim: 'bounce', color: '#D6F0FF', title: 'drink 8 glasses of water' },
  { id: 'plants', name: 'Plants', prop: '🪴', anim: 'bounce', color: '#DCF3D9', title: 'water the plants', remind: 'once' },
  { id: 'dog', name: 'Dog walk', prop: '🐕', anim: 'run', color: '#F5E7D6', title: 'walk the dog' },
  { id: 'teeth', name: 'Floss', prop: '🦷', anim: 'wiggle', color: '#EAF6FF', title: 'floss', remind: 'once', deadline: 22 * 60 + 30 },
  { id: 'sleep', name: 'Bedtime', prop: '🌙', anim: 'float', color: '#E1E3F7', title: 'get in bed on time', remind: 'once', deadline: 22 * 60 + 30 },
  { id: 'nophone', name: 'No phone', prop: '📵', anim: 'bounce', color: '#FFE3E3', title: 'take an hour off your phone' }
]

const FALLBACK: Activity = { id: 'custom', name: 'Custom', prop: '⭐', anim: 'bounce', color: '#FFF0C9', title: '' }

export function fromCustom(c: CustomActivity): Activity {
  return { id: c.id, name: c.name, prop: c.emoji, anim: (c.anim as Anim) || 'bounce', color: c.color, title: c.name.toLowerCase(), spot: 'body', custom: true }
}

export function baseId(id: string): string {
  return id.split(':')[0]
}

// apply an idea to its activity: the variant gets its own id ('base:key') so the goal remembers the prop
export function withIdea(a: Activity, idea: Idea): Activity {
  return { ...a, id: `${baseId(a.id)}:${idea.key}`, prop: idea.prop ?? a.prop, spot: idea.spot ?? a.spot }
}

export function findActivity(id: string, custom: CustomActivity[] = []): Activity {
  const [base, variant] = id.split(':')
  const built = ACTIVITIES.find((a) => a.id === base)
  if (built) {
    const idea = variant ? built.ideas?.find((i) => i.key === variant) : undefined
    return idea ? withIdea(built, idea) : built
  }
  const c = custom.find((a) => a.id === id)
  return c ? fromCustom(c) : FALLBACK
}

export const TILE_COLORS = ['#FFE1C7', '#FFD9D9', '#E6E1FF', '#D7F2FF', '#DDF5D5', '#FFF0C9', '#FFE0F0', '#E3E7EE']
