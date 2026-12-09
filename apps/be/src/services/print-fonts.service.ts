import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const PRINT_FONTS = {
  regular: 'times.ttf',
  bold: 'timesbd.ttf',
  italic: 'timesi.ttf',
  boldItalic: 'timesbi.ttf',
} as const;

const BUNDLED_PRINT_FONTS = {
  regular: 'Tinos-Regular.ttf',
  bold: 'Tinos-Bold.ttf',
  italic: 'Tinos-Italic.ttf',
  boldItalic: 'Tinos-BoldItalic.ttf',
} as const;

const BUNDLED_FONT_DIRS = [
  resolve(__dirname, '../../assets/fonts'),
  resolve(__dirname, '../../../assets/fonts'),
  resolve(process.cwd(), 'assets/fonts'),
];

@Injectable()
export class PrintFontsService {
  async getFont(style: string): Promise<Buffer> {
    if (!Object.hasOwn(PRINT_FONTS, style)) {
      throw new BadRequestException('Kiểu phông chữ in không hợp lệ.');
    }

    const key = style as keyof typeof PRINT_FONTS;
    const customDir = process.env.PRINT_FONT_DIR?.trim();
    if (customDir) {
      const filename = PRINT_FONTS[key];
      try {
        return await readFile(join(customDir, filename));
      } catch {
        throw new ServiceUnavailableException(
          `Không thể đọc phông chữ in ${filename}. Vui lòng kiểm tra PRINT_FONT_DIR và cài đủ bộ phông Times New Roman.`,
        );
      }
    }

    const bundledFilename = BUNDLED_PRINT_FONTS[key];
    for (const dir of BUNDLED_FONT_DIRS) {
      try {
        return await readFile(join(dir, bundledFilename));
      } catch {
        // Try next candidate directory (ts-node/Jest vs built dist vs app cwd).
      }
    }

    throw new ServiceUnavailableException(
      `Không thể đọc phông chữ in ${bundledFilename}. Vui lòng kiểm tra thư mục phông mặc định hoặc cấu hình PRINT_FONT_DIR.`,
    );
  }
}
