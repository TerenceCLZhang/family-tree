import type { PersonDetailResponse } from '../types';

export interface TimelineEvent {
  id: string;
  date: string;
  title: string;
  kind: 'birth' | 'family' | 'death';
  relation?: string;
  age: number | null;
  personId?: string;
}

function parseIsoDate(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function yearsBetween(fromIso: string, toIso: string): number | null {
  const from = parseIsoDate(fromIso);
  const to = parseIsoDate(toIso);
  if (!from || !to) return null;
  let years = to.year - from.year;
  if (to.month < from.month || (to.month === from.month && to.day < from.day)) years -= 1;
  return years < 0 ? null : years;
}

const KIND_ORDER: Record<TimelineEvent['kind'], number> = { birth: 0, family: 1, death: 2 };

export function buildTimeline(detail: PersonDetailResponse): TimelineEvent[] {
  const person = detail.person;
  const events: TimelineEvent[] = [];

  if (person.dateOfBirth) {
    events.push({
      id: 'birth',
      date: person.dateOfBirth,
      title: 'Born',
      kind: 'birth',
      age: null
    });
  }

  for (const spouse of detail.spouses) {
    if (!spouse.dateOfDeath) continue;
    events.push({
      id: `spouse-death-${spouse.id}`,
      date: spouse.dateOfDeath,
      title: `${spouse.displayName} died`,
      kind: 'family',
      relation: 'Spouse',
      age: person.dateOfBirth ? yearsBetween(person.dateOfBirth, spouse.dateOfDeath) : null,
      personId: spouse.id
    });
  }

  for (const child of detail.children) {
    if (!child.dateOfBirth) continue;
    events.push({
      id: `child-birth-${child.id}`,
      date: child.dateOfBirth,
      title: `Birth of ${child.displayName}`,
      kind: 'family',
      relation: 'Child',
      age: person.dateOfBirth ? yearsBetween(person.dateOfBirth, child.dateOfBirth) : null,
      personId: child.id
    });
  }

  if (person.dateOfDeath) {
    events.push({
      id: 'death',
      date: person.dateOfDeath,
      title: 'Died',
      kind: 'death',
      age: person.dateOfBirth ? yearsBetween(person.dateOfBirth, person.dateOfDeath) : null
    });
  }

  return events.sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    const byKind = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
    if (byKind !== 0) return byKind;
    return a.title.localeCompare(b.title);
  });
}
