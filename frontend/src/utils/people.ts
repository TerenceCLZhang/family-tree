import type { Person } from '../types';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

export function parseYear(value: string): number | null {
  const match = /^(\d{4})/.exec(value);
  return match ? Number(match[1]) : null;
}

export function formatDate(value: string): string {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const monthName = MONTHS[Number(match[2]) - 1];
  return monthName ? `${Number(match[3])} ${monthName} ${match[1]}` : value;
}

export function getFullName(person: Person): string {
  return [person.firstName, person.middleName, person.lastName].filter(Boolean).join(' ');
}

export function isValidDateInput(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function formatLifespan(person: Person): string {
  const birth = formatDate(person.dateOfBirth);
  const death = formatDate(person.dateOfDeath);
  if (birth && death) return `${birth} – ${death}`;
  if (birth) return `Born ${birth}`;
  if (death) return `Died ${death}`;
  return 'Dates unknown';
}

export function formatYears(person: Person): string {
  const birthYear = parseYear(person.dateOfBirth);
  const deathYear = parseYear(person.dateOfDeath);
  if (birthYear !== null && deathYear !== null) return `${birthYear} – ${deathYear}`;
  if (birthYear !== null) return `${birthYear} –`;
  if (deathYear !== null) return `– ${deathYear}`;
  return '';
}

export function formatAge(person: Person): string {
  if (!isValidDateInput(person.dateOfBirth) || !isValidDateInput(person.dateOfDeath)) return '';
  const [birthYear, birthMonth, birthDay] = person.dateOfBirth.split('-').map(Number);
  const [deathYear, deathMonth, deathDay] = person.dateOfDeath.split('-').map(Number);
  if (person.dateOfDeath < person.dateOfBirth) return '';
  let age = deathYear - birthYear;
  if (deathMonth < birthMonth || (deathMonth === birthMonth && deathDay < birthDay)) age -= 1;
  return `${age} years`;
}
