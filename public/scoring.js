export class BowlingScore {
  constructor() { this.rolls = []; this.frame = 1; this.rollInFrame = 0; this.finished = false; }
  reset() { this.rolls = []; this.frame = 1; this.rollInFrame = 0; this.finished = false; }
  addRoll(pins) {
    if (this.finished || !Number.isInteger(pins) || pins < 0 || pins > 10) return false;
    if (this.frame < 10 && this.rollInFrame === 1 && pins > 10 - this.rolls[this.rolls.length - 1]) return false;
    if (this.frame === 10) { let tenthIndex = 0; for (let f = 0; f < 9; f++) { if (this.rolls[tenthIndex] === 10) tenthIndex++; else tenthIndex += 2; } const tenth = this.rolls.slice(tenthIndex); if (tenth.length === 1 && tenth[0] !== 10 && pins > 10 - tenth[0]) return false; if (tenth.length >= 2 && tenth[0] !== 10 && tenth[0] + tenth[1] !== 10) return false; if (tenth.length >= 3) return false; }
    this.rolls.push(pins);
    if (this.frame < 10) {
      if (this.rollInFrame === 0 && pins === 10) { this.frame++; this.rollInFrame = 0; }
      else if (this.rollInFrame === 0) this.rollInFrame = 1;
      else { this.frame++; this.rollInFrame = 0; }
    } else {
      let tenthIndex = 0; for (let f = 0; f < 9; f++) { if (this.rolls[tenthIndex] === 10) tenthIndex++; else tenthIndex += 2; } const tenth = this.rolls.slice(tenthIndex);
      if (tenth.length >= 3 || (tenth.length === 2 && tenth[0] !== 10 && tenth[0] + tenth[1] < 10)) this.finished = true;
    }
    return true;
  }
  score() {
    let total = 0, i = 0; const frames = [];
    for (let f = 0; f < 10; f++) {
      if (i >= this.rolls.length) { frames.push({ rolls: [], score: null, cumulative: null }); continue; }
      if (f < 9 && this.rolls[i] === 10) {
        const ready = i + 2 < this.rolls.length; const value = 10 + (this.rolls[i + 1] ?? 0) + (this.rolls[i + 2] ?? 0);
        if (ready) total += value; frames.push({ rolls: [10], score: ready ? value : null, cumulative: ready ? total : null }); i++;
      } else if (f < 9 && i + 1 < this.rolls.length) {
        const a = this.rolls[i], b = this.rolls[i + 1], spare = a + b === 10; const ready = !spare || i + 2 < this.rolls.length;
        const value = spare ? 10 + (this.rolls[i + 2] ?? 0) : a + b; if (ready) total += value;
        frames.push({ rolls: [a,b], score: ready ? value : null, cumulative: ready ? total : null }); i += 2;
      } else if (f < 9) { frames.push({ rolls: this.rolls.slice(i), score: null, cumulative: null }); i = this.rolls.length; }
      else { const final = this.rolls.slice(i); const complete = (final.length >= 3) || (final.length >= 2 && final[0] !== 10 && final[0] + final[1] < 10); const value = final.reduce((a,b)=>a+b,0); if (complete) total += value; frames.push({ rolls: final, score: complete ? value : null, cumulative: complete ? total : null }); }
    }
    return { total, frames };
  }
}
export function frameLabel(rolls) { if (!rolls.length) return ''; if (rolls[0] === 10) return 'X'; if (rolls.length > 1 && rolls[0] + rolls[1] === 10) return `${rolls[0]} /`; return rolls.map(v => v === 0 ? '-' : v).join(' '); }
