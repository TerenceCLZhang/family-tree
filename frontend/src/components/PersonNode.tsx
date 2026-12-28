import { useState } from 'react';
import type { Person } from '../types';
import { formatYears } from '../utils/people';
import { NODE_HEIGHT, NODE_WIDTH } from '../utils/treeLayout';

interface PersonNodeProps {
  person: Person;
  x: number;
  y: number;
  highlighted: boolean;
  dimmed: boolean;
  onOpen: (id: string) => void;
}

export default function PersonNode({ person, x, y, highlighted, dimmed, onOpen }: PersonNodeProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imageSrc =
    person.photoUrl && failedSrc !== person.photoUrl ? person.photoUrl : '/person-placeholder.svg';
  const classes = [
    'absolute rounded-xl border bg-white shadow-sm transition-[box-shadow,border-color,opacity]',
    'border-gray-200 hover:border-blue-300 hover:shadow-md',
    highlighted ? 'border-blue-400 ring-2 ring-blue-500/40' : '',
    dimmed ? 'opacity-35' : ''
  ]
    .filter(Boolean)
    .join(' ');

  const years = formatYears(person);

  return (
    <article className={classes} style={{ left: x, top: y, width: NODE_WIDTH, height: NODE_HEIGHT }}>
      <button
        type="button"
        className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        onClick={() => onOpen(person.id)}
      >
        <img
          src={imageSrc}
          alt=""
          onError={() => {
            if (person.photoUrl) setFailedSrc(person.photoUrl);
          }}
          className="h-16 w-14 shrink-0 rounded-lg border border-gray-200 bg-gray-100 object-cover object-top"
        />
        <span className="w-full text-sm leading-snug font-semibold break-words text-gray-900">
          {person.displayName}
        </span>
        {years && <span className="text-xs leading-none text-gray-500 tabular-nums">{years}</span>}
      </button>
    </article>
  );
}
