import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const PRINT_FONTS = {
  regular: 'times.ttf',
  bold: 'timesbd.ttf',
  italic: 'timesi.ttf',
  boldItalic: 'timesbi.ttf',
} as const;

@Injectable()
export class PrintFontsService {
  async getFont(style: string): Promise<Buffer> {
    if (!Object.hasOwn(PRINT_FONTS, style)) {
      throw new BadRequestException('Kiểu phông chữ in không hợp lệ.');
    }

    const filename = PRINT_FONTS[style as keyof typeof PRINT_FONTS];
    const directory =
      process.env.PRINT_FONT_DIR?.trim() ||
      (process.platform === 'win32'
        ? join(process.env.WINDIR || 'C:\\Windows', 'Fonts')
        : '/usr/share/fonts/truetype/msttcorefonts');

    try {
      return await readFile(join(directory, filename));
    } catch {
      throw new ServiceUnavailableException(
        `Không thể đọc phông chữ in ${filename}. Vui lòng kiểm tra PRINT_FONT_DIR và cài đủ bộ phông Times New Roman.`,
      );
    }
  }
}
