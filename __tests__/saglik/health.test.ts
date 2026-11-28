/**
 * @jest-environment ./__tests__/yardimci/saatDilimiOrtami.js
 * @jest-environment-options {"tz": "Europe/Istanbul"}
 */
import {
  durationMinutes,
  latestValue,
  mergeRanges,
  recentWorkouts,
  sleepDayOf,
  sleepsForDay,
  stressLevel,
  summarizeMeasurements,
  summarizeSleep,
  summarizeStress,
  unionMinutes,
  type SleepSession,
  type SleepStageSpan,
  type Workout,
} from '../../src/domain/health';

/** İstanbul yerel saati → epoch ms (UTC+3, yaz saati yok). */
function at(day: string, clock: string): number {
  return new Date(`${day}T${clock}:00+03:00`).getTime();
}

function session(start: number, end: number, stages: SleepStageSpan[] = []): SleepSession {
  return { startMs: start, endMs: end, stages };
}

function span(stage: SleepStageSpan['stage'], start: number, end: number): SleepStageSpan {
  return { stage, startMs: start, endMs: end };
}

test('ön koşul: süreç İstanbul diliminde', () => {
  expect(new Date(at('2026-11-28', '12:00')).getHours()).toBe(12);
});

describe('summarizeMeasurements (nabız/SpO2/HRV min-ort-maks)', () => {
  test('boş dizi → null ("veri yok", 0 değil)', () => {
    expect(summarizeMeasurements([])).toBeNull();
  });

  test('tek değer', () => {
    expect(summarizeMeasurements([72])).toEqual({ min: 72, avg: 72, max: 72, count: 1 });
  });

  test('min/ort/maks elle: [60, 75, 90] → 60 / 75 / 90', () => {
    expect(summarizeMeasurements([60, 75, 90])).toEqual({ min: 60, avg: 75, max: 90, count: 3 });
  });

  test('0, negatif, NaN ve sonsuz "ölçülmedi" sayılır', () => {
    expect(summarizeMeasurements([0, -1, Number.NaN, Number.POSITIVE_INFINITY])).toBeNull();
    expect(summarizeMeasurements([60, 0, 80, Number.NaN, -1])).toEqual({ min: 60, avg: 70, max: 80, count: 2 });
  });

  test('200 bin örnek yığını taşırmaz', () => {
    const many = Array.from({ length: 200_000 }, (_, index) => 60 + (index % 41));
    const stats = summarizeMeasurements(many)!;
    expect(stats.min).toBe(60);
    expect(stats.max).toBe(100);
    expect(stats.count).toBe(200_000);
  });
});

describe('latestValue', () => {
  test('boş → null; en geç zamanlı değer; sınır anı hariç', () => {
    expect(latestValue([])).toBeNull();
    const values = [
      { timeMs: 30, value: 3 },
      { timeMs: 10, value: 1 },
      { timeMs: 20, value: 2 },
    ];
    expect(latestValue(values)).toEqual({ timeMs: 30, value: 3 });
    expect(latestValue(values, 30)).toEqual({ timeMs: 20, value: 2 });
    expect(latestValue(values, 10)).toBeNull();
  });
});

describe('uyku günü kuralı: uyanılan gün', () => {
  test('gece yarısını aşan uyku (28 Kas 23:40 – 29 Kas 07:10) 29 Kasım\'a yazılır, 28\'ine yazılmaz', () => {
    const night = session(at('2026-11-28', '23:40'), at('2026-11-29', '07:10'));
    expect(sleepDayOf(night)).toBe('2026-11-29');
    expect(sleepsForDay([night], '2026-11-29')).toEqual([night]);
    expect(sleepsForDay([night], '2026-11-28')).toEqual([]);
  });

  test('gece yarısından sonra başlayan uyku (01:30 – 08:00) aynı güne', () => {
    expect(sleepDayOf(session(at('2026-11-29', '01:30'), at('2026-11-29', '08:00')))).toBe('2026-11-29');
  });

  test('gündüz şekerlemesi bittiği güne; gece uykusuyla aynı günde toplanır', () => {
    const night = session(at('2026-11-28', '23:00'), at('2026-11-29', '07:00'));
    const nap = session(at('2026-11-29', '14:00'), at('2026-11-29', '14:40'));
    const nextNight = session(at('2026-11-29', '23:30'), at('2026-11-30', '06:30'));
    expect(sleepsForDay([night, nap, nextNight], '2026-11-29')).toEqual([night, nap]);
  });

  test('ay ve yıl sınırı', () => {
    expect(sleepDayOf(session(at('2026-12-31', '23:00'), at('2027-01-01', '07:00')))).toBe('2027-01-01');
    expect(sleepDayOf(session(at('2026-11-30', '22:00'), at('2026-12-01', '06:00')))).toBe('2026-12-01');
  });
});

