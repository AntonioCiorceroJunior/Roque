export function schedule(previous, clean, day) {
  if (previous?.last === day) return previous;
  const stage = clean ? Math.min((previous?.stage || 0) + 1, 4) : 0;
  return { last: day, stage, due: day + [1, 2, 5, 12, 30][stage] };
}

export function today(date = new Date()) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
}

export function dueTasks(queue, records, day = today()) {
  return Object.values(queue)
    .filter(task => !records[task[0]] || records[task[0]].due <= day)
    .sort((a, b) => (records[a[0]]?.due ?? 0) - (records[b[0]]?.due ?? 0));
}
