import Foundation

/// Reviewing pull requests from the phone, reached as `model.prReview`: the ones
/// waiting on you in each project, one opened with its files, discussion and
/// your notes on its lines, the review sent back, and on your own pull request,
/// who reviews it and bringing its base branch in. The Mac asks GitHub through
/// `gh`, so the phone never holds a GitHub token.
@Observable @MainActor
final class PrReviewStore {
    @ObservationIgnored weak var model: AppModel?
    var client: LpmClient? { model?.client }

    var waiting: [String: [WaitingPr]] = [:]
    var waitingErrors: [String: String] = [:]
    @ObservationIgnored var waitingAsked: [String: Date] = [:]

    var details: [PrKey: PrDetails] = [:]
    var discussions: [PrKey: PrDiscussion] = [:]
    var detailErrors: [PrKey: String] = [:]
    @ObservationIgnored var detailsAsked: [PrKey: Date] = [:]

    var files: [PrKey: [PrFile]] = [:]
    /// The commit `files` are of, which the review is left on: a push in the
    /// meantime can't move its notes onto other lines.
    @ObservationIgnored private(set) var filesCommit: [PrKey: String] = [:]
    /// The files before the last push, for a note being written on them.
    @ObservationIgnored private var filesBefore: [PrKey: (commit: String, files: [PrFile])] = [:]
    var filesMore: [PrKey: Bool] = [:]
    /// Pull requests whose files a push changed since Files was last opened here.
    private(set) var newCommits: Set<PrKey> = []
    var filesErrors: [PrKey: String] = [:]
    /// Each file's diff parsed off the main thread, by path.
    var parsed: [PrKey: [String: ParsedDiff]] = [:]

    /// The files marked viewed, and what each held then, by path.
    var viewed: [PrKey: [String: String]] = [:]

    /// Notes on lines and the review being written; kept until it's sent.
    var notes: [PrKey: [PrLineNote]] = [:]
    var drafts: [PrKey: PrReviewDraft] = [:]
    var submitting: Set<PrKey> = []
    var submitErrors: [PrKey: String] = [:]
    /// The last review each pull request got from here, for the screen to close on.
    var submitted: [PrKey: PrVerdict] = [:]

    var choices: [PrKey: PrReviewerChoices] = [:]
    var choicesErrors: [PrKey: String] = [:]
    var savingReviewers: Set<PrKey> = []
    var reviewerErrors: [PrKey: String] = [:]
    /// Counts saves that went through, for the sheet to close on.
    var reviewersSaved = 0

    var updating: Set<PrKey> = []
    var updateErrors: [PrKey: String] = [:]
    /// What the last Update Branch did, by project.
    var updated: [String: String] = [:]

    @ObservationIgnored var updateFromMenu: Set<PrKey> = []
    @ObservationIgnored let timeout = GenerationTimeout<String>()
    private static let late = "Your Mac didn't answer. Check it's awake and try again."
    private static let unconfirmed = "Your Mac didn't say whether your review went through. "
        + "Check the reviewers and conversation above before you send it again."
    private static let offline = "Not connected to your Mac. Try again once it's back."

    var available: Bool { client?.hostFeatures.contains(LpmClient.prReviewFeature) == true }

    /// Whether `project` has pull requests to review here: its repository is on GitHub.
    func canReview(_ project: String) -> Bool {
        available && model?.git.snapshots[project]?.canReviewPrs == true
    }

    // MARK: waiting on you

    /// Asks again at most once a minute unless `fresh`, as the CI row does.
    func loadWaiting(_ project: String, fresh: Bool = false) {
        guard available, fresh || Self.due(waitingAsked[project]) else { return }
        waitingAsked[project] = Date()
        client?.requestPrReviewRequests(project: project)
        timeout.arm("waiting\u{0}" + project, seconds: 45) { [weak self] in
            self?.waitingErrors[project] = Self.late
        }
    }

    private static func due(_ asked: Date?) -> Bool {
        asked.map { Date().timeIntervalSince($0) >= 55 } ?? true
    }

    // MARK: one pull request

    /// Asks again at most once a minute unless `fresh`: its screen comes back from
    /// Files and Conversation many times in one review.
    func load(_ key: PrKey, fresh: Bool = false) {
        guard available, fresh || Self.due(detailsAsked[key]) else { return }
        detailsAsked[key] = Date()
        detailErrors[key] = nil
        ask("prReview", key)
    }

    func loadFiles(_ key: PrKey) {
        guard available else { return }
        filesErrors[key] = nil
        ask("prFiles", key, seconds: 60)
    }

    func openedFiles(_ key: PrKey) { newCommits.remove(key) }

    func note(_ key: PrKey, id: String) -> PrLineNote? {
        notes[key]?.first { $0.id == id }
    }

