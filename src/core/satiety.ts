import { satietyRules } from '../data/satiety'

export const isLowSatiety = (value: number): boolean => value < satietyRules.lowBelow

export function satietyAfterDeath(satiety: number, casualMode: boolean): number {
  return casualMode ? satiety : Math.max(0, satiety - satietyRules.deathLoss)
}
