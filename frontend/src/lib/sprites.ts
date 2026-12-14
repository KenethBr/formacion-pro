/**
 * Sprites pixel-art originales dibujados a mano como mapas de caracteres.
 * Cada caracter apunta a un color de la paleta; "." es transparente.
 * Se renderizan como SVG (rectas fusionadas por fila), por lo que no hay
 * imagenes externas, no pesan nada y se ven nitidos en cualquier tamano.
 */
export interface SpriteDef {
  grid: string[];
  palette: Record<string, string>;
}

export interface SpriteRect {
  x: number;
  y: number;
  w: number;
  color: string;
}

export const SPRITES = {
  // Mascota original: roedor electrico amarillo (inspirado en el estilo clasico, diseno propio)
  chispa: {
    palette: { Y: '#FACC15', K: '#1F2937', W: '#FFFFFF', R: '#EF4444' },
    grid: [
      '..KK........KK..',
      '..KY........YK..',
      '..YY........YY..',
      '...YY......YY...',
      '...YYYYYYYYYY...',
      '..YYYYYYYYYYYY..',
      '..YYKKYYYYKKYY..',
      '..YYKWYYYYWKYY..',
      '..RRYYYKKYYYRR..',
      '..YYYYYYYYYYYY..',
      '...YYYYYYYYYY...',
      '..YYYYYYYYYYYY..',
      '..YYYYYYYYYYYY..',
      '...YYYYYYYYYY...',
      '...YYY....YYY...',
      '...KK......KK...',
    ],
  },
  // Fantasma morado sonriente (diseno propio)
  sombra: {
    palette: { P: '#8B5CF6', K: '#1E1B4B', W: '#FFFFFF', R: '#EF4444' },
    grid: [
      '................',
      '...P........P...',
      '...PP......PP...',
      '..PPPPPPPPPPPP..',
      '.PPPPPPPPPPPPPP.',
      '.PPWWWPPPPWWWPP.',
      '.PPWRWPPPPWRWPP.',
      '.PPPPPPPPPPPPPP.',
      '.PKKKKKKKKKKKKP.',
      '.PKWKWKWKWKWKKP.',
      '.PPKKKKKKKKKKPP.',
      '.PPPPPPPPPPPPPP.',
      '..PPPPPPPPPPPP..',
      '..PPPPPPPPPPPP..',
      '..PPP.PPPP.PPP..',
      '...P..PPPP..P...',
    ],
  },
  pc: {
    palette: { G: '#CBD5E1', g: '#64748B', K: '#0B1220', N: '#4ADE80' },
    grid: [
      '................',
      '.GGGGGGGGGGGGGG.',
      '.GKKKKKKKKKKKKG.',
      '.GKNNKKKKKKKKKG.',
      '.GKKKKKKKKKKKKG.',
      '.GKNNNNNKKKKKKG.',
      '.GKKKKKKKKKKKKG.',
      '.GKNNNKNNKKKKKG.',
      '.GKKKKKKKKKKNKG.',
      '.GKKKKKKKKKKKKG.',
      '.GGGGGGGGGGGGGG.',
      '.gggggggggggggg.',
      '......GGGG......',
      '......GGGG......',
      '...GGGGGGGGGG...',
      '...gggggggggg...',
    ],
  },
  floppy: {
    palette: { N: '#2563EB', S: '#CBD5E1', W: '#F8FAFC', K: '#334155' },
    grid: [
      '................',
      '.NNNNNNNNNNNNN..',
      '.NNSSSSSSSSNNN..',
      '.NNSSSSSSKSNNN..',
      '.NNSSSSSSKSNNN..',
      '.NNSSSSSSSSNNN..',
      '.NNNNNNNNNNNNN..',
      '.NNWWWWWWWWWNN..',
      '.NNWKKKKKKKWNN..',
      '.NNWWWWWWWWWNN..',
      '.NNWKKKKKKWWNN..',
      '.NNWWWWWWWWWNN..',
      '.NNNNNNNNNNNNN..',
      '................',
    ],
  },
  heart: {
    palette: { R: '#EF4444', W: '#FCA5A5' },
    grid: [
      '..RR...RR..',
      '.RRRR.RRRR.',
      'RRWRRRRRRRR',
      'RRWRRRRRRRR',
      'RRRRRRRRRRR',
      '.RRRRRRRRR.',
      '..RRRRRRR..',
      '...RRRRR...',
      '....RRR....',
      '.....R.....',
    ],
  },
  star: {
    palette: { Y: '#FACC15' },
    grid: [
      '....Y....',
      '....Y....',
      '...YYY...',
      'YYYYYYYYY',
      '.YYYYYYY.',
      '..YYYYY..',
      '..YYYYY..',
      '.YYY.YYY.',
      '.YY...YY.',
    ],
  },
  coin: {
    palette: { Y: '#FACC15', O: '#B45309', W: '#FEF9C3' },
    grid: [
      '..OOOOOO..',
      '.OYYYYYYO.',
      'OYYWWYYYYO',
      'OYWYYYOYYO',
      'OYWYYYOYYO',
      'OYWYYYOYYO',
      'OYYYYYOYYO',
      'OYYYYYYYYO',
      '.OYYYYYYO.',
      '..OOOOOO..',
    ],
  },
  bolt: {
    palette: { Y: '#FACC15' },
    grid: [
      '....YYY.',
      '...YYY..',
      '..YYY...',
      '.YYYYYY.',
      '....YY..',
      '...YY...',
      '..YY....',
      '..Y.....',
    ],
  },
  cloud: {
    palette: { C: '#FFFFFF', c: '#BFDBFE' },
    grid: [
      '.....CCCC.......',
      '...CCCCCCCC.....',
      '..CCCCCCCCCCCC..',
      '.CCCCCCCCCCCCCC.',
      'CCCCCCCCCCCCCCCC',
      'CCCCCCCCCCCCCCCC',
      '.cccccccccccccc.',
    ],
  },
  pad: {
    palette: { G: '#8B5CF6', K: '#1E1B4B', R: '#EF4444' },
    grid: [
      '...GGGGGGGGGG...',
      '..GGGGGGGGGGGG..',
      '.GGGKGGGGGGGRGG.',
      '.GGKKKGGGGGRGRG.',
      '.GGGKGGGGGGGRGG.',
      '.GGGGGGGGGGGGGG.',
      '.GGGGG....GGGGG.',
      '..GGG......GGG..',
    ],
  },
  sun: {
    palette: { Y: '#FACC15', O: '#F59E0B' },
    grid: [
      '......O......',
      '..O...O...O..',
      '...O.....O...',
      '....YYYYY....',
      '...YYYYYYY...',
      '...YYYYYYY...',
      'OOOYYYYYYYOOO',
      '...YYYYYYY...',
      '...YYYYYYY...',
      '....YYYYY....',
      '...O.....O...',
      '..O...O...O..',
      '......O......',
    ],
  },
  moon: {
    palette: { W: '#E2E8F0' },
    grid: [
      '....WWWWWW..',
      '..WWWWWWW...',
      '.WWWWWW.....',
      '.WWWWW......',
      'WWWWWW......',
      'WWWWWW......',
      'WWWWWW......',
      'WWWWWW......',
      '.WWWWW......',
      '.WWWWWW.....',
      '..WWWWWWW...',
      '....WWWWWW..',
    ],
  },
  eye: {
    palette: { K: 'currentColor' },
    grid: [
      '....KKKKKK....',
      '..KK......KK..',
      '.K...KKKK...K.',
      'K...KK..KK...K',
      'K...K.KK.K...K',
      'K...KK..KK...K',
      '.K...KKKK...K.',
      '..KK......KK..',
      '....KKKKKK....',
    ],
  },
  eyeOff: {
    palette: { K: 'currentColor' },
    grid: [
      '....KKKKKK.K..',
      '..KK......KK..',
      '.K...KKKKK..K.',
      'K...KK..KK...K',
      'K...K.KK.K...K',
      'K...KKK.KK...K',
      '.K...KKKK...K.',
      '..KKK.....KK..',
      '...KKKKKKK....',
    ],
  },
} satisfies Record<string, SpriteDef>;

export type SpriteName = keyof typeof SPRITES;

/** Convierte el mapa de caracteres en rectangulos SVG (una por tramo de color). */
export function buildRects(def: SpriteDef): SpriteRect[] {
  const rects: SpriteRect[] = [];
  def.grid.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.') {
        x += 1;
        continue;
      }
      let end = x + 1;
      while (end < row.length && row[end] === ch) end += 1;
      const color = def.palette[ch];
      if (color) rects.push({ x, y, w: end - x, color });
      x = end;
    }
  });
  return rects;
}

/** Categoria de taller -> sprite que la representa. */
export function categorySprite(category: string): SpriteName {
  switch (category.trim().toLowerCase()) {
    case 'cloud':
      return 'cloud';
    case 'devops':
      return 'bolt';
    case 'seguridad':
      return 'coin';
    case 'frontend':
      return 'pad';
    case 'datos':
      return 'floppy';
    case 'backend':
      return 'pc';
    case 'ia':
      return 'star';
    default:
      return 'star';
  }
}
