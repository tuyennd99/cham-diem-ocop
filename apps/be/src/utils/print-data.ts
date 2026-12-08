import {
  AttachmentType,
  EvaluationStatus,
  ProductStatus,
} from '@prisma/client';
import {
  formatProductCode,
  type AdminCriteriaSetDetail,
  type BlankCriteriaPrintData,
  type CriteriaPrintProductHeader,
  type EvaluationPrintCriterionRow,
  type EvaluationPrintData,
  type EvaluationRecordStatus,
  type ProductResultsPrintData,
  type RegistrationPrintData,
  type RegistrationSnapshot,
  type ScoreOption,
} from '@ocop/shared';
import { EVALUATION_PROVENANCE, PRINT_DATA_KIND } from '../constants/products';
import { extractSafeApplicationForm } from './registration-snapshot';

export { extractSafeApplicationForm };

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

export function formatStarPrintLabel(
  finalScore: number | null | undefined,
  starRating: number | null | undefined,
): string | null {
  if (
    typeof finalScore !== 'number' ||
    !Number.isFinite(finalScore) ||
    typeof starRating !== 'number'
  ) {
    return null;
  }
  if (starRating === 5) {
    return 'Mức điểm 5 sao / Đề nghị xem xét 5 sao';
  }
  return `Mức điểm ${starRating} sao`;
}

export interface BlankCriteriaProductContext {
  id: string;
  codeNumber?: number | null;
  name: string;
  status: ProductStatus;
  localityCodeAtSubmit?: string | null;
  localityNameAtSubmit?: string | null;
  provinceNameAtSubmit?: string | null;
  formData: unknown;
  registrationSnapshot: unknown;
  registrant: { phone: string | null } | null;
  category: { id: string; name: string };
  locality: {
    code: string;
    name: string;
    provinceName: string;
  } | null;
}

export function buildBlankCriteriaPrintData(
  criteriaSet: AdminCriteriaSetDetail,
  generatedAtOrProduct: Date | BlankCriteriaProductContext = new Date(),
  maybeGeneratedAt = new Date(),
): BlankCriteriaPrintData {
  if (generatedAtOrProduct instanceof Date) {
    return {
      kind: PRINT_DATA_KIND.BLANK_CRITERIA,
      generatedAt: generatedAtOrProduct.toISOString(),
      criteriaSet,
    };
  }
  const product = generatedAtOrProduct;
  const isDraft = product.status === ProductStatus.DRAFT;
  const regSnap = !isDraft
    ? parseRegistrationSnapshot(product.registrationSnapshot)
    : null;
  const snapProdRec = regSnap ? asRecord(regSnap.product) : null;
  const snapCodeNumber =
    typeof snapProdRec?.codeNumber === 'number' ? snapProdRec.codeNumber : null;
  const snapCode =
    asString(snapProdRec?.code) ??
    (snapCodeNumber !== null ? formatProductCode(snapCodeNumber) : null);
  const currentCode =
    typeof product.codeNumber === 'number'
      ? formatProductCode(product.codeNumber)
      : undefined;
  const resolvedCode = snapCode ?? currentCode;
  const resolvedCodeNumber =
    snapCodeNumber ??
    (typeof product.codeNumber === 'number' ? product.codeNumber : undefined);
  const codeFromCurrentProduct = Boolean(regSnap && !snapCode && currentCode);
  const activeForm = extractSafeApplicationForm(
    regSnap ? regSnap.formData : product.formData,
  );
  const fallbackLoc =
    !isDraft && product.localityNameAtSubmit
      ? {
          code: product.localityCodeAtSubmit ?? product.locality?.code ?? '',
          name: product.localityNameAtSubmit,
          provinceName:
            product.provinceNameAtSubmit ??
            product.locality?.provinceName ??
            '',
        }
      : product.locality;
  const header: CriteriaPrintProductHeader = {
    id: product.id,
    ...(resolvedCodeNumber !== undefined
      ? { codeNumber: resolvedCodeNumber }
      : {}),
    ...(resolvedCode ? { code: resolvedCode } : {}),
    ...(codeFromCurrentProduct ? { codeFromCurrentProduct: true } : {}),
    name: regSnap ? regSnap.product.name : product.name,
    categoryId: regSnap?.category.id ?? product.category.id,
    categoryName: regSnap?.category.name ?? product.category.name,
    entityName: asString(activeForm.entityName),
    phone:
      asString(activeForm.phone) ??
      asString(regSnap?.registrant.phone) ??
      asString(product.registrant?.phone),
    contactAddress: asString(activeForm.contactAddress),
    provinceName:
      asString(activeForm.provinceName) ??
      asString(regSnap?.locality.provinceName) ??
      asString(fallbackLoc?.provinceName),
    localityName:
      asString(activeForm.localityName) ??
      asString(regSnap?.locality.name) ??
      asString(fallbackLoc?.name),
    localityCode:
      asString(activeForm.localityCode) ??
      asString(regSnap?.locality.code) ??
      asString(fallbackLoc?.code),
    assessmentYear:
      typeof activeForm.assessmentYear === 'number'
        ? activeForm.assessmentYear
        : null,
  };
  return {
    kind: PRINT_DATA_KIND.BLANK_CRITERIA,
    generatedAt: maybeGeneratedAt.toISOString(),
    criteriaSet,
    product: header,
  };
}

