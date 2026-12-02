/** Whether the tenth frame requires a new rack before the next roll. */
export function needsFreshRack(tenthRolls = []) {
  const rolls = tenthRolls.map(Number);
  if (rolls.length === 1) return rolls[0] === 10;
  if (rolls.length === 2) {
    if (rolls[0] === 10) return rolls[1] === 10;
    return rolls[0] + rolls[1] === 10;
  }
  return false;
}
