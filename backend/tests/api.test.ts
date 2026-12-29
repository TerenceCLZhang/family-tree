import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { createApp } from '../src/app';
import type { Person } from '../src/types';

const dataPath = process.env.FAMILY_DATA_PATH as string;
const photosDir = process.env.FAMILY_PHOTOS_DIR as string;
const testDir = path.dirname(dataPath);
const app = createApp();

async function createPerson(body: Record<string, unknown>): Promise<Person> {
  const res = await request(app).post('/api/people').send(body);
  expect(res.status).toBe(201);
  return res.body as Person;
}

beforeEach(() => {
  fs.writeFileSync(dataPath, JSON.stringify({ people: [] }), 'utf8');
  fs.rmSync(photosDir, { recursive: true, force: true });
});

afterAll(() => {
  fs.rmSync(testDir, { recursive: true, force: true });
});

describe('person validation', () => {
  it('requires a display name, valid dates, and a safe photoUrl', async () => {
    expect((await request(app).post('/api/people').send({ dateOfBirth: '1950-01-01' })).status).toBe(400);
    expect(
      (await request(app).post('/api/people').send({ displayName: 'A', dateOfBirth: '1950-02-30' })).status
    ).toBe(400);
    expect(
      (
        await request(app)
          .post('/api/people')
          .send({ displayName: 'A', dateOfBirth: '1950-01-01', dateOfDeath: '1949-01-01' })
      ).status
    ).toBe(400);
    expect(
      (
        await request(app)
          .post('/api/people')
          .send({ displayName: 'A', dateOfBirth: '1950-01-01', photoUrl: 'data:image/png;base64,AAA' })
      ).status
    ).toBe(400);
  });
});

describe('relationships', () => {
  it('syncs parents, spouses, and children in both directions and cleans up on delete', async () => {
    const parent = await createPerson({ displayName: 'Parent', dateOfBirth: '1950-01-01' });
    const spouse = await createPerson({
      displayName: 'Spouse',
      dateOfBirth: '1951-02-02',
      spouseIds: [parent.id]
    });
    const childA = await createPerson({
      displayName: 'Child A',
      dateOfBirth: '1975-03-03',
      parentIds: [parent.id, spouse.id]
    });
    const childB = await createPerson({
      displayName: 'Child B',
      dateOfBirth: '1978-04-04',
      parentIds: [parent.id]
    });

    const family = (await request(app).get('/api/family')).body.people as Person[];
    expect(family.find((p) => p.id === parent.id)?.spouseIds).toEqual([spouse.id]);
    expect(family.find((p) => p.id === parent.id)?.childrenIds).toEqual([childA.id, childB.id]);
    expect(family.find((p) => p.id === childA.id)?.parentIds).toEqual([parent.id, spouse.id]);

    const detail = (await request(app).get(`/api/people/${childA.id}`)).body;
    expect((detail.parents as Person[]).map((p) => p.id)).toEqual([parent.id, spouse.id]);
    expect((detail.siblings as Person[]).map((p) => p.id)).toEqual([childB.id]);

    expect((await request(app).delete(`/api/people/${spouse.id}`)).status).toBe(200);
    const afterDelete = (await request(app).get('/api/family')).body.people as Person[];
    expect(afterDelete.find((p) => p.id === parent.id)?.spouseIds).toEqual([]);
    expect(afterDelete.find((p) => p.id === childA.id)?.parentIds).toEqual([parent.id]);
  });

  it('rejects self-links, unknown ids, conflicting roles, and parent cycles', async () => {
    const a = await createPerson({ displayName: 'A', dateOfBirth: '1950-01-01' });
    const b = await createPerson({ displayName: 'B', dateOfBirth: '1951-01-01' });

    expect((await request(app).put(`/api/people/${a.id}`).send({ parentIds: [a.id] })).status).toBe(400);
    expect((await request(app).put(`/api/people/${a.id}`).send({ parentIds: ['missing'] })).status).toBe(400);
    expect(
      (await request(app).put(`/api/people/${a.id}`).send({ parentIds: [b.id], childrenIds: [b.id] })).status
    ).toBe(400);

    expect((await request(app).put(`/api/people/${a.id}`).send({ parentIds: [b.id] })).status).toBe(200);
    expect((await request(app).put(`/api/people/${b.id}`).send({ parentIds: [a.id] })).status).toBe(400);
  });
});

describe('photos', () => {
  it('serves an uploaded photo and deletes it when no longer referenced', async () => {
    const dataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
    const uploaded = await request(app).post('/api/photos').send({ dataUrl });
    expect(uploaded.status).toBe(201);
    const url = uploaded.body.url as string;
    expect(url).toMatch(/^\/api\/photos\/[0-9a-f-]+\.png$/);
    expect((await request(app).get(url)).status).toBe(200);

    const person = await createPerson({ displayName: 'Photo', dateOfBirth: '1900-01-01', photoUrl: url });
    expect((await request(app).put(`/api/people/${person.id}`).send({ photoUrl: '' })).status).toBe(200);
    expect(fs.existsSync(path.join(photosDir, path.basename(url)))).toBe(false);
  });
});
