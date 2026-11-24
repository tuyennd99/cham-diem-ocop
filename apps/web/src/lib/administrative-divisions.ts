import { useEffect, useState } from 'react';

interface RawWardEntry {
  ward_code: string;
  name: string;
  province_code: string;
}

interface RawProvinceEntry {
  province_code: string;
  name: string;
  short_name: string;
  code: string;
  place_type: string;
  wards: RawWardEntry[];
}

export interface AdministrativeProvince {
  readonly code: string;
  readonly name: string;
  readonly short_name: string;
  readonly place_type: string;
  readonly name_with_type: string;
}

export interface AdministrativeWard {
  readonly code: string;
  readonly name: string;
  readonly name_with_type: string;
  readonly parent_code: string;
}

function stripAdministrativePrefix(fullName: string): string {
  return fullName.replace(/^(Thành phố|Tỉnh|Phường|Xã|Đặc khu)\s+/i, '').trim();
}

function getWardSortOrder(fullName: string): number {
  const trimmed = fullName.trim();
  if (/^Phường\s+/i.test(trimmed)) return 0;
  if (/^Xã\s+/i.test(trimmed)) return 1;
  if (/^Đặc khu\s+/i.test(trimmed)) return 2;
  return 3;
}

// 34 tỉnh/thành phố (6 Thành phố trực thuộc TW trước, 28 Tỉnh sau) tách tĩnh (~2 KB)
// để tránh kéo ~390 KB danh mục 3.321 xã/phường vào bundle khởi tạo.
export const ADMINISTRATIVE_PROVINCES: readonly AdministrativeProvince[] = [
  {
    code: '92',
    name: 'Cần Thơ',
    short_name: 'Thành phố Cần Thơ',
    place_type: 'Thành phố Trung Ương',
    name_with_type: 'Thành phố Cần Thơ',
  },
  {
    code: '48',
    name: 'Đà Nẵng',
    short_name: 'Thành phố Đà Nẵng',
    place_type: 'Thành phố Trung Ương',
    name_with_type: 'Thành phố Đà Nẵng',
  },
  {
    code: '01',
    name: 'Hà Nội',
    short_name: 'Thành phố Hà Nội',
    place_type: 'Thành phố Trung Ương',
    name_with_type: 'Thành phố Hà Nội',
  },
  {
    code: '31',
    name: 'Hải Phòng',
    short_name: 'Thành phố Hải Phòng',
    place_type: 'Thành phố Trung Ương',
    name_with_type: 'Thành phố Hải Phòng',
  },
  {
    code: '79',
    name: 'Hồ Chí Minh',
    short_name: 'Thành phố Hồ Chí Minh',
    place_type: 'Thành phố Trung Ương',
    name_with_type: 'Thành phố Hồ Chí Minh',
  },
  {
    code: '46',
    name: 'Huế',
    short_name: 'Thành phố Huế',
    place_type: 'Thành phố Trung Ương',
    name_with_type: 'Thành phố Huế',
  },
  {
    code: '91',
    name: 'An Giang',
    short_name: 'An Giang',
    place_type: 'Tỉnh',
    name_with_type: 'An Giang',
  },
  {
    code: '24',
    name: 'Bắc Ninh',
    short_name: 'Bắc Ninh',
    place_type: 'Tỉnh',
    name_with_type: 'Bắc Ninh',
  },
  {
    code: '96',
    name: 'Cà Mau',
    short_name: 'Cà Mau',
    place_type: 'Tỉnh',
    name_with_type: 'Cà Mau',
  },
  {
    code: '04',
    name: 'Cao Bằng',
    short_name: 'Cao Bằng',
    place_type: 'Tỉnh',
    name_with_type: 'Cao Bằng',
  },
  {
    code: '66',
    name: 'Đắk Lắk',
    short_name: 'Đắk Lắk',
    place_type: 'Tỉnh',
    name_with_type: 'Đắk Lắk',
  },
  {
    code: '11',
    name: 'Điện Biên',
    short_name: 'Điện Biên',
    place_type: 'Tỉnh',
    name_with_type: 'Điện Biên',
  },
  {
    code: '75',
    name: 'Đồng Nai',
    short_name: 'Đồng Nai',
    place_type: 'Tỉnh',
    name_with_type: 'Đồng Nai',
  },
  {
    code: '82',
    name: 'Đồng Tháp',
    short_name: 'Đồng Tháp',
    place_type: 'Tỉnh',
    name_with_type: 'Đồng Tháp',
  },
  {
    code: '52',
    name: 'Gia Lai',
    short_name: 'Gia Lai',
    place_type: 'Tỉnh',
    name_with_type: 'Gia Lai',
  },
  {
    code: '42',
    name: 'Hà Tĩnh',
    short_name: 'Hà Tĩnh',
    place_type: 'Tỉnh',
    name_with_type: 'Hà Tĩnh',
  },
  {
    code: '33',
    name: 'Hưng Yên',
    short_name: 'Hưng Yên',
    place_type: 'Tỉnh',
    name_with_type: 'Hưng Yên',
  },
  {
    code: '56',
    name: 'Khánh Hòa',
    short_name: 'Khánh Hòa',
    place_type: 'Tỉnh',
    name_with_type: 'Khánh Hòa',
  },
  {
    code: '12',
    name: 'Lai Châu',
    short_name: 'Lai Châu',
    place_type: 'Tỉnh',
    name_with_type: 'Lai Châu',
  },
  {
    code: '20',
    name: 'Lạng Sơn',
    short_name: 'Lạng Sơn',
    place_type: 'Tỉnh',
    name_with_type: 'Lạng Sơn',
  },
  {
    code: '15',
    name: 'Lào Cai',
    short_name: 'Lào Cai',
    place_type: 'Tỉnh',
    name_with_type: 'Lào Cai',
  },
  {
    code: '68',
    name: 'Lâm Đồng',
    short_name: 'Lâm Đồng',
    place_type: 'Tỉnh',
    name_with_type: 'Lâm Đồng',
  },
  {
    code: '40',
    name: 'Nghệ An',
    short_name: 'Nghệ An',
    place_type: 'Tỉnh',
    name_with_type: 'Nghệ An',
  },
  {
    code: '37',
    name: 'Ninh Bình',
    short_name: 'Ninh Bình',
    place_type: 'Tỉnh',
    name_with_type: 'Ninh Bình',
  },
  {
    code: '25',
    name: 'Phú Thọ',
    short_name: 'Phú Thọ',
    place_type: 'Tỉnh',
    name_with_type: 'Phú Thọ',
  },
  {
    code: '51',
    name: 'Quảng Ngãi',
    short_name: 'Quảng Ngãi',
    place_type: 'Tỉnh',
    name_with_type: 'Quảng Ngãi',
  },
  {
    code: '22',
    name: 'Quảng Ninh',
    short_name: 'Quảng Ninh',
    place_type: 'Tỉnh',
    name_with_type: 'Quảng Ninh',
  },
  {
    code: '44',
    name: 'Quảng Trị',
    short_name: 'Quảng Trị',
    place_type: 'Tỉnh',
    name_with_type: 'Quảng Trị',
  },
  {
    code: '14',
    name: 'Sơn La',
    short_name: 'Sơn La',
    place_type: 'Tỉnh',
    name_with_type: 'Sơn La',
  },
  {
    code: '80',
    name: 'Tây Ninh',
    short_name: 'Tây Ninh',
    place_type: 'Tỉnh',
    name_with_type: 'Tây Ninh',
  },
  {
    code: '19',
    name: 'Thái Nguyên',
    short_name: 'Thái Nguyên',
    place_type: 'Tỉnh',
    name_with_type: 'Thái Nguyên',
  },
  {
    code: '38',
    name: 'Thanh Hóa',
    short_name: 'Thanh Hóa',
    place_type: 'Tỉnh',
    name_with_type: 'Thanh Hóa',
  },
  {
    code: '08',
    name: 'Tuyên Quang',
    short_name: 'Tuyên Quang',
    place_type: 'Tỉnh',
    name_with_type: 'Tuyên Quang',
  },
  {
    code: '86',
    name: 'Vĩnh Long',
    short_name: 'Vĩnh Long',
    place_type: 'Tỉnh',
    name_with_type: 'Vĩnh Long',
  },
] as const;