interface CatalogCriterionInput {
  id: string;
  code: string;
  name: string;
  maxScore: number;
  order: number;
  sectionCode: string;
  sectionName: string;
  subCriteria: Array<{
    id: string;
    code: string;
    content: string;
    order: number;
    options: ScoreOption[];
  }>;
}

export interface EvaluationPrintBuildInput {
  generatedAt?: Date;
  evaluationId: string | null;
  status: EvaluationRecordStatus;
  submittedAt: Date | null;
  total: number | null;
  assignedCriterionIds: string[];
  submissionSnapshot: unknown;
  currentProduct: {
    id: string;
    codeNumber?: number | null;
    name: string;
    formData: unknown;
    registrationSnapshot?: unknown;
    localityCodeAtSubmit?: string | null;
    localityNameAtSubmit?: string | null;
    provinceNameAtSubmit?: string | null;
    locality?: {
      code: string;
      name: string;
      provinceName: string;
    } | null;
    registrant?: { phone: string | null } | null;
    category: {
      id: string;
      name: string;
      criteriaSet: {
        id: string;
        name: string | null;
        source: string | null;
        version: string;
        sourceHash: string | null;
        criteria: CatalogCriterionInput[];
      } | null;
    };
  };
  currentJudge: {
    id: string;
    fullName: string;
    organizationUnit: { name: string } | null;
  };
  liveScores: Array<{
    subCriterionId: string;
    optionId: string;
    note: string | null;
    option: { id: string; label: string; points: number };
    subCriterion?: {
      id: string;
      code: string;
      content: string;
      criterion: { id: string; code: string; name: string };
    };
  }>;
}

interface ParsedSnapshotScore {
  subCriterionId: string;
  subCriterionCode?: string;
  subCriterionContent?: string;
  criterionId: string;
  criterionCode?: string;
  criterionName?: string;
  criterionMaxScore?: number;
  sectionCode?: string;
  sectionName?: string;
  optionId: string | null;
  optionLabel: string;
  points: number;
  note: string | null;
}

