import { Controller, Get, Header, Param, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrintFontsService } from '../services/print-fonts.service';

@ApiTags('Print fonts')
@ApiBearerAuth()
@Controller('print/fonts')
export class PrintFontsController {
  constructor(private readonly service: PrintFontsService) {}

  @Get(':style')
  @Header('Cache-Control', 'private, no-store')
  async getFont(@Param('style') style: string): Promise<StreamableFile> {
    return new StreamableFile(await this.service.getFont(style), {
      type: 'font/ttf',
    });
  }
}
