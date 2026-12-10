import { describe, it, expect } from 'vitest';
import { SEED_USECASES } from '../data';
import { anlageAutomatisch, anlageFuer, hatKiAkzent, istAnlagenTyp, ANLAGEN_TYPEN, ANLAGEN_NAME, anlagenOptionen } from './anlagen';

const t = (titel: string, thema = '', branche = '') => ({ titel, thema, branche });

describe('Anlagen-Zuordnung', () => {
  it('alle elf Seed-Use-Cases ergeben die Tabelle', () => {
    expect(SEED_USECASES.length).toBe(11);
    const erwartet: [string, string][] = [
      ['Chemisches Recycling', 'recycling-reaktor'],
      ['KI-basierter Chatbot', 'papiermaschine'],
      ['Starke Netze', 'batteriespeicher'],
      ['KI-gestützte Fertigungsoptimierung', 'webmaschine-inspektion'],
      ['Wasserstoffbasierte', 'h2-kessel'],
      ['Biobasierte Barrierebeschichtungen für Spezialpapiere', 'beschichtungsanlage'],
      ['Zirkuläre Abwärmenutzung', 'waermespeicher'],
      ['Autonome KI-Fertigungsautomation', 'roboterzelle-walze'],
      ['Inline-KI-Qualitätsüberwachung', 'webmaschine-inspektion'],
      ['Industrielle Abwärmespeicherung', 'waermespeicher'],
      ['Biobasierte Barrierebeschichtungen für Papierverpackungen', 'beschichtungsanlage'],
    ];
    for (const [anfang, typ] of erwartet) {
      const u = SEED_USECASES.find(x => x.titel.startsWith(anfang));
      expect(u, anfang).toBeDefined();
      expect(anlageAutomatisch(u!), anfang).toBe(typ);
    }
  });

  it('manuelle Anlage gewinnt', () => {
    expect(anlageFuer({ ...SEED_USECASES[0], anlage: 'batteriespeicher' })).toBe('batteriespeicher');
  });

  it('ungültige Anlage fällt auf automatisch zurück', () => {
    const u = { ...SEED_USECASES[0], anlage: 'quatsch' as any };
    expect(anlageFuer(u)).toBe(anlageAutomatisch(u));
  });

  it('Branchen-Rückfall', () => {
    const f: [string, string][] = [
      ['Papier', 'papiermaschine'], ['Textil', 'webmaschine-inspektion'], ['Chemie', 'recycling-reaktor'],
      ['Energie', 'batteriespeicher'], ['Übergreifend', 'papiermaschine'], ['', 'papiermaschine'],
    ];
    for (const [b, typ] of f) expect(anlageAutomatisch(t('Neues Projekt', 'Neues Projekt', b)), b).toBe(typ);
  });

  it('Stichworte ohne Rücksicht auf Groß/klein und als Wortteil', () => {
    expect(anlageAutomatisch(t('BARRIEREBESCHICHTUNG'))).toBe('beschichtungsanlage');
    expect(anlageAutomatisch(t('Neues Projekt', 'Wärmenetz', 'Energie'))).toBe('batteriespeicher');
    expect(anlageAutomatisch(t('Neues Projekt', 'Stromnetz-Ausbau'))).toBe('batteriespeicher');
  });

  it('KI-Akzent', () => {
    expect(hatKiAkzent({ titel: 'KI-gestützte Prüfung', thema: '' })).toBe(true);
    expect(hatKiAkzent({ titel: '', thema: 'Künstliche Intelligenz' })).toBe(true);
    expect(hatKiAkzent({ titel: 'Chatbot', thema: '' })).toBe(true);
    expect(hatKiAkzent({ titel: '', thema: 'Computer Vision' })).toBe(true);
    expect(hatKiAkzent({ titel: '', thema: 'Edge-KI' })).toBe(true);
    expect(hatKiAkzent({ titel: 'Kinderbetreuung', thema: '' })).toBe(false);
    expect(hatKiAkzent({ titel: 'Kiel', thema: '' })).toBe(false);
    expect(hatKiAkzent({ titel: 'Kaki', thema: '' })).toBe(false);
    expect(hatKiAkzent({ titel: '', thema: '' })).toBe(false);
  });

  it('Typen und Namen sind konsistent', () => {
    expect(ANLAGEN_TYPEN).toHaveLength(8);
    for (const a of ANLAGEN_TYPEN) { expect(istAnlagenTyp(a)).toBe(true); expect(ANLAGEN_NAME[a]).toBeTruthy(); }
    expect(istAnlagenTyp('quatsch')).toBe(false);
    expect(istAnlagenTyp(undefined)).toBe(false);
  });

  it('Auswahloptionen für das Formular', () => {
    const o = anlagenOptionen('h2-kessel');
    expect(o).toHaveLength(9);
    expect(o[0]).toEqual({ wert: '', label: 'Automatisch (Wasserstoff-Kessel)' });
    expect(o[1].wert).toBe('recycling-reaktor');
    expect(o[8].label).toBe('Batteriespeicher');
  });
});
