import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  uploadPhoto,
  type PendingRelatedPerson,
  type PersonInput,
  type PersonSubmission,
  type RelationField
} from '../api';
import type { Person } from '../types';
import {
  dangerTextButton,
  fieldError,
  fieldInput,
  fieldInputError,
  fieldLabel,
  primaryButton,
  requiredMark,
  secondaryButton,
  textButton
} from '../ui';
import { fileToResizedDataUrl } from '../utils/image';
import { formatDate, formatLifespan, isValidDateInput } from '../utils/people';

interface PersonFormProps {
  person: Person | null;
  people: Person[];
  onSubmit: (submission: PersonSubmission) => Promise<void>;
  onCancel: () => void;
}

interface FormErrors {
  displayName?: string;
  dateOfBirth?: string;
  dateOfDeath?: string;
  photoUrl?: string;
}

interface RelationSectionProps {
  title: string;
  singular: string;
  hint: string;
  selfId: string;
  linkedIds: string[];
  people: Person[];
  pendingPeople: PendingRelatedPerson[];
  onChange: (ids: string[]) => void;
  onCreateNew: (input: PersonInput) => void;
}

interface LinkedRow {
  id: string;
  name: string;
  dates: string;
  photoUrl: string;
  pending: boolean;
}

const PHOTO_URL_RE = /^(https?:\/\/|\/(?!\/))/i;

function validateNewPersonFields(
  displayName: string,
  dateOfBirth: string,
  dateOfDeath: string,
  photoUrl: string,
  hasPendingPhoto: boolean
): FormErrors {
  const errors: FormErrors = {};
  const name = displayName.trim();
  if (!name) {
    errors.displayName = 'Display name is required.';
  } else if (name.length > 120) {
    errors.displayName = 'Display name must be 120 characters or fewer.';
  }

  if (!dateOfBirth) {
    errors.dateOfBirth = 'Date of birth is required.';
  } else if (!isValidDateInput(dateOfBirth)) {
    errors.dateOfBirth = 'Enter a valid date.';
  }

  if (dateOfDeath && !isValidDateInput(dateOfDeath)) {
    errors.dateOfDeath = 'Enter a valid date.';
  } else if (dateOfBirth && dateOfDeath && dateOfDeath < dateOfBirth) {
    errors.dateOfDeath = 'Date of death cannot be before date of birth.';
  }

  const url = photoUrl.trim();
  if (!hasPendingPhoto && url && !PHOTO_URL_RE.test(url)) {
    errors.photoUrl = 'Enter an http(s) image URL or upload a photo file.';
  }

  return errors;
}

