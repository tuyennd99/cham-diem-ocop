import type { MyProductQuery, RegistrationUnitQuery } from '@ocop/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { myProductsApi, myRegistrationUnitsApi } from '../api';
import { queryKeys } from '../constants/query-key';
import { messageOf } from '../lib/api-error';
import type { RegistrantProduct, RegistrationUnitWriteInput } from '../types/registrant';

export function useMyProducts(query: MyProductQuery = {}, enabled = true) {
  return useQuery({
    queryKey: queryKeys.myProducts.list(query),
    queryFn: () => myProductsApi.list(query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useMyProduct(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.myProducts.detail(id ?? ''),
    queryFn: async () => (await myProductsApi.detail(id ?? '')).data,
    enabled: Boolean(id),
  });
}

export function useMyRegistrationUnits(enabled = true) {
  return useQuery({
    queryKey: queryKeys.myRegistrationUnits.list,
    queryFn: async () => (await myRegistrationUnitsApi.list()).data,
    enabled,
  });
}

export function useMyRegistrationUnitsPage(query: RegistrationUnitQuery = {}, enabled = true) {
  return useQuery({
    queryKey: queryKeys.myRegistrationUnits.paginated(query),
    queryFn: () => myRegistrationUnitsApi.list(query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useMyProductMutations() {
  const queryClient = useQueryClient();

  const submit = useMutation({
    mutationFn: (productId: string) => myProductsApi.submit(productId),
    onSuccess: (res, productId) => {
      const updated = res.data;
      queryClient.setQueryData<RegistrantProduct>(
        queryKeys.myProducts.detail(productId),
        (current) => (current ? { ...current, ...updated } : updated),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.myProducts.listAll });
      toast.success('Đã nộp hồ sơ tới hội đồng đánh giá.');
    },
    onError: (err) => toast.error(messageOf(err)),
    retry: false,
  });

  const remove = useMutation({
    mutationFn: ({ productId }: { productId: string; skipActiveRefetch?: boolean }) =>
      myProductsApi.remove(productId),
    onSuccess: (_res, { productId, skipActiveRefetch }) => {
      queryClient.removeQueries({ queryKey: queryKeys.myProducts.detail(productId) });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.myProducts.listAll,
        refetchType: skipActiveRefetch ? 'none' : 'active',
      });
      toast.success('Đã xóa bản nháp sản phẩm.');
    },
    onError: (err) => toast.error(messageOf(err)),
    retry: false,
  });

  const removeAttachment = useMutation({
    mutationFn: ({ productId, attachmentId }: { productId: string; attachmentId: string }) =>
      myProductsApi.removeAttachment(productId, attachmentId),
    onSuccess: (_res, { productId, attachmentId }) => {
      queryClient.setQueryData<RegistrantProduct>(
        queryKeys.myProducts.detail(productId),
        (current) =>
          current
            ? {
                ...current,
                attachments: current.attachments.filter((file) => file.id !== attachmentId),
              }
            : current,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.myProducts.listAll });
      toast.success('Đã xóa tệp đính kèm.');
    },
    onError: (err) => toast.error(messageOf(err)),
    retry: false,
  });

  return {
    submit: (productId: string) => submit.mutateAsync(productId),
    remove: (productId: string, options?: { skipActiveRefetch?: boolean }) =>
      remove.mutateAsync({ productId, skipActiveRefetch: options?.skipActiveRefetch }),
    removeAttachment: (input: { productId: string; attachmentId: string }) =>
      removeAttachment.mutateAsync(input),
  };
}

export function useMyRegistrationUnitMutations() {
  const queryClient = useQueryClient();

  const create = useMutation({
    mutationFn: (payload: RegistrationUnitWriteInput) => myRegistrationUnitsApi.create(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myRegistrationUnits.all });
    },
    retry: false,
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: RegistrationUnitWriteInput }) =>
      myRegistrationUnitsApi.update(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myRegistrationUnits.all });
    },
    retry: false,
  });

  const remove = useMutation({
    mutationFn: ({ id }: { id: string; skipActiveRefetch?: boolean }) =>
      myRegistrationUnitsApi.remove(id),
    onSuccess: (_res, { skipActiveRefetch }) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.myRegistrationUnits.all,
        refetchType: skipActiveRefetch ? 'none' : 'active',
      });
      toast.success('Đã xóa đơn vị đăng ký.');
    },
    retry: false,
  });

  return {
    create: (payload: RegistrationUnitWriteInput) => create.mutateAsync(payload),
    update: (input: { id: string; payload: RegistrationUnitWriteInput }) =>
      update.mutateAsync(input),
    remove: (id: string, options?: { skipActiveRefetch?: boolean }) =>
      remove.mutateAsync({ id, skipActiveRefetch: options?.skipActiveRefetch }),
    invalidate: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.myRegistrationUnits.all }),
  };
}
