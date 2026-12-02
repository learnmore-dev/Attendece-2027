# SmartAttend – Architecture & Implementation Plan

## 1. System Overview

```
┌─────────────────┐     ┌─────────────────┐
│  Mobile App     │     │  Admin Web      │
│  (Expo RN)      │     │  (React+Vite)   │
│  All employees  │     │  Staff only     │
└────────┬────────┘     └────────┬────────┘
         │    JWT (Bearer)       │
         └──────────┬────────────┘
                    ▼
         ┌──────────────────────┐
         │  Django REST API      │
         │  SQLite → PostgreSQL  │
         └──────────────────────┘
```

- **One mobile app** for employees and managers (same UI, no role switching).
- **One admin dashboard** with `is_staff` JWT + `IsAdminUser` permission.
- **Business rules** enforced on the server (attendance hours, leave balances, pending state).

## 2. Django Applications

| App | Responsibility |
|-----|----------------|
| `accounts` | User, EmployeeProfile, auth, admin employee CRUD |
| `attendance` | Check-in/out, calculation, pending, admin corrections |
| `leaves` | Types, balances, applications, transactions |
| `holidays` | Mandatory/optional holidays, optional selections |
| `reports` | Export endpoints (Phase 5) |

## 3. Database Schema (ER Summary)

### accounts
- **User** (AbstractUser): `email` (login), password hash, `is_staff` (admin), `is_active`
- **EmployeeProfile**: `1:1 User`, `employee_id` (unique), mobile, department, designation, joining_date, profile_photo, `is_active`

### attendance
- **Attendance**: `FK EmployeeProfile`, `date` (unique with employee), check_in/out, working_hours, status, is_manual, notes
- **AttendanceCorrectionLog**: audit of admin edits
- **AttendanceSettings**: singleton thresholds (5h half-day min, 9h full-day min)

**Status enum:** PRESENT, HALF_DAY, LEAVE, PENDING, ABSENT, WEEK_OFF, HOLIDAY

### leaves
- **LeaveType**: WEEK_OFF, CL, LOP (codes)
- **LeaveBalance**: per employee/type/year/month; allocated vs consumed
- **LeaveApplication**: date, type, reason, status, admin review fields
- **LeaveTransaction**: balance change audit trail

### holidays
- **Holiday**: date, name, category (MANDATORY | OPTIONAL), optional_entitlement
- **OptionalHolidaySelection**: employee + holiday (unique)

## 4. Attendance Calculation (Backend Service)

| Condition | Status |
|-----------|--------|
| check_in, no check_out | **PENDING** |
| hours &lt; 5 | **LEAVE** (full day leave) |
| 5 ≤ hours &lt; 9 | **HALF_DAY** |
| hours ≥ 9 | **PRESENT** |
| no check_in | **ABSENT** |

Module: `attendance/services.py` (`calculate_working_hours`, `determine_status`, `process_check_in/out`, `admin_correct_attendance`).

## 5. REST API Map

### Auth (`/api/auth/`)
| Method | Path | Access |
|--------|------|--------|
| POST | `login/` | Public (email or mobile + password) |
| POST | `refresh/` | Public (refresh token) |
| POST | `logout/` | Authenticated |
| GET/PATCH | `profile/` | Authenticated employee |
| POST | `change-password/` | Authenticated |
| POST | `forgot-password/` | Public |
| POST | `reset-password/` | Public |

### Attendance – Employee (`/api/attendance/`)
| POST | `check-in/`, `check-out/` |
| GET | `today/`, `history/?month&year`, `monthly-summary/?month&year` |

### Leaves – Employee (`/api/leaves/`) — Phase 3
| POST | `apply/` |
| GET | `my-leaves/`, `balance/`, `holidays/` |

### Admin (`/api/admin/`)
| CRUD | `employees/` |
| GET | `dashboard/` |
| CRUD | `attendance/` (via `/api/admin/attendance/`) |
| CRUD | `leaves/`, `holidays/`, `reports/` — Phases 3–5 |

**Response envelope:** `{ success, message, data, pagination? }` or `{ success: false, error, message, details? }`.

## 6. Security

- SimpleJWT access (60m) + refresh (7d), rotation + blacklist on logout.
- Admin routes: `IsAuthenticated` + `IsAdminUser` (`is_staff`).
- Employees cannot PATCH attendance via employee APIs (read + check-in/out only).
- Leave balance updates inside `transaction.atomic()` with `LeaveTransaction` logs.

## 7. Phase Plan

| Phase | Deliverables |
|-------|----------------|
| **1** | Django project, SQLite, JWT auth, mobile login, forgot/reset password, employee CRUD, admin dashboard stats API, docs & README |
| **2** | Expo app: login, dashboard, check-in/out, calendar history |
| **3** | Leave balances, week off, CL, holidays, pending admin resolve (backend polish) |
| **4** | Admin Vite dashboard: employees, attendance, leaves, holidays |
| **5** | Reports PDF/XLSX, push notifications, tests, deploy notes |

## 8. Folder Structure

```
attendence/
├── backend/
│   ├── config/
│   ├── accounts/
│   ├── attendance/
│   ├── leaves/
│   ├── holidays/
│   ├── reports/
│   ├── utils/
│   └── manage.py
├── mobile/          # Phase 2
├── admin-web/       # Phase 4
├── docs/
└── README.md
```

## 9. Phase 1 Completion Checklist

- [x] Settings: DRF, JWT, CORS, SQLite, custom User
- [x] Models: accounts, attendance (+ leaves/holidays schema for migrations)
- [x] Auth APIs + admin employee CRUD
- [x] Attendance employee + admin APIs (foundation)
- [x] `setup_smartattend` management command (admin + seed leave types)
- [x] README, requirements.txt, .env.example