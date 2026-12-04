import { BadRequestException, ConflictException } from '@nestjs/common';

export interface LocalityScheduleState {
  readonly eventName: string;
  readonly name: string;
  readonly provinceName: string;
  readonly effectiveFrom: Date | null;
  readonly effectiveTo: Date | null;
  readonly registrationFrom: Date | null;
  readonly registrationTo: Date | null;
  readonly isActive: boolean;
}

export interface LocalityUpdateRequest {
  readonly eventName?: string;
  readonly name?: string;
  readonly provinceName?: string;
  readonly effectiveFrom?: string | null;
  readonly effectiveTo?: string | null;
  readonly registrationFrom?: string | null;
  readonly registrationTo?: string | null;
  readonly isActive?: boolean;
}

export interface LocalityUpdateDiff {
  readonly eventName?: string;
  readonly name?: string;
  readonly provinceName?: string;
  readonly isActive?: boolean;
  readonly effectiveFrom?: Date | null;
  readonly effectiveTo?: Date | null;
  readonly registrationFrom?: Date | null;
  readonly registrationTo?: Date | null;
}

export interface LocalityUpdatePlan {
  readonly data: LocalityUpdateDiff;
  readonly hasChanges: boolean;
  readonly scheduleOrPlaceChanged: boolean;
  readonly provinceChanged: boolean;
  readonly nextName: string;
  readonly nextProvinceName: string;
  readonly nextEffectiveFrom: Date | null;
  readonly nextEffectiveTo: Date | null;
}

export function parseLocalityDate(
  value: string | null | undefined,
): Date | null {
  return value == null ? null : new Date(value);
}

export function assertEffectiveRange(
  effectiveFrom: Date | null,
  effectiveTo: Date | null,
): void {
  if (effectiveFrom && effectiveTo && effectiveTo <= effectiveFrom) {
    throw new BadRequestException(
      'effectiveTo must be later than effectiveFrom',
    );
  }
}

export function assertRegistrationRange(
  effectiveFrom: Date | null,
  effectiveTo: Date | null,
  registrationFrom: Date | null,
  registrationTo: Date | null,
): void {
  if (
    registrationFrom &&
    registrationTo &&
    registrationTo <= registrationFrom
  ) {
    throw new BadRequestException(
      'registrationTo must be later than registrationFrom',
    );
  }
  if (registrationFrom && effectiveFrom && registrationFrom < effectiveFrom) {
    throw new BadRequestException(
      'Thời gian mở đăng ký không được trước thời gian bắt đầu sự kiện.',
    );
  }
  if (registrationTo && effectiveTo && registrationTo > effectiveTo) {
    throw new BadRequestException(
      'Thời gian mở đăng ký không được vượt quá thời gian kết thúc sự kiện.',
    );
  }
  if (registrationFrom && effectiveTo && registrationFrom >= effectiveTo) {
    throw new BadRequestException(
      'Thời gian mở đăng ký phải nằm trong thời gian sự kiện.',
    );
  }
  if (registrationTo && effectiveFrom && registrationTo <= effectiveFrom) {
    throw new BadRequestException(
      'Thời gian mở đăng ký phải nằm trong thời gian sự kiện.',
    );
  }
}