describe('summarizeSleep', () => {
  test('oturum yok → null', () => {
    expect(summarizeSleep([])).toBeNull();
  });

  test('evreli gece: süreler evrelerden (uyanık evre uyku süresine girmez)', () => {
    // 23:00–07:00 (480 dk): derin 120, hafif 240, REM 90, uyanık 30
    const night = session(at('2026-11-28', '23:00'), at('2026-11-29', '07:00'), [
      span('deep', at('2026-11-28', '23:00'), at('2026-11-29', '01:00')),
      span('light', at('2026-11-29', '01:00'), at('2026-11-29', '05:00')),
      span('rem', at('2026-11-29', '05:00'), at('2026-11-29', '06:30')),
      span('awake', at('2026-11-29', '06:30'), at('2026-11-29', '07:00')),
    ]);
    const summary = summarizeSleep([night])!;
    expect(summary.inBedMinutes).toBe(480);
    expect(summary.asleepMinutes).toBe(450);
    expect(summary.stageMinutes).toEqual({ deep: 120, light: 240, rem: 90, asleep: 0, awake: 30, unknown: 0 });
    expect(summary.hasStages).toBe(true);
    expect(summary.sessionCount).toBe(1);
    expect(summary.startMs).toBe(at('2026-11-28', '23:00'));
    expect(summary.endMs).toBe(at('2026-11-29', '07:00'));
  });

  test('evresiz oturum: uyku süresi = oturum süresi, evre dökümü yok', () => {
    const summary = summarizeSleep([session(at('2026-11-28', '23:30'), at('2026-11-29', '06:45'))])!;
    expect(summary.asleepMinutes).toBe(435);
    expect(summary.inBedMinutes).toBe(435);
    expect(summary.hasStages).toBe(false);
  });

  test('evreli gece + evresiz şekerleme toplanır', () => {
    const night = session(at('2026-11-28', '23:00'), at('2026-11-29', '07:00'), [
      span('light', at('2026-11-28', '23:00'), at('2026-11-29', '06:00')),
      span('awake', at('2026-11-29', '06:00'), at('2026-11-29', '07:00')),
    ]);
    const nap = session(at('2026-11-29', '14:00'), at('2026-11-29', '14:30'));
    const summary = summarizeSleep([night, nap])!;
    expect(summary.asleepMinutes).toBe(420 + 30);
    expect(summary.inBedMinutes).toBe(480 + 30);
    expect(summary.sessionCount).toBe(2);
    expect(summary.endMs).toBe(at('2026-11-29', '14:30'));
  });

  // 3. tur ürün kararı (önceki beklenti "bilinmiyor uyku sayılmaz" idi): oturumun içindeki evre 0 (bilinmiyor) uyku
  // süresine SAYILIR, evre dağılımında "evre bilinmiyor" olarak ayrı durur.
  test('"uyku (evresiz)" ve oturum içindeki "bilinmiyor" evresi uyku sayılır; "bilinmiyor" dökümde ayrı durur [karar 3. tur]', () => {
    const night = session(at('2026-11-29', '00:00'), at('2026-11-29', '02:00'), [
      span('asleep', at('2026-11-29', '00:00'), at('2026-11-29', '01:00')),
      span('unknown', at('2026-11-29', '01:00'), at('2026-11-29', '02:00')),
    ]);
    const summary = summarizeSleep([night])!;
    expect(summary.asleepMinutes).toBe(120);
    expect(summary.stageMinutes.unknown).toBe(60);
    expect(summary.stageMinutes.asleep).toBe(60);
  });

  test('oturumun tamamı "bilinmiyor" evresiyle gelirse uyku 0 dk değil, oturum süresi [karar 3. tur]', () => {
    const night = session(at('2026-11-28', '23:00'), at('2026-11-29', '07:00'), [
      span('unknown', at('2026-11-28', '23:00'), at('2026-11-29', '07:00')),
    ]);
    const summary = summarizeSleep([night])!;
    expect(summary.asleepMinutes).toBe(480);
    expect(summary.stageMinutes.unknown).toBe(480);
    expect(summary.hasStages).toBe(true);
  });

  test('"uyanık" evresi (evre 1, 3, 7 → awake) uyku süresine girmez, yatakta süreye girer', () => {
    const night = session(at('2026-11-28', '23:00'), at('2026-11-29', '07:00'), [
      span('deep', at('2026-11-28', '23:00'), at('2026-11-29', '01:00')),
      span('awake', at('2026-11-29', '01:00'), at('2026-11-29', '01:30')),
      span('unknown', at('2026-11-29', '01:30'), at('2026-11-29', '07:00')),
    ]);
    const summary = summarizeSleep([night])!;
    expect(summary.asleepMinutes).toBe(120 + 330);
    expect(summary.inBedMinutes).toBe(480);
    expect(summary.stageMinutes.awake).toBe(30);
  });

  test('oturum dışına taşan evre dilimi oturum sınırına kırpılır', () => {
    const night = session(at('2026-11-29', '00:00'), at('2026-11-29', '06:00'), [
      span('light', at('2026-11-28', '22:00'), at('2026-11-29', '07:00')),
    ]);
    const summary = summarizeSleep([night])!;
    expect(summary.asleepMinutes).toBe(360);
    expect(summary.stageMinutes.light).toBe(360);
  });

  test('bitişi başlangıcından önce olan bozuk oturum negatif süre üretmez', () => {
    const broken = session(at('2026-11-29', '07:00'), at('2026-11-29', '06:00'));
    expect(durationMinutes(broken)).toBe(0);
    expect(summarizeSleep([broken])!.asleepMinutes).toBe(0);
  });

  // S2-04 (düzeldi, 3. tur): Health Connect yolunda iç içe / üst üste binen oturumlar eskiden iki kez sayılıyordu.
  // Karar: uyku toplamı aralıkların birleşimi.
  test('iç içe oturum (23:00–07:00 içinde 01:00–03:00) süreyi iki kez saymaz [S2-04]', () => {
    const outer = session(at('2026-11-28', '23:00'), at('2026-11-29', '07:00'));
    const inner = session(at('2026-11-29', '01:00'), at('2026-11-29', '03:00'));
    const summary = summarizeSleep([outer, inner])!;
    expect(summary.asleepMinutes).toBe(480);
    expect(summary.inBedMinutes).toBe(480);
  });

  test('üst üste binen oturumlar (23:00–07:00 ve 05:00–08:00) birleşik süre verir: 9 sa [S2-04]', () => {
    const first = session(at('2026-11-28', '23:00'), at('2026-11-29', '07:00'));
    const second = session(at('2026-11-29', '05:00'), at('2026-11-29', '08:00'));
    const summary = summarizeSleep([first, second])!;
    expect(summary.inBedMinutes).toBe(540);
    expect(summary.asleepMinutes).toBe(540);
    expect(summary.sessionCount).toBe(1);
  });

  test('iç içe evreli oturumlar: aynı dakikadaki evre bir kez sayılır', () => {
    const outer = session(at('2026-11-28', '23:00'), at('2026-11-29', '07:00'), [
      span('light', at('2026-11-28', '23:00'), at('2026-11-29', '07:00')),
    ]);
    const inner = session(at('2026-11-29', '01:00'), at('2026-11-29', '03:00'), [
      span('light', at('2026-11-29', '01:00'), at('2026-11-29', '03:00')),
    ]);
    const summary = summarizeSleep([outer, inner])!;
    expect(summary.asleepMinutes).toBe(480);
    expect(summary.stageMinutes.light).toBe(480);
    expect(summary.sessionCount).toBe(1);
  });

  test('ayrı gece + şekerleme iki oturum sayılır; bitişik oturumlar (07:00 bitiş, 07:00 başlangıç) tek', () => {
    const night = session(at('2026-11-28', '23:00'), at('2026-11-29', '07:00'));
    const nap = session(at('2026-11-29', '14:00'), at('2026-11-29', '14:30'));
    expect(summarizeSleep([night, nap])!.sessionCount).toBe(2);
    const continued = session(at('2026-11-29', '07:00'), at('2026-11-29', '08:00'));
    const summary = summarizeSleep([night, continued])!;
    expect(summary.sessionCount).toBe(1);
    expect(summary.inBedMinutes).toBe(540);
  });
});

