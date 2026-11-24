import { BadRequestException, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { EvaluationStatus, ProductStatus } from '@prisma/client';
import { AdminProductQueryDto } from '../dtos/admin-products.dto';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAnalyticsRepository } from '../repositories/admin/admin-analytics.repository';
import { AdminAssignmentsRepository } from '../repositories/admin/admin-assignments.repository';
import { AdminProductsRepository } from '../repositories/admin/admin-products.repository';
import { AdminScoringRepository } from '../repositories/admin/admin-scoring.repository';
import { AdminAnalyticsService } from './admin-analytics.service';
import { AdminAssignmentsService } from './admin-assignments.service';
import { AdminProductsService } from './admin-products.service';
import { AdminScoringService } from './admin-scoring.service';
import { PrintDataService } from './print-data.service';

describe('AdminAnalyticsService dashboard', () => {
  it('returns real status counts and judge/product work progress', async () => {
    const repository = {
      dashboardData: jest.fn().mockResolvedValue({
        productStatuses: [
          { status: ProductStatus.SUBMITTED, _count: { _all: 2 } },
          { status: ProductStatus.COMPLETED, _count: { _all: 1 } },
        ],
        judgeProgress: [
          {
            judgeId: 'judge-1',
            fullName: 'Nguyễn An',
            assigned: 3,
            submitted: 1,
          },
        ],
        nextProducts: [
          {
            id: 'product-1',
            name: 'Sản phẩm OCOP',
            status: ProductStatus.SUBMITTED,
            submittedAt: new Date('2026-10-01T00:00:00.000Z'),
            category: {
              id: 'category-1',
              name: 'Thực phẩm',
              assignments: [{ judgeId: 'judge-1' }, { judgeId: 'judge-2' }],
            },
            evaluations: [
              { judgeId: 'judge-1', status: EvaluationStatus.SUBMITTED },
              { judgeId: 'judge-2', status: EvaluationStatus.IN_PROGRESS },
            ],
          },
        ],
      }),
      reportingSnapshot: jest.fn().mockResolvedValue(null),
    };
    const service = new AdminAnalyticsService(
      repository as unknown as AdminAnalyticsRepository,
    );

    await expect(service.dashboard()).resolves.toEqual({
      productsByStatus: {
        DRAFT: 0,
        SUBMITTED: 2,
        RETURNED: 0,
        APPROVED: 0,
        SCORING: 0,
        COMPLETED: 1,
      },
      judges: [
        {
          judgeId: 'judge-1',
          fullName: 'Nguyễn An',
          assigned: 3,
          submitted: 1,
          pending: 2,
        },
      ],
      needsAttention: [
        {
          id: 'product-1',
          name: 'Sản phẩm OCOP',
          status: ProductStatus.SUBMITTED,
          submittedAt: new Date('2026-10-01T00:00:00.000Z'),
          category: {
            id: 'category-1',
            name: 'Thực phẩm',
          },
          assignedJudgeCount: 2,
          submittedEvaluationCount: 1,
          pendingEvaluationCount: 1,
        },
      ],
    });
  });
});

