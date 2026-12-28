import { Router, type Request, type Response } from 'express';
import { randomUUID } from 'crypto';
import { loadData, saveData } from '../data';
import { deletePhotoIfUnused, savePhotoFromDataUrl } from '../photos';
import type { FamilyData, Person } from '../types';

const router = Router();

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const MAX_LENGTHS: Record<string, number> = {
  displayName: 120,
  firstName: 80,
  middleName: 80,
  lastName: 80,
  description: 5000
};

type RelationKey = 'parentIds' | 'spouseIds' | 'childrenIds';
type PersonFields = Pick<
  Person,
  | 'displayName'
  | 'firstName'
  | 'middleName'
  | 'lastName'
  | 'description'
  | 'photoUrl'
  | 'dateOfBirth'
  | 'dateOfDeath'
>;

type ParseResult =
  | { ok: true; fields: PersonFields; relations: Partial<Record<RelationKey, string[]>> }
  | { ok: false; error: string };

function isValidDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePersonInput(body: unknown, existing: Person | null): ParseResult {
  if (!isRecord(body)) {
    return { ok: false, error: 'Request body must be a JSON object' };
  }

  const fields: Partial<PersonFields> = {};
  const textKeys = ['displayName', 'firstName', 'middleName', 'lastName', 'description'] as const;
  for (const key of textKeys) {
    const value = body[key];
    if (value === undefined) {
      fields[key] = existing ? existing[key] : '';
    } else if (typeof value !== 'string') {
      return { ok: false, error: `${key} must be a string` };
    } else {
      const trimmed = value.trim();
      if (trimmed.length > MAX_LENGTHS[key]) {
        return { ok: false, error: `${key} is too long (max ${MAX_LENGTHS[key]} characters)` };
      }
      fields[key] = trimmed;
    }
  }

  const dateKeys = ['dateOfBirth', 'dateOfDeath'] as const;
  for (const key of dateKeys) {
    const value = body[key];
    if (value === undefined) {
      fields[key] = existing ? existing[key] : '';
    } else if (typeof value !== 'string') {
      return { ok: false, error: `${key} must be a string in YYYY-MM-DD format` };
    } else {
      const trimmed = value.trim();
      if (trimmed !== '' && !isValidDate(trimmed)) {
        return { ok: false, error: `${key} must be a valid date in YYYY-MM-DD format` };
      }
      fields[key] = trimmed;
    }
  }

  const photoRaw = body.photoUrl;
  if (photoRaw === undefined) {
    fields.photoUrl = existing ? existing.photoUrl : '';
  } else if (typeof photoRaw !== 'string') {
    return { ok: false, error: 'photoUrl must be a string' };
  } else {
    const trimmed = photoRaw.trim();
    if (trimmed.length > 2048) {
      return { ok: false, error: 'photoUrl is too long' };
    }
    if (trimmed !== '' && !/^(https?:\/\/|\/(?!\/))/i.test(trimmed)) {
      return { ok: false, error: 'photoUrl must be an http(s) URL or a site-relative path' };
    }
    fields.photoUrl = trimmed;
  }

  if (!fields.displayName) {
    return { ok: false, error: 'Display name is required' };
  }
  if (!fields.dateOfBirth) {
    return { ok: false, error: 'Date of birth is required' };
  }
  if (fields.dateOfDeath && fields.dateOfDeath < fields.dateOfBirth) {
    return { ok: false, error: 'Date of death cannot be before date of birth' };
  }

  const relations: Partial<Record<RelationKey, string[]>> = {};
  for (const key of ['parentIds', 'spouseIds', 'childrenIds'] as const) {
    const value = body[key];
    if (value === undefined) continue;
    if (!Array.isArray(value) || value.some((id) => typeof id !== 'string')) {
      return { ok: false, error: `${key} must be an array of person ids` };
    }
    relations[key] = Array.from(
      new Set(value.map((id) => (id as string).trim()).filter(Boolean))
    );
  }

  return { ok: true, fields: fields as PersonFields, relations };
}

