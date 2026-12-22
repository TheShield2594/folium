import type { FormTemplate, TemplateMapping } from '../domain/types';
import { FoliumError } from './errors';
import type { TemplateDetails } from './types';

// Two admins on one template: a save names what its editor started from, and is refused
// when the saved copy has moved on since. Only the part being saved is compared, so one
// person's mapping and another's details don't get in each other's way.

/** Someone else saved this template first. Nothing was written. `current` is what's saved now. */
export class TemplateChangedError extends FoliumError {
  readonly current: FormTemplate;
  constructor(current: FormTemplate) {
    super('conflict', 'Save template', 'Someone else changed this template while you were editing it. Your changes aren’t saved.');
    this.name = 'TemplateChangedError';
    this.current = current;
  }
}

/** The details of a template, as `saveDetails` compares them. */
export const detailsOf = (t: TemplateDetails): TemplateDetails => ({ states: t.states, variantGroup: t.variantGroup, firmId: t.firmId });

const mappingKey = (m: TemplateMapping) => stable(m);
const detailsKey = (d: TemplateDetails) => stable([d.states ?? [], d.variantGroup?.trim() ?? '', d.firmId ?? '']);

/**
 * Refuse a mapping save whose editor started from something other than what's saved now.
 * Already saved is fine: that's a try that landed after its reply was lost.
 */
export function checkMapping(current: FormTemplate, next: TemplateMapping, base: TemplateMapping) {
  const saved = mappingKey(current.mapping);
  if (saved !== mappingKey(base) && saved !== mappingKey(next)) throw new TemplateChangedError(current);
}

/** The same for a template's details. */
export function checkDetails(current: FormTemplate, next: TemplateDetails, base: TemplateDetails) {
  const saved = detailsKey(current);
  if (saved !== detailsKey(base) && saved !== detailsKey(next)) throw new TemplateChangedError(current);
}

/** JSON with sorted keys, so the order they were set in doesn't count as a change. */
function stable(x: unknown): string {
  return JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
}