function parseEvaluationSnapshot(raw: unknown) {
  const snap = asRecord(raw);
  if (!snap) return null;
  const isV1 = snap.version === 1 || snap.version === 2;
  const isPreUpgrade =
    snap.schemaVersion === 1 &&
    snap.provenance === EVALUATION_PROVENANCE.PRE_UPGRADE;
  if (!isV1 && !isPreUpgrade) return null;

  const judgeRec = asRecord(snap.judge);
  const unitRec = asRecord(judgeRec?.organizationUnit);
  const productRec = asRecord(snap.product);
  const catRec = asRecord(productRec?.category);
  const csRec = asRecord(snap.criteriaSet);
  const scopeRec = asRecord(snap.scope);

  const rawAssignedIds = Array.isArray(snap.assignedCriterionIds)
    ? snap.assignedCriterionIds
    : Array.isArray(scopeRec?.criterionIds)
      ? scopeRec.criterionIds
      : [];
  const assignedCriterionIds = rawAssignedIds.filter(
    (id): id is string => typeof id === 'string',
  );

  const scores: ParsedSnapshotScore[] = [];
  if (Array.isArray(snap.scores)) {
    for (const item of snap.scores) {
      const row = asRecord(item);
      if (!row) continue;
      const crit = asRecord(row.criterion);
      const sub = asRecord(row.subCriterion);
      const opt = asRecord(row.option);
      const subCriterionId =
        asString(sub?.id) ?? asString(row.subCriterionId) ?? '';
      const criterionId = asString(crit?.id) ?? '';
      const points =
        typeof opt?.points === 'number'
          ? opt.points
          : typeof row.points === 'number'
            ? row.points
            : 0;
      if (!subCriterionId || !criterionId) continue;
      scores.push({
        subCriterionId,
        subCriterionCode: asString(sub?.code) ?? undefined,
        subCriterionContent: asString(sub?.content) ?? undefined,
        criterionId,
        criterionCode: asString(crit?.code) ?? undefined,
        criterionName: asString(crit?.name) ?? undefined,
        criterionMaxScore:
          typeof crit?.maxScore === 'number' ? crit.maxScore : undefined,
        sectionCode: asString(crit?.sectionCode) ?? undefined,
        sectionName: asString(crit?.sectionName) ?? undefined,
        optionId: asString(opt?.id) ?? asString(row.optionId),
        optionLabel: asString(opt?.label) ?? `${points} điểm`,
        points,
        note: asString(row.note),
      });
    }
  }

  const formRec = extractSafeApplicationForm(productRec?.formData);

  return {
    provenance: isPreUpgrade
      ? EVALUATION_PROVENANCE.PRE_UPGRADE
      : snap.version === 2
        ? EVALUATION_PROVENANCE.SNAPSHOT_V2
        : EVALUATION_PROVENANCE.SNAPSHOT_V1,
    historicalValuesVerified: isPreUpgrade
      ? Boolean(snap.historicalValuesVerified)
      : true,
    submittedAt: asString(snap.submittedAt),
    total: typeof snap.total === 'number' ? snap.total : null,
    assignedCriterionIds,
    judge: {
      id: asString(judgeRec?.id),
      fullName: asString(judgeRec?.fullName),
      organizationUnitName: asString(unitRec?.name),
    },
    product: {
      codeNumber:
        typeof productRec?.codeNumber === 'number'
          ? productRec.codeNumber
          : null,
      code:
        asString(productRec?.code) ??
        (typeof productRec?.codeNumber === 'number'
          ? formatProductCode(productRec.codeNumber)
          : null),
      name: asString(productRec?.name),
      categoryId: asString(catRec?.id),
      entityName: asString(formRec.entityName),
      phone: asString(formRec.phone),
      contactAddress: asString(formRec.contactAddress),
      provinceName: asString(formRec.provinceName),
      localityName: asString(formRec.localityName),
      localityCode: asString(formRec.localityCode),
      assessmentYear:
        typeof formRec.assessmentYear === 'number'
          ? formRec.assessmentYear
          : null,
      categoryName: asString(catRec?.name),
    },
    criteriaSet: {
      id: asString(csRec?.id),
      name: asString(csRec?.name),
      source: asString(csRec?.source),
      version: asString(csRec?.version),
      sourceHash: asString(csRec?.sourceHash),
    },
    scores,
  };
}

