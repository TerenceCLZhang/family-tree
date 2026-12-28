import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createPerson,
  deletePerson,
  getPerson,
  listPeople,
  updatePerson,
  type PersonSubmission
} from './api';
import FamilyTree from './components/FamilyTree';
import PersonCard from './components/PersonCard';
import PersonDetail from './components/PersonDetail';
import PersonForm from './components/PersonForm';
import SiteHeader from './components/SiteHeader';
import type { Person, PersonDetailResponse } from './types';
import { primaryButton } from './ui';

interface EditorState {
  person: Person | null;
}

type ViewMode = 'tree' | 'directory';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

const tabBase =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

const PERSON_PATH_RE = /^\/person\/([^/]+)\/?$/;

function personIdFromPath(pathname: string): string | null {
  const match = PERSON_PATH_RE.exec(pathname);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function personPath(id: string): string {
  return `/person/${encodeURIComponent(id)}`;
}

export default function App() {
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<ViewMode>('tree');
  const [selected, setSelected] = useState<PersonDetailResponse | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);

  const refreshPeople = useCallback(async () => {
    try {
      const list = await listPeople();
      setPeople(list);
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Could not load people. Make sure the API is running.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshPeople();
  }, [refreshPeople]);

  const matchedIds = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return null;
    const ids = new Set<string>();
    for (const person of people) {
      const matches = [
        person.displayName,
        person.firstName,
        person.middleName,
        person.lastName,
        person.description
      ].some((field) => field.toLowerCase().includes(needle));
      if (matches) ids.add(person.id);
    }
    return ids;
  }, [people, query]);

  const directoryPeople = useMemo(
    () => (matchedIds ? people.filter((person) => matchedIds.has(person.id)) : people),
    [people, matchedIds]
  );

  const openPerson = useCallback(async (id: string, pushHistory = true) => {
    try {
      const detail = await getPerson(id);
      setSelected(detail);
      setError('');
      if (pushHistory && personIdFromPath(window.location.pathname) !== id) {
        window.history.pushState({ personId: id }, '', personPath(id));
      }
    } catch (err) {
      setError(errorMessage(err, 'Could not load that person.'));
      if (pushHistory && personIdFromPath(window.location.pathname)) {
        window.history.replaceState(null, '', '/');
      }
    }
  }, []);

  const closePerson = useCallback(() => {
    setSelected(null);
    if (personIdFromPath(window.location.pathname)) {
      window.history.pushState(null, '', '/');
    }
  }, []);

  useEffect(() => {
    const syncFromLocation = () => {
      const id = personIdFromPath(window.location.pathname);
      if (id) {
        void openPerson(id, false);
      } else {
        setSelected(null);
      }
    };
    syncFromLocation();
    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, [openPerson]);

  useEffect(() => {
    document.title = selected ? `${selected.person.displayName} · Family Tree` : 'Family Tree';
  }, [selected]);

  const handleSave = useCallback(
    async (submission: PersonSubmission) => {
      if (!editor) return;

      if (!editor.person) {
        await createPerson(submission.input);
        setEditor(null);
        await refreshPeople();
        return;
      }

      const personId = editor.person.id;
      const createdIds: string[] = [];
      try {
        const replacements = new Map<string, string>();
        for (const pending of submission.pendingPeople) {
          const created = await createPerson({
            ...pending.input,
            parentIds: [],
            spouseIds: [],
            childrenIds: []
          });
          createdIds.push(created.id);
          replacements.set(pending.tempId, created.id);
        }

        const mapIds = (ids: string[]) => ids.map((id) => replacements.get(id) ?? id);
        const saved = await updatePerson(personId, {
          ...submission.input,
          parentIds: mapIds(submission.input.parentIds),
          spouseIds: mapIds(submission.input.spouseIds),
          childrenIds: mapIds(submission.input.childrenIds)
        });
        setEditor(null);
        await refreshPeople();
        if (selected && selected.person.id === saved.id) {
          try {
            setSelected(await getPerson(saved.id));
          } catch (err) {
            setError(errorMessage(err, 'Saved, but could not reload the details.'));
          }
        }
      } catch (err) {
        await Promise.allSettled(createdIds.map((id) => deletePerson(id)));
        throw err;
      }
    },
    [editor, selected, refreshPeople]
  );

  const handleDelete = useCallback(
    async (person: Person) => {
      const confirmed = window.confirm(
        `Delete "${person.displayName}"? This also removes them from other people's relationships.`
      );
      if (!confirmed) return;
      try {
        await deletePerson(person.id);
        if (selected && selected.person.id === person.id) {
          setSelected(null);
          if (personIdFromPath(window.location.pathname)) {
            window.history.replaceState(null, '', '/');
          }
        }
        setError('');
        await refreshPeople();
      } catch (err) {
        setError(errorMessage(err, 'Could not delete that person.'));
      }
    },
    [selected, refreshPeople]
  );

  const searchActive = Boolean(query.trim());
  const matchedCount = searchActive ? (matchedIds?.size ?? 0) : people.length;
  const summary = searchActive
    ? `${matchedCount} of ${people.length} ${people.length === 1 ? 'person' : 'people'}`
    : `${people.length} ${people.length === 1 ? 'person' : 'people'}`;

  const tabs: Array<{ id: ViewMode; label: string }> = [
    { id: 'tree', label: 'Tree' },
    { id: 'directory', label: 'Directory' }
  ];

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-gray-50 text-gray-900">
      <SiteHeader />

      <main className="flex min-h-0 flex-1 flex-col">
        <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col px-4 py-6 sm:px-6">
          {error && (
            <div
              role="alert"
              className="mb-5 shrink-0 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <div className="mb-4 flex shrink-0 flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Family tree</h1>
              <p className="mt-1 text-sm text-gray-500">{summary}</p>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
              <label className="sr-only" htmlFor="people-search">
                Search people
              </label>
              <input
                id="people-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search people"
                className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none sm:w-56 sm:flex-none"
              />
              <button type="button" className={primaryButton} onClick={() => setEditor({ person: null })}>
                <span aria-hidden="true" className="text-base leading-none">
                  +
                </span>
                Add person
              </button>
            </div>
          </div>

          <div className="mb-4 flex shrink-0 items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="View people as"
              className="inline-flex rounded-lg border border-gray-200 bg-gray-100 p-0.5"
            >
              {tabs.map((tab) => {
                const active = view === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`view-tab-${tab.id}`}
                    aria-selected={active}
                    aria-controls="people-view"
                    className={`${tabBase} ${
                      active
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                    onClick={() => setView(tab.id)}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            {view === 'tree' && people.length > 0 && (
              <p className="hidden text-xs text-gray-400 sm:block">
                Drag to pan · Scroll or pinch to zoom
              </p>
            )}
          </div>

          <div
            id="people-view"
            role="tabpanel"
            aria-labelledby={`view-tab-${view}`}
            className="flex min-h-0 flex-1 flex-col"
          >
            {loading ? (
              <p className="text-sm text-gray-500">Loading people…</p>
            ) : people.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-300 bg-white px-6 py-14 text-center">
                <h2 className="text-lg font-semibold text-gray-900">No people yet</h2>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-gray-500">
                  Add the first person to start building your family tree. You can then link
                  parents, spouses, and children as you go.
                </p>
                <button
                  type="button"
                  className={`${primaryButton} mt-5`}
                  onClick={() => setEditor({ person: null })}
                >
                  Add the first person
                </button>
              </div>
            ) : searchActive && matchedCount === 0 ? (
              <div className="rounded-xl border border-gray-200 bg-white px-6 py-10 text-center text-sm text-gray-500">
                No people match “{query.trim()}”.
              </div>
            ) : view === 'tree' ? (
              <FamilyTree people={people} matchedIds={matchedIds} onOpen={openPerson} />
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto pr-1 pb-2">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {directoryPeople.map((person) => (
                    <PersonCard
                      key={person.id}
                      person={person}
                      onOpen={openPerson}
                      onEdit={(target) => setEditor({ person: target })}
                      onDelete={handleDelete}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {editor && (
        <PersonForm
          key={editor.person?.id ?? 'new'}
          person={editor.person}
          people={people}
          onSubmit={handleSave}
          onCancel={() => setEditor(null)}
        />
      )}

      {selected && (
        <PersonDetail
          detail={selected}
          onClose={closePerson}
          onOpenPerson={openPerson}
          onEdit={(person) => setEditor({ person })}
          onDelete={handleDelete}
        />
      )}
    </div>
  );
}
