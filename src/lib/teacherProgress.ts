import { hasHarianAndTugas, parseOptionalScore } from './katrolKelas.ts';

export interface GuruProgressInput {
  id: string;
  nama?: string;
  username?: string;
  nip?: string;
  mengajar?: Array<{ id_kelas?: string; id_mapel?: string }>;
}

export interface KelasProgressInput {
  id: string;
  nama?: string;
  tingkat?: string;
}

export interface MapelProgressInput {
  id: string;
  nama?: string;
}

export interface SiswaProgressInput {
  id: string;
  nama?: string;
  nis?: string;
  username?: string;
  id_kelas?: string;
}

export interface CpProgressInput {
  id: string;
  id_kelas?: string;
  id_mapel?: string;
  capaian_pembelajaran?: string;
  deskripsi?: string;
}

export interface UjianProgressInput {
  id: string;
  judul?: string;
  id_kelas?: string;
  id_mapel?: string;
  status?: string;
}

export interface NilaiProgressInput {
  id: string;
  id_ujian?: string;
  id_siswa?: string;
  nilai_asli?: unknown;
  nilai_harian?: unknown;
  nilai_tugas?: unknown;
  nilai_katrol?: unknown;
  status?: string;
  status_koreksi?: string;
}

export type StudentGradingStatus =
  | 'selesai'
  | 'perlu_koreksi_essay'
  | 'belum_harian_tugas'
  | 'belum_proses_akhir'
  | 'belum_ada_nilai';

export interface StudentProgressItem {
  id_siswa: string;
  nama_siswa: string;
  nis: string;
  status: StudentGradingStatus;
  label: string;
  nilai_asli: number | null;
  nilai_harian: number | null;
  nilai_tugas: number | null;
  nilai_katrol: number | null;
  judul_ujian: string;
}

export interface ClassSubjectProgressItem {
  key: string;
  id_kelas: string;
  nama_kelas: string;
  id_mapel: string;
  nama_mapel: string;
  tpDone: boolean;
  tpCount: number;
  tpTitles: string[];
  hasUjian: boolean;
  ujianTitles: string[];
  totalStudents: number;
  gradedStudents: number;
  penilaianPercent: number;
  penilaianDone: boolean;
  pairPercent: number;
  status: 'selesai' | 'proses' | 'belum';
  students: StudentProgressItem[];
  pendingCounts: {
    perluKoreksiEssay: number;
    belumHarianTugas: number;
    belumProsesAkhir: number;
    belumAdaNilai: number;
  };
}

export type TeacherProgressStatus =
  | 'selesai'
  | 'proses'
  | 'belum'
  | 'belum_diatur';

export interface TeacherProgressSummary {
  id_guru: string;
  nama: string;
  username: string;
  nip: string;
  hasAssignments: boolean;
  status: TeacherProgressStatus;
  totalAssignments: number;
  completedTpAssignments: number;
  tpPercent: number;
  totalStudentSlots: number;
  gradedStudentSlots: number;
  penilaianPercent: number;
  overallPercent: number;
  assignments: ClassSubjectProgressItem[];
  allTpDone: boolean;
  allPenilaianDone: boolean;
}

export interface ProgressDataset {
  kelasList: KelasProgressInput[];
  mapelList: MapelProgressInput[];
  siswaList: SiswaProgressInput[];
  cpList: CpProgressInput[];
  ujianList: UjianProgressInput[];
  nilaiList: NilaiProgressInput[];
}

function toSafePercent(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  const raw = (numerator / denominator) * 100;
  if (raw >= 100) return 100;
  return Math.max(0, Math.floor(raw));
}

function isEssayPending(record: NilaiProgressInput): boolean {
  const status = String(record.status_koreksi ?? '').trim().toLowerCase();
  if (!status) return false;
  return status.includes('belum') || status.includes('perlu');
}

