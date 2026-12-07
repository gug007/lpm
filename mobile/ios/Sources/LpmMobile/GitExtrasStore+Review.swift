import Foundation

/// The review on the branch's pull request and the comments still open on it, why
/// a check failed, and saving an edit from the file preview.
extension GitExtrasStore {
    var canReadDiscussion: Bool { has(LpmClient.gitPrDiscussionFeature) }
    var canReadCheckLogs: Bool { has(LpmClient.gitCheckLogFeature) }
    var canWriteFiles: Bool { has(LpmClient.writeFileFeature) }

    /// Asks again at most once a minute unless `fresh`, as the CI row does.
    func loadDiscussion(_ project: String, fresh: Bool = false) {
        guard canReadDiscussion else { return }
        if !fresh, let at = discussionAsked[project], Date().timeIntervalSince(at) < 55 { return }
        discussionAsked[project] = Date()
        client?.requestPrDiscussion(project: project)
    }

    func applyDiscussion(_ reply: PrDiscussionReply) {
        guard reply.error == nil else { return }
        discussions[reply.project] = reply.discussion
    }

    var canAnswerThreads: Bool { has(LpmClient.gitReviewThreadsFeature) }

    func loadThreads(_ project: String, number: Int) {
        guard canAnswerThreads else { return }
        client?.requestReviewThreads(project: project, number: number)
    }

    /// A Mac that couldn't read them shows none, as the desktop's PR card does.
    func applyThreads(_ reply: ReviewThreadsReply) {
        reviewThreads[reply.project] = reply.open
    }

    func replyToThread(_ project: String, number: Int, thread: String, body: String) {
        let text = body.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, threadsBusy[thread] == nil else { return }
        threadErrors[project] = nil
        threadsBusy[thread] = .reply
        threadDrafts[thread] = body
        client?.replyToReviewThread(project: project, number: number, thread: thread, body: text)
    }

    func resolveThread(_ project: String, number: Int, thread: String) {
        guard threadsBusy[thread] == nil else { return }
        threadErrors[project] = nil
        threadsBusy[thread] = .resolve
        client?.resolveReviewThread(project: project, number: number, thread: thread)
    }

    /// A resolved thread comes off at once; either way the list is asked for again.
    func applyThreadChange(_ change: ReviewThreadChange) {
        threadsBusy[change.thread] = nil
        if let error = change.error {
            threadErrors[change.project] = error
            return
        }
        if change.resolved {
            reviewThreads[change.project]?.threads.removeAll { $0.id == change.thread }
        } else {
            threadDrafts[change.thread] = nil
        }
        loadThreads(change.project, number: change.number)
    }

    func logKey(_ project: String, url: String) -> String { project + "\n" + url }

    func loadCheckLog(_ project: String, url: String) {
        let key = logKey(project, url: url)
        guard canReadCheckLogs, !checkLogLoading.contains(key) else { return }
        checkLogLoading.insert(key)
        checkLogErrors[key] = nil
        client?.requestCheckLog(project: project, url: url)
        timeout.arm("log\u{0}" + key, seconds: 45) { [weak self] in
            guard let self, self.checkLogLoading.remove(key) != nil else { return }
            self.checkLogErrors[key] = "Couldn't read the log. Try again."
        }
    }

    func applyCheckLog(_ reply: CheckLogReply) {
        let key = logKey(reply.project, url: reply.url)
        timeout.cancel("log\u{0}" + key)
        checkLogLoading.remove(key)
        if let log = reply.log {
            checkLogs[key] = log
        } else {
            checkLogErrors[key] = reply.error
        }
    }

    /// The CI sheet asked again: a re-run's logs are new.
    func forgetCheckLogs(_ project: String) {
        let prefix = project + "\n"
        for key in Array(checkLogs.keys) where key.hasPrefix(prefix) { checkLogs[key] = nil }
        for key in Array(checkLogErrors.keys) where key.hasPrefix(prefix) { checkLogErrors[key] = nil }
    }

    func save(_ project: String, path: String, content: String, base: String) async -> FileWriteReply {
        do {
            return try await saves.request {
                client?.writeFile(project: project, path: path, content: content, base: base, reqId: $0)
            }
        } catch MacRequestError.timedOut {
            return FileWriteReply(["ok": false, "error": "Saving timed out. Check your Mac and try again."])
        } catch {
            return FileWriteReply(["ok": false, "error": "Lost the connection to your Mac before it saved."])
        }
    }
}
