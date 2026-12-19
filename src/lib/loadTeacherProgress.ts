import { collection, getDocs } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  calculateAllTeachersProgress,
  calculateTeacherProgress,
  type GuruProgressInput,
  type ProgressDataset,
  type TeacherProgressSummary,
} from './teacherProgress';

async function fetchCollectionDocs<T>(colName: string): Promise<T[]> {
  try {
    const snap = await getDocs(collection(db, colName));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
    return [];
  }
}

export async function loadProgressDataset(): Promise<{
  guruList: GuruProgressInput[];
  dataset: ProgressDataset;
}> {
  const [guruList, kelasList, mapelList, siswaList, cpList, ujianList, nilaiList] =
    await Promise.all([
      fetchCollectionDocs<GuruProgressInput>('guru'),
      fetchCollectionDocs<ProgressDataset['kelasList'][number]>('kelas'),
      fetchCollectionDocs<ProgressDataset['mapelList'][number]>('mapel'),
      fetchCollectionDocs<ProgressDataset['siswaList'][number]>('siswa'),
      fetchCollectionDocs<ProgressDataset['cpList'][number]>('capaian_pembelajaran'),
      fetchCollectionDocs<ProgressDataset['ujianList'][number]>('ujian'),
      fetchCollectionDocs<ProgressDataset['nilaiList'][number]>('nilai'),
    ]);

  return {
    guruList,
    dataset: {
      kelasList,
      mapelList,
      siswaList,
      cpList,
      ujianList,
      nilaiList,
    },
  };
}

export async function loadSingleTeacherProgress(
  teacher: GuruProgressInput
): Promise<TeacherProgressSummary> {
  const { guruList, dataset } = await loadProgressDataset();
  const freshTeacher =
    guruList.find(
      (g) =>
        String(g.id) === String(teacher.id) ||
        (teacher.username && String(g.username) === String(teacher.username))
    ) || teacher;
  return calculateTeacherProgress(freshTeacher, dataset);
}

export async function loadAllTeachersProgress(): Promise<TeacherProgressSummary[]> {
  const { guruList, dataset } = await loadProgressDataset();
  return calculateAllTeachersProgress(guruList, dataset);
}