function RelationSection({
  title,
  singular,
  hint,
  selfId,
  linkedIds,
  people,
  pendingPeople,
  onChange,
  onCreateNew
}: RelationSectionProps) {
  const [creating, setCreating] = useState(false);
  const [draftDisplayName, setDraftDisplayName] = useState('');
  const [draftFirstName, setDraftFirstName] = useState('');
  const [draftLastName, setDraftLastName] = useState('');
  const [draftDob, setDraftDob] = useState('');
  const [draftDod, setDraftDod] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [draftError, setDraftError] = useState('');

  const personById = new Map(people.map((person) => [person.id, person]));
  const linkedRows: LinkedRow[] = [];
  for (const id of linkedIds) {
    const existing = personById.get(id);
    if (existing) {
      linkedRows.push({
        id,
        name: existing.displayName,
        dates: formatLifespan(existing),
        photoUrl: existing.photoUrl,
        pending: false
      });
      continue;
    }
    const pending = pendingPeople.find((item) => item.tempId === id);
    if (pending) {
      const name = pending.input.displayName || 'New person';
      const dateParts = [
        pending.input.dateOfBirth ? `b. ${formatDate(pending.input.dateOfBirth)}` : '',
        pending.input.dateOfDeath ? `d. ${formatDate(pending.input.dateOfDeath)}` : ''
      ].filter(Boolean);
      linkedRows.push({
        id,
        name,
        dates: dateParts.join(' · ') || 'Not saved yet',
        photoUrl: '',
        pending: true
      });
    }
  }

  const linkedSet = new Set(linkedIds);
  const available = people.filter((person) => person.id !== selfId && !linkedSet.has(person.id));

  const resetDraft = () => {
    setDraftDisplayName('');
    setDraftFirstName('');
    setDraftLastName('');
    setDraftDob('');
    setDraftDod('');
    setDraftDescription('');
    setDraftError('');
  };

  const handleCreate = () => {
    const name = draftDisplayName.trim();
    if (!name) {
      setDraftError('Display name is required.');
      return;
    }
    if (name.length > 120) {
      setDraftError('Display name must be 120 characters or fewer.');
      return;
    }
    if (!draftDob) {
      setDraftError('Date of birth is required.');
      return;
    }
    if (!isValidDateInput(draftDob)) {
      setDraftError('Enter a valid date of birth.');
      return;
    }
    if (draftDod && !isValidDateInput(draftDod)) {
      setDraftError('Enter a valid date of death.');
      return;
    }
    if (draftDod && draftDod < draftDob) {
      setDraftError('Date of death cannot be before date of birth.');
      return;
    }
    setDraftError('');
    onCreateNew({
      displayName: name,
      firstName: draftFirstName.trim(),
      middleName: '',
      lastName: draftLastName.trim(),
      description: draftDescription.trim(),
      photoUrl: '',
      dateOfBirth: draftDob,
      dateOfDeath: draftDod,
      parentIds: [],
      spouseIds: [],
      childrenIds: []
    });
    resetDraft();
    setCreating(false);
  };

  return (
    <fieldset className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
      <legend className="px-1 text-sm font-semibold text-gray-900">{title}</legend>
      <p className="mb-2.5 text-xs text-gray-500">{hint}</p>

      {linkedRows.length === 0 ? (
        <p className="text-xs text-gray-400 italic">No {title.toLowerCase()} linked yet.</p>
      ) : (
        <ul className="mb-3 flex flex-col gap-1.5">
          {linkedRows.map((row) => (
            <li
              key={row.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                {row.photoUrl && (
                  <img
                    src={row.photoUrl}
                    alt=""
                    className="h-10 w-8 shrink-0 rounded-lg border border-gray-200 object-cover object-top"
                  />
                )}
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-sm font-medium text-gray-800">
                    <span className="truncate">{row.name}</span>
                    {row.pending && (
                      <span className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                        New
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-xs text-gray-500">{row.dates}</span>
                </span>
              </div>
              <button
                type="button"
                className={dangerTextButton}
                onClick={() => onChange(linkedIds.filter((id) => id !== row.id))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <select
          className={`${fieldInput} min-w-0 flex-1 sm:max-w-xs`}
          value=""
          onChange={(event) => {
            const id = event.target.value;
            if (id) onChange([...linkedIds, id]);
          }}
          aria-label={`Link an existing ${singular}`}
          disabled={available.length === 0}
        >
          <option value="">
            {available.length === 0 ? 'No more people to link' : `Link an existing ${singular}…`}
          </option>
          {available.map((person) => (
            <option key={person.id} value={person.id}>
              {person.displayName}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={secondaryButton}
          onClick={() => {
            setCreating((current) => !current);
            setDraftError('');
          }}
          aria-expanded={creating}
        >
          <span aria-hidden="true" className="text-base leading-none">
            +
          </span>
          New {singular}
        </button>
      </div>

      {creating && (
        <div className="mt-3 rounded-xl border border-gray-200 bg-white p-3.5">
          <p className="mb-3 text-sm font-medium text-gray-800">Create a new {singular}</p>
          {draftError && (
            <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {draftError}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={fieldLabel} htmlFor={`new-${singular}-display-name`}>
                Display name
                <span className={requiredMark} aria-hidden="true">
                  *
                </span>
              </label>
              <input
                id={`new-${singular}-display-name`}
                className={fieldInput}
                value={draftDisplayName}
                onChange={(event) => setDraftDisplayName(event.target.value)}
                placeholder={`New ${singular}'s name`}
                aria-required="true"
              />
            </div>
            <div>
              <label className={fieldLabel} htmlFor={`new-${singular}-first-name`}>
                First name
              </label>
              <input
                id={`new-${singular}-first-name`}
                className={fieldInput}
                value={draftFirstName}
                onChange={(event) => setDraftFirstName(event.target.value)}
              />
            </div>
            <div>
              <label className={fieldLabel} htmlFor={`new-${singular}-last-name`}>
                Last name
              </label>
              <input
                id={`new-${singular}-last-name`}
                className={fieldInput}
                value={draftLastName}
                onChange={(event) => setDraftLastName(event.target.value)}
              />
            </div>
            <div>
              <label className={fieldLabel} htmlFor={`new-${singular}-dob`}>
                Date of birth
                <span className={requiredMark} aria-hidden="true">
                  *
                </span>
              </label>
              <input
                id={`new-${singular}-dob`}
                type="date"
                className={fieldInput}
                value={draftDob}
                onChange={(event) => setDraftDob(event.target.value)}
                aria-required="true"
              />
            </div>
            <div>
              <label className={fieldLabel} htmlFor={`new-${singular}-dod`}>
                Date of death
              </label>
              <input
                id={`new-${singular}-dod`}
                type="date"
                className={fieldInput}
                value={draftDod}
                onChange={(event) => setDraftDod(event.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={fieldLabel} htmlFor={`new-${singular}-description`}>
                Description
              </label>
              <textarea
                id={`new-${singular}-description`}
                className={`${fieldInput} min-h-20 resize-y`}
                value={draftDescription}
                onChange={(event) => setDraftDescription(event.target.value)}
              />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              className={textButton}
              onClick={() => {
                setCreating(false);
                resetDraft();
              }}
            >
              Cancel
            </button>
            <button type="button" className={primaryButton} onClick={handleCreate}>
              Add new {singular}
            </button>
          </div>
        </div>
      )}
    </fieldset>
  );
}

export default function PersonForm({ person, people, onSubmit, onCancel }: PersonFormProps) {
  const [displayName, setDisplayName] = useState(person?.displayName ?? '');
  const [firstName, setFirstName] = useState(person?.firstName ?? '');
  const [middleName, setMiddleName] = useState(person?.middleName ?? '');
  const [lastName, setLastName] = useState(person?.lastName ?? '');
  const [description, setDescription] = useState(person?.description ?? '');
  const [photoUrl, setPhotoUrl] = useState(person?.photoUrl ?? '');
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [pendingPhotoName, setPendingPhotoName] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [showImageUrl, setShowImageUrl] = useState(Boolean(person?.photoUrl));
  const [dateOfBirth, setDateOfBirth] = useState(person?.dateOfBirth ?? '');
  const [dateOfDeath, setDateOfDeath] = useState(person?.dateOfDeath ?? '');
  const [parentIds, setParentIds] = useState<string[]>(person?.parentIds ?? []);
  const [spouseIds, setSpouseIds] = useState<string[]>(person?.spouseIds ?? []);
  const [childrenIds, setChildrenIds] = useState<string[]>(person?.childrenIds ?? []);
  const [pendingPeople, setPendingPeople] = useState<PendingRelatedPerson[]>([]);
  const nextTempId = useRef(1);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});

  const isEditing = Boolean(person);
  const previewUrl = pendingPhoto ?? (photoUrl.trim() || null);

  const clearError = (key: keyof FormErrors) => {
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
    if (formError) setFormError('');
  };

  const addPendingPerson = (field: RelationField, input: PersonInput) => {
    const tempId = `pending-${nextTempId.current++}`;
    setPendingPeople((current) => [...current, { tempId, field, input }]);
    if (field === 'parentIds') setParentIds((current) => [...current, tempId]);
    else if (field === 'spouseIds') setSpouseIds((current) => [...current, tempId]);
    else setChildrenIds((current) => [...current, tempId]);
  };

  const handlePhotoFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    setFormError('');
    try {
      const dataUrl = await fileToResizedDataUrl(file);
      setPendingPhoto(dataUrl);
      setPendingPhotoName(file.name);
      setPhotoUrl('');
      clearError('photoUrl');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not read that image.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handlePhotoUrlChange = (value: string) => {
    setPhotoUrl(value);
    clearError('photoUrl');
    if (pendingPhoto) {
      setPendingPhoto(null);
      setPendingPhotoName('');
    }
  };

  const removePhoto = () => {
    setPhotoUrl('');
    setPendingPhoto(null);
    setPendingPhotoName('');
    clearError('photoUrl');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateNewPersonFields(
      displayName,
      dateOfBirth,
      dateOfDeath,
      photoUrl,
      Boolean(pendingPhoto)
    );
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      if (nextErrors.photoUrl) setShowImageUrl(true);
      setFormError('Please fix the highlighted fields.');
      return;
    }
    setErrors({});
    setSubmitting(true);
    setFormError('');
    try {
      let finalPhotoUrl = photoUrl.trim();
      if (pendingPhoto) {
        finalPhotoUrl = await uploadPhoto(pendingPhoto);
      }
      const linkedTempIds = new Set([...parentIds, ...spouseIds, ...childrenIds]);
      await onSubmit({
        input: {
          displayName: displayName.trim(),
          firstName: firstName.trim(),
          middleName: middleName.trim(),
          lastName: lastName.trim(),
          description: description.trim(),
          photoUrl: finalPhotoUrl,
          dateOfBirth,
          dateOfDeath,
          parentIds: person ? parentIds : [],
          spouseIds: person ? spouseIds : [],
          childrenIds: person ? childrenIds : []
        },
        pendingPeople: person ? pendingPeople.filter((item) => linkedTempIds.has(item.tempId)) : []
      });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save the person.');
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-gray-900/40 p-4 backdrop-blur-[2px] sm:p-8">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="person-form-title"
        className="relative mx-auto w-full max-w-[720px] rounded-xl border border-gray-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-5 py-4">
          <h2 id="person-form-title" className="text-lg font-semibold text-gray-900">
            {isEditing ? 'Edit person' : 'Add person'}
          </h2>
          <button
            type="button"
            className="cursor-pointer rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-2 focus-visible:outline-blue-600"
            onClick={onCancel}
            aria-label="Close"
          >
            <span aria-hidden="true" className="block text-lg leading-none">
              ✕
            </span>
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="flex flex-col gap-5 px-5 py-5">
            <p className="-mb-1 text-xs text-gray-500">
              Fields marked <span className="text-red-600">*</span> are required.
            </p>
            {formError && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
              >
                {formError}
              </p>
            )}

            <div>
              <span className={fieldLabel}>Photo</span>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                {previewUrl && (
                  <div className="h-28 w-24 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-gray-100">
                    <img src={previewUrl} alt="Photo preview" className="h-full w-full object-cover object-top" />
                  </div>
                )}
                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="person-photo-file"
                      className={`${secondaryButton} ${photoBusy || submitting ? 'pointer-events-none opacity-60' : ''}`}
                    >
                      {photoBusy ? 'Reading image…' : 'Upload photo'}
                    </label>
                    <input
                      id="person-photo-file"
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={handlePhotoFile}
                      disabled={photoBusy || submitting}
                    />
                    {previewUrl && (
                      <button type="button" className={textButton} onClick={removePhoto} disabled={submitting}>
                        Remove photo
                      </button>
                    )}
                    {pendingPhotoName && (
                      <span className="max-w-full truncate text-xs text-gray-500">{pendingPhotoName}</span>
                    )}
                  </div>
                  <div>
                    <button
                      type="button"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md text-xs font-medium text-gray-500 transition-colors hover:text-gray-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                      onClick={() => setShowImageUrl((current) => !current)}
                      aria-expanded={showImageUrl}
                      aria-controls="person-photo-url-panel"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 12 12"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        className={`h-3 w-3 shrink-0 transition-transform ${
                          showImageUrl ? 'rotate-90' : ''
                        }`}
                      >
                        <path d="M4 2.5 7.5 6 4 9.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      Advanced
                    </button>
                    {showImageUrl && (
                      <div
                        id="person-photo-url-panel"
                        className="mt-2 rounded-lg border border-gray-200 bg-gray-50 p-3"
                      >
                        <label className={fieldLabel} htmlFor="person-photo-url">
                          Image URL
                        </label>
                        <input
                          id="person-photo-url"
                          className={`${fieldInput} ${errors.photoUrl ? fieldInputError : ''}`}
                          value={photoUrl}
                          onChange={(event) => handlePhotoUrlChange(event.target.value)}
                          placeholder="https://example.com/photo.jpg"
                          aria-invalid={Boolean(errors.photoUrl)}
                          aria-describedby={errors.photoUrl ? 'person-photo-url-error' : undefined}
                        />
                        <p className="mt-1 text-xs text-gray-400">
                          Paste a direct link to an image, for example from Wikimedia.
                        </p>
                        {errors.photoUrl && (
                          <p id="person-photo-url-error" className={fieldError}>
                            {errors.photoUrl}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-gray-400">
                    Uploads are resized automatically. PNG, JPEG, WebP, or GIF.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={fieldLabel} htmlFor="person-display-name">
                  Display name
                  <span className={requiredMark} aria-hidden="true">
                    *
                  </span>
                </label>
                <input
                  id="person-display-name"
                  className={`${fieldInput} ${errors.displayName ? fieldInputError : ''}`}
                  value={displayName}
                  onChange={(event) => {
                    setDisplayName(event.target.value);
                    clearError('displayName');
                  }}
                  placeholder="e.g. Alice Smith"
                  aria-required="true"
                  aria-invalid={Boolean(errors.displayName)}
                  aria-describedby={errors.displayName ? 'person-display-name-error' : undefined}
                />
                {errors.displayName && (
                  <p id="person-display-name-error" className={fieldError}>
                    {errors.displayName}
                  </p>
                )}
              </div>
              <div>
                <label className={fieldLabel} htmlFor="person-first-name">
                  First name
                </label>
                <input
                  id="person-first-name"
                  className={fieldInput}
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                />
              </div>
              <div>
                <label className={fieldLabel} htmlFor="person-middle-name">
                  Middle name
                </label>
                <input
                  id="person-middle-name"
                  className={fieldInput}
                  value={middleName}
                  onChange={(event) => setMiddleName(event.target.value)}
                />
              </div>
              <div>
                <label className={fieldLabel} htmlFor="person-last-name">
                  Last name
                </label>
                <input
                  id="person-last-name"
                  className={fieldInput}
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                />
              </div>
              <div>
                <label className={fieldLabel} htmlFor="person-dob">
                  Date of birth
                  <span className={requiredMark} aria-hidden="true">
                    *
                  </span>
                </label>
                <input
                  id="person-dob"
                  type="date"
                  className={`${fieldInput} ${errors.dateOfBirth ? fieldInputError : ''}`}
                  value={dateOfBirth}
                  onChange={(event) => {
                    setDateOfBirth(event.target.value);
                    clearError('dateOfBirth');
                  }}
                  aria-required="true"
                  aria-invalid={Boolean(errors.dateOfBirth)}
                  aria-describedby={errors.dateOfBirth ? 'person-dob-error' : undefined}
                />
                {errors.dateOfBirth && (
                  <p id="person-dob-error" className={fieldError}>
                    {errors.dateOfBirth}
                  </p>
                )}
              </div>
              <div>
                <label className={fieldLabel} htmlFor="person-dod">
                  Date of death
                </label>
                <input
                  id="person-dod"
                  type="date"
                  className={`${fieldInput} ${errors.dateOfDeath ? fieldInputError : ''}`}
                  value={dateOfDeath}
                  onChange={(event) => {
                    setDateOfDeath(event.target.value);
                    clearError('dateOfDeath');
                  }}
                  aria-invalid={Boolean(errors.dateOfDeath)}
                  aria-describedby={errors.dateOfDeath ? 'person-dod-error' : undefined}
                />
                {errors.dateOfDeath && (
                  <p id="person-dod-error" className={fieldError}>
                    {errors.dateOfDeath}
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label className={fieldLabel} htmlFor="person-description">
                  Description
                </label>
                <textarea
                  id="person-description"
                  className={`${fieldInput} min-h-28 resize-y`}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Notes about this person's life, occupation, or anything worth remembering."
                />
              </div>
            </div>

            {person && (
              <div className="flex flex-col gap-3">
                <div>
                  <h3 className="text-base font-semibold text-gray-900">Relationships</h3>
                  <p className="mt-0.5 text-xs text-gray-500">
                    Link existing people or create new ones. Changes are saved when you click Save changes.
                  </p>
                </div>
                <RelationSection
                  title="Parents"
                  singular="parent"
                  hint="People who are this person's parents."
                  selfId={person.id}
                  linkedIds={parentIds}
                  people={people}
                  pendingPeople={pendingPeople}
                  onChange={setParentIds}
                  onCreateNew={(input) => addPendingPerson('parentIds', input)}
                />
                <RelationSection
                  title="Spouses"
                  singular="spouse"
                  hint="People who are this person's spouse or spouses."
                  selfId={person.id}
                  linkedIds={spouseIds}
                  people={people}
                  pendingPeople={pendingPeople}
                  onChange={setSpouseIds}
                  onCreateNew={(input) => addPendingPerson('spouseIds', input)}
                />
                <RelationSection
                  title="Children"
                  singular="child"
                  hint="People who are this person's children."
                  selfId={person.id}
                  linkedIds={childrenIds}
                  people={people}
                  pendingPeople={pendingPeople}
                  onChange={setChildrenIds}
                  onCreateNew={(input) => addPendingPerson('childrenIds', input)}
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 rounded-b-xl border-t border-gray-200 bg-gray-50 px-5 py-4">
            <button type="button" className={secondaryButton} onClick={onCancel} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className={primaryButton} disabled={submitting}>
              {submitting ? 'Saving…' : isEditing ? 'Save changes' : 'Add person'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
