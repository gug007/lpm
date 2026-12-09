import Foundation

/// Demo handler for Stop Agent Sign-ins: the demo Mac closes its agent browsers
/// and puts its one Always login back on Ask.
extension DemoServer {
    func registerSignInStopHandlers() {
        register("stopSignins") { [weak self] _ in
            self?.pushAfter(0.6, ["t": "stopSignins", "ok": true, "changed": 1])
        }
    }
}
