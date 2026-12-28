import type { Person } from '../types';
import { dangerTextButton, textButton } from '../ui';
import { formatLifespan } from '../utils/people';

interface PersonCardProps {
  person: Person;
  onOpen: (id: string) => void;
  onEdit: (person: Person) => void;
  onDelete: (person: Person) => void;
}

function relationSummary(person: Person): string {
  const count = (n: number, singular: string, plural: string) =>
    n > 0 ? `${n} ${n === 1 ? singular : plural}` : '';
  return [
    count(person.parentIds.length, 'parent', 'parents'),
    count(person.spouseIds.length, 'spouse', 'spouses'),
    count(person.childrenIds.length, 'child', 'children')
  ]
    .filter(Boolean)
    .join(' · ');
}

export default function PersonCard({ person, onOpen, onEdit, onDelete }: PersonCardProps) {
  const relations = relationSummary(person);

  return (
    <article className="flex h-full flex-col rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <button
        type="button"
        className="group flex flex-1 cursor-pointer flex-col text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        onClick={() => onOpen(person.id)}
      >
        <div className="flex items-start gap-3.5">
          {person.photoUrl && (
            <img
              src={person.photoUrl}
              alt=""
              className="h-20 w-16 shrink-0 rounded-lg border border-gray-200 object-cover object-top"
            />
          )}
          <div className="min-w-0">
            <h2 className="line-clamp-2 text-base leading-snug font-semibold text-gray-900 group-hover:text-blue-700">
              {person.displayName}
            </h2>
            <p className="mt-1 text-xs text-gray-500">{formatLifespan(person)}</p>
          </div>
        </div>
        <p className="mt-3.5 line-clamp-3 text-sm leading-relaxed text-gray-600">
          {person.description || 'No description has been added yet.'}
        </p>
      </button>
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-gray-100 pt-3">
        <div className="-ml-2 flex items-center gap-1">
          <button type="button" className={textButton} onClick={() => onEdit(person)}>
            Edit
          </button>
          <button type="button" className={dangerTextButton} onClick={() => onDelete(person)}>
            Delete
          </button>
        </div>
        {relations && <span className="text-right text-xs text-gray-400">{relations}</span>}
      </div>
    </article>
  );
}
