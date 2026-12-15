import Foundation

enum MacRequestError: LocalizedError {
    case mac(String)
    case timedOut
    case disconnected

    var errorDescription: String? {
        switch self {
        case .mac(let message): return message
        case .timedOut: return "The Mac didn't answer in time."
        case .disconnected: return "Lost the connection to the Mac."
        }
    }

    /// The Mac may have done what was asked without getting to say so.
    var unanswered: Bool {
        if case .mac = self { return false }
        return true
    }
}

/// Matches each reply to the request waiting on it. The Mac answers these on a
/// worker, so replies can arrive out of order and are paired by `reqId`, not by
/// arrival.
@MainActor
final class MacRequests<Reply> {
    private let timeout: Duration
    private var waiting: [String: CheckedContinuation<Reply, Error>] = [:]

    init(timeout: Duration) {
        self.timeout = timeout
    }

    /// `timeout`, when given, stands in for the usual one.
    func request(timeout: Duration? = nil, _ send: (String) -> Void) async throws -> Reply {
        let reqId = UUID().uuidString
        let limit = timeout ?? self.timeout
        return try await withCheckedThrowingContinuation { continuation in
            waiting[reqId] = continuation
            send(reqId)
            Task { [weak self] in
                try? await Task.sleep(for: limit)
                self?.finish(reqId, .failure(MacRequestError.timedOut))
            }
        }
    }

    /// A reply, or the Mac's refusal when it carried none.
    func deliver(reqId: String, _ reply: Reply?, error: String?) {
        finish(reqId, reply.map { .success($0) } ?? .failure(MacRequestError.mac(error ?? "")))
    }

    func failAll() {
        for reqId in Array(waiting.keys) {
            finish(reqId, .failure(MacRequestError.disconnected))
        }
    }

    private func finish(_ reqId: String, _ result: Result<Reply, Error>) {
        waiting.removeValue(forKey: reqId)?.resume(with: result)
    }
}
