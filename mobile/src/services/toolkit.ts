import type { Goal, Note, FoundMessage } from '../types/contract'
import { shiftDay } from './moods.ts'
import { matches } from './history.ts'

export function schedule(goals: Goal[], today: string) {
  const active = goals.filter(g => g.status === 'active')
  const dates = Array.from({ length: 7 }, (_, i) => shiftDay(today, i))
  const last = dates[6]
  return [
    { name: 'Overdue', items: active.filter(g => g.targetDate && g.targetDate < today)
      .sort((a,b) => a.targetDate!.localeCompare(b.targetDate!)) },
    ...dates.map(name => ({ name, items: active.filter(g => g.targetDate === name) })),
    { name: 'Later', items: active.filter(g => g.targetDate && g.targetDate > last)
      .sort((a,b) => a.targetDate!.localeCompare(b.targetDate!)) },
    { name: 'No date', items: active.filter(g => !g.targetDate) },
  ]
}

export type LibraryItem = { id: string; source: 'Notes' | 'Goals' | 'Companion' | 'Coach'; text: string; createdAt: string; favorite: boolean }
export function collect(notes: Note[], goals: Goal[], messages: FoundMessage[], query: string, favorites: boolean) {
  const entries: LibraryItem[] = [
    ...notes.map(n => ({ ...n, source: 'Notes' as const, favorite: !!n.pinned })),
    ...goals.map(g => ({ ...g, source: 'Goals' as const, favorite: false,
      text: [g.title, g.details, ...g.steps.map(step => step.text)].filter(Boolean).join('\n') })),
    ...messages.map(m => ({ ...m, source: m.persona === 'coach' ? 'Coach' as const : 'Companion' as const, favorite: !!m.starred })),
  ]
  return matches(entries, query).filter(item => !favorites || item.favorite)
    .sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}

export const templates = [
  ['Prepare for an interview', 'Research the company', 'Write three examples of my work', 'Practise with Career Coach', 'Prepare two questions'],
  ['Study for an exam', 'List the topics', 'Review the hardest topic', 'Take a timed practice test', 'Review mistakes'],
  ['Launch a project', 'Define the outcome', 'Build a first version', 'Collect feedback', 'Ship the update'],
  ['Update my portfolio', 'Choose three projects', 'Explain my contributions', 'Add results and screenshots', 'Check links'],
  ['Plan a trip', 'Choose dates', 'Set a budget', 'Compare routes', 'Prepare a packing list'],
  ['Build a reading routine', 'Choose a book', 'Pick a daily time', 'Read the first chapter', 'Write down a takeaway'],
]

export const worksheets = [
  ['Daily journal', 'What happened today?', 'How did I feel?', 'What will I do tomorrow?'],
  ['Gratitude', 'Something I appreciated', 'Someone who helped', 'A moment to remember'],
  ['Decision helper', 'What am I deciding?', 'Reasons for', 'Reasons against', 'My next step'],
  ['Weekly review', 'What worked?', 'What got in the way?', 'One change for next week'],
  ['Meeting notes', 'Topic', 'Key decisions', 'Action items and owners', 'Next check-in'],
  ['Brain dump', 'On my mind', 'Things I can act on', 'Things that can wait'],
  ['One good thing', 'A win', 'What made it possible?', 'How can I repeat it?'],
]

export function compose(sheet: string[], answers: string[], day: string) {
  const lines = sheet.slice(1).flatMap((label,i) => answers[i]?.trim() ? [label + '\n' + answers[i].trim()] : [])
  return lines.length ? [sheet[0] + ' · ' + day, ...lines].join('\n\n') : ''
}

export function breath(seconds: number, total: number, pace: number) {
  const elapsed = Math.max(0, Math.floor(seconds))
  const phase = elapsed % (2 * pace)
  return { label: elapsed >= total ? 'Complete' : phase < pace ? 'Breathe in' : 'Breathe out',
    left: Math.max(0, total - elapsed), count: elapsed >= total ? 0 : pace - phase % pace }
}

export function timeBlocks(minutes: number, work: number, rest: number) {
  const count = Math.floor((minutes + rest) / (work + rest))
  const pauses = Math.max(0, count - 1)
  return { count, pauses, spare: minutes - count * work - pauses * rest }
}

export const prompts = [
  ['companion','Plan the next hour','Help me prioritise the next hour. Ask what needs finishing first.','Agla ek ghanta plan karna hai. Pehle poochho kya khatam karna zaroori hai.'],
  ['companion','Reflect on today','Ask me three short questions about today, one at a time.','Aaj ke din ke baare mein teen chhote sawaal ek-ek karke poochho.'],
  ['companion','Make a packing list','Help me pack. Ask about my destination and trip length first.','Packing list banane mein help karo. Pehle jagah aur kitne din ka trip hai poochho.'],
  ['companion','Write a difficult message','Help me draft a kind but clear message. Ask who it is for and what I want to say.','Ek clear aur polite message likhna hai. Pehle poochho kisko aur kya kehna hai.'],
  ['companion','Explore a choice','Help me compare two options. Ask about my priorities before suggesting anything.','Do options compare karne hain. Pehle meri priorities samjho.'],
  ['companion','Quiz me','Ask what I am learning, then quiz me one question at a time and explain mistakes.','Pehle topic poochho, phir ek-ek sawaal poochho aur galti samjhao.'],
  ['coach','Practise an introduction','Help me prepare a 60-second introduction. Ask about my role and achievements.','60 second ka introduction taiyaar karna hai. Mera role aur achievements poochho.'],
  ['coach','Improve my CV','Help me rewrite a CV bullet using only facts I give you. Ask for the bullet first.','CV ka ek point improve karna hai. Pehle point poochho aur sirf mere diye facts use karo.'],
  ['coach','Practise negotiation','Role-play a conversation about my responsibilities. Ask about my goals first.','Responsibilities par manager ke saath conversation practice karni hai. Pehle mera goal poochho.'],
  ['coach','Build a learning plan','Create a four-week study plan. Ask about my current skills and time first.','Chaar hafte ka study plan banana hai. Pehle meri skills aur available time poochho.'],
  ['coach','Review a presentation','Ask for my presentation outline, then suggest a stronger opening and ending.','Presentation ki outline poochho, phir opening aur ending improve karne mein help karo.'],
  ['coach','Find project ideas','Ask what skills I want to demonstrate, then suggest three portfolio projects.','Pehle skills poochho, phir portfolio ke liye teen project ideas do.'],
] as const