describe('mergeRanges / unionMinutes (uyku toplamı = aralıkların birleşimi, karar 3. tur)', () => {
  const r = (startMin: number, endMin: number) => ({ startMs: startMin * 60_000, endMs: endMin * 60_000 });

  test('boş liste → boş, 0 dk', () => {
    expect(mergeRanges([])).toEqual([]);
    expect(unionMinutes([])).toBe(0);
  });

  test('iç içe: [0,480] + [120,240] → [0,480], 480 dk', () => {
    expect(mergeRanges([r(0, 480), r(120, 240)])).toEqual([r(0, 480)]);
    expect(unionMinutes([r(0, 480), r(120, 240)])).toBe(480);
  });

  test('kısmen binen: [0,480] + [360,540] → [0,540], 540 dk', () => {
    expect(mergeRanges([r(0, 480), r(360, 540)])).toEqual([r(0, 540)]);
    expect(unionMinutes([r(0, 480), r(360, 540)])).toBe(540);
  });

  test('bitişik: [0,60] + [60,120] → tek aralık [0,120]', () => {
    expect(mergeRanges([r(0, 60), r(60, 120)])).toEqual([r(0, 120)]);
  });

  test('ayrık: [0,60] + [61,120] → iki aralık, 119 dk', () => {
    expect(mergeRanges([r(0, 60), r(61, 120)])).toEqual([r(0, 60), r(61, 120)]);
    expect(unionMinutes([r(0, 60), r(61, 120)])).toBe(119);
  });

  test('sırasız girdi sıralanır: [300,400] + [0,100] + [50,150] → [0,150], [300,400]', () => {
    expect(mergeRanges([r(300, 400), r(0, 100), r(50, 150)])).toEqual([r(0, 150), r(300, 400)]);
    expect(unionMinutes([r(300, 400), r(0, 100), r(50, 150)])).toBe(250);
  });

  test('sıfır uzunluk ve ters aralık atılır, birleşimi bozmaz', () => {
    expect(mergeRanges([r(10, 10), r(50, 40)])).toEqual([]);
    expect(mergeRanges([r(0, 60), r(60, 60), r(30, 20)])).toEqual([r(0, 60)]);
    expect(unionMinutes([r(100, 100)])).toBe(0);
  });

  test('aynı aralık üç kez → bir kez sayılır; bir aralık ötekilerin hepsini kapsar', () => {
    expect(unionMinutes([r(0, 60), r(0, 60), r(0, 60)])).toBe(60);
    expect(unionMinutes([r(10, 20), r(30, 40), r(0, 100), r(50, 60)])).toBe(100);
  });

  test('girdi değiştirilmez', () => {
    const input = [r(60, 120), r(0, 90)];
    const copy = JSON.parse(JSON.stringify(input));
    mergeRanges(input);
    expect(input).toEqual(copy);
  });
});

