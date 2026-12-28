import type { PeopleListResponse, Person, PersonDetailResponse } from './types';

export type PersonInput = Omit<Person, 'id'>;

export type RelationField = 'parentIds' | 'spouseIds' | 'childrenIds';

export interface PendingRelatedPerson {
  tempId: string;
  field: RelationField;
  input: PersonInput;
}

export interface PersonSubmission {
  input: PersonInput;
  pendingPeople: PendingRelatedPerson[];
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new Error(
      'Cannot reach the server. Make sure the app is running (npm run dev or npm start), then try again.'
    );
  }
  if (!response.ok) {
    let message = `Request failed (HTTP ${response.status})`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body && typeof body.error === 'string' && body.error) message = body.error;
    } catch {
      // Response was not JSON; keep the status message.
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export async function listPeople(): Promise<Person[]> {
  const data = await request<PeopleListResponse>('/api/people');
  return data.people;
}

export function getPerson(id: string): Promise<PersonDetailResponse> {
  return request<PersonDetailResponse>(`/api/people/${encodeURIComponent(id)}`);
}

export function createPerson(input: PersonInput): Promise<Person> {
  return request<Person>('/api/people', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input)
  });
}

export function updatePerson(id: string, input: PersonInput): Promise<Person> {
  return request<Person>(`/api/people/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input)
  });
}

export function deletePerson(id: string): Promise<{ deleted: boolean; id: string }> {
  return request(`/api/people/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function uploadPhoto(dataUrl: string): Promise<string> {
  const result = await request<{ url: string }>('/api/photos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataUrl })
  });
  return result.url;
}
