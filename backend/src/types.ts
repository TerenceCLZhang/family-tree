export interface Person {
  id: string;
  displayName: string;
  firstName: string;
  middleName: string;
  lastName: string;
  description: string;
  photoUrl: string;
  dateOfBirth: string;
  dateOfDeath: string;
  parentIds: string[];
  spouseIds: string[];
  childrenIds: string[];
}

export interface FamilyData {
  people: Person[];
}

export interface PeopleListResponse {
  count: number;
  people: Person[];
}

export interface PersonDetailResponse {
  person: Person;
  parents: Person[];
  spouses: Person[];
  children: Person[];
  siblings: Person[];
}
