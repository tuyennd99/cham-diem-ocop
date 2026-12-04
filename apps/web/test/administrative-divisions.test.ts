import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ADMINISTRATIVE_PROVINCES,
  findProvinceByNameOrCode,
  loadWardsByProvince,
  normalizeProvinceName,
  normalizeWardName,
} from '../src/lib/administrative-divisions';

describe('administrative divisions module (#86)', () => {
  it('lists all 34 provinces with centrally governed cities before provinces', () => {
    assert.equal(ADMINISTRATIVE_PROVINCES.length, 34);
    const cities = ADMINISTRATIVE_PROVINCES.slice(0, 6);
    const provinces = ADMINISTRATIVE_PROVINCES.slice(6);

    assert.ok(cities.every((item) => /^Thành phố/i.test(item.place_type)));
    assert.ok(provinces.every((item) => item.place_type === 'Tỉnh'));
    assert.equal(cities[0]?.name_with_type, 'Thành phố Cần Thơ');
    assert.equal(cities[2]?.name_with_type, 'Thành phố Hà Nội');
    assert.equal(provinces[0]?.name_with_type, 'An Giang');
    assert.equal(provinces.at(-1)?.name_with_type, 'Vĩnh Long');
  });

  it('finds provinces by short name, name_with_type, prefixed legacy name, numeric code, and alpha code', () => {
    const hanoi = findProvinceByNameOrCode('Thành phố Hà Nội');
    assert.ok(hanoi);
    assert.equal(hanoi.code, '01');
    assert.equal(findProvinceByNameOrCode('Hà Nội')?.code, '01');
    assert.equal(findProvinceByNameOrCode('  01  ')?.name_with_type, 'Thành phố Hà Nội');
    assert.equal(findProvinceByNameOrCode('HNI')?.name_with_type, 'Thành phố Hà Nội');

    const thaiNguyen = findProvinceByNameOrCode('Tỉnh Thái Nguyên');
    assert.ok(thaiNguyen);
    assert.equal(thaiNguyen.code, '19');
    assert.equal(thaiNguyen.name_with_type, 'Thái Nguyên');

    assert.equal(findProvinceByNameOrCode(''), null);
    assert.equal(findProvinceByNameOrCode('Không tồn tại'), null);
  });

  it('normalizes province and ward names to name_with_type while preserving unknown values', () => {
    assert.equal(normalizeProvinceName('Hà Nội'), 'Thành phố Hà Nội');
    assert.equal(normalizeProvinceName('01'), 'Thành phố Hà Nội');
    assert.equal(normalizeProvinceName('Tỉnh Thái Nguyên'), 'Thái Nguyên');
    assert.equal(normalizeProvinceName('  Tỉnh Cũ  '), 'Tỉnh Cũ');
    assert.equal(normalizeProvinceName('   '), '');

    const sampleWards = [
      { code: '00004', name: 'Ba Đình', name_with_type: 'Phường Ba Đình', parent_code: '01' },
      { code: '19001', name: 'Tân Cương', name_with_type: 'Xã Tân Cương', parent_code: '19' },
    ] as const;

    assert.equal(normalizeWardName('Ba Đình', sampleWards), 'Phường Ba Đình');
    assert.equal(normalizeWardName('Phường Ba Đình', sampleWards), 'Phường Ba Đình');
    assert.equal(normalizeWardName('Xã Khác', sampleWards), 'Xã Khác');
    assert.equal(normalizeWardName(null, sampleWards), '');
  });

  it('lazy-loads wards by province and caches parsed results across calls', async () => {
    assert.deepEqual(await loadWardsByProvince(''), []);
    assert.deepEqual(await loadWardsByProvince('Không tồn tại'), []);

    const hanoiWardsFirst = await loadWardsByProvince('Hà Nội');
    const hanoiWardsSecond = await loadWardsByProvince('Thành phố Hà Nội');

    assert.ok(hanoiWardsFirst.length > 0);
    assert.equal(hanoiWardsFirst, hanoiWardsSecond);

    const baDinh = hanoiWardsFirst.find((ward) => ward.code === '00004');
    assert.deepEqual(baDinh, {
      code: '00004',
      name: 'Ba Đình',
      name_with_type: 'Phường Ba Đình',
      parent_code: '01',
    });

    const firstWardIndex = hanoiWardsFirst.findIndex((ward) => /^Xã\s+/i.test(ward.name_with_type));
    const lastPhuongIndex = hanoiWardsFirst.reduce(
      (acc, ward, idx) => (/^Phường\s+/i.test(ward.name_with_type) ? idx : acc),
      -1,
    );
    assert.ok(lastPhuongIndex >= 0 && firstWardIndex > lastPhuongIndex);
  });
});
