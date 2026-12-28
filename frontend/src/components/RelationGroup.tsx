import type { Person } from '../types';
import { formatLifespan } from '../utils/people';

interface RelationGroupProps {
  label: string;
  people: Person[];
  onOpen: (id: string) => void;
}

export default function RelationGroup({ label, people, onOpen }: RelationGroupProps) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-gray-900">{label}</h3>
      <ul className="flex flex-wrap gap-2">
        {people.map((person) => (
          <li key={person.id}>
            <button
              type="button"
              className="group flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-left text-sm transition-colors hover:border-blue-300 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              onClick={() => onOpen(person.id)}
            >
              {person.photoUrl && (
                <img
                  src={person.photoUrl}
                  alt=""
                  className="h-9 w-7 shrink-0 rounded-md border border-gray-200 object-cover object-top"
                />
              )}
              <span>
                <span className="block font-medium text-gray-800 group-hover:text-blue-700">
                  {person.displayName}
                </span>
                <span className="block text-xs text-gray-500">{formatLifespan(person)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
