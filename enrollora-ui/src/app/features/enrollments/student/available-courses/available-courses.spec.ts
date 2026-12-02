import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, vi } from 'vitest';
import { of, Subject, throwError } from 'rxjs';
import { CourseService } from '../../../admin/courses/course.service';
import {
  CoursePagedResult,
  CourseResponse,
} from '../../../admin/courses/course.models';
import { EnrollmentService } from '../../enrollment.service';
import { EnrollmentResponse } from '../../enrollment.models';
import { AvailableCourses } from './available-courses';

describe('AvailableCourses', () => {
  let component: AvailableCourses;
  let fixture: ComponentFixture<AvailableCourses>;
  let courseService: { getCourses: ReturnType<typeof vi.fn> };
  let enrollmentService: { createEnrollment: ReturnType<typeof vi.fn> };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    courseService = {
      getCourses: vi.fn().mockImplementation(
        (pageNumber: number, pageSize: number) =>
          of(createPagedResult(createCourses(), 4, 2, pageNumber, pageSize)),
      ),
    };
    enrollmentService = {
      createEnrollment: vi.fn().mockReturnValue(
        of(createEnrollmentResponse()),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [AvailableCourses],
      providers: [
        { provide: CourseService, useValue: courseService },
        { provide: EnrollmentService, useValue: enrollmentService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AvailableCourses);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load only active courses with open seats', () => {
    expect(courseService.getCourses).toHaveBeenCalledWith(
      1,
      9,
      { isActive: true },
    );
    expect(component.courses().map((course) => course.courseName)).toEqual([
      'Open Course',
      'Nearly Full Course',
    ]);
    expect(component.totalRecords()).toBe(4);
    expect(component.totalPages()).toBe(2);
    expect(component.isLoading()).toBe(false);

    const cards: NodeListOf<HTMLElement> =
      fixture.nativeElement.querySelectorAll('.course-card');
    expect(cards).toHaveLength(2);
    const headings = Array.from(
      fixture.nativeElement.querySelectorAll('.course-card h2'),
    ) as HTMLHeadingElement[];
    expect(headings.map((heading) => heading.textContent?.trim())).toEqual([
      'Open Course',
      'Nearly Full Course',
    ]);
    expect(cards[1].querySelector('.availability-badge')?.classList.contains('low'))
      .toBe(true);
  });

  it('should display an empty state when no courses have open seats', () => {
    courseService.getCourses.mockReturnValue(
      of(createPagedResult([], 0, 0)),
    );

    component.loadCourses();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No available courses');
    expect(component.courses()).toHaveLength(0);
  });

  it('should show a loading state until the courses request completes', () => {
    const courses$ = new Subject<CoursePagedResult>();
    courseService.getCourses.mockReturnValue(courses$);

    component.loadCourses();
    fixture.detectChanges();

    expect(component.isLoading()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain(
      'Loading available courses...',
    );

    courses$.next(createPagedResult(createCourses(), 4, 2));
    fixture.detectChanges();

    expect(component.isLoading()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Open Course');
  });

  it('should display a course-load error and retry successfully', () => {
    courseService.getCourses.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            error: 'Course catalog is unavailable.',
          }),
      ),
    );

    component.loadCourses();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Course catalog is unavailable.');
    expect(fixture.nativeElement.textContent).toContain(
      'Course catalog is unavailable.',
    );

    courseService.getCourses.mockReturnValue(
      of(createPagedResult([createCourse(5, 'Retry Course', true, 6)], 1, 1)),
    );
    fixture.nativeElement.querySelector('.retry-btn').click();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('');
    expect(component.courses()[0].courseName).toBe('Retry Course');
  });

  it('should use the API title when a course-load error has no message', () => {
    courseService.getCourses.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            error: { title: 'Catalog request failed.' },
          }),
      ),
    );

    component.loadCourses();

    expect(component.errorMessage()).toBe('Catalog request failed.');
  });

  it('should enroll in a course, show success, and reload the course list', () => {
    const course = component.courses()[0];

    component.enroll(course);
    fixture.detectChanges();

    expect(enrollmentService.createEnrollment).toHaveBeenCalledWith({
      courseId: course.courseId,
    });
    expect(component.processingCourseId()).toBeNull();
    expect(component.successMessage()).toBe(
      'You have successfully enrolled in Open Course.',
    );
    expect(fixture.nativeElement.textContent).toContain(
      'You have successfully enrolled in Open Course.',
    );
    expect(courseService.getCourses).toHaveBeenCalledTimes(2);
  });

  it('should disable enrollment while a request is pending', () => {
    const enrollment$ = new Subject<EnrollmentResponse>();
    enrollmentService.createEnrollment.mockReturnValue(enrollment$);
    const course = component.courses()[0];

    component.enroll(course);
    fixture.detectChanges();

    expect(component.processingCourseId()).toBe(course.courseId);
    expect(fixture.nativeElement.textContent).toContain('Enrolling...');
    const buttons: NodeListOf<HTMLButtonElement> =
      fixture.nativeElement.querySelectorAll('.enroll-btn');
    expect(buttons[0].disabled).toBe(true);
    expect(buttons[1].disabled).toBe(true);

    enrollment$.next(createEnrollmentResponse());
    fixture.detectChanges();
    expect(component.processingCourseId()).toBeNull();
  });

  it('should not submit enrollment for a full course or while another is processing', () => {
    const fullCourse = createCourse(4, 'Full Course', true, 0);

    component.enroll(fullCourse);
    expect(enrollmentService.createEnrollment).not.toHaveBeenCalled();

    component.processingCourseId.set(2);
    component.enroll(component.courses()[0]);
    expect(enrollmentService.createEnrollment).not.toHaveBeenCalled();
  });

  it('should display the API detail when enrollment fails', () => {
    enrollmentService.createEnrollment.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            error: { detail: 'You are already enrolled in this course.' },
          }),
      ),
    );

    component.enroll(component.courses()[0]);
    fixture.detectChanges();

    expect(component.processingCourseId()).toBeNull();
    expect(component.enrollmentError()).toBe(
      'You are already enrolled in this course.',
    );
    expect(fixture.nativeElement.textContent).toContain(
      'You are already enrolled in this course.',
    );
  });

  it('should combine validation messages returned by the API', () => {
    enrollmentService.createEnrollment.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            error: {
              errors: {
                courseId: ['Course is unavailable.'],
                enrollment: ['Try another course.'],
              },
            },
          }),
      ),
    );

    component.enroll(component.courses()[0]);

    expect(component.enrollmentError()).toBe(
      'Course is unavailable. Try another course.',
    );
  });

  it('should show a fallback message when enrollment fails without API details', () => {
    enrollmentService.createEnrollment.mockReturnValue(
      throwError(() => new HttpErrorResponse({ error: {} })),
    );

    component.enroll(component.courses()[0]);

    expect(component.enrollmentError()).toBe(
      'Unable to enroll in this course.',
    );
  });

  it('should navigate between course pages without crossing page limits', () => {
    component.nextPage();

    expect(component.pageNumber()).toBe(2);
    expect(courseService.getCourses).toHaveBeenLastCalledWith(
      2,
      9,
      { isActive: true },
    );
    const callsOnLastPage = courseService.getCourses.mock.calls.length;

    component.nextPage();
    expect(component.pageNumber()).toBe(2);
    expect(courseService.getCourses).toHaveBeenCalledTimes(callsOnLastPage);

    component.previousPage();
    expect(component.pageNumber()).toBe(1);
    expect(courseService.getCourses).toHaveBeenLastCalledWith(
      1,
      9,
      { isActive: true },
    );
    const callsOnFirstPage = courseService.getCourses.mock.calls.length;

    component.previousPage();
    expect(component.pageNumber()).toBe(1);
    expect(courseService.getCourses).toHaveBeenCalledTimes(callsOnFirstPage);
  });
});

function createCourses(): CourseResponse[] {
  return [
    createCourse(1, 'Open Course', true, 8),
    createCourse(2, 'Nearly Full Course', true, 2),
    createCourse(3, 'Inactive Course', false, 5),
    createCourse(4, 'Full Course', true, 0),
  ];
}

function createCourse(
  courseId: number,
  courseName: string,
  isActive: boolean,
  availableSeats: number,
): CourseResponse {
  return {
    courseId,
    courseName,
    duration: '6 Months',
    fees: 1200,
    capacity: 20,
    enrolledCount: 12,
    availableSeats,
    isActive,
  };
}

function createPagedResult(
  items: CourseResponse[],
  totalRecords = items.length,
  totalPages = 1,
  pageNumber = 1,
  pageSize = 9,
): CoursePagedResult {
  return {
    items,
    totalRecords,
    totalPages,
    pageNumber,
    pageSize,
  };
}

function createEnrollmentResponse(): EnrollmentResponse {
  return {
    enrollmentId: 10,
    studentId: 5,
    studentName: 'Alex Student',
    studentEmail: 'alex@example.com',
    courseId: 1,
    courseName: 'Open Course',
    enrolledAt: '2026-11-25T00:00:00Z',
    status: 0,
  };
}
