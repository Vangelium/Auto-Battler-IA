import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FloatingTextFilter, classifyFloatingText } from './FloatingTextFilter';

describe('FloatingTextFilter', () => {
  it('classifies repeated contact labels as minor and doctrine events as major', () => {
    assert.equal(classifyFloatingText('IMPACTO CUERPO A CUERPO').importance, 'minor');
    assert.equal(classifyFloatingText('ABSORCION').importance, 'minor');
    assert.equal(classifyFloatingText('¡DOCTRINA EMERGENTE: Plasma!').importance, 'major');
  });

  it('suppresses nearby repeated minor labels but keeps distant or delayed ones', () => {
    let now = 1_000;
    const filter = new FloatingTextFilter(() => now);

    assert.equal(filter.accept({ x: 100, y: 100, text: 'EMBESTIDA' }).show, true);
    assert.equal(filter.accept({ x: 112, y: 104, text: 'EMBESTIDA' }).show, false);
    assert.equal(filter.accept({ x: 310, y: 104, text: 'EMBESTIDA' }).show, true);

    now += 1_200;
    assert.equal(filter.accept({ x: 112, y: 104, text: 'EMBESTIDA' }).show, true);
  });

  it('never suppresses major tactical texts', () => {
    const filter = new FloatingTextFilter(() => 3_000);

    assert.equal(filter.accept({ x: 100, y: 100, text: 'BARRERA ROTA +OVR' }).show, true);
    assert.equal(filter.accept({ x: 104, y: 102, text: 'BARRERA ROTA +OVR' }).show, true);
  });

  it('returns shorter life and smaller font for minor labels', () => {
    const filter = new FloatingTextFilter(() => 4_000);
    const minor = filter.accept({ x: 100, y: 100, text: 'ESPORAS' });
    const major = filter.accept({ x: 100, y: 100, text: 'OVR INSUFICIENTE' });

    assert.equal(minor.show, true);
    assert.equal(minor.maxLife, 34);
    assert.equal(minor.fontSize, 10);
    assert.equal(major.show, true);
    assert.equal(major.maxLife, 74);
    assert.equal(major.fontSize, 12);
  });

  it('silences lab and ability-debug labels from the combat field', () => {
    const filter = new FloatingTextFilter(() => 5_000);

    assert.equal(filter.accept({ x: 100, y: 100, text: 'LAB: Pulso EMP' }).show, false);
    assert.equal(filter.accept({ x: 100, y: 100, text: 'ROL: MELEE' }).show, false);
    assert.equal(filter.accept({ x: 100, y: 100, text: 'PULSO EMP' }).show, false);
    assert.equal(filter.accept({ x: 100, y: 100, text: 'IMPLOSION' }).show, false);
    assert.equal(classifyFloatingText('STUN').importance, 'hidden');
  });
});
