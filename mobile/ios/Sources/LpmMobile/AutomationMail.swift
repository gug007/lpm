import Foundation

/// What of the last 30 days' mail would have started an automation (`mailPreview` in
/// PROTOCOL.md).
struct AutomationMail: Equatable {
    struct Email: Equatable {
        let from: String
        let subject: String
        /// When it came, unix milliseconds.
        let at: Int

        init(_ o: [String: Any]) {
            from = o["from"] as? String ?? ""
            subject = o["subject"] as? String ?? ""
            at = (o["at"] as? NSNumber)?.intValue ?? 0
        }

        /// "Yesterday", "Friday", "Dec 22".
        func day(now: Date = Date()) -> String {
            let day = automationDayWord(Date(timeIntervalSince1970: Double(at) / 1000), now: now)
            return day.prefix(1).uppercased() + day.dropFirst()
        }
    }

    let count: Int
    /// The newest few, newest first.
    let emails: [Email]
    /// The accounts that couldn't be searched, by name.
    let unchecked: [String]

    init?(_ o: [String: Any]?) {
        guard let o, let count = (o["count"] as? NSNumber)?.intValue else { return nil }
        self.count = count
        emails = (o["emails"] as? [[String: Any]] ?? []).map(Email.init)
        unchecked = o["unchecked"] as? [String] ?? []
    }

    /// "3 emails in the last 30 days match", in the desktop's words.
    var headline: String {
        let found = switch count {
        case 0: "No email from the last 30 days matches"
        case 1: "1 email in the last 30 days matches"
        default: "\(count) emails in the last 30 days match"
        }
        return unchecked.isEmpty ? found : "\(found) · Couldn't check \(unchecked.joined(separator: ", "))"
    }
}

/// An automation's answer, while it's asked for and after.
enum AutomationMailAnswer: Equatable {
    case checking
    case found(AutomationMail)
    case failed(String)
}

extension AppModel {
    func automationMail(_ job: AutomationJob) -> AutomationMailAnswer? {
        automationMailAnswers[automationKey(job.runProject, job.id)]
    }

    /// Asks again each time it's shown: the mail may have changed.
    func askAutomationMail(_ job: AutomationJob) {
        guard job.eventOn == "mailReceived" else { return }
        automationMailAsked = job
        guard let client, client.hostFeatures.contains(LpmClient.mailPreviewFeature) else { return }
        let key = automationKey(job.runProject, job.id)
        if automationMailAnswers[key] == nil { automationMailAnswers[key] = .checking }
        client.mailPreview(project: job.runProject, jobId: job.id)
        // Signing in to each mailbox takes the Mac up to 45 seconds.
        automationMailTimeout.arm(key, seconds: 90) { [weak self] in
            guard let self, self.automationMailAnswers[key] == .checking else { return }
            self.automationMailAnswers[key] = .failed("The Mac didn't respond.")
        }
    }

    /// The link dropped, and the answers on their way went with it.
    func dropMailChecks() {
        automationMailTimeout.cancelAll()
        automationMailAnswers = automationMailAnswers.filter { $0.value != .checking }
    }

    func askUnansweredMail() {
        if let job = automationMailAsked, automationMail(job) == nil { askAutomationMail(job) }
    }

    func applyAutomationMail(project: String, jobId: String, mail: AutomationMail?, error: String?) {
        let key = automationKey(project, jobId)
        automationMailTimeout.cancel(key)
        if let mail { automationMailAnswers[key] = .found(mail) }
        else { automationMailAnswers[key] = error.map(AutomationMailAnswer.failed) }
    }
}
