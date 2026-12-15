# Tests

## Automated Tests
Tests use Vitest.

### AI Intake Validation
File: `src/lib/aiIntakeValidation.test.ts`
- 6 tests passed.

### Cost Calculator
File: `src/lib/costCalculator.test.ts`
- 20 tests passed.

## Total
26 tests passed during local validation.

## Manual Testing Still Recommended
- Test all workload form fields.
- Test natural-language parsing with valid and invalid inputs.
- Test report submission and database persistence.
- Test public report links in an incognito browser.
- Test rate limiting and daily AI budget enforcement.
- Run Lighthouse on the deployed application.