describe('AdminProductsService product filters', () => {
  it('passes the complete query through and returns filtered page metadata', async () => {
    const repository = {
      listProducts: jest
        .fn()
        .mockResolvedValue({ data: [{ id: 'p-1' }], total: 3 }),
    };
    const service = new AdminProductsService(
      repository as unknown as AdminProductsRepository,
      {} as AdminAssignmentsRepository,
    );
    const query = Object.assign(new AdminProductQueryDto(), {
      page: 2,
      limit: 1,
      status: ProductStatus.SUBMITTED,
      registrationType: 'FIRST',
      from: '2026-10-01T00:00:00+07:00',
      toExclusive: '2026-11-01T00:00:00+07:00',
    });

    await expect(service.listProducts(query, false)).resolves.toEqual({
      data: [{ id: 'p-1' }],
      meta: { page: 2, limit: 1, total: 3, totalPages: 3 },
    });
    expect(repository.listProducts).toHaveBeenCalledWith(query, false);
  });

  it.each([
    Object.assign(new AdminProductQueryDto(), {
      localityId: 'locality-1',
      unmappedLocality: true,
    }),
    Object.assign(new AdminProductQueryDto(), { from: '2026-10-01T00:00:00Z' }),
    Object.assign(new AdminProductQueryDto(), {
      from: '2026-11-01T00:00:00Z',
      toExclusive: '2026-10-01T00:00:00Z',
    }),
    Object.assign(new AdminProductQueryDto(), {
      page: Number.MAX_SAFE_INTEGER,
      limit: 100,
    }),
  ])('rejects inconsistent or unsafe filter input', async (query) => {
    const repository = { listProducts: jest.fn() };
    const service = new AdminProductsService(
      repository as unknown as AdminProductsRepository,
      {} as AdminAssignmentsRepository,
    );
    await expect(service.listProducts(query)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(repository.listProducts).not.toHaveBeenCalled();
  });
});

describe('AdminAnalyticsService & AdminProductsService server-side dashboard judge pagination & eligible judges', () => {
  it('filters and paginates dashboard judges on the server when judgePage or judgeSearch is provided', async () => {
    const repository = {
      dashboardData: jest.fn().mockResolvedValue({
        productStatuses: [],
        judgeProgress: [
          {
            judgeId: 'j-1',
            fullName: 'Nguyễn Văn A',
            assigned: 2,
            submitted: 1,
          },
          { judgeId: 'j-2', fullName: 'Trần Thị B', assigned: 4, submitted: 4 },
          { judgeId: 'j-3', fullName: 'Lê Văn C', assigned: 1, submitted: 0 },
          { judgeId: 'j-4', fullName: 'Phạm Thị D', assigned: 3, submitted: 2 },
          {
            judgeId: 'j-5',
            fullName: 'Hoàng Văn E',
            assigned: 5,
            submitted: 3,
          },
          { judgeId: 'j-6', fullName: 'Đỗ Thị F', assigned: 2, submitted: 2 },
        ],
        nextProducts: [],
        nextProductsCount: 0,
      }),
      reportingSnapshot: jest.fn().mockResolvedValue(null),
    };
    const service = new AdminAnalyticsService(
      repository as unknown as AdminAnalyticsRepository,
    );

    const page2 = await service.dashboard(true, { judgePage: 2 });
    expect(page2.judges).toEqual([
      {
        judgeId: 'j-6',
        fullName: 'Đỗ Thị F',
        assigned: 2,
        submitted: 2,
        pending: 0,
      },
    ]);

    const searched = await service.dashboard(true, {
      judgePage: 1,
      judgeSearch: 'Trần Thị B',
    });
    expect(searched.judges).toEqual([
      {
        judgeId: 'j-2',
        fullName: 'Trần Thị B',
        assigned: 4,
        submitted: 4,
        pending: 0,
      },
    ]);
  });

  it('delegates product eligible judges filtering to assignments.listEligibleJudgesForProduct', async () => {
    const assignments = {
      listEligibleJudgesForProduct: jest
        .fn()
        .mockResolvedValue([{ id: 'judge-eligible-1' }]),
    };
    const service = new AdminProductsService(
      {} as AdminProductsRepository,
      assignments as unknown as AdminAssignmentsRepository,
    );

    await expect(
      service.listEligibleJudgesForProduct('prod-123'),
    ).resolves.toEqual([{ id: 'judge-eligible-1' }]);
    expect(assignments.listEligibleJudgesForProduct).toHaveBeenCalledWith(
      'prod-123',
    );
  });
});

describe('Admin DI singleton sub-repositories (#92)', () => {
  it('shares a single DI instance per admin sub-repository across all admin domain services and PrintDataService', async () => {
    @Module({
      providers: [
        { provide: PrismaService, useValue: {} },
        AdminProductsRepository,
        AdminAssignmentsRepository,
        AdminScoringRepository,
        AdminAnalyticsRepository,
        AdminProductsService,
        AdminAssignmentsService,
        AdminScoringService,
        AdminAnalyticsService,
        PrintDataService,
      ],
    })
    class AdminDiTestModule {}

    const app = await NestFactory.createApplicationContext(AdminDiTestModule, {
      logger: false,
    });
    try {
      const productsRepo = app.get(AdminProductsRepository);
      const assignmentsRepo = app.get(AdminAssignmentsRepository);
      const scoringRepo = app.get(AdminScoringRepository);
      const analyticsRepo = app.get(AdminAnalyticsRepository);

      const productsService = app.get<{
        products: unknown;
        assignments: unknown;
      }>(AdminProductsService);
      const assignmentsService = app.get<{ assignments: unknown }>(
        AdminAssignmentsService,
      );
      const scoringService = app.get<{ scoring: unknown }>(AdminScoringService);
      const analyticsService = app.get<{ analytics: unknown }>(
        AdminAnalyticsService,
      );
      const printDataService = app.get<{ scoring: unknown }>(PrintDataService);

      expect(productsService.products).toBe(productsRepo);
      expect(productsService.assignments).toBe(assignmentsRepo);
      expect(assignmentsService.assignments).toBe(assignmentsRepo);
      expect(scoringService.scoring).toBe(scoringRepo);
      expect(analyticsService.analytics).toBe(analyticsRepo);
      expect(printDataService.scoring).toBe(scoringRepo);
    } finally {
      await app.close();
    }
  });
});
