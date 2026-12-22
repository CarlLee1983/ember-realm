import { profiles, type MonsterBody } from '../data/impact-profiles'

/** 怪物的受擊材質；表上沒有的種類視為骨頭。 */
export function monsterBody(kind: string): MonsterBody {
  return profiles[kind]?.body ?? 'bone'
}
