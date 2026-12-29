import fs from 'fs';
import path from 'path';
import type { FamilyData, Person } from './types';

export const ROOT = path.resolve(__dirname, '..', '..');
export const DATA_PATH = process.env.FAMILY_DATA_PATH
  ? path.resolve(process.env.FAMILY_DATA_PATH)
  : path.join(ROOT, 'data', 'family.json');
export const PHOTOS_DIR = process.env.FAMILY_PHOTOS_DIR
  ? path.resolve(process.env.FAMILY_PHOTOS_DIR)
  : path.join(ROOT, 'data', 'photos');
export const FRONTEND_DIST = path.join(ROOT, 'frontend', 'dist');

function uniqueStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(value.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map((item) => item.trim()))
  );
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function normalizePerson(raw: Partial<Person>): Person {
  return {
    id: text(raw.id),
    displayName: text(raw.displayName),
    firstName: text(raw.firstName),
    middleName: text(raw.middleName),
    lastName: text(raw.lastName),
    description: text(raw.description),
    photoUrl: text(raw.photoUrl),
    dateOfBirth: text(raw.dateOfBirth),
    dateOfDeath: text(raw.dateOfDeath),
    parentIds: uniqueStrings(raw.parentIds),
    spouseIds: uniqueStrings(raw.spouseIds),
    childrenIds: uniqueStrings(raw.childrenIds)
  };
}

export function loadData(): FamilyData {
  if (!fs.existsSync(DATA_PATH)) {
    return { people: [] };
  }
  const raw = fs.readFileSync(DATA_PATH, 'utf8');
  const parsed = JSON.parse(raw) as Partial<FamilyData>;
  return {
    people: Array.isArray(parsed.people) ? parsed.people.map((person) => normalizePerson(person)) : []
  };
}

export function saveData(data: FamilyData): void {
  fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2) + '\n', 'utf8');
}
