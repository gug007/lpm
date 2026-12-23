import Foundation

/// The sample API's `go test`: one test fails, and the run's sheet lists it.
extension DemoWorld.BgRun {
    var testsFailed: Bool { cancelledAt == nil && lines.last?.text == "FAIL" }
}

extension DemoServer {
    static let demoTestFile = "internal/routes/search_test.go"

    static func demoTestRun(cmd: String, project: String) -> (Double, [DemoWorld.BgRunLine]) {
        func line(_ at: Double, _ text: String) -> DemoWorld.BgRunLine {
            DemoWorld.BgRunLine(at: at, text: text)
        }
        return (6.0, [
            line(0, "$ \(cmd)"),
            line(1.1, "ok  \(project)/internal/auth  0.31s"),
            line(2.3, "--- FAIL: TestSearchLimit (0.02s)"),
            line(2.3, "    search_test.go:21: got status 200 on request 61, want 429"),
            line(2.3, "FAIL"),
            line(2.3, "FAIL  \(project)/internal/routes  0.58s"),
            line(3.6, "ok  \(project)/internal/store  0.74s"),
            line(4.8, "ok  \(project)/cmd/server  0.22s"),
            line(5.7, "FAIL"),
        ])
    }

    static func demoTestReport(_ run: DemoWorld.BgRun) -> [String: Any] {
        ["failedLabel": "1 failed", "passedLabel": "3 packages passed",
         "failures": [["name": "TestSearchLimit", "file": demoTestFile, "line": 21,
                       "message": "got status 200 on request 61, want 429"] as [String: Any]],
         "passes": ["internal/auth", "internal/store", "cmd/server"].map { ["name": "\(run.project)/\($0)"] }]
    }

    static let demoSearchTestGo = """
    package routes

    import (
    \t"net/http"
    \t"net/http/httptest"
    \t"testing"
    )

    func TestSearchLimit(t *testing.T) {
    \th := New(newTestStore(t))
    \tfor i := 1; i <= 61; i++ {
    \t\treq := httptest.NewRequest("GET", "/search?q=shoes", nil)
    \t\treq.Header.Set("X-API-Key", "test-key")
    \t\tw := httptest.NewRecorder()
    \t\th.ServeHTTP(w, req)
    \t\twant := http.StatusOK
    \t\tif i > 60 {
    \t\t\twant = http.StatusTooManyRequests
    \t\t}
    \t\tif w.Code != want {
    \t\t\tt.Fatalf("got status %d on request %d, want %d", w.Code, i, want)
    \t\t}
    \t}
    }

    """
}