function matchNilaiForStudent(
  nilaiList: NilaiProgressInput[],
  student: SiswaProgressInput,
  relevantUjianIds: Set<string>
): NilaiProgressInput[] {
  const ids = new Set(
    [student.id, student.nis, student.username]
      .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
      .map((v) => String(v))
  );
  return nilaiList.filter(
    (n) =>
      relevantUjianIds.has(String(n.id_ujian ?? '')) &&
      ids.has(String(n.id_siswa ?? ''))
  );
}

function evaluateSingleNilai(
  record: NilaiProgressInput,
  examTitle: string,
  student: SiswaProgressInput
): StudentProgressItem {
  const nilaiAsli = parseOptionalScore(record.nilai_asli);
  const nilaiHarian = parseOptionalScore(record.nilai_harian);
  const nilaiTugas = parseOptionalScore(record.nilai_tugas);
  const nilaiKatrol = parseOptionalScore(record.nilai_katrol);

  const base = {
    id_siswa: student.id,
    nama_siswa: String(student.nama || student.username || student.id),
    nis: String(student.nis || ''),
    nilai_asli: nilaiAsli,
    nilai_harian: nilaiHarian,
    nilai_tugas: nilaiTugas,
    nilai_katrol: nilaiKatrol,
    judul_ujian: examTitle,
  };

  if (isEssayPending(record)) {
    return {
      ...base,
      status: 'perlu_koreksi_essay',
      label: 'Perlu Koreksi Essay',
    };
  }

  if (!hasHarianAndTugas(record)) {
    return {
      ...base,
      status: 'belum_harian_tugas',
      label: 'Belum Input Harian / Tugas',
    };
  }

  if (nilaiKatrol === null) {
    return {
      ...base,
      status: 'belum_proses_akhir',
      label: 'Belum Proses Nilai Akhir',
    };
  }

  return {
    ...base,
    status: 'selesai',
    label: 'Selesai Dinilai',
  };
}

function expandAssignments(
  mengajar: GuruProgressInput['mengajar'],
  kelasList: KelasProgressInput[],
  mapelList: MapelProgressInput[]
): Array<{ id_kelas: string; id_mapel: string }> {
  if (!Array.isArray(mengajar) || mengajar.length === 0) return [];

  const seen = new Set<string>();
  const result: Array<{ id_kelas: string; id_mapel: string }> = [];

  for (const item of mengajar) {
    const rawKelas = String(item?.id_kelas ?? '').trim();
    const rawMapel = String(item?.id_mapel ?? '').trim();
    if (!rawKelas || !rawMapel) continue;

    const targetKelas =
      rawKelas === 'ALL'
        ? kelasList.map((k) => String(k.id)).filter(Boolean)
        : [rawKelas];
    const targetMapel =
      rawMapel === 'ALL'
        ? mapelList.map((m) => String(m.id)).filter(Boolean)
        : [rawMapel];

    for (const kId of targetKelas) {
      for (const mId of targetMapel) {
        const key = `${kId}::${mId}`;
        if (!seen.has(key)) {
          seen.add(key);
          result.push({ id_kelas: kId, id_mapel: mId });
        }
      }
    }
  }

  return result;
}

