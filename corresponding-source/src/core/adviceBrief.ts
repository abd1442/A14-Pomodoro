import copy from './adviceBriefCopy.json'
import type { AppLanguage } from './localization'
import { registeredStudyCopy } from './studyCopyRegistry'
export function adviceBrief(id:string,language:AppLanguage):string {
  const text=(registeredStudyCopy(language,'adviceBrief')?.[id] as string | undefined) ?? (copy as Record<string,Record<AppLanguage,string>>)[id]?.[language]
  if(!text)throw Error('Missing concise advice translation: '+id+':'+language)
  return text
}