function validateRelationConflicts(
  data: FamilyData,
  selfId: string | null,
  relations: Partial<Record<RelationKey, string[]>>
): string | null {
  const existing = selfId ? findPerson(data, selfId) : undefined;
  const parentIds = new Set(relations.parentIds ?? existing?.parentIds ?? []);
  const spouseIds = new Set(relations.spouseIds ?? existing?.spouseIds ?? []);
  const childrenIds = new Set(relations.childrenIds ?? existing?.childrenIds ?? []);

  for (const id of parentIds) {
    if (childrenIds.has(id)) return 'A person cannot be both a parent and a child of the same person';
    if (spouseIds.has(id)) return 'A person cannot be both a parent and a spouse of the same person';
  }
  for (const id of childrenIds) {
    if (spouseIds.has(id)) return 'A person cannot be both a child and a spouse of the same person';
  }
  return null;
}

function wouldCreateParentCycle(
  data: FamilyData,
  selfId: string | null,
  relations: Partial<Record<RelationKey, string[]>>
): boolean {
  const existing = selfId ? findPerson(data, selfId) : undefined;
  const proposedId = selfId ?? '__new_person__';
  const parentIds = relations.parentIds ?? existing?.parentIds ?? [];
  const childrenIds = relations.childrenIds ?? existing?.childrenIds ?? [];

  const parentMap = new Map<string, string[]>();
  for (const person of data.people) {
    parentMap.set(person.id, [...person.parentIds]);
  }
  parentMap.set(proposedId, [...parentIds]);

  const nextChildren = new Set(childrenIds);
  for (const childId of childrenIds) {
    const list = parentMap.get(childId);
    if (list && !list.includes(proposedId)) list.push(proposedId);
  }
  for (const previousChildId of existing?.childrenIds ?? []) {
    if (nextChildren.has(previousChildId)) continue;
    const list = parentMap.get(previousChildId);
    if (list) parentMap.set(previousChildId, list.filter((id) => id !== proposedId));
  }

  const stack = [...parentIds];
  const seen = new Set<string>();
  while (stack.length > 0) {
    const id = stack.pop() as string;
    if (id === proposedId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const parentId of parentMap.get(id) ?? []) stack.push(parentId);
  }
  return false;
}

function validateRelationTargets(
  data: FamilyData,
  selfId: string | null,
  relations: Partial<Record<RelationKey, string[]>>
): string | null {
  for (const [key, ids] of Object.entries(relations)) {
    for (const id of ids || []) {
      if (id === selfId) {
        return `A person cannot reference themselves in ${key}`;
      }
      if (!data.people.some((person) => person.id === id)) {
        return `Unknown person id in ${key}: ${id}`;
      }
    }
  }
  return null;
}

function addUnique(list: string[], id: string): void {
  if (!list.includes(id)) list.push(id);
}

function removeId(list: string[], id: string): void {
  const index = list.indexOf(id);
  if (index !== -1) list.splice(index, 1);
}

function applyRelations(
  data: FamilyData,
  person: Person,
  next: Partial<Record<RelationKey, string[]>>
): void {
  const byId = new Map(data.people.map((other) => [other.id, other]));

  if (next.parentIds) {
    for (const parentId of person.parentIds) {
      if (!next.parentIds.includes(parentId)) {
        const parent = byId.get(parentId);
        if (parent) removeId(parent.childrenIds, person.id);
      }
    }
    for (const parentId of next.parentIds) {
      if (!person.parentIds.includes(parentId)) {
        const parent = byId.get(parentId);
        if (parent) addUnique(parent.childrenIds, person.id);
      }
    }
    person.parentIds = [...next.parentIds];
  }

  if (next.childrenIds) {
    for (const childId of person.childrenIds) {
      if (!next.childrenIds.includes(childId)) {
        const child = byId.get(childId);
        if (child) removeId(child.parentIds, person.id);
      }
    }
    for (const childId of next.childrenIds) {
      if (!person.childrenIds.includes(childId)) {
        const child = byId.get(childId);
        if (child) addUnique(child.parentIds, person.id);
      }
    }
    person.childrenIds = [...next.childrenIds];
  }

  if (next.spouseIds) {
    for (const spouseId of person.spouseIds) {
      if (!next.spouseIds.includes(spouseId)) {
        const spouse = byId.get(spouseId);
        if (spouse) removeId(spouse.spouseIds, person.id);
      }
    }
    for (const spouseId of next.spouseIds) {
      if (!person.spouseIds.includes(spouseId)) {
        const spouse = byId.get(spouseId);
        if (spouse) addUnique(spouse.spouseIds, person.id);
      }
    }
    person.spouseIds = [...next.spouseIds];
  }
}

