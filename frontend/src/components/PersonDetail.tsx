import type { Person, PersonDetailResponse } from '../types';
import { dangerTextButton, textButton } from '../ui';
import { formatAge, formatDate, formatLifespan, getFullName } from '../utils/people';
import { buildTimeline } from '../utils/timeline';
import RelationGroup from './RelationGroup';
import Stat from './Stat';

interface PersonDetailProps {
  detail: PersonDetailResponse;
  onClose: () => void;
  onOpenPerson: (id: string) => void;
  onEdit: (person: Person) => void;
  onDelete: (person: Person) => void;
}

export default function PersonDetail({ detail, onClose, onOpenPerson, onEdit, onDelete }: PersonDetailProps) {
  const person = detail.person;
  const fullName = getFullName(person);
  const age = formatAge(person);
  const timeline = buildTimeline(detail);
  const paragraphs = person.description
    .split(/\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const hasFamily =
    detail.parents.length > 0 ||
    detail.spouses.length > 0 ||
    detail.children.length > 0 ||
    detail.siblings.length > 0;

  return (
    <section className="fixed inset-0 z-50 overflow-y-auto bg-gray-50" aria-label="Person details">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 py-3 sm:px-8">
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          onClick={onClose}
        >
          <span aria-hidden="true">←</span> Back to people
        </button>
        <div className="flex items-center gap-1">
          <button type="button" className={textButton} onClick={() => onEdit(person)}>
            Edit
          </button>
          <button type="button" className={dangerTextButton} onClick={() => onDelete(person)}>
            Delete
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-center gap-5">
          {person.photoUrl && (
            <img
              src={person.photoUrl}
              alt={person.displayName}
              className="h-28 w-24 shrink-0 rounded-lg border border-gray-200 object-cover object-top shadow-sm sm:h-32 sm:w-28"
            />
          )}
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900 sm:text-3xl">
              {person.displayName}
            </h1>
            <p className="mt-1 text-sm text-gray-500">{formatLifespan(person)}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[minmax(0,1fr)_260px]">
          <div className="min-w-0">
            <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold text-gray-900">About</h2>
              {paragraphs.length > 0 ? (
                <div className="flex flex-col gap-3 text-sm leading-relaxed text-gray-700">
                  {paragraphs.map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-400 italic">No description has been added yet.</p>
              )}
            </section>

            {hasFamily && (
              <section className="mt-6">
                <h2 className="mb-3 text-base font-semibold text-gray-900">Family</h2>
                <div className="flex flex-col gap-5 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                  {detail.parents.length > 0 && (
                    <RelationGroup label="Parents" people={detail.parents} onOpen={onOpenPerson} />
                  )}
                  {detail.spouses.length > 0 && (
                    <RelationGroup
                      label={detail.spouses.length > 1 ? 'Spouses' : 'Spouse'}
                      people={detail.spouses}
                      onOpen={onOpenPerson}
                    />
                  )}
                  {detail.children.length > 0 && (
                    <RelationGroup
                      label={`Children (${detail.children.length})`}
                      people={detail.children}
                      onOpen={onOpenPerson}
                    />
                  )}
                  {detail.siblings.length > 0 && (
                    <RelationGroup
                      label={`Siblings (${detail.siblings.length})`}
                      people={detail.siblings}
                      onOpen={onOpenPerson}
                    />
                  )}
                </div>
              </section>
            )}
          </div>

          <div className="flex flex-col gap-6">
            <aside className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <h2 className="mb-4 text-sm font-semibold text-gray-900">Details</h2>
              <div className="flex flex-col gap-3">
                {fullName && fullName !== person.displayName && <Stat label="Full name" value={fullName} />}
                <Stat label="Born" value={formatDate(person.dateOfBirth) || 'Unknown'} />
                {person.dateOfDeath && <Stat label="Died" value={formatDate(person.dateOfDeath)} />}
                {age && <Stat label="Age" value={age} />}
              </div>
            </aside>

            {timeline.length > 0 && (
              <section
                className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
                aria-label="Timeline"
              >
                <h2 className="mb-4 text-sm font-semibold text-gray-900">Timeline</h2>
                <ol className="relative ml-1.5 border-l border-gray-200 pl-5">
                  {timeline.map((event) => {
                    const meta = [
                      event.relation,
                      event.age !== null ? `Age ${event.age}` : ''
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <li key={event.id} className="relative pb-5 last:pb-0">
                        <span
                          aria-hidden="true"
                          className={`absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full ring-4 ring-white ${
                            event.kind === 'birth'
                              ? 'bg-blue-500'
                              : event.kind === 'death'
                                ? 'bg-gray-700'
                                : 'bg-gray-400'
                          }`}
                        />
                        <p className="text-xs font-medium tracking-wide text-gray-400 uppercase">
                          {formatDate(event.date)}
                        </p>
                        <p className="mt-0.5 text-sm leading-snug font-medium text-gray-900">
                          {event.personId ? (
                            <button
                              type="button"
                              className="cursor-pointer text-left transition-colors hover:text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                              onClick={() => onOpenPerson(event.personId as string)}
                            >
                              {event.title}
                            </button>
                          ) : (
                            event.title
                          )}
                        </p>
                        {meta && <p className="mt-0.5 text-xs text-gray-500">{meta}</p>}
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
