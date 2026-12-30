import Foundation

/// Keep awake on the live Mac. The Mac owns it; this mirrors what it reports and
/// asks it to change.
@Observable @MainActor
final class KeepAwakeStore {
    @ObservationIgnored weak var model: AppModel?

    private(set) var state: MacKeepAwake?
    /// When the set time or the after-agents countdown ends, on this phone's clock.
    private(set) var endsAt: Date?
    var error: String?
    /// What Keep awake was before a limit bar's button started it, by what waits for the
    /// reset (`KeepAwakeStore+Limit`).
    var held: [String: LimitAwake.Before] = [:]
    /// Requests from Siri or Shortcuts waiting on the Mac's answer, by request.
    @ObservationIgnored private var waiting: [UUID: CheckedContinuation<String?, Never>] = [:]

    func left(at now: Date) -> TimeInterval? {
        endsAt.map { max(0, $0.timeIntervalSince(now)) }
    }

    // MARK: from the Mac

    func noteReady(features: Set<String>) {
        guard features.contains(LpmClient.keepAwakeFeature) else {
            state = nil
            endsAt = nil
            return
        }
        model?.client?.keepAwake()
    }

    func apply(_ next: MacKeepAwake) {
        state = next
        endsAt = next.endsIn.map { Date().addingTimeInterval(Double($0) / 1000) }
    }

    func answered(_ next: MacKeepAwake?, error: String?) {
        if let next { apply(next) }
        self.error = error
        finishWaiting(error)
    }

    func handleConnectionReset() {
        error = nil
        finishWaiting("The connection dropped before the Mac answered.")
    }

    // MARK: to the Mac

    func set(_ mode: MacKeepAwake.Mode, minutes: Int? = nil) {
        error = nil
        model?.client?.keepAwakeSet(mode: mode.rawValue, minutes: minutes)
    }

    /// Set `mode` and wait for the Mac's answer: nil once it took, else why not.
    func request(_ mode: MacKeepAwake.Mode, timeout: Duration = .seconds(15)) async -> String? {
        guard model?.client != nil else { return "Not connected." }
        let id = UUID()
        return await withCheckedContinuation { continuation in
            waiting[id] = continuation
            set(mode)
            Task { @MainActor [weak self] in
                try? await Task.sleep(for: timeout)
                self?.waiting.removeValue(forKey: id)?.resume(returning: "The Mac didn't answer.")
            }
        }
    }

    private func finishWaiting(_ error: String?) {
        let all = waiting.values
        waiting = [:]
        for continuation in all { continuation.resume(returning: error) }
    }

    /// Adds `minutes` to the set time or the after-agents countdown that is running.
    func extend(minutes: Int) {
        error = nil
        model?.client?.keepAwakeSet(mode: "extend", minutes: minutes)
    }
}
