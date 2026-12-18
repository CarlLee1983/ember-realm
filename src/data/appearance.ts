export type Gender = 'male' | 'female'

/** 舊版六職業各有一組無後綴的原圖。 */
export function defaultGender(id: string): Gender {
  return id === 'ashhunter' || id === 'bladedancer' || id === 'lampbearer' ? 'female' : 'male'
}

export function classArtId(id: string, gender?: Gender): string {
  return gender === undefined || gender === defaultGender(id) ? id : `${id}-${gender}`
}

export function isGender(value: unknown): value is Gender {
  return value === 'female' || value === 'male'
}
