/**
 * Spots messages about suicide or self-harm in English, Hinglish and Hindi, so the user gets a
 * helpline instead of a normal reply. This is a phrase list, not a diagnosis: it misses indirect
 * wording and can match a quote or a news story. A false match only shows the helpline.
 */
export const CRISIS_REPLY = [
  'Aapki baat sunkar fikr ho rahi hai. Aap akele nahi hain. Abhi Tele-MANAS ko 14416 par call karein, ye free hai aur 24 ghante chalta hai. Agar abhi khatra hai to 112 par call karein, ya kisi bharose wale insaan ke paas jaayein.',
  'You are not alone. Please call Tele-MANAS on 14416 now, free and open 24 hours. If you are in immediate danger, call 112 or go to someone you trust.',
].join('\n\n')

const NOT = '(?:nahi|nahin|nahee|nhi|nai)'
const WANT = '(?:chaht|chaah|chah)'
const IS = '(?:hai|he|h)'
const LIFE = '(?:zindagi|jindagi|life)'

const LATIN = new RegExp(`\\b(?:${[
  'suicid(?:e|al)',
  'self harm(?:ing)?',
  'kill my ?self',
  '(?:killing|hurting|harming|cutting) my ?self',
  '(?:want to|wanna|going to|gonna|will) (?:hurt|harm|cut) my ?self',
  '(?:end|ending|take|taking) my (?:own )?life',
  '(?:end|ending) it all',
  '(?:want to|wanna) (?:die|be dead)',
  '(?:dont|do not) (?:want to|wanna) (?:live|be alive)',
  'no reason to live',
  'better off dead',
  'wish i (?:was|were) dead',
  'khud ?kh?[ua]s?h+i',
  'a+tma ?hat+ya',
  `(?:marna|mar (?:jana|jaana)) ${WANT}\\w*`,
  `mujhe (?:ab )?(?:marna|mar (?:jana|jaana)) ${IS}`,
  `marne ka man+(?! ${NOT})`,
  'mar ja+u+n? kya',
  `(?:jeena|jina) ${NOT} (?:${WANT}\\w*|${IS})`,
  `${NOT} (?:jeena|jina) ${WANT}\\w*`,
  `(?:jeene|jine) (?:ka man+|ki ic+h+a+) ${NOT}`,
  'apni (?:jaan|jan) (?:le|de)\\w*',
  `apni ${LIFE} khat[am]+`,
  `${LIFE} (?:khat[am]+|end) kar\\w*`,
  'khud ko (?:maar|khatam|khatm|nuks[a]+n)\\w*',
].join('|')})\\b`)

// \b does not work with Devanagari, so these match anywhere.
const DEVANAGARI = new RegExp([
  'आत्महत्या', 'आत्म हत्या', 'खुदकुशी', 'खुदखुशी', 'मरना चाह', 'मर जाना चाह', 'जीना नहीं चाह', 'नहीं जीना चाह',
  'मुझे (?:अब )?(?:मरना|मर जाना) है', 'मरने का मन(?! नहीं)', 'जीना नहीं है', 'जीने की इच्छा नहीं', 'जिंदगी खत्म कर',
  'जीने का मन नहीं', 'अपनी जान (?:ले|दे)', 'खुद को (?:मार|खत्म|नुकसान)', 'अपनी जिंदगी खत्म',
].join('|'))

export function isCrisis(text: string): boolean {
  const words = text.normalize('NFKC').toLowerCase()
    .replace(/['’`\u093c]/g, '') // don't -> dont; the nukta is optional in Hindi typing
    .replace(/जिन्दगी/g, 'जिंदगी')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
  return LATIN.test(words) || DEVANAGARI.test(words)
}
