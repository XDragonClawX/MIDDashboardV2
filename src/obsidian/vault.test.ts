import { describe, expect, it } from 'vitest';
import { speicherVault } from './vault';

describe('speicherVault', () => {
  it('schreibt und liest Dateien', async () => {
    const v = speicherVault();
    await v.schreiben('Notizen/a.md', 'A');
    await v.schreiben('Notizen/a.md', 'A2');
    expect(await v.lesen()).toEqual([{ pfad: 'Notizen/a.md', inhalt: 'A2' }]);
    expect(v.dateien()).toHaveLength(1);
  });

  it('verschiebt eine Datei', async () => {
    const v = speicherVault([{ pfad: 'a.md', inhalt: 'X' }]);
    await v.verschieben('a.md', 'Archiv/a.md');
    expect(v.dateien()).toEqual([{ pfad: 'Archiv/a.md', inhalt: 'X' }]);
  });

  it('verschieben: fehlende Quelle wirft', async () => {
    const v = speicherVault();
    await expect(v.verschieben('a.md', 'b.md')).rejects.toThrow();
  });

  it('verschieben auf vorhandenen Pfad wirft, auch ohne Groß-/Kleinschreibung', async () => {
    const v = speicherVault([
      { pfad: 'a.md', inhalt: 'A' },
      { pfad: 'Ziel/B.md', inhalt: 'B' },
    ]);
    await expect(v.verschieben('a.md', 'Ziel/b.md')).rejects.toThrow();
    await expect(v.verschieben('a.md', 'Ziel/B.md')).rejects.toThrow();
    expect(v.dateien()).toHaveLength(2);
    expect(v.dateien().find((d) => d.pfad === 'a.md')?.inhalt).toBe('A');
  });

  it.each(['', '/a.md', 'C:/a.md', 'C:a.md', 'a\\b.md', 'a//b.md', './a.md', 'a/../b.md', 'a/./b.md', '../a.md'])(
    'lehnt ungültigen Pfad %j ab',
    async (pfad) => {
      const v = speicherVault([{ pfad: 'ok.md', inhalt: '' }]);
      await expect(v.schreiben(pfad, 'x')).rejects.toThrow(`Ungültiger Pfad: ${pfad}`);
      await expect(v.verschieben('ok.md', pfad)).rejects.toThrow(`Ungültiger Pfad: ${pfad}`);
      await expect(v.verschieben(pfad, 'neu.md')).rejects.toThrow(`Ungültiger Pfad: ${pfad}`);
    },
  );
});