const PROVINCE_ALPHA_CODES: ReadonlyArray<readonly [string, string]> = [
  ['CTO', '92'],
  ['DNG', '48'],
  ['HNI', '01'],
  ['HPG', '31'],
  ['HCM', '79'],
  ['TTH', '46'],
  ['AGG', '91'],
  ['BNH', '24'],
  ['CMU', '96'],
  ['CBG', '04'],
  ['DLK', '66'],
  ['DBN', '11'],
  ['DNI', '75'],
  ['DTP', '82'],
  ['GLI', '52'],
  ['HTH', '42'],
  ['HYN', '33'],
  ['KHA', '56'],
  ['LCU', '12'],
  ['LSN', '20'],
  ['LCI', '15'],
  ['LDG', '68'],
  ['NAN', '40'],
  ['NBH', '37'],
  ['PTO', '25'],
  ['QNI', '51'],
  ['QNH', '22'],
  ['QTI', '44'],
  ['SLA', '14'],
  ['TNH', '80'],
  ['TNN', '19'],
  ['THA', '38'],
  ['TGQ', '08'],
  ['VLG', '86'],
];

const provinceByCodeMap = new Map<string, AdministrativeProvince>();
const provinceByNameMap = new Map<string, AdministrativeProvince>();

for (const province of ADMINISTRATIVE_PROVINCES) {
  provinceByCodeMap.set(province.code, province);
  provinceByNameMap.set(province.name_with_type, province);
  provinceByNameMap.set(province.name, province);
  provinceByNameMap.set(province.short_name, province);
}

