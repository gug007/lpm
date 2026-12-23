import type { ActionDone } from "../../../hooks/actionRunCapture";
import type { TestReport } from "../../../testReport";
import type { SeedLine } from "../types";

interface TestResult {
  done: ActionDone;
  // What running only the failed tests prints.
  failedOnly?: SeedLine[];
}

const passed = (count: number, passes: TestReport["passes"], passesNote?: string): TestResult => ({
  done: {
    success: true,
    tests: { failedLabel: "", passedLabel: `${count} passed`, failures: [], passes, passesNote },
  },
});

// How each sample project's test action ends, by project and action.
export const TEST_RESULTS: Record<string, Record<string, TestResult>> = {
  "saas-app": {
    test: passed(9, [
      { name: "src/lib/auth.test.ts", count: 3 },
      { name: "src/lib/utils.test.ts", count: 3 },
      { name: "src/components/button.test.tsx", count: 3 },
    ]),
  },
  "mobile-app": {
    test: passed(
      6,
      [{ name: "src/lib/session.test.ts" }, { name: "src/screens/PlansScreen.test.tsx" }],
      "Jest names the files where every test passed",
    ),
  },
  "auth-service": {
    test: {
      done: {
        success: false,
        error: "exit status 1",
        tests: {
          failedLabel: "1 failed",
          passedLabel: "2 packages passed",
          failures: [
            {
              name: "TestGraceWindowIncludesItsLastMoment",
              file: "internal/auth/rotation_test.go",
              line: 41,
              message: "2 keys after an hour, want the outgoing key until its hour is over",
            },
          ],
          passes: [
            { name: "github.com/you/auth-service/internal/api" },
            { name: "github.com/you/auth-service/internal/db" },
          ],
          rerun: "go test ./... -run '^(TestGraceWindowIncludesItsLastMoment)$'",
        },
      },
      failedOnly: [
        { text: "ok   github.com/you/auth-service/internal/api    0.098s [no tests to run]", color: "green", at: 300 },
        { text: "--- FAIL: TestGraceWindowIncludesItsLastMoment (0.00s)", color: "red", at: 450 },
        {
          text: "    rotation_test.go:41: 2 keys after an hour, want the outgoing key until its hour is over",
          color: "default",
          at: 450,
        },
        { text: "FAIL github.com/you/auth-service/internal/auth   0.121s", color: "red", at: 500 },
        { text: "ok   github.com/you/auth-service/internal/db     0.103s [no tests to run]", color: "green", at: 600 },
        { text: "FAIL", color: "red", at: 650 },
      ],
    },
  },
};

// The same run of only its failed tests: nothing else had a chance to pass.
export function failedOnlyDone(done: ActionDone): ActionDone {
  return { ...done, tests: done.tests && { ...done.tests, passedLabel: "", passes: [] } };
}