function findPerson(data: FamilyData, id: string): Person | undefined {
  return data.people.find((person) => person.id === id);
}

router.get('/health', (_req: Request, res: Response) => {
  const data = loadData();
  res.json({
    status: 'ok',
    service: 'FamilyTree',
    peopleCount: data.people.length
  });
});

router.get('/family', (_req: Request, res: Response) => {
  res.json(loadData());
});

router.get('/people', (req: Request, res: Response) => {
  const data = loadData();
  const q = String(req.query.q || '').trim().toLowerCase();
  const people = q
    ? data.people.filter((person) =>
        [
          person.displayName,
          person.firstName,
          person.middleName,
          person.lastName,
          person.description
        ].some((field) => field.toLowerCase().includes(q))
      )
    : data.people;

  res.json({ count: people.length, people });
});

router.get('/people/:id', (req: Request, res: Response) => {
  const data = loadData();
  const person = findPerson(data, String(req.params.id));

  if (!person) {
    res.status(404).json({ error: 'Person not found', id: req.params.id });
    return;
  }

  const byId = new Map(data.people.map((member) => [member.id, member]));
  const resolve = (ids: string[]) =>
    ids.map((id) => byId.get(id)).filter((member): member is Person => Boolean(member));

  const siblings = data.people.filter(
    (member) =>
      member.id !== person.id &&
      member.parentIds.some((parentId) => person.parentIds.includes(parentId))
  );

  res.json({
    person,
    parents: resolve(person.parentIds),
    spouses: resolve(person.spouseIds),
    children: resolve(person.childrenIds),
    siblings
  });
});

router.post('/photos', (req: Request, res: Response) => {
  const dataUrl = isRecord(req.body) ? req.body.dataUrl : undefined;
  const result = savePhotoFromDataUrl(dataUrl);
  if ('error' in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});

router.post('/people', (req: Request, res: Response) => {
  const data = loadData();
  const parsed = parsePersonInput(req.body, null);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  const relationError =
    validateRelationTargets(data, null, parsed.relations) ??
    validateRelationConflicts(data, null, parsed.relations) ??
    (wouldCreateParentCycle(data, null, parsed.relations)
      ? 'This would create a parent/child cycle'
      : null);
  if (relationError) {
    res.status(400).json({ error: relationError });
    return;
  }

  const person: Person = {
    id: randomUUID(),
    ...parsed.fields,
    parentIds: [],
    spouseIds: [],
    childrenIds: []
  };
  data.people.push(person);
  applyRelations(data, person, parsed.relations);
  saveData(data);

  res.status(201).json(person);
});

function updatePerson(req: Request, res: Response): void {
  const id = String(req.params.id);
  const data = loadData();
  const person = findPerson(data, id);

  if (!person) {
    res.status(404).json({ error: 'Person not found', id });
    return;
  }

  const parsed = parsePersonInput(req.body, person);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  const relationError =
    validateRelationTargets(data, id, parsed.relations) ??
    validateRelationConflicts(data, id, parsed.relations) ??
    (wouldCreateParentCycle(data, id, parsed.relations)
      ? 'This would create a parent/child cycle'
      : null);
  if (relationError) {
    res.status(400).json({ error: relationError });
    return;
  }

  const previousPhotoUrl = person.photoUrl;
  Object.assign(person, parsed.fields);
  applyRelations(data, person, parsed.relations);
  saveData(data);
  if (previousPhotoUrl && previousPhotoUrl !== person.photoUrl) {
    deletePhotoIfUnused(previousPhotoUrl, data.people);
  }

  res.json(person);
}

router.put('/people/:id', updatePerson);
router.patch('/people/:id', updatePerson);

router.delete('/people/:id', (req: Request, res: Response) => {
  const id = String(req.params.id);
  const data = loadData();
  const index = data.people.findIndex((person) => person.id === id);

  if (index === -1) {
    res.status(404).json({ error: 'Person not found', id });
    return;
  }

  const [removed] = data.people.splice(index, 1);
  for (const person of data.people) {
    person.parentIds = person.parentIds.filter((parentId) => parentId !== id);
    person.spouseIds = person.spouseIds.filter((spouseId) => spouseId !== id);
    person.childrenIds = person.childrenIds.filter((childId) => childId !== id);
  }
  saveData(data);
  deletePhotoIfUnused(removed.photoUrl, data.people);

  res.json({ deleted: true, id });
});

router.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not found' });
});

export default router;