export function buildEvaluationPrintData(
  input: EvaluationPrintBuildInput,
): EvaluationPrintData {
  const generatedAt = (input.generatedAt ?? new Date()).toISOString();
  const isDraft = input.status === EvaluationStatus.IN_PROGRESS;
  const parsedSnap = !isDraft
    ? parseEvaluationSnapshot(input.submissionSnapshot)
    : null;

  const catalogSet = input.currentProduct.category.criteriaSet;
  const catalogCriteria = catalogSet?.criteria ?? [];
  const allCatalogCriterionIds = catalogCriteria.map((c) => c.id);

  const effectiveAssignedIds = parsedSnap
    ? parsedSnap.assignedCriterionIds.length > 0
      ? parsedSnap.assignedCriterionIds
      : allCatalogCriterionIds
    : input.assignedCriterionIds.length > 0
      ? input.assignedCriterionIds
      : allCatalogCriterionIds;

  const assignedSet = new Set(effectiveAssignedIds);

  const snapScoreBySub = new Map(
    (parsedSnap?.scores ?? []).map((s) => [s.subCriterionId, s]),
  );
  const snapCriterionMeta = new Map(
    (parsedSnap?.scores ?? []).map((s) => [
      s.criterionId,
      {
        code: s.criterionCode,
        name: s.criterionName,
        maxScore: s.criterionMaxScore,
        sectionCode: s.sectionCode,
        sectionName: s.sectionName,
      },
    ]),
  );
  const liveScoreBySub = new Map(
    input.liveScores.map((s) => [s.subCriterionId, s]),
  );

  const criteriaRows: EvaluationPrintCriterionRow[] = [];

  if (catalogCriteria.length > 0) {
    for (const criterion of catalogCriteria) {
      const inScope = assignedSet.size === 0 || assignedSet.has(criterion.id);
      const snapMeta = snapCriterionMeta.get(criterion.id);
      const subRows = criterion.subCriteria.map((sub) => {
        const maxPoints = sub.options.length
          ? Math.max(...sub.options.map((o) => o.points))
          : 0;
        if (!inScope) {
          return {
            subCriterionId: sub.id,
            code: sub.code,
            content: sub.content,
            maxPoints,
            selectedOptionId: null,
            selectedLabel: null,
            points: null,
            note: null,
            options: sub.options,
          };
        }
        if (parsedSnap) {
          const snapScore = snapScoreBySub.get(sub.id);
          return {
            subCriterionId: sub.id,
            code: snapScore?.subCriterionCode ?? sub.code,
            content: snapScore?.subCriterionContent ?? sub.content,
            maxPoints,
            selectedOptionId: snapScore?.optionId ?? null,
            selectedLabel: snapScore?.optionLabel ?? null,
            points: snapScore ? snapScore.points : null,
            note: snapScore?.note ?? null,
            options: sub.options,
          };
        }
        const live = liveScoreBySub.get(sub.id);
        return {
          subCriterionId: sub.id,
          code: sub.code,
          content: sub.content,
          maxPoints,
          selectedOptionId: live?.optionId ?? null,
          selectedLabel: live?.option.label ?? null,
          points: live ? live.option.points : null,
          note: live?.note ?? null,
          options: sub.options,
        };
      });

      criteriaRows.push({
        criterionId: criterion.id,
        code: snapMeta?.code ?? criterion.code,
        name: snapMeta?.name ?? criterion.name,
        sectionCode: snapMeta?.sectionCode ?? criterion.sectionCode,
        sectionName: snapMeta?.sectionName ?? criterion.sectionName,
        maxScore: criterion.maxScore,
        inScope,
        subCriteria: subRows,
      });
    }
  } else if (parsedSnap) {
    const byCrit = new Map<string, ParsedSnapshotScore[]>();
    for (const score of parsedSnap.scores) {
      const list = byCrit.get(score.criterionId) ?? [];
      list.push(score);
      byCrit.set(score.criterionId, list);
    }
    for (const [criterionId, list] of byCrit.entries()) {
      const first = list[0];
      const maxScore =
        first.criterionMaxScore ??
        list.reduce((sum, item) => sum + item.points, 0);
      criteriaRows.push({
        criterionId,
        code: first.criterionCode ?? criterionId,
        name: first.criterionName ?? criterionId,
        sectionCode: first.sectionCode ?? 'A',
        sectionName: first.sectionName ?? 'Tiêu chí đánh giá',
        maxScore,
        inScope: true,
        subCriteria: list.map((item) => ({
          subCriterionId: item.subCriterionId,
          code: item.subCriterionCode ?? item.subCriterionId,
          content: item.subCriterionContent ?? '',
          maxPoints: item.points,
          selectedOptionId: item.optionId,
          selectedLabel: item.optionLabel,
          points: item.points,
          note: item.note,
          options: item.optionId
            ? [
                {
                  id: item.optionId,
                  label: item.optionLabel,
                  points: item.points,
                },
              ]
            : [],
        })),
      });
    }
  }

  const scopeMaxScore = criteriaRows
    .filter((c) => c.inScope)
    .reduce((sum, c) => sum + c.maxScore, 0);

  const computedTotal = criteriaRows
    .filter((c) => c.inScope)
    .flatMap((c) => c.subCriteria)
    .reduce((sum, sub) => sum + (sub.points ?? 0), 0);

  const total =
    parsedSnap?.total ??
    (typeof input.total === 'number' ? input.total : computedTotal);

  const isPartialScope =
    criteriaRows.length > 0 && criteriaRows.some((c) => !c.inScope);

  const currentForm = extractSafeApplicationForm(input.currentProduct.formData);
  const regSnap = parseRegistrationSnapshot(
    input.currentProduct.registrationSnapshot,
  );
  const regForm = regSnap ? extractSafeApplicationForm(regSnap.formData) : null;
  const allowCurrentProductFallback =
    !parsedSnap || parsedSnap.provenance === EVALUATION_PROVENANCE.PRE_UPGRADE;
  const resolvedCategoryId =
    parsedSnap?.product.categoryId ?? input.currentProduct.category.id;
  const currentCode =
    typeof input.currentProduct.codeNumber === 'number'
      ? formatProductCode(input.currentProduct.codeNumber)
      : undefined;
  const snapCode = parsedSnap?.product.code ?? undefined;
  const resolvedCode = snapCode ?? currentCode;
  const resolvedCodeNumber =
    parsedSnap?.product.codeNumber ??
    (typeof input.currentProduct.codeNumber === 'number'
      ? input.currentProduct.codeNumber
      : undefined);
  const codeFromCurrentProduct = Boolean(
    parsedSnap && !snapCode && currentCode,
  );

  return {
    kind: PRINT_DATA_KIND.EVALUATION,
    generatedAt,
    evaluationId: input.evaluationId,
    status: input.status,
    isDraft,
    provenance: parsedSnap
      ? parsedSnap.provenance
      : EVALUATION_PROVENANCE.LIVE_DRAFT,
    historicalValuesVerified: parsedSnap
      ? parsedSnap.historicalValuesVerified
      : !isDraft,
    submittedAt:
      parsedSnap?.submittedAt ?? input.submittedAt?.toISOString() ?? null,
    product: {
      id: input.currentProduct.id,
      ...(resolvedCodeNumber !== undefined
        ? { codeNumber: resolvedCodeNumber }
        : {}),
      ...(resolvedCode ? { code: resolvedCode } : {}),
      ...(codeFromCurrentProduct ? { codeFromCurrentProduct: true } : {}),
      name: parsedSnap?.product.name ?? input.currentProduct.name,
      categoryId: resolvedCategoryId,
      categoryName:
        parsedSnap?.product.categoryName ?? input.currentProduct.category.name,
      entityName:
        parsedSnap?.product.entityName ?? currentForm.entityName ?? null,
      phone:
        parsedSnap?.product.phone ??
        asString(regForm?.phone) ??
        asString(regSnap?.registrant.phone) ??
        (allowCurrentProductFallback
          ? (asString(currentForm.phone) ??
            asString(input.currentProduct.registrant?.phone))
          : null) ??
        null,
      contactAddress:
        parsedSnap?.product.contactAddress ??
        asString(regForm?.contactAddress) ??
        (allowCurrentProductFallback
          ? asString(currentForm.contactAddress)
          : null) ??
        null,
      provinceName:
        parsedSnap?.product.provinceName ??
        asString(regForm?.provinceName) ??
        asString(regSnap?.locality.provinceName) ??
        asString(input.currentProduct.provinceNameAtSubmit) ??
        (allowCurrentProductFallback
          ? (asString(currentForm.provinceName) ??
            asString(input.currentProduct.locality?.provinceName))
          : null) ??
        null,
      localityName:
        parsedSnap?.product.localityName ??
        asString(regForm?.localityName) ??
        asString(regSnap?.locality.name) ??
        asString(input.currentProduct.localityNameAtSubmit) ??
        (allowCurrentProductFallback
          ? (asString(currentForm.localityName) ??
            asString(input.currentProduct.locality?.name))
          : null) ??
        null,
      localityCode:
        parsedSnap?.product.localityCode ??
        asString(regForm?.localityCode) ??
        asString(regSnap?.locality.code) ??
        asString(input.currentProduct.localityCodeAtSubmit) ??
        (allowCurrentProductFallback
          ? (asString(currentForm.localityCode) ??
            asString(input.currentProduct.locality?.code))
          : null) ??
        null,
      assessmentYear:
        parsedSnap?.product.assessmentYear ??
        (typeof regForm?.assessmentYear === 'number'
          ? regForm.assessmentYear
          : null) ??
        (allowCurrentProductFallback &&
        typeof currentForm.assessmentYear === 'number'
          ? currentForm.assessmentYear
          : null) ??
        null,
    },
    judge: {
      id: parsedSnap?.judge.id ?? input.currentJudge.id,
      fullName: parsedSnap?.judge.fullName ?? input.currentJudge.fullName,
      organizationUnitName: parsedSnap
        ? parsedSnap.judge.organizationUnitName
        : (input.currentJudge.organizationUnit?.name ?? null),
    },
    criteriaSet: {
      id: parsedSnap?.criteriaSet.id ?? catalogSet?.id ?? '',
      categoryId: resolvedCategoryId,
      name: parsedSnap?.criteriaSet.name ?? catalogSet?.name ?? null,
      source: parsedSnap?.criteriaSet.source ?? catalogSet?.source ?? null,
      version: parsedSnap?.criteriaSet.version ?? catalogSet?.version ?? null,
      sourceHash:
        parsedSnap?.criteriaSet.sourceHash ?? catalogSet?.sourceHash ?? null,
    },
    isPartialScope,
    total,
    scopeMaxScore,
    criteria: criteriaRows,
  };
}

