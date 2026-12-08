import { NotFoundException } from '@nestjs/common';
import { MyRegistrationUnitsController } from '../controllers/my-registration-units.controller';
import { RegistrationUnitsService } from './registration-units.service';
import type { RegistrationUnitsRepository } from '../repositories/registration-units.repository';
import type { AccessTokenPayload } from '../types/auth';

describe('MyRegistrationUnitsController & RegistrationUnitsService', () => {
  const registrantA: AccessTokenPayload = {
    sub: 'user-a',
    email: 'a@example.com',
    kind: 'REGISTRANT',
    tokenVersion: 0,
  };
  const registrantB: AccessTokenPayload = {
    sub: 'user-b',
    email: 'b@example.com',
    kind: 'REGISTRANT',
    tokenVersion: 0,
  };

  function createHarness() {
    const store = new Map<
      string,
      {
        id: string;
        registrantId: string;
        entityName: string;
        representativeName: string;
        representativeTitle: string;
        contactAddress: string;
        provinceName: string;
        localityName: string;
        localityCode: string | null;
        phone: string | null;
        createdAt: Date;
        updatedAt: Date;
      }
    >();
    let seq = 1;

    const repository: Partial<RegistrationUnitsRepository> = {
      list: jest.fn(
        (registrantId: string, query?: { page?: number; limit?: number }) => {
          const all = [...store.values()]
            .filter((item) => item.registrantId === registrantId)
            .map(({ registrantId: _owner, ...rest }) => rest);
          const page = query?.page ?? 1;
          const limit = query?.limit ?? 100;
          const start = (page - 1) * limit;
          return Promise.resolve({
            data: all.slice(start, start + limit),
            total: all.length,
          });
        },
      ),
      create: jest.fn((registrantId, input) => {
        const now = new Date();
        const record = {
          id: `unit-${seq++}`,
          registrantId,
          ...input,
          createdAt: now,
          updatedAt: now,
        };
        store.set(record.id, record);
        const { registrantId: _owner, ...publicRecord } = record;
        return Promise.resolve(publicRecord);
      }),
      update: jest.fn((id, registrantId, input) => {
        const current = store.get(id);
        if (!current || current.registrantId !== registrantId) {
          return Promise.resolve(null);
        }
        const updated = {
          ...current,
          ...input,
          updatedAt: new Date(),
        };
        store.set(id, updated);
        const { registrantId: _owner, ...publicRecord } = updated;
        return Promise.resolve(publicRecord);
      }),
      remove: jest.fn((id, registrantId) => {
        const current = store.get(id);
        if (!current || current.registrantId !== registrantId) {
          return Promise.resolve(false);
        }
        store.delete(id);
        return Promise.resolve(true);
      }),
    };

    const service = new RegistrationUnitsService(
      repository as RegistrationUnitsRepository,
    );
    const controller = new MyRegistrationUnitsController(service);
    return { controller, service, repository, store };
  }

  it('creates, lists, updates, and deletes registration units scoped strictly to user.sub', async () => {
    const { controller } = createHarness();

    const createdA = await controller.create(registrantA, {
      entityName: '  HTX Nông nghiệp A  ',
      representativeName: '  Nguyễn Văn A  ',
      representativeTitle: '  Giám đốc  ',
      contactAddress: '  Thôn 1, xã Tân Cương  ',
      provinceName: '  Tỉnh Thái Nguyên  ',
      localityName: '  Xã Tân Cương  ',
      localityCode: '  XP19001  ',
      phone: '  0912345678  ',
    });

    expect(createdA).toMatchObject({
      id: 'unit-1',
      entityName: 'HTX Nông nghiệp A',
      representativeName: 'Nguyễn Văn A',
      representativeTitle: 'Giám đốc',
      contactAddress: 'Thôn 1, xã Tân Cương',
      provinceName: 'Tỉnh Thái Nguyên',
      localityName: 'Xã Tân Cương',
      localityCode: 'XP19001',
      phone: '0912345678',
    });
    expect(createdA).not.toHaveProperty('registrantId');

    await controller.create(registrantB, {
      entityName: 'Công ty TNHH B',
      representativeName: 'Trần Thị B',
      representativeTitle: 'Tổng giám đốc',
      contactAddress: 'Số 10, phường Phan Đình Phùng',
      provinceName: 'Tỉnh Thái Nguyên',
      localityName: 'Phường Phan Đình Phùng',
      localityCode: null,
      phone: null,
    });

    const listA = await controller.list(registrantA);
    const listB = await controller.list(registrantB);
    expect(listA.data).toHaveLength(1);
    expect(listA.data[0]?.entityName).toBe('HTX Nông nghiệp A');
    expect(listA.meta).toEqual({
      page: 1,
      limit: 100,
      total: 1,
      totalPages: 1,
    });
    expect(listB.data).toHaveLength(1);
    expect(listB.data[0]?.entityName).toBe('Công ty TNHH B');
    expect(listB.meta).toEqual({
      page: 1,
      limit: 100,
      total: 1,
      totalPages: 1,
    });

    await expect(
      controller.update(createdA.id, registrantB, {
        entityName: 'Đơn vị bị chiếm quyền',
        representativeName: 'Kẻ lạ',
        representativeTitle: 'Giám đốc',
        contactAddress: 'Địa chỉ giả',
        provinceName: 'Tỉnh Thái Nguyên',
        localityName: 'Xã Tân Cương',
      }),
    ).rejects.toThrow(NotFoundException);

    await expect(controller.remove(createdA.id, registrantB)).rejects.toThrow(
      NotFoundException,
    );

    const updatedA = await controller.update(createdA.id, registrantA, {
      entityName: 'HTX Nông nghiệp A (Cập nhật)',
      representativeName: 'Nguyễn Văn A',
      representativeTitle: 'Chủ tịch HĐQT',
      contactAddress: 'Thôn 2, xã Tân Cương',
      provinceName: 'Tỉnh Thái Nguyên',
      localityName: 'Xã Tân Cương',
      localityCode: '',
      phone: '',
    });

    expect(updatedA).toMatchObject({
      id: createdA.id,
      entityName: 'HTX Nông nghiệp A (Cập nhật)',
      representativeTitle: 'Chủ tịch HĐQT',
      contactAddress: 'Thôn 2, xã Tân Cương',
      localityCode: null,
      phone: null,
    });

    await expect(controller.remove(createdA.id, registrantA)).resolves.toEqual({
      deleted: true,
    });
    await expect(controller.list(registrantA)).resolves.toEqual({
      data: [],
      meta: { page: 1, limit: 100, total: 0, totalPages: 0 },
    });
    const finalB = await controller.list(registrantB);
    expect(finalB.data).toHaveLength(1);
    expect(finalB.meta.total).toBe(1);
  });

  it('paginates registration units by page and limit while preserving total count', async () => {
    const { controller } = createHarness();
    for (let i = 1; i <= 5; i += 1) {
      await controller.create(registrantA, {
        entityName: `HTX Số ${i}`,
        representativeName: `Đại diện ${i}`,
        representativeTitle: 'Giám đốc',
        contactAddress: `Địa chỉ ${i}`,
        provinceName: 'Tỉnh Thái Nguyên',
        localityName: 'Xã Tân Cương',
      });
    }

    const page1 = await controller.list(registrantA, { page: 1, limit: 2 });
    expect(page1.data).toHaveLength(2);
    expect(page1.meta).toEqual({ page: 1, limit: 2, total: 5, totalPages: 3 });

    const page3 = await controller.list(registrantA, { page: 3, limit: 2 });
    expect(page3.data).toHaveLength(1);
    expect(page3.meta).toEqual({ page: 3, limit: 2, total: 5, totalPages: 3 });
  });
});
