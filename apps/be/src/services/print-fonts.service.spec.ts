import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrintFontsService } from './print-fonts.service';

describe('PrintFontsService', () => {
  let directory: string;
  const previousDirectory = process.env.PRINT_FONT_DIR;
  const service = new PrintFontsService();

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'ocop-print-fonts-'));
    process.env.PRINT_FONT_DIR = directory;
  });

  afterEach(async () => {
    if (previousDirectory === undefined) delete process.env.PRINT_FONT_DIR;
    else process.env.PRINT_FONT_DIR = previousDirectory;
    await rm(directory, { recursive: true, force: true });
  });

  it.each([
    ['regular', 'times.ttf'],
    ['bold', 'timesbd.ttf'],
    ['italic', 'timesi.ttf'],
    ['boldItalic', 'timesbi.ttf'],
  ])(
    'reads only the fixed %s font from PRINT_FONT_DIR',
    async (style, file) => {
      const bytes = Buffer.from(`font fixture: ${file}`);
      await writeFile(join(directory, file), bytes);
      await expect(service.getFont(style)).resolves.toEqual(bytes);
    },
  );

  it.each([
    'check',
    '../times',
    '..\\times',
    '/etc/passwd',
    'constructor',
    '__proto__',
    '',
  ])('rejects unlisted or path-like style %s', async (style) => {
    await expect(service.getFont(style)).rejects.toThrow(BadRequestException);
  });

  it('returns a clear 503 when the required font is missing without substituting it', async () => {
    await writeFile(join(directory, 'times.ttf'), Buffer.from('regular only'));
    await expect(service.getFont('bold')).rejects.toThrow(
      ServiceUnavailableException,
    );
    await expect(service.getFont('bold')).rejects.toThrow(
      'Không thể đọc phông chữ in timesbd.ttf. Vui lòng kiểm tra PRINT_FONT_DIR',
    );
  });

  it.each(['regular', 'bold', 'italic', 'boldItalic'])(
    'falls back to bundled SIL OFL 1.1 Tinos %s font when PRINT_FONT_DIR is unset',
    async (style) => {
      delete process.env.PRINT_FONT_DIR;
      const bytes = await service.getFont(style);
      expect(bytes.length).toBeGreaterThan(100_000);
      expect(bytes.subarray(0, 4).toString('hex')).toBe('00010000');
    },
  );
});