for (const [alphaCode, numericCode] of PROVINCE_ALPHA_CODES) {
  const province = provinceByCodeMap.get(numericCode);
  if (province) {
    provinceByCodeMap.set(alphaCode, province);
  }
}

export function findProvinceByNameOrCode(value?: string | null): AdministrativeProvince | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return (
    provinceByNameMap.get(trimmed) ??
    provinceByCodeMap.get(trimmed) ??
    provinceByNameMap.get(stripAdministrativePrefix(trimmed)) ??
    null
  );
}

export function normalizeProvinceName(value?: string | null): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  return findProvinceByNameOrCode(trimmed)?.name_with_type ?? trimmed;
}

export function normalizeWardName(
  wardName: string | null | undefined,
  wards: readonly AdministrativeWard[],
): string {
  if (!wardName) return '';
  const trimmed = wardName.trim();
  if (!trimmed) return '';
  const matched =
    wards.find((ward) => ward.name_with_type === trimmed) ??
    wards.find((ward) => ward.name === trimmed);
  return matched ? matched.name_with_type : trimmed;
}

const EMPTY_WARDS: readonly AdministrativeWard[] = [];
let wardsLoadPromise: Promise<Map<string, readonly AdministrativeWard[]>> | null = null;
let cachedWardsMap: Map<string, readonly AdministrativeWard[]> | null = null;

function parseWardsByProvince(
  rawProvinces: readonly RawProvinceEntry[],
): Map<string, readonly AdministrativeWard[]> {
  const map = new Map<string, readonly AdministrativeWard[]>();
  for (const item of rawProvinces) {
    const wards: AdministrativeWard[] = (item.wards ?? [])
      .map((ward) => ({
        code: ward.ward_code,
        name: stripAdministrativePrefix(ward.name),
        name_with_type: ward.name,
        parent_code: ward.province_code,
      }))
      .sort((a, b) => {
        const typeDiff = getWardSortOrder(a.name_with_type) - getWardSortOrder(b.name_with_type);
        if (typeDiff !== 0) return typeDiff;
        return a.name.localeCompare(b.name, 'vi');
      });
    map.set(item.province_code, wards);
  }
  return map;
}

function loadAllWardsMap(): Promise<Map<string, readonly AdministrativeWard[]>> {
  if (cachedWardsMap) {
    return Promise.resolve(cachedWardsMap);
  }
  if (!wardsLoadPromise) {
    wardsLoadPromise = import('../../public/province_ward.json', { with: { type: 'json' } })
      .then((mod) => {
        const parsed = parseWardsByProvince((mod.default ?? mod) as unknown as RawProvinceEntry[]);
        cachedWardsMap = parsed;
        return parsed;
      })
      .catch((error) => {
        wardsLoadPromise = null;
        throw error;
      });
  }
  return wardsLoadPromise;
}

export async function loadWardsByProvince(
  provinceNameOrCode?: string | null,
): Promise<readonly AdministrativeWard[]> {
  const province = findProvinceByNameOrCode(provinceNameOrCode);
  if (!province) return EMPTY_WARDS;
  const map = await loadAllWardsMap();
  return map.get(province.code) ?? EMPTY_WARDS;
}

export function useAdministrativeWards(provinceNameOrCode?: string | null): {
  readonly wards: readonly AdministrativeWard[];
  readonly isLoading: boolean;
} {
  const province = findProvinceByNameOrCode(provinceNameOrCode);
  const provinceCode = province?.code ?? '';
  const syncWards = provinceCode ? cachedWardsMap?.get(provinceCode) : undefined;

  const [state, setState] = useState<{
    provinceCode: string;
    wards: readonly AdministrativeWard[];
    isLoading: boolean;
  }>({
    provinceCode: '',
    wards: EMPTY_WARDS,
    isLoading: false,
  });

  useEffect(() => {
    if (!provinceCode || cachedWardsMap) {
      return;
    }

    let cancelled = false;
    setState({ provinceCode, wards: EMPTY_WARDS, isLoading: true });

    void loadWardsByProvince(provinceCode)
      .then((loadedWards) => {
        if (cancelled) return;
        setState({ provinceCode, wards: loadedWards, isLoading: false });
      })
      .catch(() => {
        if (cancelled) return;
        setState({ provinceCode, wards: EMPTY_WARDS, isLoading: false });
      });

    return () => {
      cancelled = true;
    };
  }, [provinceCode]);

  if (!provinceCode) {
    return { wards: EMPTY_WARDS, isLoading: false };
  }

  if (syncWards) {
    return { wards: syncWards, isLoading: false };
  }

  if (state.provinceCode !== provinceCode) {
    return { wards: EMPTY_WARDS, isLoading: true };
  }

  return { wards: state.wards, isLoading: state.isLoading };
}

// shortcut: giữ tương thích tạm cho caller cũ trong #86, sẽ xóa ở #87 khi chuyển hết sang useAdministrativeWards.
export function useWardsByProvince(
  provinceNameOrCode?: string | null,
): readonly AdministrativeWard[] {
  return useAdministrativeWards(provinceNameOrCode).wards;
}
