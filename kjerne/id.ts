// Ids for what is made here: conversations, turns, jobs and questions. Unique also without `crypto`.
let teller = 0;

export function nyId(prefiks: string): string {
  const tilfeldig = typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefiks}-${Date.now().toString(36)}-${(teller++).toString(36)}-${tilfeldig}`;
}
