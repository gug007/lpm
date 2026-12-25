import SwiftUI

/// Asks before copies are removed, naming the work only they have. It opens when the
/// Mac has looked. When that takes a while it opens saying so, and its text gives way to
/// the answer.
struct RemoveCopiesQuestion: ViewModifier {
    private static let patience: Duration = .milliseconds(1500)
    /// The Mac asks GitHub or GitLab about each merged copy in turn. Without an answer
    /// by then, their commits are named as only being here.
    private static let lookup: Duration = .seconds(30)

    @Environment(AppModel.self) private var model
    @Binding var removing: [Project]
    var merged = false
    let remove: @MainActor ([Project]) -> Void

    @State private var asked: [Project] = []
    @State private var isAsking = false
    @State private var pullRequests: [String: CopyRemoval.PullRequest] = [:]
    @State private var isChecked = false

    func body(content: Content) -> some View {
        content
            .confirmationDialog(CopyRemoval.title(asked.count), isPresented: presented, titleVisibility: .visible) {
                Button("Remove", role: .destructive) {
                    Haptics.warning()
                    close()
                    remove(asked)
                }
                Button("Cancel", role: .cancel) { close() }
            } message: {
                Text(message)
            }
            .task(id: removing.map(\.name)) { await ask() }
    }

    private var presented: Binding<Bool> {
        Binding(get: { isAsking }, set: { if !$0, isAsking { close() } })
    }

    private func close() {
        isAsking = false
        removing = []
    }

    private var message: String {
        let going = asked.map { model.going($0, pullRequest: pullRequests[$0.name], isChecked: isChecked) }
        if merged { return CopyRemoval.message(forMerged: going) }
        return going.first.map { CopyRemoval.message(for: $0) } ?? ""
    }

    private func ask() async {
        let copies = removing
        guard !copies.isEmpty else { return }
        for copy in copies {
            model.git.load(copy.name)
            model.loadCopyScripts(copy.name)
        }
        pullRequests = [:]
        isChecked = false
        let look = Task { await check(copies) }
        defer { look.cancel() }
        await wait(atMost: Self.patience) { isChecked && !copies.contains(where: isReadingScripts) }
        guard !Task.isCancelled else { return }
        asked = copies
        isAsking = true
        guard !isChecked else { return }
        await wait { isChecked }
        await wait(atMost: Self.patience) { openQuestion != nil }
        guard !Task.isCancelled else { return }
        showAnswer()
    }

    private var openQuestion: UIAlertController? {
        let top = UIApplication.topViewController as? UIAlertController
        return top?.title == CopyRemoval.title(asked.count) ? top : nil
    }

    /// SwiftUI draws a question's text once, as it opens. Closing it to open another would
    /// let a tap on Remove through to the list.
    private func showAnswer() {
        guard let question = openQuestion else { return }
        question.message = message
        question.view.setNeedsLayout()
        let container = question.presentationController?.containerView
        container?.setNeedsLayout()
        UIView.animate(withDuration: 0.25) { container?.layoutIfNeeded() }
        UIAccessibility.post(notification: .announcement, argument: message)
    }

    /// Reads what only the copies have, then whether the commits among it have merged.
    private func check(_ copies: [Project]) async {
        await wait { !copies.contains(where: isChecking) }
        guard !Task.isCancelled else { return }
        let names = copies.map(\.name).filter {
            guard !model.git.loadFailed.contains($0),
                  let only = model.git.snapshots[$0]?.onlyHere, only.head != nil else { return false }
            return only.headCommits > 0
        }
        let before = model.mergedCopies.answers
        if !names.isEmpty, model.mergedCopies.lookAgain(at: names) {
            for name in names { pullRequests[name] = .asking }
            await wait(atMost: Self.lookup) { model.mergedCopies.answers != before }
            guard !Task.isCancelled else { return }
            let found = model.mergedCopies.answers == before ? [] : model.mergedCopies.copies
            for name in names { pullRequests[name] = .answered(found.first { $0.project == name }) }
        }
        isChecked = true
    }

    private func isChecking(_ copy: Project) -> Bool { model.git.loading.contains(copy.name) }

    private func isReadingScripts(_ copy: Project) -> Bool {
        model.canSetCopyScripts && model.copyScripts[copy.name] == nil
    }

    /// `GitReviewStore.load` gives up by itself, so a wait for it always ends.
    private func wait(atMost limit: Duration? = nil, until done: () -> Bool) async {
        let start = ContinuousClock.now
        while !done(), !Task.isCancelled, limit.map({ start.duration(to: .now) < $0 }) ?? true {
            try? await Task.sleep(for: .milliseconds(50))
        }
    }
}

extension AppModel {
    /// What's known of a copy about to go. `isChecked` once every copy asked about has
    /// been looked at; `pullRequest` is nil for one that needed none.
    func going(_ copy: Project, pullRequest: CopyRemoval.PullRequest?, isChecked: Bool) -> CopyRemoval.Going {
        CopyRemoval.Going(project: copy, snapshot: git.snapshots[copy.name],
                          checking: git.loading.contains(copy.name) || (!isChecked && pullRequest == nil),
                          cleanup: copyCleanup(copy), pullRequest: pullRequest ?? .unasked,
                          failed: git.loadFailed.contains(copy.name))
    }
}
