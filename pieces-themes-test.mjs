import { describe, it, beforeEach } from 'node:test';
import { strictEqual, deepEqual, ok, notEqual, throws } from 'node:assert';
import {
  COUNTRIES,
  DEFAULT_SETTINGS,
  normalizePieceSettings,
  pieceSvg
} from './pieces-themes.mjs';

describe('pieces-themes exports', () => {
  it('exports COUNTRIES with expected keys', () => {
    ok(COUNTRIES && typeof COUNTRIES === 'object', 'COUNTRIES is an object');
    const expectedKeys = ['IN', 'US', 'BR', 'NO', 'CN', 'FR'];
    expectedKeys.forEach(key => {
      ok(key in COUNTRIES, `COUNTRIES has key ${key}`);
    });
  });

  it('exports DEFAULT_SETTINGS with correct structure', () => {
    deepEqual(DEFAULT_SETTINGS, {
      theme: 'classic',
      white: 'IN',
      black: 'US'
    });
  });

  it('exports normalizePieceSettings as a function', () => {
    ok(typeof normalizePieceSettings === 'function', 'normalizePieceSettings is a function');
  });

  it('exports pieceSvg as a function', () => {
    ok(typeof pieceSvg === 'function', 'pieceSvg is a function');
  });
});

describe('normalizePieceSettings', () => {
  it('returns DEFAULT_SETTINGS for undefined input', () => {
    const result = normalizePieceSettings(undefined);
    deepEqual(result, DEFAULT_SETTINGS);
  });

  it('returns DEFAULT_SETTINGS for null input', () => {
    const result = normalizePieceSettings(null);
    deepEqual(result, DEFAULT_SETTINGS);
  });

  it('returns DEFAULT_SETTINGS for empty object', () => {
    const result = normalizePieceSettings({});
    deepEqual(result, DEFAULT_SETTINGS);
  });

  it('preserves valid theme and country selections', () => {
    const input = { theme: 'medieval', white: 'US', black: 'FR' };
    const result = normalizePieceSettings(input);
    deepEqual(result, input);
  });

  it('falls back to default theme for invalid theme', () => {
    const result = normalizePieceSettings({ theme: 'invalid', white: 'IN', black: 'US' });
    strictEqual(result.theme, DEFAULT_SETTINGS.theme);
    strictEqual(result.white, 'IN');
    strictEqual(result.black, 'US');
  });

  it('falls back to default white for invalid white country', () => {
    const result = normalizePieceSettings({ theme: 'classic', white: 'XX', black: 'US' });
    strictEqual(result.white, DEFAULT_SETTINGS.white);
    strictEqual(result.black, 'US');
  });

  it('falls back to default black for invalid black country', () => {
    const result = normalizePieceSettings({ theme: 'classic', white: 'IN', black: 'YY' });
    strictEqual(result.white, 'IN');
    strictEqual(result.black, DEFAULT_SETTINGS.black);
  });

  it('ignores inherited/prototype properties', () => {
    const proto = { theme: 'hacked', white: 'XX', black: 'YY' };
    const input = Object.create(proto);
    input.theme = 'national';
    const result = normalizePieceSettings(input);
    strictEqual(result.theme, 'national');
    strictEqual(result.white, DEFAULT_SETTINGS.white);
    strictEqual(result.black, DEFAULT_SETTINGS.black);
  });

  it('returns a new object each call (no mutation)', () => {
    const result1 = normalizePieceSettings({ theme: 'medieval' });
    const result2 = normalizePieceSettings({ theme: 'national' });
    notEqual(result1, result2);
    result1.theme = 'mutated';
    strictEqual(result2.theme, 'national');
  });
});

describe('pieceSvg - classic theme', () => {
  const roles = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  const sides = ['white', 'black'];

  it('returns SVG strings for all roles and sides', () => {
    const settings = { ...DEFAULT_SETTINGS, theme: 'classic' };
    roles.forEach(role => {
      sides.forEach(side => {
        const svg = pieceSvg(role, side, settings);
        ok(typeof svg === 'string' && svg.length > 0, `${role} ${side} returns non-empty string`);
        ok(svg.includes('<svg'), `${role} ${side} contains SVG element`);
        ok(svg.includes('viewBox'), `${role} ${side} includes viewBox`);
      });
    });
  });

  it('produces distinct SVGs for each role (white side)', () => {
    const settings = { ...DEFAULT_SETTINGS, theme: 'classic' };
    const svgs = roles.map(role => pieceSvg(role, 'white', settings));
    const unique = new Set(svgs);
    strictEqual(unique.size, roles.length, 'all 6 white classic pieces are distinct');
  });

  it('produces distinct SVGs for each role (black side)', () => {
    const settings = { ...DEFAULT_SETTINGS, theme: 'classic' };
    const svgs = roles.map(role => pieceSvg(role, 'black', settings));
    const unique = new Set(svgs);
    strictEqual(unique.size, roles.length, 'all 6 black classic pieces are distinct');
  });

  it('white and black pieces differ for same role', () => {
    const settings = { ...DEFAULT_SETTINGS, theme: 'classic' };
    roles.forEach(role => {
      const whiteSvg = pieceSvg(role, 'white', settings);
      const blackSvg = pieceSvg(role, 'black', settings);
      notEqual(whiteSvg, blackSvg, `${role} white != black`);
    });
  });
});