function parseRegistrationSnapshot(raw: unknown): RegistrationSnapshot | null {
  const snap = asRecord(raw);
  if (!snap || (snap.version !== 1 && snap.version !== 2)) return null;
  const prod = asRecord(snap.product);
  const reg = asRecord(snap.registrant);
  const cat = asRecord(snap.category);
  const loc = asRecord(snap.locality);
  if (
    !prod ||
    !reg ||
    !cat ||
    !loc ||
    (snap.version === 1 && !asRecord(cat.group))
  )
    return null;
  return snap as unknown as RegistrationSnapshot;
}

export function buildRegistrationPrintData(input: {
  generatedAt?: Date;
  product: {
    id: string;
    codeNumber?: number | null;
    name: string;
    description: string | null;
    status: ProductStatus;
    submittedAt: Date | null;
    createdAt: Date;
    localityCodeAtSubmit?: string | null;
    localityNameAtSubmit?: string | null;
    provinceNameAtSubmit?: string | null;
    formData: unknown;
    registrationSnapshot: unknown;
    registrant: {
      id: string;
      fullName: string;
      email: string;
      phone: string | null;
    };
    category: {
      id: string;
      name: string;
      groupName?: string | null;
      subGroupName?: string | null;
    };
    locality: {
      id: string;
      code: string;
      name: string;
      provinceName: string;
    } | null;
    attachments: Array<{
      id: string;
      type: AttachmentType;
      fileName: string;
      createdAt: Date;
    }>;
  };
}): RegistrationPrintData {
  const generatedAt = (input.generatedAt ?? new Date()).toISOString();
  const { product } = input;
  const isDraft = product.status === ProductStatus.DRAFT;
  const snap = !isDraft
    ? parseRegistrationSnapshot(product.registrationSnapshot)
    : null;
  const snapProdRec = snap ? asRecord(snap.product) : null;
  const snapCodeNumber =
    typeof snapProdRec?.codeNumber === 'number' ? snapProdRec.codeNumber : null;
  const snapCode =
    asString(snapProdRec?.code) ??
    (snapCodeNumber !== null ? formatProductCode(snapCodeNumber) : null);
  const currentCode =
    typeof product.codeNumber === 'number'
      ? formatProductCode(product.codeNumber)
      : undefined;
  const resolvedCode = snapCode ?? currentCode;
  const resolvedCodeNumber =
    snapCodeNumber ??
    (typeof product.codeNumber === 'number' ? product.codeNumber : undefined);
  const codeFromCurrentProduct = Boolean(snap && !snapCode && currentCode);

  const fallbackLocality =
    !isDraft && product.localityNameAtSubmit
      ? {
          id: product.locality?.id ?? '',
          code: product.localityCodeAtSubmit ?? product.locality?.code ?? '',
          name: product.localityNameAtSubmit,
          provinceName:
            product.provinceNameAtSubmit ??
            product.locality?.provinceName ??
            '',
        }
      : product.locality;
  const snapshotCategory = asRecord(snap?.category);
  const snapshotGroup = asRecord(snapshotCategory?.group);
  const hasSnapshotV2Hierarchy =
    asString(snapshotCategory?.groupName) !== null ||
    asString(snapshotCategory?.subGroupName) !== null;
  const classificationValues = snap
    ? snap.version === 1
      ? [
          snapshotGroup?.name,
          snapshotCategory?.classificationGroup,
          snapshotCategory?.classificationSubgroup,
          snapshotCategory?.name,
        ]
      : hasSnapshotV2Hierarchy
        ? [
            snapshotCategory?.groupName,
            snapshotCategory?.subGroupName,
            snapshotCategory?.name,
          ]
        : [
            product.category.groupName,
            product.category.subGroupName,
            snapshotCategory?.name,
          ]
    : [
        product.category.groupName,
        product.category.subGroupName,
        product.category.name,
      ];
  const classification = Array.from(
    new Set(
      classificationValues
        .map(asString)
        .filter((value): value is string => value !== null),
    ),
  );

  return {
    kind: PRINT_DATA_KIND.REGISTRATION,
    generatedAt,
    isDraft,
    hasSubmissionSnapshot: Boolean(snap),
    product: {
      id: product.id,
      ...(resolvedCodeNumber !== undefined
        ? { codeNumber: resolvedCodeNumber }
        : {}),
      ...(resolvedCode ? { code: resolvedCode } : {}),
      ...(codeFromCurrentProduct ? { codeFromCurrentProduct: true } : {}),
      name: snap ? snap.product.name : product.name,
      description: snap ? snap.product.description : product.description,
      status: product.status,
      submittedAt:
        snap?.submittedAt ?? product.submittedAt?.toISOString() ?? null,
      createdAt: product.createdAt.toISOString(),
    },
    registrant: snap
      ? snap.registrant
      : {
          id: product.registrant.id,
          fullName: product.registrant.fullName,
          email: product.registrant.email,
          phone: product.registrant.phone,
        },
    category: snap
      ? {
          id: snap.category.id,
          name: snap.category.name,
          classification,
        }
      : {
          id: product.category.id,
          name: product.category.name,
          classification,
        },
    locality: snap ? snap.locality : fallbackLocality,
    formData: snap
      ? extractSafeApplicationForm(snap.formData)
      : extractSafeApplicationForm(product.formData),
    attachments: product.attachments.map((att) => ({
      id: att.id,
      type: att.type,
      fileName: att.fileName,
      createdAt: att.createdAt.toISOString(),
    })),
  };
}

