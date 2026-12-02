import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, vi } from 'vitest';
import { of, throwError } from 'rxjs';
import { StudentService } from '../student.service';
import {
  StudentFilter,
  StudentResponse,
  UpdateStudentRequest,
} from '../student.models';
import { StudentList } from './student-list';

describe('StudentList', () => {
  let component: StudentList;
  let fixture: ComponentFixture<StudentList>;
  let studentService: {
    getStudents: ReturnType<typeof vi.fn>;
    getStudentById: ReturnType<typeof vi.fn>;
    approveStudent: ReturnType<typeof vi.fn>;
    rejectStudent: ReturnType<typeof vi.fn>;
    updateStudent: ReturnType<typeof vi.fn>;
    deleteStudent: ReturnType<typeof vi.fn>;
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    studentService = {
      getStudents: vi.fn().mockImplementation(
        (pageNumber: number, pageSize: number) =>
          of(createPagedResult(createStudents(), 12, 3, pageNumber, pageSize)),
      ),
      getStudentById: vi.fn().mockImplementation((id: number) =>
        of(createStudent(id)),
      ),
      approveStudent: vi.fn().mockReturnValue(of({ message: 'Student approved.' })),
      rejectStudent: vi.fn().mockReturnValue(of({ message: 'Student rejected.' })),
      updateStudent: vi.fn().mockReturnValue(of(createStudent(1))),
      deleteStudent: vi.fn().mockReturnValue(of(undefined)),
    };

    await TestBed.configureTestingModule({
      imports: [StudentList],
      providers: [{ provide: StudentService, useValue: studentService }],
    }).compileComponents();

    fixture = TestBed.createComponent(StudentList);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load and display students, statuses, and record counts', () => {
    expect(studentService.getStudents).toHaveBeenCalledWith(
      1,
      5,
      component.filters,
    );
    expect(component.students()).toHaveLength(3);
    expect(component.totalDisplayedStudents()).toBe(3);
    expect(component.totalRecords()).toBe(12);
    expect(component.totalPages()).toBe(3);

    const pageText = fixture.nativeElement.textContent;
    expect(pageText).toContain('Pending Student');
    expect(pageText).toContain('Approved Student');
    expect(pageText).toContain('Rejected Student');
    expect(pageText).toContain('Pending');
    expect(pageText).toContain('Approved');
    expect(pageText).toContain('Rejected');
  });

  it('should display an empty state when no students are returned', () => {
    studentService.getStudents.mockReturnValue(
      of(createPagedResult([], 0, 0, 1, 5)),
    );

    component.loadStudents();
    fixture.detectChanges();

    expect(component.students()).toHaveLength(0);
    expect(fixture.nativeElement.textContent).toContain('No students found.');
  });

  it('should show a load error and retry loading students', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    studentService.getStudents.mockReturnValue(
      throwError(() => new Error('Offline')),
    );

    component.loadStudents();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Unable to load students.');
    expect(component.isLoading()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Unable to load students.');

    studentService.getStudents.mockReturnValue(
      of(createPagedResult([createStudent(4)], 1, 1, 1, 5)),
    );
    fixture.nativeElement.querySelector('.alert button').click();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('');
    expect(component.students()[0].studentId).toBe(4);
    expect(studentService.getStudents).toHaveBeenCalledTimes(3);
  });

  it('should apply filters and reset to the first page', () => {
    component.pageNumber.set(3);
    component.filters = {
      search: 'Pending Student',
      status: 0,
      department: 'CSE',
      minAge: 18,
      maxAge: 25,
      minCgpa: 7,
      maxCgpa: 9,
    };

    component.applyFilters();

    expect(component.pageNumber()).toBe(1);
    expect(studentService.getStudents).toHaveBeenLastCalledWith(
      1,
      5,
      component.filters,
    );
  });

  it('should clear filters and reload the first page', () => {
    component.pageNumber.set(2);
    component.filters = {
      search: 'Taylor',
      status: 1,
      department: 'ECE',
      minAge: 20,
      maxAge: 30,
      minCgpa: 5,
      maxCgpa: 8,
    };

    component.clearFilters();

    expect(component.pageNumber()).toBe(1);
    expect(component.filters).toEqual({
      search: '',
      status: null,
      department: '',
      minAge: null,
      maxAge: null,
      minCgpa: null,
      maxCgpa: null,
    });
    expect(studentService.getStudents).toHaveBeenLastCalledWith(
      1,
      5,
      component.filters,
    );
  });

  it('should change page size and return to the first page', () => {
    component.pageNumber.set(2);

    component.changePageSize('10');

    expect(component.pageSize()).toBe(10);
    expect(component.pageNumber()).toBe(1);
    expect(studentService.getStudents).toHaveBeenLastCalledWith(
      1,
      10,
      component.filters,
    );
  });

  it('should navigate between pages without crossing pagination limits', () => {
    component.goToNextPage();
    expect(component.pageNumber()).toBe(2);
    expect(studentService.getStudents).toHaveBeenLastCalledWith(
      2,
      5,
      component.filters,
    );

    component.goToNextPage();
    expect(component.pageNumber()).toBe(3);
    const callsOnLastPage = studentService.getStudents.mock.calls.length;

    component.goToNextPage();
    expect(component.pageNumber()).toBe(3);
    expect(studentService.getStudents).toHaveBeenCalledTimes(callsOnLastPage);

    component.goToPreviousPage();
    expect(component.pageNumber()).toBe(2);
    component.goToPreviousPage();
    expect(component.pageNumber()).toBe(1);
    const callsOnFirstPage = studentService.getStudents.mock.calls.length;

    component.goToPreviousPage();
    expect(component.pageNumber()).toBe(1);
    expect(studentService.getStudents).toHaveBeenCalledTimes(callsOnFirstPage);
  });

  it('should display student details and close the details modal', () => {
    const student = createStudent(2, { reviewedAt: null });
    studentService.getStudentById.mockReturnValue(of(student));

    component.viewStudent(2);
    fixture.detectChanges();

    expect(studentService.getStudentById).toHaveBeenCalledWith(2);
    expect(component.selectedStudent()).toEqual(student);
    expect(component.isDetailsLoading()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Student Details');
    expect(fixture.nativeElement.textContent).toContain('Not reviewed yet');

    fixture.nativeElement.querySelector('.btn-close-modal').click();
    fixture.detectChanges();

    expect(component.selectedStudent()).toBeNull();
    expect(component.detailsError()).toBe('');
  });

  it('should display an error when student details fail to load', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    studentService.getStudentById.mockReturnValue(
      throwError(() => new Error('Offline')),
    );

    component.viewStudent(2);
    fixture.detectChanges();

    expect(component.detailsError()).toBe('Unable to load student details.');
    expect(component.isDetailsLoading()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain(
      'Unable to load student details.',
    );

    fixture.nativeElement.querySelector('.modal-close').click();
    fixture.detectChanges();
    expect(component.detailsError()).toBe('');
  });

  it('should populate the edit form with the selected student', () => {
    const student = createStudent(3, { name: 'Jordan Student' });
    studentService.getStudentById.mockReturnValue(of(student));

    component.editStudent(3);
    fixture.detectChanges();

    expect(component.isEditModalOpen()).toBe(true);
    expect(component.editingStudentId()).toBe(3);
    expect(component.studentForm.getRawValue()).toEqual({
      name: 'Jordan Student',
      email: student.email,
      department: student.department,
      age: student.age,
      cgpa: student.cgpa,
    });
    expect(fixture.nativeElement.textContent).toContain('Edit Student');
  });

  it('should not submit an invalid edit form or without a selected student', () => {
    component.editingStudentId.set(1);
    component.studentForm.controls.email.setValue('not-an-email');
    component.updateStudent();
    expect(studentService.updateStudent).not.toHaveBeenCalled();

    component.studentForm.patchValue({
      name: 'Valid Student',
      email: 'valid@example.com',
      department: 'CSE',
      age: 20,
      cgpa: 8,
    });
    component.editingStudentId.set(null);
    component.updateStudent();
    expect(studentService.updateStudent).not.toHaveBeenCalled();
  });

  it('should update a student and close the edit modal', () => {
    const student = createStudent(1);
    studentService.getStudentById.mockReturnValue(of(student));
    component.editStudent(1);
    component.studentForm.patchValue({ name: 'Updated Student' });

    component.updateStudent();
    fixture.detectChanges();

    expect(studentService.updateStudent).toHaveBeenCalledWith(1, {
      name: 'Updated Student',
      email: student.email,
      department: student.department,
      age: student.age,
      cgpa: student.cgpa,
    } satisfies UpdateStudentRequest);
    expect(component.isEditModalOpen()).toBe(false);
    expect(component.editingStudentId()).toBeNull();
    expect(component.studentForm.getRawValue()).toEqual({
      name: '',
      email: '',
      department: '',
      age: 18,
      cgpa: 0,
    });
    expect(studentService.getStudents).toHaveBeenCalledTimes(2);
  });

  it('should require confirmation before approving and refresh after approval', () => {
    const confirmSpy = vi.spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});

    component.approveStudent(1);
    expect(studentService.approveStudent).not.toHaveBeenCalled();

    component.approveStudent(1);

    expect(confirmSpy).toHaveBeenCalledTimes(2);
    expect(studentService.approveStudent).toHaveBeenCalledWith(1);
    expect(alertSpy).toHaveBeenCalledWith('Student approved.');
    expect(studentService.getStudents).toHaveBeenCalledTimes(2);
  });

  it('should show an alert when student approval fails', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    studentService.approveStudent.mockReturnValue(
      throwError(() => new Error('Approval failed')),
    );

    component.approveStudent(1);

    expect(alertSpy).toHaveBeenCalledWith('Unable to approve student.');
  });

  it('should reject a confirmed student and refresh the list', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});

    component.rejectStudent(2);

    expect(studentService.rejectStudent).toHaveBeenCalledWith(2);
    expect(alertSpy).toHaveBeenCalledWith('Student rejected.');
    expect(studentService.getStudents).toHaveBeenCalledTimes(2);
  });

  it('should show an alert when student rejection fails', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    studentService.rejectStudent.mockReturnValue(
      throwError(() => new Error('Rejection failed')),
    );

    component.rejectStudent(2);

    expect(alertSpy).toHaveBeenCalledWith('Unable to reject student.');
  });

  it('should require confirmation before deleting and refresh after deletion', () => {
    vi.spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);

    component.deleteStudent(3);
    expect(studentService.deleteStudent).not.toHaveBeenCalled();

    component.deleteStudent(3);

    expect(studentService.deleteStudent).toHaveBeenCalledWith(3);
    expect(studentService.getStudents).toHaveBeenCalledTimes(2);
  });

  it('should log an error when student deletion fails', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    studentService.deleteStudent.mockReturnValue(
      throwError(() => new Error('Delete failed')),
    );

    component.deleteStudent(3);

    expect(errorSpy).toHaveBeenCalled();
  });
});

function createStudents(): StudentResponse[] {
  return [
    createStudent(1, { name: 'Pending Student', status: 0 }),
    createStudent(2, { name: 'Approved Student', status: 1 }),
    createStudent(3, { name: 'Rejected Student', status: 2 }),
  ];
}

function createStudent(
  studentId: number,
  overrides: Partial<StudentResponse> = {},
): StudentResponse {
  return {
    studentId,
    name: `Student ${studentId}`,
    email: `student${studentId}@example.com`,
    department: 'CSE',
    age: 20,
    cgpa: 8.5,
    status: 0,
    registeredAt: '2026-11-25T00:00:00Z',
    reviewedAt: '2026-11-27T00:00:00Z',
    ...overrides,
  };
}

function createPagedResult(
  items: StudentResponse[],
  totalRecords: number,
  totalPages: number,
  pageNumber: number,
  pageSize: number,
) {
  return {
    items,
    totalRecords,
    totalPages,
    pageNumber,
    pageSize,
  };
}
