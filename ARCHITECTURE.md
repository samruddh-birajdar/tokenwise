# TokenWise Architecture

## Overview
TokenWise is an LLM workload cost optimizer. It estimates current model spending and compares it with optimized routing strategies.

## Technology Stack
- Frontend: React, TypeScript, Vite
- Styling: CSS and Tailwind
- Backend: Vercel serverless functions
- Database: Neon PostgreSQL
- AI intake: Groq API
- Charts: Recharts
- Testing: Vitest

## Application Flow
1. User enters workload details manually or describes them in plain English.
2. The frontend validates workload inputs.
3. The AI intake endpoint converts natural language into structured workload data.
4. The deterministic cost engine calculates estimated current and optimized costs.
5. Results show potential savings and model recommendations.
6. Users can submit an email to save a report.
7. The backend stores reports in PostgreSQL and provides public report retrieval.

## Backend Endpoints
- `POST /api/parse-workload`: Parses natural-language workload descriptions using Groq.
- `POST /api/save-report`: Validates and stores report data.
- `GET /api/reports/:id`: Retrieves a saved report.

## Database
PostgreSQL stores reports and supporting rate-limit and budget data. The schema is maintained in `database/schema.sql`.

## Security
- API credentials are stored in server-side environment variables.
- Secrets are not included in frontend code.
- Environment files are excluded through `.gitignore`.
- Server-side validation and rate limiting help protect endpoints.

## Cost Calculation
Cost calculations are deterministic and implemented in `src/lib/costCalculator.ts`. AI intake does not determine final cost calculations.
