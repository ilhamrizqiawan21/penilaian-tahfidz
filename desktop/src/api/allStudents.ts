import { students_list } from './client';
import type { StudentFilter, StudentListItem } from './types';
import { collectPages } from '../lib/pages';

const STUDENTS_PER_PAGE = 200;

/** Semua santri yang cocok dengan filter, untuk pilihan yang tidak boleh terpotong. */
export function loadAllStudents(filter: Omit<StudentFilter, 'cursor' | 'limit'>): Promise<StudentListItem[]> {
    return collectPages((cursor) => students_list({ ...filter, cursor, limit: STUDENTS_PER_PAGE }));
}
