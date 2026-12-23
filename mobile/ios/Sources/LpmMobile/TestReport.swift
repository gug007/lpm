import Foundation

/// What a run's tests came to, read from the tool's output by the Mac that ran it
/// (mirrors the Rust `TestReport` and the desktop's testReport.ts).
struct TestReport: Equatable {
    struct Failure: Equatable {
        let name: String
        let file: String
        let line: Int?
        let message: String
        /// "Not run" for a file that never got to its tests, "Error" for a test that
        /// couldn't be set up.
        let tag: String

        init(_ o: [String: Any]) {
            name = o["name"] as? String ?? ""
            file = o["file"] as? String ?? ""
            line = o["line"] as? Int
            message = o["message"] as? String ?? ""
            tag = o["tag"] as? String ?? ""
        }

        /// "src/cart.test.ts:12"; empty when the tool named no file.
        var place: String { line.map { "\(file):\($0)" } ?? file }

        /// Where the file may be, likeliest first: a tool names it from the folder it
        /// ran in, `folder`.
        func paths(from folder: String) -> [String] {
            guard !file.isEmpty else { return [] }
            guard !folder.isEmpty, !file.hasPrefix("/") else { return [file] }
            return [folder.hasSuffix("/") ? folder + file : "\(folder)/\(file)", file]
        }
    }

    struct Pass: Equatable {
        let name: String
        /// How many tests a file stands for.
        let count: Int?

        init(_ o: [String: Any]) {
            name = o["name"] as? String ?? ""
            count = o["count"] as? Int
        }
    }

    enum Tab: Hashable { case failed, passed, output }

    /// "5 failed, 1 not run"; empty when nothing did.
    let failedLabel: String
    /// "4 passed"; empty when nothing did.
    let passedLabel: String
    let failures: [Failure]
    let passes: [Pass]
    /// What a list leaves out, under it.
    let failuresNote: String
    let passesNote: String

    init?(_ o: [String: Any]?) {
        guard let o else { return nil }
        failedLabel = o["failedLabel"] as? String ?? ""
        passedLabel = o["passedLabel"] as? String ?? ""
        failures = (o["failures"] as? [[String: Any]] ?? []).map(Failure.init)
        passes = (o["passes"] as? [[String: Any]] ?? []).map(Pass.init)
        failuresNote = o["failuresNote"] as? String ?? ""
        passesNote = o["passesNote"] as? String ?? ""
    }

    var tabs: [(tab: Tab, label: String)] {
        [(.failed, failedLabel), (.passed, passedLabel), (.output, "Output")].filter { !$0.1.isEmpty }
    }

    /// What failed comes first. A run that failed with no test to blame, such as one
    /// under its coverage limit, says why only in its output.
    func openingTab(success: Bool) -> Tab {
        if !failures.isEmpty { return .failed }
        return success && !passes.isEmpty ? .passed : .output
    }
}