    /// Keep `note`, or take it away when its text is empty. `commit` is the one whose
    /// files it was written on, when a push may have changed them since.
    func setNote(_ key: PrKey, _ note: PrLineNote, on commit: String? = nil) {
        submitErrors[key] = nil
        let empty = note.body.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        var note = note
        if let commit, commit != filesCommit[key] {
            guard let before = filesBefore[key], before.commit == commit,
                  let placed = PrNotePlacing.place(note, from: before.files, to: files[key] ?? []) else {
                if !empty { addToSummary(key, [note]) }
                return
            }
            note = placed
        }
        var list = notes[key] ?? []
        list.removeAll { $0.id == note.id }
        if !empty { list.append(note) }
        notes[key] = list
    }

    /// `list` as of `commit` in place of the files shown. Notes follow their code; one
    /// whose code the push changed goes into the review's summary, so its words are kept.
    private func take(_ key: PrKey, _ list: [PrFile], commit: String) {
        if let old = files[key], let was = filesCommit[key], was != commit {
            filesBefore[key] = (was, old)
            newCommits.insert(key)
            parsed[key] = nil
            var placed: [PrLineNote] = [], lost: [PrLineNote] = []
            for note in notes[key] ?? [] {
                if let moved = PrNotePlacing.place(note, from: old, to: list),
                   !placed.contains(where: { $0.id == moved.id }) {
                    placed.append(moved)
                } else {
                    lost.append(note)
                }
            }
            notes[key] = placed
            addToSummary(key, lost)
        }
        files[key] = list
        filesCommit[key] = commit
    }

    private func addToSummary(_ key: PrKey, _ lost: [PrLineNote]) {
        guard !lost.isEmpty else { return }
        var draft = drafts[key] ?? PrReviewDraft()
        draft.body = ([draft.body] + lost.map(\.inSummary)).filter { !$0.isEmpty }.joined(separator: "\n\n")
        drafts[key] = draft
    }

    func submit(_ key: PrKey) {
        guard available, !submitting.contains(key) else { return }
        guard model?.connection == .ready else {
            submitErrors[key] = Self.offline
            return
        }
        submitting.insert(key)
        submitErrors[key] = nil
        submitted[key] = nil
        act("prSubmitReview", key, review(key))
    }

    /// The screen closed on the review it sent, so the next one closes it too.
    func closedOnSubmitted(_ key: PrKey) { submitted[key] = nil }

    func review(_ key: PrKey) -> [String: Any] {
        let draft = drafts[key] ?? PrReviewDraft()
        return [
            "verdict": draft.verdict.rawValue,
            "body": draft.body,
            "commit": filesCommit[key].flatMap { $0.isEmpty ? nil : $0 } ?? details[key]?.headSha ?? "",
            "notes": (notes[key] ?? []).map(\.wire),
        ]
    }

    // MARK: your own pull request

    func loadReviewers(_ key: PrKey) {
        guard available else { return }
        choicesErrors[key] = nil
        ask("prReviewers", key)
    }

    func saveReviewers(_ key: PrKey, add: [String], remove: [String]) {
        guard available, !savingReviewers.contains(key) else { return }
        guard model?.connection == .ready else {
            reviewerErrors[key] = Self.offline
            return
        }
        savingReviewers.insert(key)
        reviewerErrors[key] = nil
        act("prSetReviewers", key, ["add": add, "remove": remove])
    }

    /// From the Git menu the outcome shows as the project's notice or alert; from
    /// the CI sheet, under its button.
    func updateBranch(_ key: PrKey, fromMenu: Bool = false) {
        guard available, !updating.contains(key) else { return }
        updated[key.project] = nil
        guard model?.connection == .ready else {
            if fromMenu {
                model?.git.opError[key.project] = GitOpError(title: "Couldn't update the branch", message: Self.offline)
            } else {
                updateErrors[key] = Self.offline
            }
            return
        }
        if fromMenu { updateFromMenu.insert(key) } else { updateFromMenu.remove(key) }
        updating.insert(key)
        updateErrors[key] = nil
        act("prUpdateBranch", key)
    }

    private func ask(_ verb: String, _ key: PrKey, seconds: Double = 45) {
        client?.requestPr(verb, project: key.project, number: key.number)
        wait(verb, key, seconds: seconds)
    }

    private func act(_ verb: String, _ key: PrKey, _ extra: [String: Any] = [:]) {
        client?.actOnPr(verb, project: key.project, number: key.number, extra)
        wait(verb, key, seconds: 60)
    }

