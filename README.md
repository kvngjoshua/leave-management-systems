# Federal University Otuoke — Employee Leave Management System

A full-stack, role-based web application for managing staff leave requests,
approvals, and reporting, built with **HTML/CSS/JavaScript** (frontend),
**Node.js/Express** (backend API), and **MySQL** (database).

## 1. Objectives Covered

| Objective | Where it's implemented |
|---|---|
| Distinct interfaces per role | `frontend/employee`, `frontend/hod`, `frontend/dean`, `frontend/hr`, `frontend/admin` — five separate dashboards |
| Multiple leave types | `leave_types` table (Annual, Sick, Maternity, Paternity, Casual, Study, Compassionate, Unpaid Leave of Absence) with per-type limits and Nigerian Labour Act context |
| Approval workflow with automated notifications | `backend/routes/leave.routes.js` — routes a request through **HOD → Dean → HR** (or **HOD → HR** for non-academic roles that don't require Dean sign-off), creating an in-app notification at every stage via `backend/utils/notify.js` |
| Role-based access control | `backend/middleware/auth.js` (JWT + `requireRole()`) gates every protected route; frontend `requireRole()` in `frontend/js/api.js` guards each dashboard page |
| Employee leave reports | `backend/routes/report.routes.js` — summary statistics, per-employee history, and CSV export, surfaced in `frontend/hr/reports.html`, `frontend/dean/reports.html`, `frontend/hod/reports.html` |

## 2. Tech Stack

- **Frontend:** vanilla HTML, CSS, JavaScript (no framework — easy to explain/defend in a viva)
- **Backend:** Node.js + Express, JWT authentication, bcrypt password hashing
- **Database:** MySQL 8 (`mysql2` driver, connection pooling)

## 3. Project Structure

```
leave-management-system/
├── backend/
│   ├── config/db.js              # MySQL connection pool
│   ├── middleware/auth.js        # JWT verification + role-based access control
│   ├── routes/                   # auth, leave, users, departments, notifications, reports
│   ├── utils/notify.js           # creates in-app notifications
│   ├── utils/hashSeedPasswords.js# CLI helper to generate bcrypt hashes for seed users
│   ├── server.js                 # Express app entry point
│   ├── package.json
│   └── .env
├── database/
│   └── schema.sql                # full schema + seed data (leave types, faculties, admin account)
├── frontend/
│   ├── index.html                # login page
│   ├── css/style.css
│   ├── js/api.js                 # shared fetch wrapper, session/auth helpers
│   ├── js/layout.js              # shared sidebar/topbar/notification bell
│   ├── employee/                 # Employee dashboard
│   ├── hod/                      # Head of Department dashboard + reports
│   ├── dean/                     # Dean dashboard + reports
│   ├── hr/                       # HR Administrator dashboard, staff mgmt, reports
│   └── admin/                    # System Administrator: users, departments
└── README.md
```

## 4. Setup Instructions

### Prerequisites
- Node.js 18+
- MySQL 8+ running locally or on a reachable host

### Step 1 — Create the database
```bash
mysql -u root -p < database/schema.sql
```
This creates the `leave_management_system` database, all tables, seeds the
nine leave types, three sample faculties/departments, and **one System
Administrator account**:

- Email: `admin@fuotuoke.edu.ng`
- Password: `Admin@123`

**Change this password immediately after first login.**

### Step 2 — Configure the backend
```bash
cd backend
cp .env
```
Edit `.env` with your MySQL credentials and a long random `JWT_SECRET`.

### Step 3 — Install dependencies and run
```bash
npm install
npm start          # or: npm run dev   (with nodemon auto-reload)
```
The server starts on `http://localhost:5050` and also serves the frontend
directly — you don't need a separate frontend server. Open
`http://localhost:5050` in your browser.

### Step 4 — Create real staff accounts
Log in as the System Administrator, go to **Manage Users**, and create
Employee, HOD, Dean, and HR Administrator accounts. When you create a HOD or
Dean, assign them to a department/faculty and they are automatically wired
in as that department's/faculty's approver.

To generate a bcrypt hash for any password manually (e.g. for direct SQL
seeding), run:
```bash
node backend/utils/hashSeedPasswords.js "SomePassword123!"
```

## 5. How the Approval Workflow Works

1. **Employee/HOD/Dean applies for leave** → request status starts at `pending_hod`,
   the department's HOD is notified.
2. **HOD reviews** → approve or reject.
   - If the leave type requires Dean sign-off (`leave_types.requires_dean = 1`,
     true for Annual, Maternity, Paternity, Study, and Unpaid Leave), the
     request moves to `pending_dean` and the faculty Dean is notified.
   - Otherwise it moves straight to `pending_hr`.
3. **Dean reviews** (if applicable) → approve or reject → moves to `pending_hr`,
   all active HR Administrators are notified.
4. **HR gives final approval** → status becomes `approved`, the employee's
   leave balance (`leave_balances.days_used`) is updated automatically.
5. At **every stage**, a rejection immediately ends the workflow and notifies
   the employee; an approval notifies both the employee and the next approver.
6. Every decision is logged to `leave_approvals` for a full audit trail,
   viewable via `GET /api/leave/:id/history`.

## 6. Role Summary

| Role | Can do |
|---|---|
| **Employee** | Apply for leave, view own request history & balances, cancel pending requests |
| **Head of Department (HOD)** | Everything an Employee can, plus approve/reject requests from their department's staff, view department reports |
| **Dean** | Everything an HOD can, plus approve/reject requests escalated from HODs in their faculty, view faculty-wide reports |
| **HR Administrator** | Final approval authority university-wide, manage staff records, generate/export leave reports (CSV) |
| **System Administrator** | Full user management (create/edit/deactivate/reset password/delete), manage departments & faculties, full system oversight |

## 7. Notes for Your Thesis Write-Up

- The system uses **JWT-based stateless authentication** — the token
  (containing `user_id`, `role`, `department_id`, `faculty_id`) is issued at
  login and verified on every protected request, which is what enforces RBAC
  server-side (`middleware/auth.js`).
- Passwords are never stored in plaintext — `bcryptjs` hashes them with 10
  salt rounds.
- The six core entities matching your earlier database design are extended
  here to **eight tables** (`faculties`, `departments`, `users`,
  `leave_types`, `leave_balances`, `leave_requests`, `leave_approvals`,
  `notifications`) to properly support the Dean stage and full audit trail —
  update your ER diagram/chapter accordingly if you're keeping the original
  six-table figure.
- CSV export for reports satisfies the "generate employee leave report"
  objective without requiring an extra PDF library; mention this as a design
  decision in your implementation chapter if asked.
