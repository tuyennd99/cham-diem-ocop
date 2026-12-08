import { useQuery } from '@tanstack/react-query';
import { loadPrintFonts } from '../api/print-fonts';
import { queryKeys } from '../constants/query-key';

export function usePrintFonts(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.printFonts,
    queryFn: loadPrintFonts,
    enabled,
    staleTime: Infinity,
    retry: false,
  });
}