describe('pieceSvg - medieval theme', () => {
  const roles = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  const sides = ['white', 'black'];

  it('returns SVG strings for all roles and sides', () => {
    const settings = { ...DEFAULT_SETTINGS, theme: 'medieval' };
    roles.forEach(role => {
      sides.forEach(side => {
        const svg = pieceSvg(role, side, settings);
        ok(typeof svg === 'string' && svg.length > 0, `${role} ${side} returns non-empty string`);
        ok(svg.includes('<svg'), `${role} ${side} contains SVG element`);
        ok(svg.includes('viewBox'), `${role} ${side} includes viewBox`);
      });
    });
  });

  it('produces distinct SVGs for each role (white side)', () => {
    const settings = { ...DEFAULT_SETTINGS, theme: 'medieval' };
    const svgs = roles.map(role => pieceSvg(role, 'white', settings));
    const unique = new Set(svgs);
    strictEqual(unique.size, roles.length, 'all 6 white medieval pieces are distinct');
  });

  it('produces distinct SVGs for each role (black side)', () => {
    const settings = { ...DEFAULT_SETTINGS, theme: 'medieval' };
    const svgs = roles.map(role => pieceSvg(role, 'black', settings));
    const unique = new Set(svgs);
    strictEqual(unique.size, roles.length, 'all 6 black medieval pieces are distinct');
  });

  it('white and black pieces differ for same role', () => {
    const settings = { ...DEFAULT_SETTINGS, theme: 'medieval' };
    roles.forEach(role => {
      const whiteSvg = pieceSvg(role, 'white', settings);
      const blackSvg = pieceSvg(role, 'black', settings);
      notEqual(whiteSvg, blackSvg, `${role} white != black`);
    });
  });
});

describe('pieceSvg - national theme', () => {
  const roles = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  const sides = ['white', 'black'];
  const countries = ['IN', 'US', 'BR', 'NO', 'CN', 'FR'];

  it('returns SVG strings for all roles, sides, and countries', () => {
    countries.forEach(country => {
      const settings = { theme: 'national', white: country, black: country };
      roles.forEach(role => {
        sides.forEach(side => {
          const svg = pieceSvg(role, side, settings);
          ok(typeof svg === 'string' && svg.length > 0, `${country} ${role} ${side} returns non-empty string`);
          ok(svg.includes('<svg'), `${country} ${role} ${side} contains SVG element`);
          ok(svg.includes('viewBox'), `${country} ${role} ${side} includes viewBox`);
        });
      });
    });
  });

  it('produces distinct SVGs for each role within a country (white side)', () => {
    countries.forEach(country => {
      const settings = { theme: 'national', white: country, black: country };
      const svgs = roles.map(role => pieceSvg(role, 'white', settings));
      const unique = new Set(svgs);
      strictEqual(unique.size, roles.length, `all 6 white pieces distinct for ${country}`);
    });
  });

  it('produces distinct SVGs for each role within a country (black side)', () => {
    countries.forEach(country => {
      const settings = { theme: 'national', white: country, black: country };
      const svgs = roles.map(role => pieceSvg(role, 'black', settings));
      const unique = new Set(svgs);
      strictEqual(unique.size, roles.length, `all 6 black pieces distinct for ${country}`);
    });
  });

  it('white and black pieces differ for same role and country', () => {
    countries.forEach(country => {
      const settings = { theme: 'national', white: country, black: country };
      roles.forEach(role => {
        const whiteSvg = pieceSvg(role, 'white', settings);
        const blackSvg = pieceSvg(role, 'black', settings);
        notEqual(whiteSvg, blackSvg, `${country} ${role} white != black`);
      });
    });
  });

  it('different countries produce different SVGs for same role and side', () => {
    roles.forEach(role => {
      sides.forEach(side => {
        const svgs = countries.map(country => {
          const settings = { theme: 'national', white: country, black: country };
          return pieceSvg(role, side, settings);
        });
        const unique = new Set(svgs);
        strictEqual(unique.size, countries.length, `${role} ${side} distinct across all countries`);
      });
    });
  });
});

