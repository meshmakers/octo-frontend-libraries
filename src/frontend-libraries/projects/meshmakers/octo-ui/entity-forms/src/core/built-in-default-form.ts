import { EntityFormDefinition } from '../models/entity-form.models';
import { DEFAULT_ENTITY_FORM_SEED_LABELS } from './entity-form-seed-labels';

/** A text of the seeded `form-default` from the seed label table (one English source). */
function seed(id: string): string {
  const text = DEFAULT_ENTITY_FORM_SEED_LABELS[`form-default.${id}`];
  if (text === undefined) {
    throw new Error(`entity-forms: no seeded form-default text '${id}'`); // i18n-raw-ok: developer error
  }
  return text;
}

/**
 * Built-in copy of the seeded `form-default` (platform-services
 * `SystemUiCkModel/Blueprints/System.UI.EntityForms/seed-data/entities.yaml`, rtId
 * 670300000000000000000001), transcribed field by field; its texts come from
 * {@link DEFAULT_ENTITY_FORM_SEED_LABELS}, so the default label resolver translates them like the
 * seeded entity.
 *
 * Used when a tenant has no applicable form at all: System.UI < 2.7.0 (no EntityForm type), the
 * forms query failed, or `form-default` was deleted. Keep it in step with the seed; a spec asserts
 * that it resolves exactly like the parsed seed entity.
 */
export const BUILT_IN_DEFAULT_FORM: EntityFormDefinition = {
  rtId: '',
  rtWellKnownName: 'form-default',
  isTenantForm: false,
  name: seed('formTitle'),
  description: seed('formDescription'),
  targetCkTypeId: 'System/Entity',
  includeDerivedTypes: true,
  priority: 0,
  canCreate: true,
  canEdit: true,
  canDelete: true,
  canDuplicate: false,
  canExport: true,
  generateRemainingFields: true,
  generatedSectionTitle: seed('section.__generated'),
  sections: [
    { key: 'general', title: seed('section.general'), order: 0, columns: 2 },
    {
      key: 'system',
      title: seed('section.system'),
      description: seed('sectionDescription.system'),
      order: 99,
      collapsed: true,
    },
  ],
  fields: [
    {
      attributePath: 'rtWellKnownName',
      sectionKey: 'general',
      order: 0,
      label: seed('field.rtwellknownname'),
      help: seed('help.rtwellknownname'),
      readOnly: 'afterCreate',
    },
    { attributePath: 'Name', sectionKey: 'general', order: 1, width: 'half' },
    { attributePath: 'Description', sectionKey: 'general', order: 2, editor: 'multiline' },
    {
      attributePath: 'RtBlueprintSource',
      sectionKey: 'system',
      order: 0,
      label: seed('field.rtblueprintsource'),
      help: seed('help.rtblueprintsource'),
      readOnly: 'always',
    },
    {
      attributePath: 'RtBlueprintLocked',
      sectionKey: 'system',
      order: 1,
      label: seed('field.rtblueprintlocked'),
      help: seed('help.rtblueprintlocked'),
      readOnly: 'always',
    },
    {
      attributePath: 'RtBlueprintAppliedAt',
      sectionKey: 'system',
      order: 2,
      label: seed('field.rtblueprintappliedat'),
      help: seed('help.rtblueprintappliedat'),
      readOnly: 'always',
    },
  ],
  listColumns: [
    { attributePath: 'rtWellKnownName', label: seed('listColumn.rtwellknownname') },
    { attributePath: 'Name' },
    { attributePath: 'rtChangedDateTime', label: seed('listColumn.rtchangeddatetime'), display: 'date' },
  ],
};
