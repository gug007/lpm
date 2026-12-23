package cx.lpm.mobile.core.demo

import cx.lpm.mobile.core.demo.DemoWorld.BgRunLine

// The sample API's `go test`: one test fails, and the run's sheet lists it.

internal const val DEMO_TEST_FILE = "internal/routes/search_test.go"

internal val DemoWorld.BgRun.testsFailed: Boolean
    get() = cancelledAt == null && lines.lastOrNull()?.text == "FAIL"

internal fun demoTestRun(cmd: String, project: String): Pair<Double, List<BgRunLine>> =
    6.0 to listOf(
        BgRunLine(0.0, "$ $cmd"),
        BgRunLine(1.1, "ok  $project/internal/auth  0.31s"),
        BgRunLine(2.3, "--- FAIL: TestSearchLimit (0.02s)"),
        BgRunLine(2.3, "    search_test.go:21: got status 200 on request 61, want 429"),
        BgRunLine(2.3, "FAIL"),
        BgRunLine(2.3, "FAIL  $project/internal/routes  0.58s"),
        BgRunLine(3.6, "ok  $project/internal/store  0.74s"),
        BgRunLine(4.8, "ok  $project/cmd/server  0.22s"),
        BgRunLine(5.7, "FAIL")
    )

internal fun demoTestReport(run: DemoWorld.BgRun): Map<String, Any?> = mapOf(
    "failedLabel" to "1 failed",
    "passedLabel" to "3 packages passed",
    "failures" to listOf(
        mapOf(
            "name" to "TestSearchLimit",
            "file" to DEMO_TEST_FILE,
            "line" to 21,
            "message" to "got status 200 on request 61, want 429"
        )
    ),
    "passes" to listOf("internal/auth", "internal/store", "cmd/server")
        .map { mapOf("name" to "${run.project}/$it") }
)

internal val demoSearchTestGo = """
package routes

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestSearchLimit(t *testing.T) {
	h := New(newTestStore(t))
	for i := 1; i <= 61; i++ {
		req := httptest.NewRequest("GET", "/search?q=shoes", nil)
		req.Header.Set("X-API-Key", "test-key")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		want := http.StatusOK
		if i > 60 {
			want = http.StatusTooManyRequests
		}
		if w.Code != want {
			t.Fatalf("got status %d on request %d, want %d", w.Code, i, want)
		}
	}
}
""".trimStart('\n')
