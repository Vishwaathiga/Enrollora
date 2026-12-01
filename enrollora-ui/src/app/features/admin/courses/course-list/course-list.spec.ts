import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, vi } from 'vitest';
import { of, throwError } from 'rxjs';
import { CourseService } from '../course.service';
import {
  CoursePagedResult,
  CourseResponse,
  SaveCourseRequest,
} from '../course.models';
import { CourseListComponent } from './course-list';

describe('CourseListComponent', () => {
  let component: CourseListComponent;
  let fixture: ComponentFixture<CourseListComponent>;
  let courseService: {
    getCourses: ReturnType<typeof vi.fn>;
    getCourseById: ReturnType<typeof vi.fn>;
    createCourse: ReturnType<typeof vi.fn>;
    updateCourse: ReturnType<typeof vi.fn>;
    deactivateCourse: ReturnType<typeof vi.fn>;
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    courseService = {
      getCourses: vi.fn().mockReturnValue(
        of(
          createPagedResult(
            [createCourse(1), createCourse(2, { isActive: false, availableSeats: 0 })],
            12,
            2,
          ),
        ),
      ),
      getCourseById: vi.fn().mockReturnValue(of(createCourse(1))),
      createCourse: vi.fn().mockReturnValue(of(createCourse(1))),
      updateCourse: vi.fn().mockReturnValue(of(createCourse(1))),
      deactivateCourse: vi.fn().mockReturnValue(of({ message: 'Deactivated' })),
    };

    await TestBed.configureTestingModule({
      imports: [CourseListComponent],
      providers: [{ provide: CourseService, useValue: courseService }],
    }).compileComponents();

    fixture = TestBed.createComponent(CourseListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load and display courses with summary counts', () => {
    expect(courseService.getCourses).toHaveBeenCalledWith(1, 10);
    expect(component.courses()).toHaveLength(2);
    expect(component.totalDisplayedCourses()).toBe(2);
    expect(component.totalRecords()).toBe(12);
    expect(fixture.nativeElement.textContent).toContain('Course 1');
    expect(fixture.nativeElement.textContent).toContain('Active');
    expect(fixture.nativeElement.textContent).toContain('Inactive');
  });

  it('should display an empty state when no courses are returned', () => {
    courseService.getCourses.mockReturnValue(of(createPagedResult([], 0, 0)));

    component.loadCourses();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No courses found');
  });

  it('should show a load error and retry loading courses', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    courseService.getCourses.mockReturnValue(
      throwError(() => new Error('Offline')),
    );

    component.loadCourses();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Unable to load courses.');
    expect(fixture.nativeElement.textContent).toContain('Unable to load courses.');

    courseService.getCourses.mockReturnValue(
      of(createPagedResult([createCourse(3)], 1, 1)),
    );
    fixture.nativeElement.querySelector('.btn-retry').click();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('');
    expect(component.courses()[0].courseId).toBe(3);
  });

  it('should reset and show the add-course form', () => {
    component.editingCourseId.set(1);
    component.course = createSaveRequest({ courseName: 'Old course' });
    component.errorMessage.set('Previous error');
    component.successMessage.set('Previous success');

    component.openAddForm();
    fixture.detectChanges();

    expect(component.showForm()).toBe(true);
    expect(component.editingCourseId()).toBeNull();
    expect(component.course).toEqual({
      courseName: '',
      duration: '',
      fees: 0,
      capacity: 1,
      isActive: true,
    });
    expect(component.errorMessage()).toBe('');
    expect(component.successMessage()).toBe('');
  });

  it('should reject a course without a name or duration', () => {
    component.openAddForm();
    component.course = createSaveRequest({ courseName: '  ', duration: '' });

    component.saveCourse();

    expect(component.formErrorMessage()).toBe(
      'Please enter course name and duration.',
    );
    expect(courseService.createCourse).not.toHaveBeenCalled();
  });

  it('should reject negative fees and capacity below one', () => {
    component.openAddForm();
    component.course = createSaveRequest({ fees: -1, capacity: 0 });

    component.saveCourse();

    expect(component.formErrorMessage()).toBe(
      'Fees cannot be negative and capacity must be at least 1.',
    );
    expect(courseService.createCourse).not.toHaveBeenCalled();
  });

  it('should create a course with trimmed text and refresh the list', () => {
    component.openAddForm();
    component.course = createSaveRequest({
      courseName: '  Angular Basics  ',
      duration: '  6 Months  ',
    });

    component.saveCourse();
    fixture.detectChanges();

    expect(courseService.createCourse).toHaveBeenCalledWith(
      createSaveRequest({
        courseName: 'Angular Basics',
        duration: '6 Months',
      }),
    );
    expect(component.successMessage()).toBe('Course added successfully!');
    expect(component.showForm()).toBe(false);
    expect(component.isSaving()).toBe(false);
    expect(courseService.getCourses).toHaveBeenCalledTimes(2);
  });

  it('should display an error when course creation fails', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    courseService.createCourse.mockReturnValue(
      throwError(() => ({ error: { message: 'Course name is taken.' } })),
    );
    component.openAddForm();
    component.course = createSaveRequest();

    component.saveCourse();

    expect(component.formErrorMessage()).toBe('Course name is taken.');
    expect(component.isSaving()).toBe(false);
    expect(component.showForm()).toBe(true);
  });

  it('should load course details into the edit form', () => {
    const course = createCourse(5, { courseName: 'Data Science' });
    courseService.getCourseById.mockReturnValue(of(course));

    component.openEditForm(course);
    fixture.detectChanges();

    expect(courseService.getCourseById).toHaveBeenCalledWith(5);
    expect(component.editingCourseId()).toBe(5);
    expect(component.course.courseName).toBe('Data Science');
    expect(component.showForm()).toBe(true);
  });

  it('should display an error when course details fail to load', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    courseService.getCourseById.mockReturnValue(
      throwError(() => new Error('Offline')),
    );

    component.openEditForm(createCourse(5));

    expect(component.errorMessage()).toBe('Unable to load course details.');
    expect(component.showForm()).toBe(false);
  });

  it('should update an existing course and show a success message', () => {
    component.editingCourseId.set(5);
    component.course = createSaveRequest({
      courseName: '  Updated Course  ',
      duration: '  8 Months  ',
    });

    component.saveCourse();

    expect(courseService.updateCourse).toHaveBeenCalledWith(
      5,
      createSaveRequest({
        courseName: 'Updated Course',
        duration: '8 Months',
      }),
    );
    expect(component.successMessage()).toBe('Course updated successfully!');
    expect(component.editingCourseId()).toBeNull();
    expect(component.showForm()).toBe(false);
  });

  it('should navigate between pages and stop at pagination boundaries', () => {
    component.nextPage();

    expect(component.pageNumber()).toBe(2);
    expect(courseService.getCourses).toHaveBeenLastCalledWith(2, 10);
    const callsOnLastPage = courseService.getCourses.mock.calls.length;

    component.nextPage();
    expect(component.pageNumber()).toBe(2);
    expect(courseService.getCourses).toHaveBeenCalledTimes(callsOnLastPage);

    component.previousPage();
    expect(component.pageNumber()).toBe(1);
    expect(courseService.getCourses).toHaveBeenLastCalledWith(1, 10);

    const callsOnFirstPage = courseService.getCourses.mock.calls.length;
    component.previousPage();
    expect(component.pageNumber()).toBe(1);
    expect(courseService.getCourses).toHaveBeenCalledTimes(callsOnFirstPage);
  });

  it('should not deactivate a course when confirmation is declined', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);

    component.deactivateCourse(createCourse(1));

    expect(courseService.deactivateCourse).not.toHaveBeenCalled();
  });

  it('should deactivate a confirmed course and reload the list', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const course = createCourse(1);

    component.deactivateCourse(course);

    expect(courseService.deactivateCourse).toHaveBeenCalledWith(1);
    expect(component.successMessage()).toBe('Course 1 deactivated successfully!');
    expect(courseService.getCourses).toHaveBeenCalledTimes(2);
  });

  it('should display an error when course deactivation fails', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    courseService.deactivateCourse.mockReturnValue(
      throwError(() => ({ error: { message: 'Course has active enrollments.' } })),
    );

    component.deactivateCourse(createCourse(1));

    expect(component.errorMessage()).toBe('Course has active enrollments.');
  });
});

function createCourse(
  courseId: number,
  overrides: Partial<CourseResponse> = {},
): CourseResponse {
  return {
    courseId,
    courseName: `Course ${courseId}`,
    duration: '6 Months',
    fees: 1000,
    capacity: 20,
    enrolledCount: 5,
    availableSeats: 15,
    isActive: true,
    ...overrides,
  };
}

function createPagedResult(
  items: CourseResponse[],
  totalRecords = items.length,
  totalPages = 1,
): CoursePagedResult {
  return {
    items,
    pageNumber: 1,
    pageSize: 10,
    totalRecords,
    totalPages,
  };
}

function createSaveRequest(
  overrides: Partial<SaveCourseRequest> = {},
): SaveCourseRequest {
  return {
    courseName: 'Course Name',
    duration: '6 Months',
    fees: 1000,
    capacity: 20,
    isActive: true,
    ...overrides,
  };
}
