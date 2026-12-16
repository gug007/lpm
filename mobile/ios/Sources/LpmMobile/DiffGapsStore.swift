import Foundation

/// The unchanged lines put back into the diffs on the Changes screen, around the gaps
/// tapped there. Each file's text comes from the Mac once per diff. Reached as
/// `model.git.gaps`; keys are the review's `diffKey`.
@Observable @MainActor
final class DiffGapsStore {
    enum Step: Equatable { case loading(DiffGap), failed(DiffGap) }

    /// The gap last tapped in a file, while its lines are on their way or didn't come.
    private(set) var steps: [String: Step] = [:]

    @ObservationIgnored private var opened: [String: [ClosedRange<Int>]] = [:]
    @ObservationIgnored private var files: [String: [String]] = [:]
    @ObservationIgnored private var waiting: [String: [([String]?) -> Void]] = [:]
    @ObservationIgnored private let timeout = GenerationTimeout<String>()

    /// What a file's diff shows beyond its own lines.
    struct Opened {
        let file: [String]
        let ranges: [ClosedRange<Int>]
    }

    func opened(_ key: String) -> Opened? {
        guard let file = files[key], let ranges = opened[key], !ranges.isEmpty else { return nil }
        return Opened(file: file, ranges: ranges)
    }

    /// A tap on `gap`: fetches the file if this diff's isn't here, then `show`. `last` is
    /// the last line the diff shows, in the new file's numbers.
    func open(_ gap: DiffGap, key: String, last: Int, fetch: () -> Void, show: @escaping () -> Void) {
        steps[key] = .loading(gap)
        withFile(key, fetch: fetch) { [weak self] file in
            guard let self else { return }
            guard let file else { return self.fail(key) }
            var gap = gap
            if gap.count == nil { gap = DiffGap(place: gap.place, count: file.count - last, start: gap.start) }
            self.opened[key, default: []] += gap.opening
            show()
        }
    }

    /// The diff changed: the lines put back are read again before `show`, which doesn't
    /// wait long for them.
    func refresh(_ key: String, fetch: () -> Void, show: @escaping () -> Void) {
        files[key] = nil
        steps[key] = nil
        guard opened[key]?.isEmpty == false else { return show() }
        withFile(key, fetch: fetch) { _ in show() }
        Task { [weak self] in
            try? await Task.sleep(for: .seconds(1))
            if self?.waiting[key] != nil { show() }
        }
    }

    /// The diff was built with its lines put back, unless the file isn't the one it's of.
    func shown(_ key: String, fits: Bool) {
        guard !fits else { return steps[key] = nil }
        opened[key] = nil
        files[key] = nil
        fail(key)
    }

    /// How many lines the new file has, once its text is here.
    func total(_ key: String) -> Int? { files[key]?.count }

    private func fail(_ key: String) {
        guard case .loading(let gap) = steps[key] else { return }
        steps[key] = .failed(gap)
    }

    private func withFile(_ key: String, fetch: () -> Void, done: @escaping ([String]?) -> Void) {
        if let file = files[key] { return done(file) }
        waiting[key, default: []].append(done)
        guard waiting[key]?.count == 1 else { return }
        fetch()
        timeout.arm(key, seconds: 20) { [weak self] in self?.apply(key, text: nil) }
    }

    /// The file's text, or nil when the Mac couldn't send it whole.
    func apply(_ key: String, text: String?) {
        guard let done = waiting.removeValue(forKey: key) else { return }
        timeout.cancel(key)
        let file = text.map(DiffExpansion.lines)
        files[key] = file
        done.forEach { $0(file) }
    }
}
