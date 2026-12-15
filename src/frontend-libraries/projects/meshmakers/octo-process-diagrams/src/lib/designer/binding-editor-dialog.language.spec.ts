import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../i18n/de.json';
import { BindingEditorDialogComponent } from './binding-editor-dialog.component';
import { ExpressionEvaluatorService } from '../services/expression-evaluator.service';
import { PrimitiveBase } from '../primitives/models/primitive.models';
import { PropertyBinding, TransformProperty } from '../primitives/models/transform-property.models';

/** The binding editor texts and option lists follow the host language without a reload (AB#6082). */
describe('BindingEditorDialogComponent — language', () => {
  it('switches title, effect labels, anchor labels and aria labels from English to German', () => {
    const language = signal('en');
    TestBed.configureTestingModule({
      providers: [
        ExpressionEvaluatorService,
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ],
    });
    const dialog = TestBed.runInInjectionContext(() => new BindingEditorDialogComponent());
    const property: TransformProperty = { id: 'speed', name: 'speed', type: 'number', defaultValue: 0 };
    dialog.primitives = [
      { id: 'txt-1', type: 'text', name: 'Label', position: { x: 0, y: 0 }, config: { content: '' } }
    ] as unknown as PrimitiveBase[];
    dialog.property = property;
    dialog.show = true;
    const binding = { propertyId: 'speed', targetType: 'primitive', targetId: 'txt-1', effectType: 'transform.scale', expression: 'value' } as PropertyBinding;

    expect(dialog.dialogTitle()).toBe('Bindings for: speed');
    expect(dialog.getEffectLabel('transform.scale')).toBe('Scale (incl. border)');
    expect(dialog.getAnchorLabel('top-left')).toBe('Top left');
    expect(dialog.deleteAriaLabel(binding)).toBe('Delete binding Label');
    expect(dialog.effectGroupsFor(binding).map(g => g.id)).toContain('text');

    language.set('de');

    expect(dialog.dialogTitle()).toBe('Bindungen für: speed');
    expect(dialog.getEffectLabel('transform.scale')).toBe('Skalierung (inkl. Rahmen)');
    expect(dialog.getAnchorLabel('top-left')).toBe('Oben links');
    expect(dialog.deleteAriaLabel(binding)).toBe('Bindung Label löschen');
    // Group ids stay stable across languages: the text group is still found for a text target
    expect(dialog.effectGroupsFor(binding).find(g => g.id === 'text')?.name).toBe('Text');
  });
});
