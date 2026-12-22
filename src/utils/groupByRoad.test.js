import { describe, it, expect } from 'vitest';
import { groupByRoadSpecies } from './groupByRoad.js';
import { getAllergenInfos } from '../data/allergenDatabase.js';
import { normalizeStreetTree } from '../services/normalizers.js';

const LAT_STEP_50M = 50 / 111000;

function tree(index, overrides = {}) {
  return {
    id: `t${index}`,
    sourceType: 'seoulTree',
    city: '서울특별시',
    district: '중구',
    roadName: '세종대로',
    species: '은행나무',
    speciesList: ['은행나무'],
    treeCount: 1,
    plantCount: 1,
    latitude: 37.5 + index * LAT_STEP_50M,
    longitude: 127,
    ...overrides,
  };
}

function road(index, pltngCo, sttreeKnd = '은행나무') {
  return normalizeStreetTree({
    insttNm: '충청북도 충주시',
    sttreeStretNm: '충원대로',
    sttreeKnd,
    pltngCo,
    startLatitude: String(37 + index * LAT_STEP_50M),
    startLongitude: '127.9',
  });
}

const maxLevel = (names) =>
  Math.max(...getAllergenInfos(names).map(({ info }) => info?.level ?? 0));

describe('groupByRoadSpecies', () => {
  it('개별 가로수 구간의 그루수는 나무 수와 같다', () => {
    const { polylines, markers } = groupByRoadSpecies([tree(0), tree(1), tree(2)]);
    expect(polylines).toHaveLength(1);
    expect(polylines[0].count).toBe(3);
    expect(markers).toEqual([]);
  });

  it('노선 레코드로 묶인 구간은 각 노선의 식재본수를 합산한다', () => {
    const { polylines } = groupByRoadSpecies([road(0, '2470'), road(1, '30'), road(2, '')]);
    expect(polylines).toHaveLength(1);
    expect(polylines[0].count).toBe(2500);
  });

  it('복수 수종 구간은 분해된 수종 목록을 유지해 가장 높은 등급으로 판정된다', () => {
    const species = '은행나무+느티나무+소나무+플라타너스';
    const items = [road(0, '1', species), road(1, '1', species), road(2, '1', species)];
    const [polyline] = groupByRoadSpecies(items).polylines;

    expect(polyline.species).toBe(species);
    expect(polyline.speciesList).toEqual(items[0].speciesList);
    expect(polyline.speciesList).toHaveLength(4);
    expect(maxLevel([species])).toBe(2);
    expect(maxLevel(polyline.speciesList)).toBe(3);
  });

  it('세 그루 미만이거나 도로명·수종이 없으면 개별 마커로 남긴다', () => {
    const items = [tree(0), tree(1), tree(2, { roadName: '' }), tree(3, { species: '' })];
    const { polylines, markers } = groupByRoadSpecies(items);
    expect(polylines).toEqual([]);
    expect(markers.map((m) => m.id).sort()).toEqual(['t0', 't1', 't2', 't3']);
  });

  it('80m를 넘는 간격에서 구간을 나누고 그루수를 구간별로 센다', () => {
    const items = [0, 1, 2, 10, 11, 12, 13].map((i) => tree(i));
    const { polylines } = groupByRoadSpecies(items);
    expect(polylines.map((p) => p.count).sort()).toEqual([3, 4]);
  });
});