describe('stres düzeyi (Gadgetbridge sınırları 1-29, 30-59, 60-79, 80+)', () => {
  test.each([
    [1, 'relaxed'],
    [29, 'relaxed'],
    [30, 'mild'],
    [59, 'mild'],
    [60, 'moderate'],
    [79, 'moderate'],
    [80, 'high'],
    [99, 'high'],
  ] as const)('%p → %p', (score, level) => {
    expect(stressLevel(score)).toBe(level);
  });

  test('summarizeStress: boş → null; ortalama, seviye ve en son ölçüm (bitişe göre)', () => {
    expect(summarizeStress([])).toBeNull();
    const samples = [
      { startMs: 0, endMs: 3000, score: 20 },
      { startMs: 0, endMs: 9000, score: 70 },
      { startMs: 0, endMs: 6000, score: 45 },
    ];
    const summary = summarizeStress(samples)!;
    expect(summary.stats).toEqual({ min: 20, avg: 45, max: 70, count: 3 });
    expect(summary.level).toBe('mild');
    expect(summary.latest).toEqual({ startMs: 0, endMs: 9000, score: 70 });
  });
});

describe('son antrenmanlar', () => {
  const workout = (startMs: number, exerciseType = 79): Workout => ({ startMs, endMs: startMs + 1000, exerciseType, title: null });

  test('en yenisi başta, sınır anında başlayan hariç, en çok N tane; girdi değişmez', () => {
    const list = [workout(10), workout(50), workout(30), workout(40), workout(20), workout(60)];
    const copy = [...list];
    expect(recentWorkouts(list, 60, 3).map((item) => item.startMs)).toEqual([50, 40, 30]);
    expect(list).toEqual(copy);
  });

  test('boş liste ve limit 0', () => {
    expect(recentWorkouts([], 100, 5)).toEqual([]);
    expect(recentWorkouts([workout(1)], 100, 0)).toEqual([]);
  });
});
