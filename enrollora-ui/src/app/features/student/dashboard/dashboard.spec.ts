import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, vi } from 'vitest';
import { of, Subject, throwError } from 'rxjs';
import { CourseService } from '../../admin/courses/course.service';
import {
  CoursePagedResult,
  CourseResponse,
} from '../../admin/courses/course.models';
import { EnrollmentService } from '../../enrollments/enrollment.service';
import {
  EnrollmentFilter,
  EnrollmentPagedResult,
  EnrollmentResponse,
} from '../../enrollments/enrollment.models';
import { Dashboard } from './dashboard';

describe('Dashboard', () => {
  let component: Dashboard;
  let fixture: ComponentFixture<Dashboard>;
  let courseService: { getCourses: ReturnType<typeof vi.fn> };
  let enrollmentService: { getMyEnrollments: ReturnType<typeof vi.fn> };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    courseService = {
      getCourses: vi.fn().mockReturnValue(
        of(createPagedResult([
          createCourse(1, 'Open Course', true, 4),
          createCourse(2, 'Inactive Course', false, 8),
          createCourse(3, 'Full Course', true, 0),
        ])),
      ),
    };

    enrollmentService = {
      getMyEnrollments: vi.fn().mockImplementation(
        (_pageNumber: number, _pageSize: number, filters?: EnrollmentFilter) => {
          if (filters?.status === 0) {
            return of(createPagedResult([], 2));
          }
          if (filters?.status === 1) {
            return of(createPagedResult([], 1));
          }
          return of(createPagedResult(createEnrollments(), 7));
        },
      ),
    };

    await TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [
        { provide: CourseService, useValue: courseService },
        { provide: EnrollmentService, useValue: enrollmentService },
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Dashboard);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load open courses and enrollment summaries', () => {
    expect(courseService.getCourses).toHaveBeenCalledWith(
      1,
      6,
      { isActive: true },
    );
    expect(enrollmentService.getMyEnrollments).toHaveBeenCalledWith(1, 6);
    expect(enrollmentService.getMyEnrollments).toHaveBeenCalledWith(
      1,
      1,
      { status: 0 },
    );
    expect(enrollmentService.getMyEnrollments).toHaveBeenCalledWith(
      1,
      1,
      { status: 1 },
    );

    expect(component.availableCourses().map((course) => course.courseName))
      .toEqual(['Open Course']);
    expect(component.availableCourseCount()).toBe(1);
    expect(component.openSeatCount()).toBe(4);
    expect(component.activeEnrollmentCount()).toBe(2);
    expect(component.cancelledEnrollmentCount()).toBe(1);
    expect(component.totalEnrollmentCount()).toBe(7);
    expect(component.isLoading()).toBe(false);
  });

  it('should render recent enrollment status and summary data', () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Open Course');
    expect(fixture.nativeElement.textContent).toContain('Active');
    expect(fixture.nativeElement.textContent).toContain('Cancelled');
    expect(fixture.nativeElement.textContent).toContain('Recent Enrollments');
    expect(component.statusLabel(0)).toBe('Active');
    expect(component.statusLabel(1)).toBe('Cancelled');
  });

  it('should display empty states when no open courses or enrollments exist', () => {
    courseService.getCourses.mockReturnValue(of(createPagedResult([])));
    enrollmentService.getMyEnrollments.mockImplementation(
      (_pageNumber: number, _pageSize: number, filters?: EnrollmentFilter) =>
        of(createPagedResult([])),
    );

    component.loadDashboard();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No open courses');
    expect(fixture.nativeElement.textContent).toContain('No enrollments yet');
  });

  it('should remain loading until all dashboard requests complete', () => {
    const courses$ = new Subject<CoursePagedResult>();
    const enrollments$ = new Subject<EnrollmentPagedResult>();
    const activeStats$ = new Subject<EnrollmentPagedResult>();
    const cancelledStats$ = new Subject<EnrollmentPagedResult>();

    courseService.getCourses.mockReturnValue(courses$);
    enrollmentService.getMyEnrollments.mockImplementation(
      (_pageNumber: number, _pageSize: number, filters?: EnrollmentFilter) => {
        if (filters?.status === 0) {
          return activeStats$;
        }
        if (filters?.status === 1) {
          return cancelledStats$;
        }
        return enrollments$;
      },
    );

    component.loadDashboard();
    fixture.detectChanges();
    expect(component.isLoading()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Loading dashboard...');

    courses$.next(createPagedResult([createCourse(1, 'Open Course', true, 4)]));
    enrollments$.next(createPagedResult(createEnrollments(), 7));
    activeStats$.next(createPagedResult([], 2));
    expect(component.isLoading()).toBe(true);

    cancelledStats$.next(createPagedResult([], 1));
    fixture.detectChanges();
    expect(component.isLoading()).toBe(false);
  });

  it('should display course errors and retry loading the dashboard', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    courseService.getCourses.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            error: { detail: 'Course service is unavailable.' },
          }),
      ),
    );

    component.loadDashboard();
    fixture.detectChanges();

    expect(component.courseError()).toBe('Course service is unavailable.');
    expect(fixture.nativeElement.textContent).toContain(
      'Course service is unavailable.',
    );

    courseService.getCourses.mockReturnValue(
      of(createPagedResult([createCourse(4, 'Retry Course', true, 3)])),
    );
    fixture.nativeElement.querySelector('.retry-btn').click();
    fixture.detectChanges();

    expect(component.courseError()).toBe('');
    expect(component.availableCourses()[0].courseName).toBe('Retry Course');
  });

  it('should display enrollment errors from the API message', () => {
    enrollmentService.getMyEnrollments.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            error: { message: 'Enrollment service is unavailable.' },
          }),
      ),
    );

    component.loadDashboard();
    fixture.detectChanges();

    expect(component.enrollmentError()).toBe(
      'Enrollment service is unavailable.',
    );
    expect(fixture.nativeElement.textContent).toContain(
      'Enrollment service is unavailable.',
    );
    expect(component.isLoading()).toBe(false);
  });

  it('should use zero when both enrollment-stat requests fail', () => {
    enrollmentService.getMyEnrollments.mockImplementation(
      (_pageNumber: number, _pageSize: number, filters?: EnrollmentFilter) => {
        if (filters?.status === 0) {
          return throwError(() => new Error('Active count unavailable'));
        }
        if (filters?.status === 1) {
          return throwError(() => new Error('Cancelled count unavailable'));
        }
        return of(createPagedResult(createEnrollments(), 7));
      },
    );

    component.loadDashboard();

    expect(component.activeEnrollmentCount()).toBe(0);
    expect(component.cancelledEnrollmentCount()).toBe(0);
    expect(component.totalEnrollmentCount()).toBe(7);
    expect(component.isLoading()).toBe(false);
  });
});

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
    fees: 1000,
    capacity: 20,
    enrolledCount: 5,
    availableSeats,
    isActive,
  };
}

function createEnrollments(): EnrollmentResponse[] {
  return [
    {
      enrollmentId: 1,
      studentId: 10,
      studentName: 'Alex Student',
      studentEmail: 'alex@example.com',
      courseId: 1,
      courseName: 'Open Course',
      enrolledAt: '2026-11-25T00:00:00Z',
      status: 0,
    },
    {
      enrollmentId: 2,
      studentId: 10,
      studentName: 'Alex Student',
      studentEmail: 'alex@example.com',
      courseId: 2,
      courseName: 'Past Course',
      enrolledAt: '2026-11-20T00:00:00Z',
      status: 1,
    },
  ];
}

function createPagedResult<T>(items: T[], totalRecords = items.length) {
  return {
    items,
    pageNumber: 1,
    pageSize: 6,
    totalRecords,
    totalPages: Math.ceil(totalRecords / 6),
  };
}
