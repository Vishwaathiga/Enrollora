import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, vi } from 'vitest';
import { AuthService } from '../../../core/auth/auth.service';
import { LoginResponse } from '../../../core/auth/auth.models';
import { Login } from './login';

describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;
  let authService: {
    login: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
  };
  let router: Router;

  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    authService = {
      login: vi.fn().mockReturnValue(of(createLoginResponse('Student'))),
      logout: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        { provide: AuthService, useValue: authService },
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    component.expectedRole = 'Student';
    component.loginRequest = {
      email: 'student@example.com',
      password: 'password123',
    };
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockReturnValue(Promise.resolve(true));
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should disable submission while required fields are empty', async () => {
    const emailInput: HTMLInputElement =
      fixture.nativeElement.querySelector('input[name="email"]');
    const passwordInput: HTMLInputElement =
      fixture.nativeElement.querySelector('input[name="password"]');

    emailInput.value = '';
    emailInput.dispatchEvent(new Event('input'));
    passwordInput.value = '';
    passwordInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();

    const submitButton: HTMLButtonElement =
      fixture.nativeElement.querySelector('button[type="submit"]');

    expect(submitButton.disabled).toBe(true);
  });

  it('should keep submission disabled for an invalid email', async () => {
    const emailInput: HTMLInputElement =
      fixture.nativeElement.querySelector('input[name="email"]');
    const passwordInput: HTMLInputElement =
      fixture.nativeElement.querySelector('input[name="password"]');

    emailInput.value = 'not-an-email';
    emailInput.dispatchEvent(new Event('input'));
    passwordInput.value = 'password123';
    passwordInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();

    const submitButton: HTMLButtonElement =
      fixture.nativeElement.querySelector('button[type="submit"]');
    expect(submitButton.disabled).toBe(true);
  });

  it('should navigate students to their dashboard after successful login', () => {
    component.onLogin();

    expect(authService.login).toHaveBeenCalledWith(component.loginRequest);
    expect(router.navigate).toHaveBeenCalledWith(['/student/dashboard']);
    expect(component.isLoading()).toBe(false);
  });

  it('should navigate administrators to their dashboard after successful login', () => {
    component.expectedRole = 'Administrator';
    authService.login.mockReturnValue(of(createLoginResponse('Administrator')));

    component.onLogin();

    expect(router.navigate).toHaveBeenCalledWith(['/admin/dashboard']);
    expect(component.isLoading()).toBe(false);
  });

  it('should log out and show an error when the account role does not match', () => {
    component.expectedRole = 'Administrator';
    authService.login.mockReturnValue(of(createLoginResponse('Student')));

    component.onLogin();

    expect(authService.logout).toHaveBeenCalled();
    expect(component.errorMessage()).toBe(
      'This account cannot access the Admin Login. Please use the correct login option.',
    );
    expect(router.navigate).not.toHaveBeenCalled();
    expect(component.isLoading()).toBe(false);
  });

  it('should show the API detail when login fails', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    authService.login.mockReturnValue(
      throwError(() => ({ error: { detail: 'Invalid credentials.' } })),
    );

    component.onLogin();

    expect(component.errorMessage()).toBe('Invalid credentials.');
    expect(component.isLoading()).toBe(false);
  });

  it('should use the API message when login error detail is unavailable', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    authService.login.mockReturnValue(
      throwError(() => ({ error: { message: 'Account is locked.' } })),
    );

    component.onLogin();

    expect(component.errorMessage()).toBe('Account is locked.');
    expect(component.isLoading()).toBe(false);
  });

  it('should show a fallback message when the login error has no API message', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    authService.login.mockReturnValue(throwError(() => new Error('Offline')));

    component.onLogin();

    expect(component.errorMessage()).toBe(
      'Something went wrong. Please try again.',
    );
    expect(component.isLoading()).toBe(false);
  });
});

function createLoginResponse(role: string): LoginResponse {
  return {
    token: 'test-token',
    role,
    name: 'Test User',
    email: 'student@example.com',
    expiresAt: '2026-12-01T00:00:00Z',
  };
}
