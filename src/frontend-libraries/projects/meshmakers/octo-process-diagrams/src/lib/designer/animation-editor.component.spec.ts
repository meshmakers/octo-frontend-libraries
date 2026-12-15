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

  it('seeds the name of an animation added from a preset in the current language', () => {
    const { language, fixture } = setup();
    let event: AnimationChangeEvent | undefined;
    fixture.componentInstance.animationsChange.subscribe(e => (event = e));
    language.set('de');

    fixture.componentInstance.addFromPreset('pulse');

    expect(event?.animations[0].name).toBe('Pulsieren');
  });
});
