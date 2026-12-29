import type { Person } from '../src/types';

export function makePerson(overrides: Partial<Person> & { id: string; displayName: string }): Person {
  return {
    firstName: '',
    middleName: '',
    lastName: '',
    description: '',
    photoUrl: '',
    dateOfBirth: '',
    dateOfDeath: '',
    parentIds: [],
    spouseIds: [],
    childrenIds: [],
    ...overrides
  };
}