    private func wait(_ verb: String, _ key: PrKey, seconds: Double) {
        timeout.arm("\(verb)\u{0}\(key.project)\u{0}\(key.number)", seconds: seconds) { [weak self] in
            self?.apply(PrReply(["t": verb, "project": key.project, "number": key.number, "ok": false,
                                 "error": verb == "prSubmitReview" ? Self.unconfirmed : Self.late]))
        }
    }

    // MARK: replies

    func apply(_ reply: PrReply) {
        let key = reply.key
        timeout.cancel("\(reply.verb)\u{0}\(key.project)\u{0}\(key.number)")
        let o = reply.body
        switch reply.verb {
        case "prReviewRequests":
            timeout.cancel("waiting\u{0}" + reply.project)
            waitingErrors[reply.project] = reply.error
            if reply.error == nil {
                waiting[reply.project] = (o["prs"] as? [[String: Any]] ?? []).compactMap(WaitingPr.init)
            }
        case "prReview":
            detailErrors[key] = reply.error
            if reply.error != nil { detailsAsked[key] = nil }
            guard reply.error == nil, let pr = (o["pr"] as? [String: Any]).flatMap(PrDetails.init) else { return }
            details[key] = pr
            discussions[key] = (o["discussion"] as? [String: Any]).flatMap { PrDiscussion($0, prompt: "") }
            if pr.mine, drafts[key] == nil { drafts[key] = PrReviewDraft(verdict: .comment) }
            if let commit = filesCommit[key], commit != pr.headSha { loadFiles(key) }
        case "prFiles":
            filesErrors[key] = reply.error
            guard reply.error == nil else { return }
            let list = (o["files"] as? [[String: Any]] ?? []).compactMap(PrFile.init)
            take(key, list, commit: o["commit"] as? String ?? "")
            filesMore[key] = o["more"] as? Bool ?? false
            parse(key, list)
        case "prSubmitReview":
            submitting.remove(key)
            submitErrors[key] = reply.error
            guard reply.error == nil else { return load(key, fresh: true) }
            submitted[key] = PrVerdict(rawValue: o["verdict"] as? String ?? "") ?? .comment
            notes[key] = nil
            drafts[key] = nil
            newCommits.remove(key)
            waiting[key.project]?.removeAll { $0.number == key.number }
            loadWaiting(key.project, fresh: true)
        case "prReviewers":
            choicesErrors[key] = reply.error
            if reply.error == nil, let c = o["reviewers"] as? [String: Any] { choices[key] = PrReviewerChoices(c) }
        case "prSetReviewers":
            savingReviewers.remove(key)
            reviewerErrors[key] = reply.error
            guard reply.error == nil else { return }
            reviewersSaved += 1
            choices[key] = nil
            model?.gitChecks.load(key.project)
        case "prUpdateBranch":
            updating.remove(key)
            let menu = updateFromMenu.remove(key) != nil
            if let error = reply.error {
                if menu {
                    model?.git.opError[key.project] = GitOpError(title: "Couldn't update the branch", message: error)
                } else {
                    updateErrors[key] = error
                }
                return
            }
            let base = model?.gitChecks.checks(key.project)?.pr?.merge?.base ?? ""
            let current = o["upToDate"] as? Bool ?? false
            let pulled = current ? nil : (o["pulled"] as? String).flatMap(PrBranchPull.init)
            if menu {
                let into = base.isEmpty ? "" : " with \(base)"
                model?.git.announce(key.project, current ? "Already up to date\(into)" : "Branch updated\(into)",
                                    detail: pulled?.text)
            } else {
                let from = base.isEmpty ? "its base branch" : base
                updated[key.project] = current
                    ? "Already up to date with \(from)."
                    : ["Brought in the latest changes from \(from). Checks run again.", pulled?.text]
                        .compactMap { $0 }.joined(separator: " ")
            }
            if pulled == .here { model?.git.load(key.project) }
            model?.gitChecks.load(key.project)
        default:
            break
        }
    }

    private func parse(_ key: PrKey, _ list: [PrFile]) {
        let todo = list.filter { !$0.diff.isEmpty }.map { ($0.path, $0.diff) }
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            var out: [String: ParsedDiff] = [:]
            for (path, diff) in todo { out[path] = ParsedDiff(diff, ext: (path as NSString).pathExtension) }
            DispatchQueue.main.async {
                guard let self, self.files[key]?.map(\.diff) == list.map(\.diff) else { return }
                self.parsed[key] = out
            }
        }
    }

    func handleConnectionReset() {
        timeout.cancelAll()
        detailsAsked = [:]
        for key in submitting { submitErrors[key] = Self.unconfirmed }
        submitting = []
        savingReviewers = []
        updating = []
    }
}

extension AppModel {
    func wirePrReview(_ c: LpmClient) {
        c.onPrReview = { [weak self] in self?.prReview.apply($0) }
    }
}
