import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  assertEffectiveRange,
  assertNoOverlappingLocalitySchedule,
  assertRegistrationRange,
  parseLocalityDate,
  planLocalityUpdate,
  type LocalityScheduleState,
} from './locality-schedule';

const d = (iso: string) => new Date(iso);

describe('locality-schedule', () => {
  describe('parseLocalityDate & assertEffectiveRange', () => {
    it('parses ISO string or returns null for nullish inputs', () => {
      expect(parseLocalityDate(null)).toBeNull();
      expect(parseLocalityDate(undefined)).toBeNull();
      expect(parseLocalityDate('2026-05-01T00:00:00.000Z')).toEqual(
        d('2026-05-01T00:00:00.000Z'),
      );
    });

    it('rejects effectiveTo <= effectiveFrom and allows open-ended or valid ranges', () => {
      const start = d('2026-05-01T00:00:00.000Z');
      const end = d('2026-06-01T00:00:00.000Z');

      expect(() => assertEffectiveRange(start, end)).not.toThrow();
      expect(() => assertEffectiveRange(start, null)).not.toThrow();
      expect(() => assertEffectiveRange(null, end)).not.toThrow();
      expect(() => assertEffectiveRange(null, null)).not.toThrow();
      expect(() => assertEffectiveRange(start, start)).toThrow(
        new BadRequestException('effectiveTo must be later than effectiveFrom'),
      );
      expect(() => assertEffectiveRange(end, start)).toThrow(
        new BadRequestException('effectiveTo must be later than effectiveFrom'),
      );
    });
  });

  describe('assertRegistrationRange', () => {
    const effFrom = d('2026-05-01T00:00:00.000Z');
    const effTo = d('2026-06-01T00:00:00.000Z');

    it('accepts valid registration ranges inside effective window', () => {
      expect(() =>
        assertRegistrationRange(
          effFrom,
          effTo,
          d('2026-05-01T00:00:00.000Z'),
          d('2026-05-15T00:00:00.000Z'),
        ),
      ).not.toThrow();
      expect(() =>
        assertRegistrationRange(effFrom, effTo, null, null),
      ).not.toThrow();
    });

    it('covers all 5 error branches', () => {
      expect(() =>
        assertRegistrationRange(
          effFrom,
          effTo,
          d('2026-05-10T00:00:00.000Z'),
          d('2026-05-10T00:00:00.000Z'),
        ),
      ).toThrow(
        new BadRequestException(
          'registrationTo must be later than registrationFrom',
        ),
      );

      expect(() =>
        assertRegistrationRange(
          effFrom,
          effTo,
          d('2026-04-30T00:00:00.000Z'),
          d('2026-05-10T00:00:00.000Z'),
        ),
      ).toThrow(
        new BadRequestException(
          'Thời gian mở đăng ký không được trước thời gian bắt đầu sự kiện.',
        ),
      );

      expect(() =>
        assertRegistrationRange(
          effFrom,
          effTo,
          d('2026-05-10T00:00:00.000Z'),
          d('2026-06-02T00:00:00.000Z'),
        ),
      ).toThrow(
        new BadRequestException(
          'Thời gian mở đăng ký không được vượt quá thời gian kết thúc sự kiện.',
        ),
      );

      expect(() =>
        assertRegistrationRange(
          effFrom,
          effTo,
          d('2026-06-01T00:00:00.000Z'),
          null,
        ),
      ).toThrow(
        new BadRequestException(
          'Thời gian mở đăng ký phải nằm trong thời gian sự kiện.',
        ),
      );

      expect(() =>
        assertRegistrationRange(
          effFrom,
          effTo,
          null,
          d('2026-05-01T00:00:00.000Z'),
        ),
      ).toThrow(
        new BadRequestException(
          'Thời gian mở đăng ký phải nằm trong thời gian sự kiện.',
        ),
      );
    });
  });

  describe('assertNoOverlappingLocalitySchedule', () => {
    it('rejects duplicate dateless baseline record and allows dateless when none exists', () => {
      expect(() =>
        assertNoOverlappingLocalitySchedule(
          {
            provinceName: 'Tỉnh Cao Bằng',
            name: 'Xã A',
            effectiveFrom: null,
            effectiveTo: null,
          },
          [
            {
              id: 'loc-base',
              code: 'XP1',
              eventName: null,
              effectiveFrom: null,
              effectiveTo: null,
            },
          ],
        ),
      ).toThrow(ConflictException);

      expect(() =>
        assertNoOverlappingLocalitySchedule(
          {
            provinceName: 'Tỉnh Cao Bằng',
            name: 'Xã A',
            effectiveFrom: null,
            effectiveTo: null,
          },
          [
            {
              id: 'loc-ev',
              code: 'XP2',
              eventName: 'Đợt 1',
              effectiveFrom: d('2026-05-01T00:00:00.000Z'),
              effectiveTo: d('2026-06-01T00:00:00.000Z'),
            },
          ],
        ),
      ).not.toThrow();
    });

    it('ignores dateless baseline when checking dated events and allows adjacent boundary existEnd === newStart', () => {
      const siblings = [
        {
          id: 'loc-base',
          code: 'XP1',
          eventName: null,
          effectiveFrom: null,
          effectiveTo: null,
        },
        {
          id: 'loc-ev1',
          code: 'XP2',
          eventName: 'Đợt 1',
          effectiveFrom: d('2026-05-01T00:00:00.000Z'),
          effectiveTo: d('2026-06-01T00:00:00.000Z'),
        },
      ];

      expect(() =>
        assertNoOverlappingLocalitySchedule(
          {
            provinceName: 'Tỉnh Cao Bằng',
            name: 'Xã A',
            effectiveFrom: d('2026-06-01T00:00:00.000Z'),
            effectiveTo: d('2026-07-01T00:00:00.000Z'),
          },
          siblings,
        ),
      ).not.toThrow();
    });

    it('rejects overlapping closed intervals and one-sided open intervals', () => {
      const closedSibling = {
        id: 'loc-1',
        code: 'XP1',
        eventName: 'Đợt 1',
        effectiveFrom: d('2026-05-01T00:00:00.000Z'),
        effectiveTo: d('2026-06-01T00:00:00.000Z'),
      };

      expect(() =>
        assertNoOverlappingLocalitySchedule(
          {
            provinceName: 'Tỉnh Cao Bằng',
            name: 'Xã A',
            effectiveFrom: d('2026-05-15T00:00:00.000Z'),
            effectiveTo: d('2026-06-15T00:00:00.000Z'),
          },
          [closedSibling],
        ),
      ).toThrow(ConflictException);

      expect(() =>
        assertNoOverlappingLocalitySchedule(
          {
            provinceName: 'Tỉnh Cao Bằng',
            name: 'Xã A',
            effectiveFrom: d('2026-05-20T00:00:00.000Z'),
            effectiveTo: null,
          },
          [closedSibling],
        ),
      ).toThrow(ConflictException);

      expect(() =>
        assertNoOverlappingLocalitySchedule(
          {
            provinceName: 'Tỉnh Cao Bằng',
            name: 'Xã A',
            effectiveFrom: null,
            effectiveTo: d('2026-05-10T00:00:00.000Z'),
          },
          [closedSibling],
        ),
      ).toThrow(ConflictException);

      expect(() =>
        assertNoOverlappingLocalitySchedule(
          {
            provinceName: 'Tỉnh Cao Bằng',
            name: 'Xã A',
            effectiveFrom: null,
            effectiveTo: d('2026-05-01T00:00:00.000Z'),
          },
          [closedSibling],
        ),
      ).not.toThrow();
    });
  });

  describe('planLocalityUpdate', () => {
    const before: LocalityScheduleState = {
      eventName: 'Đợt 1',
      name: 'Xã A',
      provinceName: 'Tỉnh Cao Bằng',
      effectiveFrom: d('2026-05-01T00:00:00.000Z'),
      effectiveTo: d('2026-06-01T00:00:00.000Z'),
      registrationFrom: d('2026-05-01T00:00:00.000Z'),
      registrationTo: d('2026-05-20T00:00:00.000Z'),
      isActive: true,
    };

    it('rejects clearing effectiveFrom or effectiveTo when previously set', () => {
      expect(() => planLocalityUpdate(before, { effectiveFrom: null })).toThrow(
        new BadRequestException(
          'Thời gian sự kiện là bắt buộc và không thể xóa trống.',
        ),
      );
      expect(() => planLocalityUpdate(before, { effectiveTo: null })).toThrow(
        new BadRequestException(
          'Thời gian sự kiện là bắt buộc và không thể xóa trống.',
        ),
      );
    });

    it('detects no-op updates accurately', () => {
      const plan = planLocalityUpdate(before, {
        eventName: 'Đợt 1',
        name: 'Xã A',
        provinceName: 'Tỉnh Cao Bằng',
        effectiveFrom: '2026-05-01T00:00:00.000Z',
        effectiveTo: '2026-06-01T00:00:00.000Z',
        registrationFrom: '2026-05-01T00:00:00.000Z',
        registrationTo: '2026-05-20T00:00:00.000Z',
        isActive: true,
      });

      expect(plan.hasChanges).toBe(false);
      expect(plan.data).toEqual({});
      expect(plan.scheduleOrPlaceChanged).toBe(false);
      expect(plan.provinceChanged).toBe(false);
    });

    it('tracks scheduleOrPlaceChanged and provinceChanged independently', () => {
      const regOnly = planLocalityUpdate(before, {
        registrationTo: '2026-05-25T00:00:00.000Z',
      });
      expect(regOnly.hasChanges).toBe(true);
      expect(regOnly.scheduleOrPlaceChanged).toBe(false);
      expect(regOnly.provinceChanged).toBe(false);
      expect(regOnly.data).toEqual({
        registrationTo: d('2026-05-25T00:00:00.000Z'),
      });

      const provinceChange = planLocalityUpdate(before, {
        provinceName: 'Tỉnh Lạng Sơn',
      });
      expect(provinceChange.hasChanges).toBe(true);
      expect(provinceChange.scheduleOrPlaceChanged).toBe(true);
      expect(provinceChange.provinceChanged).toBe(true);
      expect(provinceChange.nextProvinceName).toBe('Tỉnh Lạng Sơn');
    });
  });
});
