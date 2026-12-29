import { formatAge } from '../src/utils/people';
import { buildTimeline } from '../src/utils/timeline';
import { makePerson } from './fixtures';

test('builds a chronological timeline with ages and related-person links', () => {
  const victoria = makePerson({
    id: 'v',
    displayName: 'Queen Victoria',
    dateOfBirth: '1819-05-24',
    dateOfDeath: '1901-01-22'
  });
  const albert = makePerson({
    id: 'a',
    displayName: 'Prince Albert',
    dateOfBirth: '1819-08-26',
    dateOfDeath: '1861-12-14'
  });
  const edward = makePerson({
    id: 'e',
    displayName: 'Edward VII',
    dateOfBirth: '1841-11-09'
  });

  const events = buildTimeline({
    person: victoria,
    parents: [],
    spouses: [albert],
    children: [edward],
    siblings: []
  });

  expect(events.map((event) => [event.date, event.title, event.age, event.personId ?? null])).toEqual([
    ['1819-05-24', 'Born', null, null],
    ['1841-11-09', 'Birth of Edward VII', 22, 'e'],
    ['1861-12-14', 'Prince Albert died', 42, 'a'],
    ['1901-01-22', 'Died', 81, null]
  ]);
  expect(formatAge(victoria)).toBe('81 years');
});
