# FinTrack 💰

A comprehensive personal finance management application built with Angular and Node.js. Track your expenses, manage investments, and gain insights into your financial health.

![Angular](https://img.shields.io/badge/Angular-19.2-red?style=flat&logo=angular)
![Node.js](https://img.shields.io/badge/Node.js-18+-green?style=flat&logo=node.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue?style=flat&logo=typescript)
![License](https://img.shields.io/badge/License-MIT-yellow?style=flat)

## 📋 Table of Contents

- [Features](#-features)
- [Tech Stack](#-tech-stack)
- [Project Structure](#-project-structure)
- [Prerequisites](#-prerequisites)
- [Installation](#-installation)
- [Running the Application](#-running-the-application)
- [API Endpoints](#-api-endpoints)
- [Screenshots](#-screenshots)
- [Contributing](#-contributing)
- [License](#-license)

## ✨ Features

### Expense Management
- 📊 Track daily, weekly, and monthly expenses
- 🏷️ Categorize expenses for better organization
- 📈 Visualize spending patterns with interactive charts
- 🔍 Filter and search expense history

### Investment Tracking
- 💹 Monitor investment portfolio performance
- 📉 Record dated RRSP, TFSA, and FHSA contributions against annual limits
- 📊 View investment allocation and growth

### Dashboard & Analytics
- 🏠 Comprehensive overview dashboard
- 📊 Expense and investment summaries
- 📈 Visual charts powered by Chart.js
- 🎯 Financial goal tracking

### User Management
- 🔐 Secure authentication system
- 👤 User registration and login
- 🔒 Protected routes and API endpoints

## 🛠️ Tech Stack

### Frontend
- **Framework:** Angular 19.2
- **UI Components:** Angular Material
- **Charts:** Chart.js with ng2-charts
- **Styling:** SCSS
- **Server-Side Rendering:** Angular SSR

### Backend
- **Runtime:** Node.js
- **Framework:** Express.js
- **Language:** TypeScript
- **Data Storage:** MongoDB with Mongoose
- **Authentication:** HTTP-only server-side sessions with CSRF protection
- **Backend tests:** Vitest, Supertest, and isolated in-memory MongoDB

## 📁 Project Structure

```
fintrack/
├── backend/                    # Node.js/Express API server
│   ├── src/
│   │   ├── index.ts           # Server entry point
│   │   ├── app.ts             # Express app and middleware
│   │   ├── database/          # Mongoose models and migrations
│   │   ├── middleware/        # Authentication and CSRF
│   │   └── routes/            # API route handlers
│   ├── package.json
│   └── tsconfig.json
│
├── frontend/                   # Angular application
│   ├── src/
│   │   ├── app/
│   │   │   ├── auth/          # Authentication module
│   │   │   │   ├── login/
│   │   │   │   └── register/
│   │   │   ├── dashboard/     # Dashboard module
│   │   │   │   ├── expense-overview/
│   │   │   │   ├── investment-overview/
│   │   │   │   └── overview/
│   │   │   ├── expenses/      # Expense management module
│   │   │   │   ├── expense-dashboard/
│   │   │   │   ├── expense-form/
│   │   │   │   └── expense-list/
│   │   │   ├── investments/   # Investment management module
│   │   │   │   ├── contribution-limits/
│   │   │   │   ├── investment-dashboard/
│   │   │   │   ├── investment-form/
│   │   │   │   ├── investment-list/
│   │   │   │   └── ...
│   │   │   └── shared/        # Shared components & services
│   │   │       ├── components/
│   │   │       ├── guards/
│   │   │       ├── interceptors/
│   │   │       ├── interfaces/
│   │   │       └── services/
│   │   ├── index.html
│   │   ├── main.ts
│   │   └── styles.scss
│   ├── angular.json
│   ├── package.json
│   └── tsconfig.json
│
├── .gitignore
└── README.md
```

## 📋 Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** 20 LTS - [Download](https://nodejs.org/)
- **npm** (v9 or higher) - Comes with Node.js
- **MongoDB** (local instance for development)

## 🚀 Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/parthbilliechamp/fintrack.git
   cd fintrack
   ```

2. **Install backend dependencies**
   ```bash
   npm --prefix backend install
   ```

3. **Install frontend dependencies**
   ```bash
   npm --prefix frontend install
   ```

4. **Configure the backend**
   ```bash
   cp backend/.env.example backend/.env
   ```
   Set `MONGODB_URI`, `SESSION_SECRET` (at least 32 random characters), and
   `CORS_ORIGINS` for the frontend origin. Example values are for local
   development only. Production requires a secure cookie and explicit frontend
   origin; do not use the development session secret.

### Netlify + Render deployment

For the deployed frontend at `https://fintrack-360.netlify.app`, configure these
Render environment variables:

```text
NODE_ENV=production
CORS_ORIGINS=https://fintrack-360.netlify.app
SESSION_COOKIE_SECURE=true
SESSION_COOKIE_SAME_SITE=none
SESSION_SECRET=<a unique random value of at least 32 characters>
MONGODB_URI=<your persistent MongoDB connection URI>
```

`CORS_ORIGINS` must be the exact site origin (scheme and hostname, without a
trailing slash). Add any other required frontend origins as comma-separated
exact origins. Do not include credentials or database connection strings in
source control.

## 🏃 Running the Application

### Start the Backend Server

```bash
npm --prefix backend run dev
```

The API server will start at `http://localhost:3000`. MongoDB must be running
and the backend environment variables must be configured.

### Start the Frontend Development Server

In a new terminal:

```bash
npm --prefix frontend start
```

The Angular application will be available at `http://localhost:4200`

### Build for Production

**Backend:**
```bash
npm --prefix backend run build
npm --prefix backend start
```

**Frontend:**
```bash
npm --prefix frontend run build
```

### Tests

```bash
# Backend integration tests use mongodb-memory-server and ignore MONGODB_URI.
npm --prefix backend test

# Frontend unit tests require Chrome/ChromeHeadless.
npm --prefix frontend test -- --watch=false --browsers=ChromeHeadless

# Uses an ephemeral MongoDB by default; E2E_MONGODB_URI may select a disposable test DB.
npm --prefix frontend run test:e2e
```

Playwright rejects database URIs whose database name does not contain `test` or
`e2e`. CI runs E2E tests against a disposable MongoDB service.

### Money storage migration

New monetary values are stored as integer cents while the API continues to
accept and return dollar amounts. Existing dollar fields are retained for
rollback. Review the read-only conversion report before applying:

```bash
npm --prefix backend run db:migrate-money
MONGODB_URI=mongodb://localhost:27017/personal_finance_360 npm --prefix backend run db:migrate-money -- --apply
```

The apply command requires an explicit database URI. Back up persistent data
and verify the dry-run before applying. Do not apply to production without the
approved backup and release procedure.

## 🔌 API Endpoints

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | User login |
| GET | `/api/auth/session` | Restore the current session |
| POST | `/api/auth/logout` | End the current session |

### Expenses
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/expenses` | Get all expenses |
| POST | `/api/expenses` | Create a new expense |
| PUT | `/api/expenses/:id` | Update an expense |
| DELETE | `/api/expenses/:id` | Delete an expense |

### Investments
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/investments` | Get all investments |
| POST | `/api/investments` | Create a new investment |
| PUT | `/api/investments/:id` | Update an investment |
| DELETE | `/api/investments/:id` | Delete an investment |
| POST | `/api/investments/contributions` | Record a dated contribution |
| GET | `/api/investments/contributions?year=YYYY` | List contributions for a year |
| GET | `/api/investments/limits/status?year=YYYY` | Get annual contribution usage |

### Health Check
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Check API status |

## 🖼️ Screenshots

*Coming soon...*

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

<p align="center">
  Made with ❤️ by <a href="https://github.com/parthbilliechamp">Parth Champaneria</a>
</p>