export function calculateTeacherProgress(
  guru: GuruProgressInput,
  dataset: ProgressDataset
): TeacherProgressSummary {
  const { kelasList, mapelList, siswaList, cpList, ujianList, nilaiList } = dataset;

  const kelasNameMap = new Map(kelasList.map((k) => [String(k.id), String(k.nama || k.id)]));
  const mapelNameMap = new Map(mapelList.map((m) => [String(m.id), String(m.nama || m.id)]));
  const ujianTitleMap = new Map(ujianList.map((u) => [String(u.id), String(u.judul || u.id)]));

  const pairs = expandAssignments(guru.mengajar, kelasList, mapelList);

  if (pairs.length === 0) {
    return {
      id_guru: String(guru.id),
      nama: String(guru.nama || guru.username || guru.id),
      username: String(guru.username || ''),
      nip: String(guru.nip || ''),
      hasAssignments: false,
      status: 'belum_diatur',
      totalAssignments: 0,
      completedTpAssignments: 0,
      tpPercent: 0,
      totalStudentSlots: 0,
      gradedStudentSlots: 0,
      penilaianPercent: 0,
      overallPercent: 0,
      assignments: [],
      allTpDone: false,
      allPenilaianDone: false,
    };
  }

  const assignments: ClassSubjectProgressItem[] = pairs.map(({ id_kelas, id_mapel }) => {
    const nama_kelas = kelasNameMap.get(id_kelas) || id_kelas;
    const nama_mapel = mapelNameMap.get(id_mapel) || id_mapel;

    const matchingCps = cpList.filter((cp) => {
      const cpKelas = String(cp.id_kelas ?? '').trim();
      const cpMapel = String(cp.id_mapel ?? '').trim();
      const kelasOk = cpKelas === id_kelas || cpKelas === 'ALL';
      const mapelOk = cpMapel === id_mapel || cpMapel === 'ALL';
      const hasContent =
        String(cp.capaian_pembelajaran ?? '').trim() !== '' ||
        String(cp.deskripsi ?? '').trim() !== '';
      return kelasOk && mapelOk && hasContent;
    });

    const tpTitles = matchingCps
      .map((cp) => String(cp.capaian_pembelajaran || cp.deskripsi || '').trim())
      .filter(Boolean);
    const tpDone = matchingCps.length > 0;

    const classStudents = siswaList
      .filter((s) => String(s.id_kelas ?? '') === id_kelas)
      .sort((a, b) =>
        String(a.nama || a.id).localeCompare(String(b.nama || b.id), 'id', { numeric: true })
      );

    const relevantExams = ujianList.filter((u) => {
      const uMapel = String(u.id_mapel ?? '');
      const uKelas = String(u.id_kelas ?? '');
      return uMapel === id_mapel && (uKelas === 'ALL' || uKelas === id_kelas);
    });
    const relevantExamIds = new Set(relevantExams.map((u) => String(u.id)));
    const ujianTitles = relevantExams.map((u) => String(u.judul || u.id));

    const pendingCounts = {
      perluKoreksiEssay: 0,
      belumHarianTugas: 0,
      belumProsesAkhir: 0,
      belumAdaNilai: 0,
    };

    const students: StudentProgressItem[] = classStudents.map((student) => {
      if (relevantExamIds.size === 0) {
        pendingCounts.belumAdaNilai += 1;
        return {
          id_siswa: student.id,
          nama_siswa: String(student.nama || student.username || student.id),
          nis: String(student.nis || ''),
          status: 'belum_ada_nilai',
          label: 'Belum Ada Ujian / Nilai',
          nilai_asli: null,
          nilai_harian: null,
          nilai_tugas: null,
          nilai_katrol: null,
          judul_ujian: '',
        };
      }

      const records = matchNilaiForStudent(nilaiList, student, relevantExamIds);
      if (records.length === 0) {
        pendingCounts.belumAdaNilai += 1;
        return {
          id_siswa: student.id,
          nama_siswa: String(student.nama || student.username || student.id),
          nis: String(student.nis || ''),
          status: 'belum_ada_nilai',
          label: 'Belum Ada Nilai / Belum Ujian',
          nilai_asli: null,
          nilai_harian: null,
          nilai_tugas: null,
          nilai_katrol: null,
          judul_ujian: ujianTitles.join(', '),
        };
      }

      const evaluated = records.map((rec) =>
        evaluateSingleNilai(rec, ujianTitleMap.get(String(rec.id_ujian ?? '')) || '', student)
      );

      const firstIncomplete = evaluated.find((e) => e.status !== 'selesai');
      if (firstIncomplete) {
        if (firstIncomplete.status === 'perlu_koreksi_essay') pendingCounts.perluKoreksiEssay += 1;
        else if (firstIncomplete.status === 'belum_harian_tugas') pendingCounts.belumHarianTugas += 1;
        else if (firstIncomplete.status === 'belum_proses_akhir') pendingCounts.belumProsesAkhir += 1;
        return firstIncomplete;
      }

      return evaluated[0];
    });

    const totalStudents = classStudents.length;
    const gradedStudents = students.filter((s) => s.status === 'selesai').length;
    const penilaianPercent = toSafePercent(gradedStudents, totalStudents);
    const penilaianDone = totalStudents > 0 && gradedStudents === totalStudents;

    const tpRatio = tpDone ? 1 : 0;
    const penilaianRatio = totalStudents > 0 ? gradedStudents / totalStudents : 0;
    const rawPair = ((tpRatio + penilaianRatio) / 2) * 100;
    const pairPercent = tpDone && penilaianDone ? 100 : Math.floor(rawPair);

    const status: ClassSubjectProgressItem['status'] =
      tpDone && penilaianDone
        ? 'selesai'
        : tpDone || gradedStudents > 0
        ? 'proses'
        : 'belum';

    return {
      key: `${id_kelas}::${id_mapel}`,
      id_kelas,
      nama_kelas,
      id_mapel,
      nama_mapel,
      tpDone,
      tpCount: matchingCps.length,
      tpTitles,
      hasUjian: relevantExams.length > 0,
      ujianTitles,
      totalStudents,
      gradedStudents,
      penilaianPercent,
      penilaianDone,
      pairPercent,
      status,
      students,
      pendingCounts,
    };
  });

  assignments.sort((a, b) => {
    const kCmp = a.nama_kelas.localeCompare(b.nama_kelas, 'id', { numeric: true });
    if (kCmp !== 0) return kCmp;
    return a.nama_mapel.localeCompare(b.nama_mapel, 'id', { numeric: true });
  });

  const totalAssignments = assignments.length;
  const completedTpAssignments = assignments.filter((a) => a.tpDone).length;
  const tpPercent = toSafePercent(completedTpAssignments, totalAssignments);

  const totalStudentSlots = assignments.reduce((sum, a) => sum + a.totalStudents, 0);
  const gradedStudentSlots = assignments.reduce((sum, a) => sum + a.gradedStudents, 0);
  const penilaianPercent = toSafePercent(gradedStudentSlots, totalStudentSlots);

  const allTpDone = completedTpAssignments === totalAssignments;
  const allPenilaianDone =
    totalStudentSlots > 0 &&
    assignments.every((a) => a.penilaianDone);

  const tpRatio = totalAssignments > 0 ? completedTpAssignments / totalAssignments : 0;
  const penilaianRatio = totalStudentSlots > 0 ? gradedStudentSlots / totalStudentSlots : 0;
  const rawOverall = ((tpRatio + penilaianRatio) / 2) * 100;
  const overallPercent = allTpDone && allPenilaianDone ? 100 : Math.floor(rawOverall);

  const status: TeacherProgressStatus =
    allTpDone && allPenilaianDone
      ? 'selesai'
      : completedTpAssignments > 0 || gradedStudentSlots > 0
      ? 'proses'
      : 'belum';

  return {
    id_guru: String(guru.id),
    nama: String(guru.nama || guru.username || guru.id),
    username: String(guru.username || ''),
    nip: String(guru.nip || ''),
    hasAssignments: true,
    status,
    totalAssignments,
    completedTpAssignments,
    tpPercent,
    totalStudentSlots,
    gradedStudentSlots,
    penilaianPercent,
    overallPercent,
    assignments,
    allTpDone,
    allPenilaianDone,
  };
}

export function calculateAllTeachersProgress(
  guruList: GuruProgressInput[],
  dataset: ProgressDataset
): TeacherProgressSummary[] {
  return guruList
    .map((guru) => calculateTeacherProgress(guru, dataset))
    .sort((a, b) => {
      if (b.overallPercent !== a.overallPercent) return b.overallPercent - a.overallPercent;
      return a.nama.localeCompare(b.nama, 'id', { numeric: true });
    });
}
