import 'reflect-metadata';
import { StreamableFile } from '@nestjs/common';
import { HEADERS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import type { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { PrintFontsService } from '../services/print-fonts.service';
import { PrintFontsController } from './print-fonts.controller';

const handler = Object.getOwnPropertyDescriptor(
  PrintFontsController.prototype,
  'getFont',
)?.value as PrintFontsController['getFont'];

describe('PrintFontsController', () => {
  it('streams the exact font bytes privately as font/ttf', async () => {
    const bytes = Buffer.from('font fixture');
    const service = new PrintFontsService();
    const getFont = jest.spyOn(service, 'getFont').mockResolvedValue(bytes);
    const result = await new PrintFontsController(service).getFont('regular');
    expect(result).toBeInstanceOf(StreamableFile);
    expect(result.getHeaders()).toMatchObject({
      type: 'font/ttf',
      length: bytes.length,
    });
    const chunks: Buffer[] = [];
    for await (const chunk of result.getStream()) chunks.push(chunk as Buffer);
    expect(Buffer.concat(chunks)).toEqual(bytes);
    expect(getFont).toHaveBeenCalledWith('regular');
    expect(Reflect.getMetadata(HEADERS_METADATA, handler)).toContainEqual({
      name: 'Cache-Control',
      value: 'private, no-store',
    });
  });

  it('requires the global JWT guard and ignores query-string tokens', async () => {
    const verifyAsync = jest.fn();
    const guard = new JwtAuthGuard(new Reflector(), {
      verifyAsync,
    } as unknown as JwtService);
    const context = new ExecutionContextHost(
      [{ headers: {}, query: { token: 'not-an-authorization-header' } }],
      PrintFontsController,
      handler,
    );
    await expect(guard.canActivate(context)).rejects.toMatchObject({
      status: 401,
    });
    expect(verifyAsync).not.toHaveBeenCalled();
  });
});