describe('pieceSvg - country selection persistence and independence', () => {
  it('white and black country selections are independent', () => {
    const settings = { theme: 'national', white: 'IN', black: 'US' };
    const whitePawn = pieceSvg('pawn', 'white', settings);
    const blackPawn = pieceSvg('pawn', 'black', settings);
    notEqual(whitePawn, blackPawn, 'white IN pawn != black US pawn');
  });

  it('both sides can select the same country', () => {
    const settings = { theme: 'national', white: 'FR', black: 'FR' };
    const whitePawn = pieceSvg('pawn', 'white', settings);
    const blackPawn = pieceSvg('pawn', 'black', settings);
    notEqual(whitePawn, blackPawn, 'white FR pawn != black FR pawn (different side styling)');
  });

  it('changing white country does not affect black SVG', () => {
    const settings1 = { theme: 'national', white: 'IN', black: 'US' };
    const settings2 = { theme: 'national', white: 'US', black: 'US' };

    const blackPawn1 = pieceSvg('pawn', 'black', settings1);
    const blackPawn2 = pieceSvg('pawn', 'black', settings2);
    strictEqual(blackPawn1, blackPawn2, 'black pawn unchanged when white country changes');

    const whitePawn1 = pieceSvg('pawn', 'white', settings1);
    const whitePawn2 = pieceSvg('pawn', 'white', settings2);
    notEqual(whitePawn1, whitePawn2, 'white pawn changes when white country changes');
  });

  it('changing black country does not affect white SVG', () => {
    const settings1 = { theme: 'national', white: 'IN', black: 'US' };
    const settings2 = { theme: 'national', white: 'IN', black: 'CN' };

    const whitePawn1 = pieceSvg('pawn', 'white', settings1);
    const whitePawn2 = pieceSvg('pawn', 'white', settings2);
    strictEqual(whitePawn1, whitePawn2, 'white pawn unchanged when black country changes');

    const blackPawn1 = pieceSvg('pawn', 'black', settings1);
    const blackPawn2 = pieceSvg('pawn', 'black', settings2);
    notEqual(blackPawn1, blackPawn2, 'black pawn changes when black country changes');
  });

  it('identical national country on two sides produces different SVGs', () => {
    const countries = ['IN', 'US', 'BR', 'NO', 'CN', 'FR'];
    const roles = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

    countries.forEach(country => {
      const settings = { theme: 'national', white: country, black: country };
      roles.forEach(role => {
        const whiteSvg = pieceSvg(role, 'white', settings);
        const blackSvg = pieceSvg(role, 'black', settings);
        notEqual(whiteSvg, blackSvg, `${country} ${role}: white != black despite same country`);
      });
    });
  });
});

describe('pieceSvg - flipping white team changes only white SVG', () => {
  it('flipping white from IN to US changes white SVG only', () => {
    const settingsIN = { theme: 'national', white: 'IN', black: 'US' };
    const settingsUS = { theme: 'national', white: 'US', black: 'US' };

    const roles = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

    roles.forEach(role => {
      const whiteIN = pieceSvg(role, 'white', settingsIN);
      const whiteUS = pieceSvg(role, 'white', settingsUS);
      notEqual(whiteIN, whiteUS, `${role} white SVG changes when white country flips IN->US`);

      const blackIN = pieceSvg(role, 'black', settingsIN);
      const blackUS = pieceSvg(role, 'black', settingsUS);
      strictEqual(blackIN, blackUS, `${role} black SVG unchanged when white country flips`);
    });
  });

  it('flipping white from US to BR changes white SVG only', () => {
    const settingsUS = { theme: 'national', white: 'US', black: 'CN' };
    const settingsBR = { theme: 'national', white: 'BR', black: 'CN' };

    const roles = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

    roles.forEach(role => {
      const whiteUS = pieceSvg(role, 'white', settingsUS);
      const whiteBR = pieceSvg(role, 'white', settingsBR);
      notEqual(whiteUS, whiteBR, `${role} white SVG changes when white country flips US->BR`);

      const blackUS = pieceSvg(role, 'black', settingsUS);
      const blackBR = pieceSvg(role, 'black', settingsBR);
      strictEqual(blackUS, blackBR, `${role} black SVG unchanged when white country flips`);
    });
  });
});

describe('pieceSvg - all themes produce valid SVG structure', () => {
  const themes = ['classic', 'medieval', 'national'];
  const roles = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  const sides = ['white', 'black'];

  themes.forEach(theme => {
    it(`theme ${theme} produces valid SVG for all roles/sides`, () => {
      const baseSettings = theme === 'national'
        ? { theme, white: 'IN', black: 'US' }
        : { theme, white: 'IN', black: 'US' };

      roles.forEach(role => {
        sides.forEach(side => {
          const svg = pieceSvg(role, side, baseSettings);
          ok(svg.startsWith('<svg'), `${theme} ${role} ${side} starts with <svg`);
          ok(svg.endsWith('</svg>'), `${theme} ${role} ${side} ends with </svg>`);
          ok(svg.includes('viewBox='), `${theme} ${role} ${side} has viewBox attribute`);
          ok(svg.includes('xmlns='), `${theme} ${role} ${side} has xmlns attribute`);
        });
      });
    });
  });
});