export function assertNoOverlappingLocalitySchedule(
  input: {
    readonly provinceName: string;
    readonly name: string;
    readonly effectiveFrom: Date | null;
    readonly effectiveTo: Date | null;
  },
  siblings: ReadonlyArray<{
    readonly id: string;
    readonly code: string;
    readonly eventName: string | null;
    readonly effectiveFrom: Date | null;
    readonly effectiveTo: Date | null;
  }>,
): void {
  if (!input.effectiveFrom && !input.effectiveTo) {
    const duplicateDateless = siblings.find(
      (sibling) => !sibling.effectiveFrom && !sibling.effectiveTo,
    );
    if (duplicateDateless) {
      throw new ConflictException(
        `Đã tồn tại bản ghi địa bàn nền cho ${input.name} (${input.provinceName}).`,
      );
    }
    return;
  }

  const newStart = input.effectiveFrom
    ? input.effectiveFrom.getTime()
    : Number.NEGATIVE_INFINITY;
  const newEnd = input.effectiveTo
    ? input.effectiveTo.getTime()
    : Number.POSITIVE_INFINITY;

  for (const sibling of siblings) {
    if (!sibling.effectiveFrom && !sibling.effectiveTo) {
      continue;
    }
    const existStart = sibling.effectiveFrom
      ? sibling.effectiveFrom.getTime()
      : Number.NEGATIVE_INFINITY;
    const existEnd = sibling.effectiveTo
      ? sibling.effectiveTo.getTime()
      : Number.POSITIVE_INFINITY;

    if (existStart < newEnd && newStart < existEnd) {
      throw new ConflictException(
        `Thời gian sự kiện của ${input.name} (${input.provinceName}) bị trùng với sự kiện ${sibling.code}${sibling.eventName ? ` - ${sibling.eventName}` : ''}.`,
      );
    }
  }
}

export function planLocalityUpdate(
  before: LocalityScheduleState,
  requested: LocalityUpdateRequest,
): LocalityUpdatePlan {
  const effectiveFrom =
    requested.effectiveFrom === undefined
      ? before.effectiveFrom
      : parseLocalityDate(requested.effectiveFrom);
  const effectiveTo =
    requested.effectiveTo === undefined
      ? before.effectiveTo
      : parseLocalityDate(requested.effectiveTo);

  if (
    (before.effectiveFrom !== null && effectiveFrom === null) ||
    (before.effectiveTo !== null && effectiveTo === null)
  ) {
    throw new BadRequestException(
      'Thời gian sự kiện là bắt buộc và không thể xóa trống.',
    );
  }

  const registrationFrom =
    requested.registrationFrom === undefined
      ? before.registrationFrom
      : parseLocalityDate(requested.registrationFrom);
  const registrationTo =
    requested.registrationTo === undefined
      ? before.registrationTo
      : parseLocalityDate(requested.registrationTo);

  assertEffectiveRange(effectiveFrom, effectiveTo);
  assertRegistrationRange(
    effectiveFrom,
    effectiveTo,
    registrationFrom,
    registrationTo,
  );

  const nextName = requested.name ?? before.name;
  const nextProvinceName = requested.provinceName ?? before.provinceName;
  const scheduleOrPlaceChanged =
    nextName !== before.name ||
    nextProvinceName !== before.provinceName ||
    effectiveFrom?.getTime() !== before.effectiveFrom?.getTime() ||
    effectiveTo?.getTime() !== before.effectiveTo?.getTime();

  const data: LocalityUpdateDiff = {
    ...(requested.eventName === undefined ||
    requested.eventName === before.eventName
      ? {}
      : { eventName: requested.eventName }),
    ...(requested.name === undefined || requested.name === before.name
      ? {}
      : { name: requested.name }),
    ...(requested.provinceName === undefined ||
    requested.provinceName === before.provinceName
      ? {}
      : { provinceName: requested.provinceName }),
    ...(requested.isActive === undefined ||
    requested.isActive === before.isActive
      ? {}
      : { isActive: requested.isActive }),
    ...(effectiveFrom?.getTime() === before.effectiveFrom?.getTime()
      ? {}
      : { effectiveFrom }),
    ...(effectiveTo?.getTime() === before.effectiveTo?.getTime()
      ? {}
      : { effectiveTo }),
    ...(registrationFrom?.getTime() === before.registrationFrom?.getTime()
      ? {}
      : { registrationFrom }),
    ...(registrationTo?.getTime() === before.registrationTo?.getTime()
      ? {}
      : { registrationTo }),
  };

  const hasChanges = Object.keys(data).length > 0;
  const provinceChanged =
    requested.provinceName !== undefined &&
    requested.provinceName !== before.provinceName;

  return {
    data,
    hasChanges,
    scheduleOrPlaceChanged,
    provinceChanged,
    nextName,
    nextProvinceName,
    nextEffectiveFrom: effectiveFrom,
    nextEffectiveTo: effectiveTo,
  };
}
