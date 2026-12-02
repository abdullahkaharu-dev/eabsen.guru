import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateTeacherRecap,
  computePeriodDateRange,
  enumerateDatesInRange,
  evaluateCheckInStatus,
  getWitaDateTimeParts,
  resolveEffectiveSchedule,
} from './attendance-rules';

test('getWitaDateTimeParts converts UTC timestamp to Asia/Makassar (UTC+8)', () => {
  // 2026-12-01T23:30:00Z => 2026-12-02 07:30:00 WITA
  const dt = new Date('2026-12-01T23:30:00Z');
  const parts = getWitaDateTimeParts(dt);
  assert.equal(parts.dateStr, '2026-12-02');
  assert.equal(parts.timeStr, '07:30:00');
  assert.equal(parts.hhmm, '07:30');
  assert.equal(parts.dayOfWeek, 3); // Wednesday
});

test('evaluateCheckInStatus respects tolerance and computes late minutes', () => {
  const schedule = { checkInTime: '07:00', lateToleranceMinutes: 15 };

  assert.deepEqual(evaluateCheckInStatus('06:55:12', schedule), {
    status: 'HADIR',
    lateMinutes: 0,
  });

  // Exactly at tolerance boundary (07:15:59 -> minute 07:15) is still HADIR
  assert.deepEqual(evaluateCheckInStatus('07:15:40', schedule), {
    status: 'HADIR',
    lateMinutes: 0,
  });

  // 07:16 is past 07:00 + 15m tolerance -> TERLAMBAT by 16 mins from 07:00
  assert.deepEqual(evaluateCheckInStatus('07:16:00', schedule), {
    status: 'TERLAMBAT',
    lateMinutes: 16,
  });
});

test('resolveEffectiveSchedule applies holidays and special schedules', () => {
  const base = {
    checkInTime: '07:00',
    lateToleranceMinutes: 15,
    checkOutTime: '14:00',
    workDays: '1,2,3,4,5,6',
  };
  const specials = [
    {
      startDate: '2026-12-25',
      endDate: '2026-12-26',
      title: 'Libur Nasional',
      type: 'holiday',
    },
    {
      startDate: '2026-12-10',
      endDate: '2026-12-12',
      title: 'Jadwal Ujian Semester',
      type: 'special_schedule',
      customCheckIn: '07:30',
      customCheckOut: '12:00',
      customToleranceMinutes: 10,
    },
  ];

  // Sunday 2026-12-06 is non-working day
  const sunday = resolveEffectiveSchedule('2026-12-06', base, specials);
  assert.equal(sunday.isWorkingDay, false);
  assert.equal(sunday.isHoliday, false);

  // Holiday 2026-12-25
  const holiday = resolveEffectiveSchedule('2026-12-25', base, specials);
  assert.equal(holiday.isWorkingDay, false);
  assert.equal(holiday.isHoliday, true);
  assert.equal(holiday.holidayTitle, 'Libur Nasional');

  // Special schedule 2026-12-11
  const special = resolveEffectiveSchedule('2026-12-11', base, specials);
  assert.equal(special.isWorkingDay, true);
  assert.equal(special.checkInTime, '07:30');
  assert.equal(special.checkOutTime, '12:00');
  assert.equal(special.lateToleranceMinutes, 10);
  assert.equal(special.specialTitle, 'Jadwal Ujian Semester');
});

test('enumerateDatesInRange and computePeriodDateRange produce accurate ranges', () => {
  assert.deepEqual(enumerateDatesInRange('2026-12-01', '2026-12-03'), [
    '2026-12-01',
    '2026-12-02',
    '2026-12-03',
  ]);

  const weekly = computePeriodDateRange('weekly', '2026-12-02');
  assert.equal(weekly.startDate, '2026-11-30');
  assert.equal(weekly.endDate, '2026-12-06');

  const monthly = computePeriodDateRange('monthly', '2026-02-15');
  assert.equal(monthly.startDate, '2026-02-01');
  assert.equal(monthly.endDate, '2026-02-28');

  const ganjil = computePeriodDateRange('semester', '2026-12-02', 'Ganjil');
  assert.equal(ganjil.startDate, '2026-07-01');
  assert.equal(ganjil.endDate, '2026-12-31');
});

test('aggregateTeacherRecap tallies statuses and attendance rates correctly', () => {
  const teachers = [
    { id: 1, fullName: 'Ustadz Ahmad', nip: '19800101', position: 'Guru Kelas' },
    { id: 2, fullName: 'Ustadzah Siti', nip: '19850202', position: 'Guru PAI' },
  ];
  const records = [
    { userId: 1, date: '2026-12-01', status: 'HADIR', lateMinutes: 0 },
    { userId: 1, date: '2026-12-02', status: 'TERLAMBAT', lateMinutes: 18 },
    { userId: 2, date: '2026-12-01', status: 'SAKIT', lateMinutes: 0 },
    { userId: 2, date: '2026-12-02', status: 'DINAS LUAR', lateMinutes: 0 },
  ];

  const recap = aggregateTeacherRecap(teachers, records, 2);
  assert.equal(recap[0].hadir, 1);
  assert.equal(recap[0].terlambat, 1);
  assert.equal(recap[0].totalLateMinutes, 18);
  assert.equal(recap[0].totalEffectivePresent, 2);
  assert.equal(recap[0].attendanceRatePercent, 100);

  assert.equal(recap[1].sakit, 1);
  assert.equal(recap[1].dinasLuar, 1);
  assert.equal(recap[1].totalEffectivePresent, 1);
  assert.equal(recap[1].attendanceRatePercent, 50);
});
