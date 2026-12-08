import type { Font } from '@pdfme/common';
import { API } from '../constants/api';
import { requestBlob } from './base-request';

const styles = {
  'Times New Roman': 'regular',
  'Times New Roman Bold': 'bold',
  'Times New Roman Italic': 'italic',
  'Times New Roman Bold Italic': 'boldItalic',
} as const;

export async function loadPrintFonts(): Promise<Font> {
  return Object.fromEntries(
    await Promise.all(
      Object.entries(styles).map(async ([name, style]) => {
        const blob = await requestBlob(API.printFont(style));
        return [
          name,
          {
            data: new Uint8Array(await blob.arrayBuffer()),
            subset: true,
            fallback: name === 'Times New Roman',
          },
        ];
      }),
    ),
  );
}
