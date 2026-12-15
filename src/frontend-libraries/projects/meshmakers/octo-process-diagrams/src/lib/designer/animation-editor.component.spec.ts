import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../i18n/de.json';
import { AnimationChangeEvent, AnimationEditorComponent } from './animation-editor.component';
import { AnimationDefinition } from '../primitives/models/animation.models';

/** The animation editor texts and preset picker follow the host language without a reload (AB#6082). */
describe('AnimationEditorComponent — language', () => {
  function setup() {
    const language = signal('en');
    TestBed.configureTestingModule({
      imports: [AnimationEditorComponent],
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ],
    });
    const fixture = TestBed.createComponent(AnimationEditorComponent);
    return { language, fixture, host: fixture.nativeElement as HTMLElement };
  }

  it('switches the empty state and the preset picker from English to German', () => {
    const { language, fixture, host } = setup();
    fixture.componentInstance.showPresetPicker();
    fixture.detectChanges();

    const groupNames = () => Array.from(host.querySelectorAll('.group-name')).map(e => e.textContent?.trim());
    const firstPreset = () => host.querySelector('.preset-button') as HTMLElement;
    expect(host.querySelector('.empty-state p')?.textContent?.trim()).toBe('No animations defined.');
    expect(groupNames()[0]).toBe('Rotation');
    expect(firstPreset().textContent?.trim()).toBe('Spin (Clockwise)');
    expect(firstPreset().getAttribute('title')).toBe('Continuous 360° rotation clockwise');

    language.set('de');
    fixture.detectChanges();

    expect(host.querySelector('.empty-state p')?.textContent?.trim()).toBe('Keine Animationen definiert.');
    expect(groupNames()[0]).toBe('Drehung');
    expect(firstPreset().textContent?.trim()).toBe('Drehen (im Uhrzeigersinn)');
    expect(firstPreset().getAttribute('title')).toBe('Fortlaufende 360°-Drehung im Uhrzeigersinn');
  });

  it('keeps a stored animation name and translates type names and aria labels', () => {
    const { language, fixture, host } = setup();
    const stored: AnimationDefinition = { id: 'a1', name: 'Spin (Clockwise)', animation: { type: 'animateTransform', transformType: 'rotate', from: '0', to: '360', dur: '2s' } };
    const unnamed: AnimationDefinition = { id: 'a2', animation: { type: 'animateMotion', path: 'M 0 0 L 10 0', dur: '1s' } };
    fixture.componentInstance.animations = [stored, unnamed];
    fixture.detectChanges();

    const names = () => Array.from(host.querySelectorAll('.item-name')).map(e => e.textContent?.trim());
    const editButton = () => host.querySelector('[data-testid="animation-item-1"] .item-actions button') as HTMLElement;
    expect(names()).toEqual(['Spin (Clockwise)', 'Motion Path']);
    expect(editButton().getAttribute('aria-label')).toBe('Edit animation Motion Path');

    language.set('de');
    fixture.detectChanges();

    expect(names()).toEqual(['Spin (Clockwise)', 'Bewegungspfad']);
    expect(editButton().getAttribute('aria-label')).toBe('Animation Bewegungspfad bearbeiten');
    expect(fixture.componentInstance.getAnimationType(unnamed).label).toBe('Bewegungspfad');
  });

  it('names unnamed transform animations in the active language; English keeps the SVG transform type', () => {
    const { language, fixture, host } = setup();
    const transform = (id: string, transformType: string): AnimationDefinition =>
      ({ id, animation: { type: 'animateTransform', transformType, from: '0', to: '1', dur: '1s' } }) as AnimationDefinition;
    fixture.componentInstance.animations = [
      transform('t1', 'rotate'), transform('t2', 'scale'), transform('t3', 'translate'),
      transform('t4', 'skewX'), transform('t5', 'skewY'), transform('t6', 'matrix')
    ];
    fixture.detectChanges();

    const names = () => Array.from(host.querySelectorAll('.item-name')).map(e => e.textContent?.trim());
    expect(names()).toEqual(['rotate', 'scale', 'translate', 'skewX', 'skewY', 'matrix']);

    language.set('de');
    fixture.detectChanges();
    expect(names()).toEqual(['Drehen', 'Skalieren', 'Verschieben', 'Neigen X', 'Neigen Y', 'matrix']);

    language.set('en');
    fixture.detectChanges();
    expect(names()).toEqual(['rotate', 'scale', 'translate', 'skewX', 'skewY', 'matrix']);
  });

  it('labels the SVG repeat and rotate values in the active language and keeps the stored value raw', () => {
    const { language, fixture } = setup();
    const editor = fixture.componentInstance;
    const labels = (options: { value: string; label: string }[]) => options.map(o => o.label);
    const values = (options: { value: string; label: string }[]) => options.map(o => o.value);

    expect(labels(editor.repeatOptions())).toEqual(['indefinite', '1', '2', '3', '5', '10']);
    expect(labels(editor.rotateOptions())).toEqual(['auto', 'auto-reverse', '0']);

    language.set('de');
    expect(labels(editor.repeatOptions())).toEqual(['Endlos', '1', '2', '3', '5', '10']);
    expect(labels(editor.rotateOptions())).toEqual(['Automatisch', 'Automatisch, umgekehrt', '0']);
    expect(values(editor.repeatOptions())).toEqual(['indefinite', '1', '2', '3', '5', '10']);
    expect(values(editor.rotateOptions())).toEqual(['auto', 'auto-reverse', '0']);

    language.set('en');
    expect(labels(editor.repeatOptions())[0]).toBe('indefinite');

    // A value stored elsewhere is still offered (as stored); a numeric rotate matches its option
    expect(editor.optionsWithValue(editor.repeatOptions(), '4').at(-1)).toEqual({ value: '4', label: '4' });
    expect(editor.optionsWithValue(editor.rotateOptions(), 0)).toBe(editor.rotateOptions());
    expect(editor.svgValue(0)).toBe('0');

    // Choosing an option stores the raw SVG value
    let event: AnimationChangeEvent | undefined;
    editor.animationsChange.subscribe(e => (event = e));
    editor.animations = [{ id: 'm1', animation: { type: 'animateMotion', path: 'M 0 0 L 10 0', dur: '1s' } }];
    language.set('de');
    editor.updateAnimationProp(0, 'repeatCount', editor.repeatOptions()[0].value);
    expect(event?.animations[0].animation.repeatCount).toBe('indefinite');
  });

  it('seeds the name of an animation added from a preset in the current language', () => {
    const { language, fixture } = setup();
    let event: AnimationChangeEvent | undefined;
    fixture.componentInstance.animationsChange.subscribe(e => (event = e));
    language.set('de');

    fixture.componentInstance.addFromPreset('pulse');

    expect(event?.animations[0].name).toBe('Pulsieren');
  });
});
