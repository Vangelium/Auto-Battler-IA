import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildDoctrineReadout,
  readDoctrineReadoutForClass,
} from './DoctrineReadout';

describe('DoctrineReadout', () => {
  it('turns combo context weights into sorted visible doctrine signals', () => {
    const readout = buildDoctrineReadout({
      comboContextWeights: {
        'combo-burst:stable': 0.12,
        'combo-dash:pressure': -0.04,
        'combo-swarm:swarm': 0.2,
      },
    });

    assert.equal(readout.hasSignals, true);
    assert.equal(readout.signals[0].comboId, 'combo-swarm');
    assert.equal(readout.signals[0].context, 'swarm');
    assert.equal(readout.signals[0].polarity, 'trusted');
    assert.equal(readout.signals[2].polarity, 'penalized');
  });

  it('labels negative doctrine as tension instead of bare confidence', () => {
    const readout = buildDoctrineReadout({
      comboContextWeights: {
        'combo_1779941113952_i371ycx:pressure': -0.18,
      },
    });

    const pressure = readout.contexts.find(context => context.context === 'pressure');

    assert.equal(pressure?.polarity, 'penalized');
    assert.equal(pressure?.polarityLabel, 'Tension');
    assert.equal(pressure?.confidencePercent, 72);
    assert.equal(readout.signals[0].polarityLabel, 'Tension');
    assert.equal(readout.signals[0].comboName, 'Patron doctrinal I371YCX');
  });

  it('uses persisted combo names when available for visible doctrine signals', () => {
    const readout = buildDoctrineReadout(
      {
        comboContextWeights: {
          'combo-guard:stable': 0.14,
        },
      },
      {
        comboNames: {
          'combo-guard': 'Contraataque Blindado',
        },
      },
    );

    assert.equal(readout.signals[0].comboName, 'Contraataque Blindado');
    assert.equal(readout.signals[0].polarityLabel, 'Confianza');
  });

  it('includes player doctrine directives on visible signals', () => {
    const readout = buildDoctrineReadout({
      comboContextWeights: {
        'combo-guard:pressure': 0.08,
      },
      comboDoctrineDirectives: {
        'combo-guard:pressure': 'prefer',
      },
    });

    assert.equal(readout.signals[0].directiveMode, 'prefer');
    assert.equal(readout.signals[0].directiveLabel, 'Preferir');
  });

  it('shows available combos as editable doctrine even before they have learned memory', () => {
    const readout = buildDoctrineReadout(
      {
        comboContextWeights: {},
      },
      {
        availableCombos: [
          {
            id: 'combo-new-guard',
            name: 'Guardia Inicial',
            isActive: true,
          },
        ],
      },
    );

    assert.equal(readout.hasSignals, false);
    assert.equal(readout.hasEditableSignals, true);
    assert.equal(readout.editableComboCount, 1);
    assert.deepEqual(readout.signals.map(signal => signal.context), ['pressure', 'swarm', 'stable']);
    assert.equal(readout.signals[0].comboId, 'combo-new-guard');
    assert.equal(readout.signals[0].comboName, 'Guardia Inicial');
    assert.equal(readout.signals[0].polarity, 'neutral');
    assert.equal(readout.signals[0].directiveMode, 'auto');
    assert.equal(readout.summary, '1 combo disponible / 3 contextos de entrenamiento');
  });

  it('shows directive-only combos even when the combo has no combat score yet', () => {
    const readout = buildDoctrineReadout({
      comboContextWeights: {},
      comboDoctrineDirectives: {
        'combo-preferred:swarm': 'prefer',
      },
    });

    assert.equal(readout.hasSignals, false);
    assert.equal(readout.hasEditableSignals, true);
    assert.equal(readout.signals[0].comboId, 'combo-preferred');
    assert.equal(readout.signals[0].context, 'swarm');
    assert.equal(readout.signals[0].directiveMode, 'prefer');
  });

  it('always returns the three tactical context rows for the Vivero', () => {
    const readout = buildDoctrineReadout({
      comboContextWeights: {
        'combo-burst:stable': 0.1,
        'combo-flank:pressure': 0.05,
      },
    });

    assert.deepEqual(readout.contexts.map(context => context.context), ['pressure', 'swarm', 'stable']);
    assert.equal(readout.contexts.find(context => context.context === 'pressure')?.label, 'Presion');
    assert.equal(readout.contexts.find(context => context.context === 'swarm')?.confidencePercent, 0);
  });

  it('reads a persisted brain matrix by class id from browser storage', () => {
    const storage = new Map<string, string>();
    const fakeStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
    };
    storage.set('brain_custom_tank_matrix', JSON.stringify({
      comboContextWeights: {
        'combo-guard:pressure': 0.08,
      },
    }));

    const readout = readDoctrineReadoutForClass('custom_tank', fakeStorage, {
      comboNames: {
        'combo-guard': 'Guardia Cronos',
      },
    });

    assert.equal(readout.hasSignals, true);
    assert.equal(readout.signals[0].comboId, 'combo-guard');
    assert.equal(readout.signals[0].comboName, 'Guardia Cronos');
  });
});