export function buildProductResultsPrintData(input: {
  generatedAt?: Date;
  product: {
    id: string;
    codeNumber?: number | null;
    name: string;
    status: ProductStatus;
    submittedAt: Date | null;
    completedAt: Date | null;
    finalScore: number | null;
    starRating: number | null;
    localityNameAtSubmit: string | null;
    provinceNameAtSubmit: string | null;
    formData: unknown;
    registrationSnapshot: unknown;
    locality: { name: string; provinceName: string } | null;
    category: {
      id: string;
      name: string;
      criteriaSet: {
        id: string;
        name: string | null;
        source: string | null;
        version: string;
        criteria: Array<{
          id: string;
          code: string;
          name: string;
          maxScore: number;
        }>;
      } | null;
    };
    assignments: Array<{ judgeId: string; criterionIds: string[] }>;
    evaluations: Array<{
      id: string;
      judgeId: string;
      status: EvaluationRecordStatus;
      total: number | null;
      submittedAt: Date | null;
      submissionSnapshot: unknown;
      judge: {
        id: string;
        fullName: string;
        organizationUnit: { name: string } | null;
      };
      scores: Array<{
        subCriterion: { criterionId: string };
        option: { points: number };
      }>;
    }>;
  };
}): ProductResultsPrintData {
  const generatedAt = (input.generatedAt ?? new Date()).toISOString();
  const { product } = input;
  const regSnap = parseRegistrationSnapshot(product.registrationSnapshot);
  const regSnapProdRec = regSnap ? asRecord(regSnap.product) : null;
  const regSnapCodeNumber =
    typeof regSnapProdRec?.codeNumber === 'number'
      ? regSnapProdRec.codeNumber
      : null;
  const regSnapCode =
    asString(regSnapProdRec?.code) ??
    (regSnapCodeNumber !== null ? formatProductCode(regSnapCodeNumber) : null);
  const currentCode =
    typeof product.codeNumber === 'number'
      ? formatProductCode(product.codeNumber)
      : undefined;
  const resolvedCode = regSnapCode ?? currentCode;
  const resolvedCodeNumber =
    regSnapCodeNumber ??
    (typeof product.codeNumber === 'number' ? product.codeNumber : undefined);
  const codeFromCurrentProduct = Boolean(
    regSnap && !regSnapCode && currentCode,
  );
  const safeForm = regSnap
    ? extractSafeApplicationForm(regSnap.formData)
    : extractSafeApplicationForm(product.formData);

  const isCompleted = product.status === ProductStatus.COMPLETED;
  const finalScore = isCompleted ? product.finalScore : null;
  const starRating = isCompleted ? product.starRating : null;
  const starLabel = formatStarPrintLabel(finalScore, starRating);

  const criteriaList = product.category.criteriaSet?.criteria ?? [];
  const allCriterionIds = criteriaList.map((c) => c.id);
  const assignmentByJudge = new Map(
    product.assignments.map((a) => [a.judgeId, a.criterionIds]),
  );

  const evaluationRows = product.evaluations.map((evaluation) => {
    const parsedSnap =
      evaluation.status === EvaluationStatus.SUBMITTED
        ? parseEvaluationSnapshot(evaluation.submissionSnapshot)
        : null;

    const assignedIds = parsedSnap
      ? parsedSnap.assignedCriterionIds.length > 0
        ? parsedSnap.assignedCriterionIds
        : allCriterionIds
      : (assignmentByJudge.get(evaluation.judgeId)?.length ?? 0) > 0
        ? assignmentByJudge.get(evaluation.judgeId)!
        : allCriterionIds;

    const assignedSet = new Set(assignedIds);
    const isPartialScope =
      allCriterionIds.length > 0 &&
      allCriterionIds.some((id) => !assignedSet.has(id));
    const scopeMaxScore = criteriaList
      .filter((c) => assignedSet.size === 0 || assignedSet.has(c.id))
      .reduce((sum, c) => sum + c.maxScore, 0);

    const criterionScores: Record<string, number | null> = {};
    for (const c of criteriaList) {
      criterionScores[c.id] = null;
    }

    if (parsedSnap && parsedSnap.scores.length > 0) {
      for (const s of parsedSnap.scores) {
        if (assignedSet.size === 0 || assignedSet.has(s.criterionId)) {
          criterionScores[s.criterionId] =
            (criterionScores[s.criterionId] ?? 0) + s.points;
        }
      }
    } else {
      for (const s of evaluation.scores) {
        const cId = s.subCriterion.criterionId;
        if (assignedSet.size === 0 || assignedSet.has(cId)) {
          criterionScores[cId] = (criterionScores[cId] ?? 0) + s.option.points;
        }
      }
    }

    return {
      id: evaluation.id,
      judgeId: evaluation.judgeId,
      judgeName: parsedSnap?.judge.fullName ?? evaluation.judge.fullName,
      organizationUnitName: parsedSnap
        ? parsedSnap.judge.organizationUnitName
        : (evaluation.judge.organizationUnit?.name ?? null),
      status: evaluation.status,
      submittedAt:
        parsedSnap?.submittedAt ??
        evaluation.submittedAt?.toISOString() ??
        null,
      isPartialScope,
      total: parsedSnap?.total ?? evaluation.total,
      scopeMaxScore,
      criterionScores,
    };
  });

  const submittedRows = evaluationRows.filter(
    (r) => r.status === EvaluationStatus.SUBMITTED,
  );
  const criteriaSummary = criteriaList.map((criterion) => {
    const scores = submittedRows
      .map((row) => row.criterionScores[criterion.id])
      .filter((val): val is number => typeof val === 'number');
    const averageScore =
      scores.length > 0
        ? scores.reduce((sum, v) => sum + v, 0) / scores.length
        : null;
    return {
      criterionId: criterion.id,
      code: criterion.code,
      name: criterion.name,
      maxScore: criterion.maxScore,
      averageScore,
    };
  });

  return {
    kind: PRINT_DATA_KIND.PRODUCT_RESULTS,
    generatedAt,
    product: {
      id: product.id,
      ...(resolvedCodeNumber !== undefined
        ? { codeNumber: resolvedCodeNumber }
        : {}),
      ...(resolvedCode ? { code: resolvedCode } : {}),
      ...(codeFromCurrentProduct ? { codeFromCurrentProduct: true } : {}),
      name: regSnap ? regSnap.product.name : product.name,
      status: product.status,
      submittedAt:
        regSnap?.submittedAt ?? product.submittedAt?.toISOString() ?? null,
      completedAt: product.completedAt?.toISOString() ?? null,
      entityName: safeForm.entityName ?? null,
      localityName:
        regSnap?.locality.name ??
        product.localityNameAtSubmit ??
        product.locality?.name ??
        null,
      provinceName:
        regSnap?.locality.provinceName ??
        product.provinceNameAtSubmit ??
        product.locality?.provinceName ??
        null,
      categoryName: regSnap ? regSnap.category.name : product.category.name,
      finalScore,
      starRating,
      starLabel,
    },
    criteriaSet: product.category.criteriaSet
      ? {
          id: product.category.criteriaSet.id,
          name: product.category.criteriaSet.name,
          source: product.category.criteriaSet.source,
          version: product.category.criteriaSet.version,
        }
      : null,
    evaluations: evaluationRows,
    criteriaSummary,
  };
}
