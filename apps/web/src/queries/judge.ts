import type { JudgeQueueQuery } from '@ocop/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { judgeApi } from '../api';
import { queryKeys } from '../constants/query-key';
import { messageOf } from '../lib/api-error';
import type { SaveEvaluationInput } from '../types/judge';

/** Returns the full `{ data, meta }` envelope with pagination & summary counts from backend. */
export function useJudgeQueue(query: JudgeQueueQuery = {}) {
  return useQuery({
    queryKey: queryKeys.judge.queue(query),
    queryFn: () => judgeApi.queue(query),
    placeholderData: keepPreviousData,
  });
}

export function useEvaluation(productId: string) {
  return useQuery({
    queryKey: queryKeys.judge.evaluation(productId),
    queryFn: async () => (await judgeApi.evaluation(productId)).data,
    // The scoring form is seeded from this data once; never serve a stale cached copy on re-entry.
    gcTime: 0,
  });
}

export function useSaveEvaluation(productId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaveEvaluationInput) => (await judgeApi.save(productId, input)).data,
    onSuccess: () => {
      toast.success('Đã lưu nháp lên máy chủ.');
      void queryClient.invalidateQueries({ queryKey: queryKeys.judge.queueAll });
    },
    onError: (cause) => {
      toast.error(messageOf(cause));
    },
  });
}

export function useSubmitEvaluation(productId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaveEvaluationInput) => {
      const saved = (await judgeApi.save(productId, input)).data;
      const result = (await judgeApi.submit(productId, { versionToken: saved.versionToken })).data;
      return { saved, result };
    },
    onSuccess: () => {
      toast.success('Đã nộp phiếu chấm chính thức.');
      void queryClient.invalidateQueries({ queryKey: queryKeys.judge.queueAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.judge.evaluation(productId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminProducts.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.myProducts.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.publicProducts.all });
    },
    onError: (cause) => {
      toast.error(messageOf(cause));
    },
  });
}
