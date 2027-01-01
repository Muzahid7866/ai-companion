import type { ImageSourcePropType } from 'react-native'

/** One photo per feature. Sources and licences are listed in assets/photos/README.md. */
export const photos = {
  agenda: require('../../assets/photos/agenda.jpg'),
  library: require('../../assets/photos/library.jpg'),
  journal: require('../../assets/photos/journal.jpg'),
  focus: require('../../assets/photos/focus.jpg'),
  breathe: require('../../assets/photos/breathe.jpg'),
  kits: require('../../assets/photos/kits.jpg'),
  prompts: require('../../assets/photos/prompts.jpg'),
  decisions: require('../../assets/photos/decisions.jpg'),
  favorites: require('../../assets/photos/favorites.jpg'),
  meetings: require('../../assets/photos/meetings.jpg'),
  goals: require('../../assets/photos/goals.jpg'),
  memory: require('../../assets/photos/memory.jpg'),
  habits: require('../../assets/photos/habits.jpg'),
  mood: require('../../assets/photos/mood.jpg'),
  voice: require('../../assets/photos/voice.jpg'),
  coach: require('../../assets/photos/coach.jpg'),
  profile: require('../../assets/photos/profile.jpg'),
} satisfies Record<string, ImageSourcePropType>

export type Photo = keyof typeof photos
