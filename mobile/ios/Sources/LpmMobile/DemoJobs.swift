import Foundation

/// Demo handlers for automations: the jobs list, run history, live output, running
/// and toggling, and the authoring editor (config read + save/delete + followup).
extension DemoServer {
    func registerJobsHandlers() {
        registerJobsPauseHandlers()
        register("jobs") { [weak self] _ in
            guard let self else { return }
            self.refreshNextFires()
            self.push(self.world.jobsPayload())
        }
        register("jobHistory") { [weak self] o in
            guard let self, let project = o["project"] as? String, let jobId = o["jobId"] as? String else { return }
            let j = self.job(project, jobId)
            let seenAt = j?.seenAt ?? 0
            let goesOn = j.map(self.demoContinuable) ?? []
            let entries = (j?.history ?? []).map { run -> [String: Any] in
                var entry = self.world.jobRunDict(run, seenAt: seenAt)
                if goesOn.contains(run.at) { entry["terminalIn"] = project }
                return entry
            }
            self.push(["t": "jobHistory", "project": project, "jobId": jobId, "ok": true, "entries": entries])
        }
        // Reading a run moves the watermark to it, never backwards, so opening an
        // older run can't un-read the newer ones above it.
        register("markJobSeen") { [weak self] o in
            guard let self, let project = o["project"] as? String, let jobId = o["jobId"] as? String else { return }
            if let i = self.jobIndex(project, jobId) {
                let at = o["at"] as? Int ?? Int(Date().timeIntervalSince1970)
                self.world.jobs[i].seenAt = max(self.world.jobs[i].seenAt, at)
            }
            self.push(["t": "markJobSeen", "project": project, "jobId": jobId, "ok": true])
            self.push(["t": "jobs-changed"])
        }
        register("markAllJobsSeen") { [weak self] _ in
            guard let self else { return }
            let now = Int(Date().timeIntervalSince1970)
            for i in self.world.jobs.indices { self.world.jobs[i].seenAt = now }
            self.push(["t": "markAllJobsSeen", "ok": true])
            self.push(["t": "jobs-changed"])
        }
        register("jobLiveOutput") { [weak self] o in
            guard let self, let project = o["project"] as? String, let jobId = o["jobId"] as? String else { return }
            var reply: [String: Any] = ["t": "jobLiveOutput", "project": project, "jobId": jobId, "ok": true]
            if let j = self.job(project, jobId), let startedAt = j.liveStartedAt {
                reply["live"] = ["startedAt": startedAt, "text": j.liveText]
            } else {
                reply["live"] = NSNull()
            }
            self.push(reply)
        }
        register("runJob") { [weak self] o in
            guard let self, let project = o["project"] as? String, let jobId = o["jobId"] as? String else { return }
            guard let i = self.jobIndex(project, jobId) else {
                self.push(["t": "runJob", "project": project, "jobId": jobId, "ok": false,
                           "error": "No such automation."])
                return
            }
            self.push(["t": "runJob", "project": project, "jobId": jobId, "ok": true])
            if !self.world.jobs[i].running {
                self.startRun(project, jobId)
                self.push(["t": "jobs-changed"])
            }
        }
        for verb in ["stopJob", "takeOverJob"] {
            register(verb) { [weak self] o in
                guard let self, let project = o["project"] as? String, let jobId = o["jobId"] as? String else { return }
                if let i = self.jobIndex(project, jobId), self.world.jobs[i].running {
                    var j = self.world.jobs[i]
                    j.runSeq += 1
                    let done = Int(Date().timeIntervalSince1970)
                    let started = j.liveStartedAt ?? done
                    var run = DemoWorld.JobRun(at: done, result: "canceled", output: j.liveText,
                                               durationSecs: max(1, done - started))
                    run.startedBy = j.liveStartedBy
                    j.running = false
                    j.runningSince = nil
                    j.liveStartedAt = nil
                    j.liveText = ""
                    j.lastRunAt = done
                    j.lastResult = "canceled"
                    j.history.append(run)
                    self.world.jobs[i] = j
                }
                self.push(["t": verb, "project": project, "jobId": jobId, "ok": true])
                self.push(["t": "jobs-changed"])
            }
        }
        register("setJobEnabled") { [weak self] o in
            guard let self, let project = o["project"] as? String, let jobId = o["jobId"] as? String else { return }
            if let i = self.jobIndex(project, jobId) {
                let enabled = o["enabled"] as? Bool ?? false
                self.world.jobs[i].enabled = enabled
                self.world.jobs[i].skips = nil
                self.world.jobs[i].nextFireAt = enabled ? self.nextFire(self.world.jobs[i]) : nil
            }
            self.push(["t": "setJobEnabled", "project": project, "jobId": jobId, "ok": true])
            self.push(["t": "jobs-changed"])
        }
        register("jobConfig") { [weak self] o in
            guard let self, let project = o["project"] as? String, let jobId = o["jobId"] as? String else { return }
            guard let j = self.job(project, jobId) else {
                self.push(["t": "jobConfig", "project": project, "jobId": jobId, "ok": false,
                           "error": "Couldn't load the automation."])
                return
            }
            let body = j.body.isEmpty ? self.derivedBody(j) : j.body
            self.push(["t": "jobConfig", "project": project, "jobId": jobId, "ok": true, "job": body])
        }
        register("saveJob") { [weak self] o in
            guard let self else { return }
            let id = o["id"] as? String ?? ""
            guard !id.isEmpty else {
                self.push(["t": "saveJob", "ok": false, "id": id, "error": "The job needs an id."])
                return
            }
            let source = o["source"] as? String ?? "global"
            let project = o["project"] as? String ?? ""
            let body = o["job"] as? [String: Any] ?? [:]
            if let i = self.world.jobs.firstIndex(where: {
                $0.id == id && $0.source == source && (source == "global" || $0.project == project)
            }) {
                self.applyBody(body, to: &self.world.jobs[i])
            } else {
                var j = DemoWorld.Job(id: id, project: source == "global" ? "" : project, label: "")
                j.source = source
                self.applyBody(body, to: &j)
                j.nextFireAt = self.nextFire(j)
                self.world.jobs.append(j)
            }
            self.push(["t": "saveJob", "ok": true, "id": id])
            self.push(["t": "jobs-changed"])
        }
        register("deleteJob") { [weak self] o in
            guard let self else { return }
            let id = o["id"] as? String ?? ""
            let source = o["source"] as? String ?? "global"
            let project = o["project"] as? String ?? ""
            self.world.jobs.removeAll {
                $0.id == id && $0.source == source && (source == "global" || $0.project == project)
            }
            self.push(["t": "deleteJob", "ok": true, "id": id])
            self.push(["t": "jobs-changed"])
        }
        register("sendJobFollowup") { [weak self] o in
            guard let self, let project = o["project"] as? String, let jobId = o["jobId"] as? String else { return }
            guard let i = self.jobIndex(project, jobId), !self.world.jobs[i].running else {
                self.push(["t": "sendJobFollowup", "project": project, "jobId": jobId, "ok": false,
                           "error": "The automation is already running."])
                return
            }
            let at = o["at"] as? Int ?? 0
            let message = o["message"] as? String ?? ""
            let parent = self.world.jobs[i].history.first { $0.at == at } ?? self.world.jobs[i].history.last
            self.push(["t": "sendJobFollowup", "project": project, "jobId": jobId, "ok": true])
            self.startRun(project, jobId, question: message,
                          follows: parent?.at ?? at, resumed: parent?.session ?? "")
            self.push(["t": "jobs-changed"])
        }
        register("answerJobQuestion") { [weak self] o in
            self?.settleAsk(o, answers: o["answers"] as? [String: Any] ?? [:])
        }
        register("dismissJobQuestion") { [weak self] o in
            self?.settleAsk(o, answers: nil)
        }
    }

    /// The message the Mac resumes an agent with: each question and its answer, by label.
    private func demoAnswerText(_ ask: [String: Any], _ answers: [String: Any]) -> String {
        let questions = ask["questions"] as? [[String: Any]] ?? []
        let lines = questions.map { q -> String in
            let id = q["id"] as? String ?? ""
            let text = q["text"] as? String ?? ""
            let answer: String
            switch answers[id] {
            case let yes as Bool:
                answer = yes ? (q["yes"] as? String ?? "Yes") : (q["no"] as? String ?? "No")
            case let picks as [String]: answer = picks.joined(separator: ", ")
            case let words as String: answer = words
            default: answer = "(no answer)"
            }
            return "- \(text) → \(answer)"
        }
        return "The user answered your question:\n" + lines.joined(separator: "\n")
    }

    /// Answer (or, without answers, dismiss) the job's open question; an answer
    /// resumes the run that asked, as the Mac does.
    private func settleAsk(_ o: [String: Any], answers: [String: Any]?) {
        let t = answers == nil ? "dismissJobQuestion" : "answerJobQuestion"
        let project = o["project"] as? String ?? ""
        let jobId = o["jobId"] as? String ?? ""
        let askId = o["askId"] as? String ?? ""
        guard let i = jobIndex(project, jobId),
              let r = world.jobs[i].history.firstIndex(where: { run in
                  run.asks.contains { $0["id"] as? String == askId }
              }),
              let a = world.jobs[i].history[r].asks.firstIndex(where: { $0["id"] as? String == askId }),
              world.jobs[i].history[r].asks[a]["status"] as? String == "open" else {
            push(["t": t, "project": project, "jobId": jobId, "ok": false,
                  "error": "That question isn't waiting for an answer anymore."])
            return
        }
        let now = Int(Date().timeIntervalSince1970)
        var ask = world.jobs[i].history[r].asks[a]
        ask["status"] = answers == nil ? "dismissed" : "answered"
        ask["answeredAt"] = now
        if let answers { ask["answers"] = answers }
        world.jobs[i].history[r].asks[a] = ask
        let asking = world.jobs[i].history[r]
        push(["t": t, "project": project, "jobId": jobId, "ok": true])
        if let answers {
            startRun(project, jobId, question: demoAnswerText(ask, answers),
                     follows: asking.at, resumed: asking.session, answerTo: askId, answers: answers)
        }
        push(["t": "jobs-changed"])
    }

    // MARK: run simulation

    private struct RunScript {
        var steps: [(Double, String)]
        var duration: Double
        var result: String
        var output: String
        var session: String
        var costUsd: Double?
    }

    private func startRun(_ project: String, _ jobId: String, question: String? = nil,
                          follows: Int? = nil, resumed: String = "", answerTo: String = "",
                          answers: [String: Any]? = nil) {
        guard let i = jobIndex(project, jobId) else { return }
        let startedAt = Int(Date().timeIntervalSince1970)
        world.jobs[i].running = true
        world.jobs[i].runningSince = startedAt
        world.jobs[i].liveStartedAt = startedAt
        world.jobs[i].liveText = ""
        world.jobs[i].liveFollows = question == nil ? nil : follows
        world.jobs[i].liveQuestion = answerTo.isEmpty ? question ?? "" : ""
        world.jobs[i].liveStartedBy = question == nil ? "Run by hand" : ""
        world.jobs[i].runSeq += 1
        let seq = world.jobs[i].runSeq
        let script = runScript(for: world.jobs[i], question: question, answers: answers)

        for (delay, chunk) in script.steps {
            pushAfter(delay) { [weak self] in
                guard let self, let i = self.jobIndex(project, jobId),
                      self.world.jobs[i].runSeq == seq, self.world.jobs[i].running else { return nil }
                self.world.jobs[i].liveText += chunk
                return nil
            }
        }
        pushAfter(script.duration) { [weak self] in
            guard let self, let i = self.jobIndex(project, jobId),
                  self.world.jobs[i].runSeq == seq, self.world.jobs[i].running else { return nil }
            let done = Int(Date().timeIntervalSince1970)
            var j = self.world.jobs[i]
            j.running = false
            j.runningSince = nil
            j.liveStartedAt = nil
            j.liveText = ""
            j.lastRunAt = done
            j.lastResult = script.result
            j.nextFireAt = j.enabled ? self.nextFire(j) : nil
            var run = DemoWorld.JobRun(at: done, result: script.result, output: script.output,
                                       durationSecs: max(1, done - startedAt))
            run.costUsd = script.costUsd
            run.session = script.session
            run.question = question ?? ""
            run.resumed = resumed
            run.follows = question == nil ? nil : follows
            run.answerTo = answerTo
            run.startedBy = j.liveStartedBy
            j.history.append(run)
            self.world.jobs[i] = j
            return ["t": "jobs-changed"]
        }
    }

    private func runScript(for j: DemoWorld.Job, question: String?,
                           answers: [String: Any]?) -> RunScript {
        if question != nil { return followupScript(for: j, answers: answers) }
        switch j.id {
        case "nightly-tests" where command(of: j) == "npm test": return nightlyTestsScript()
        case "weekly-deps": return weeklyDepsScript()
        default: return j.runKind == "prompt" ? genericPromptScript(for: j) : genericCmdScript(command(of: j))
        }
    }

    private func nightlyTestsScript() -> RunScript {
        let summary = "\n Test Files  3 passed (3)\n      Tests  25 passed (25)\n   Duration  6.8s\n"
        return RunScript(
            steps: [
                (0.4, "\n> storefront@0.4.2 test\n> vitest run\n\n"),
                (1.6, " RUN  v3.1.4 /Users/demo/dev/storefront\n\n"),
                (3.0, " ✓ lib/payments.test.ts (12 tests) 262ms\n"),
                (4.4, " ✓ components/CheckoutForm.test.tsx (8 tests) 418ms\n"),
                (5.8, " ✓ app/checkout/page.test.tsx (5 tests) 630ms\n"),
                (7.2, summary),
            ],
            duration: 8.2,
            result: "completed",
            output: " ✓ lib/payments.test.ts (12 tests) 262ms\n ✓ components/CheckoutForm.test.tsx (8 tests) 418ms\n ✓ app/checkout/page.test.tsx (5 tests) 630ms\n" + summary,
            session: "",
            costUsd: nil)
    }

    private func weeklyDepsScript() -> RunScript {
        RunScript(
            steps: [
                (0.5, "Reading package.json…\n"),
                (2.0, "Checking the npm registry for newer versions…\n"),
                (3.5, "astro 4.8.3 → 4.9.1 (minor)\n"),
                (4.8, "@astrojs/mdx 3.0.0 → 3.0.1 (patch)\n"),
                (6.0, "sharp 0.33.3 → 0.33.4 (patch)\n"),
                (7.2, "Reviewing release notes for breaking changes…\n"),
            ],
            duration: 8.4,
            result: "completed",
            output: """
            Checked 24 dependencies in package.json. Three are outdated:

            • astro 4.8.3 → 4.9.1 (minor)
            • @astrojs/mdx 3.0.0 → 3.0.1 (patch)
            • sharp 0.33.3 → 0.33.4 (patch)

            All three look safe — no breaking changes in the release notes. Run npm update when ready.
            """,
            session: newSession(),
            costUsd: 0.14)
    }

    private func genericPromptScript(for j: DemoWorld.Job) -> RunScript {
        let prompt = (j.body["run"] as? [String: Any])?["prompt"] as? String ?? ""
        return RunScript(
            steps: [
                (0.6, "Starting agent…\n"),
                (2.2, "Reading the project…\n"),
                (4.0, "Working through the task…\n"),
                (6.2, "Wrapping up…\n"),
            ],
            duration: 7.8,
            result: "completed",
            output: prompt.isEmpty
                ? "Finished the task. Everything checked out — no further action needed."
                : "Finished: \(prompt)\n\nEverything checked out — no further action needed.",
            session: newSession(),
            costUsd: 0.09)
    }

    /// What `j` runs: its own command, or its action's.
    private func command(of j: DemoWorld.Job) -> String {
        let run = j.body["run"] as? [String: Any]
        if let cmd = run?["cmd"] as? String { return cmd }
        guard let action = run?["action"] as? String else { return "npm test" }
        let actions = world.project(named: j.project)?.actions ?? []
        return findAction(action, in: actions)?["cmd"] as? String ?? action
    }

    private func genericCmdScript(_ cmd: String) -> RunScript {
        if cmd.contains("exit 1") {
            return RunScript(
                steps: [(0.4, "$ \(cmd)\n"), (2.0, "Error: 2 checks failed\n")],
                duration: 3.0,
                result: "error",
                output: "$ \(cmd)\nError: 2 checks failed\nexit status 1",
                session: "",
                costUsd: nil)
        }
        return RunScript(
            steps: [
                (0.4, "$ \(cmd)\n"),
                (2.0, "Running…\n"),
                (5.5, "Finished without errors.\n"),
            ],
            duration: 7.0,
            result: "completed",
            output: "$ \(cmd)\nRunning…\nFinished without errors.",
            session: "",
            costUsd: nil)
    }

    /// `answers` is set when the turn carries on from a question the run asked.
    private func followupScript(for j: DemoWorld.Job, answers: [String: Any]?) -> RunScript {
        let reply: String
        if j.id == "release-notes" {
            reply = answers?["q1"] as? Bool == true
                ? "Published the v2.4 release notes on the blog."
                : "Okay — I'll hold the v2.4 notes until you're ready to publish."
        } else if j.id == "weekly-deps" {
            reply = "I took another look. Nothing risky in those updates — astro 4.9.1 only tightens a few types, and both patches are pure bug fixes. Safe to update whenever you like."
        } else {
            reply = "I took another look at the last run and double-checked the details you asked about. Everything holds up — no further changes needed."
        }
        return RunScript(
            steps: [
                (0.5, "Resuming session…\n"),
                (1.8, "Re-reading the last run…\n"),
                (3.5, "Working on your reply…\n"),
            ],
            duration: 6.0,
            result: "completed",
            output: reply,
            session: newSession(),
            costUsd: 0.07)
    }

    private func newSession() -> String {
        "demo-sess-" + UUID().uuidString.prefix(8).lowercased()
    }

    // MARK: schedule

    private func refreshNextFires() {
        if let until = world.jobsPause?.until, until <= Int(Date().timeIntervalSince1970) { world.jobsPause = nil }
        for i in world.jobs.indices {
            world.jobs[i].nextFireAt = world.jobs[i].enabled ? nextFire(world.jobs[i]) : nil
        }
    }

    /// The first run by the schedule, once a pause is over; none while nobody knows
    /// when that is.
    func nextFire(_ j: DemoWorld.Job) -> Int? {
        if world.jobsPause != nil, world.jobsPause?.until == nil { return nil }
        let now = max(Date(), Date(timeIntervalSince1970: TimeInterval(max(world.jobsPause?.until ?? 0, j.skips ?? 0))))
        switch j.scheduleMode {
        case "manual":
            return nil
        case "interval":
            guard j.everySecs > 0 else { return nil }
            let gap = j.everyMaxSecs > j.everySecs
                ? j.everySecs + Int(Self.draw(j.id, 0) % UInt64(j.everyMaxSecs - j.everySecs + 1))
                : j.everySecs
            return Int(now.timeIntervalSince1970) + gap
        default:
            let cal = Calendar.current
            let names = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]
            let allowed = j.days.isEmpty ? Set(names) : Set(j.days)
            for offset in 0...7 {
                guard let day = cal.date(byAdding: .day, value: offset, to: now) else { continue }
                guard allowed.contains(names[cal.component(.weekday, from: day) - 1]) else { continue }
                if let fire = Self.dayFires(j, on: day, cal: cal).first(where: { $0 > now }) {
                    return Int(fire.timeIntervalSince1970)
                }
            }
            return nil
        }
    }

    /// The instants a calendar job fires at on `day` — one for a set time, or
    /// `times` spread across its window the way the Mac spreads them, so the
    /// demo's next-run times look like the real thing.
    private static func dayFires(_ j: DemoWorld.Job, on day: Date, cal: Calendar) -> [Date] {
        let at = { (minutes: Int) in
            cal.date(bySettingHour: min(23, minutes / 60), minute: minutes % 60, second: 0, of: day)
        }
        guard let start = at(j.atMinutes) else { return [] }
        guard let until = j.untilMinutes, let end = at(until), end > start else { return [start] }
        let times = max(1, j.times)
        let slice = end.timeIntervalSince(start) / Double(times)
        let dayKey = cal.ordinality(of: .day, in: .era, for: day) ?? 0
        return (0..<times).map { k in
            let span = max(1, Int(slice) - (k + 1 < times ? 300 : 0))
            let offset = Int(Self.draw(j.id, UInt64(dayKey * 100 + k)) % UInt64(span))
            return start.addingTimeInterval(Double(k) * slice + Double(offset))
        }
    }

    /// FNV-1a over the job id and an occasion — the demo's stand-in for the
    /// Mac's seeded draw, so a window's times hold still between refreshes.
    private static func draw(_ id: String, _ occasion: UInt64) -> UInt64 {
        var h: UInt64 = 0xcbf29ce484222325
        for b in Array(id.utf8) + withUnsafeBytes(of: occasion, Array.init) {
            h ^= UInt64(b)
            h = h &* 0x100000001b3
        }
        return h
    }

    // MARK: body ↔ job

    private func applyBody(_ body: [String: Any], to j: inout DemoWorld.Job) {
        j.body = body
        j.label = body["label"] as? String ?? ""
        j.emoji = body["emoji"] as? String ?? ""
        j.duplicate = (body["duplicate"] as? Bool) == true
        j.targets = (body["projects"] as? [Any])?.map { String(describing: $0) }

        let schedule = body["schedule"] as? [String: Any] ?? [:]
        if (schedule["manual"] as? Bool) == true {
            j.scheduleMode = "manual"
        } else if let every = schedule["every"] {
            j.scheduleMode = "interval"
            let (min, max) = Self.parseEveryBand(every)
            j.everySecs = min
            j.everyMaxSecs = max
        } else {
            j.scheduleMode = "calendar"
            j.atMinutes = Self.parseAtMinutes(schedule["at"] as? String ?? "")
            j.days = (schedule["days"] as? [Any])?.map { String(describing: $0).lowercased() } ?? []
            j.untilMinutes = (schedule["until"] as? String).map(Self.parseAtMinutes)
            j.times = max(1, schedule["times"] as? Int ?? 1)
            j.pickDays = schedule["pickDays"] as? Int ?? 0
        }

        let run = body["run"] as? [String: Any] ?? [:]
        if let a = run["action"] as? String, !a.isEmpty {
            j.runKind = "action"
            j.summary = a
            j.agent = ""; j.model = ""; j.effort = ""
        } else if let c = run["cmd"] as? String, !c.isEmpty {
            j.runKind = "cmd"
            j.summary = c
            j.agent = ""; j.model = ""; j.effort = ""
        } else {
            j.runKind = "prompt"
            j.summary = run["prompt"] as? String ?? ""
            j.agent = (run["agent"] as? String ?? "").lowercased()
            j.model = run["model"] as? String ?? ""
            j.effort = (run["effort"] as? String ?? "").lowercased()
        }
    }

    private func derivedBody(_ j: DemoWorld.Job) -> [String: Any] {
        var body: [String: Any] = ["label": j.label]
        if !j.emoji.isEmpty { body["emoji"] = j.emoji }
        switch j.scheduleMode {
        case "manual":
            body["schedule"] = ["manual": true]
        case "interval":
            let hours = max(1, j.everySecs / 3600)
            let every = hours % 24 == 0 ? "\(hours / 24)d" : "\(hours)h"
            if j.everyMaxSecs > j.everySecs {
                let maxHours = max(1, j.everyMaxSecs / 3600)
                body["schedule"] = hours % 24 == 0 && maxHours % 24 == 0
                    ? ["every": "\(hours / 24)-\(maxHours / 24)d"]
                    : ["every": "\(hours)-\(maxHours)h"]
            } else {
                body["schedule"] = ["every": every]
            }
        default:
            let clock = { (minutes: Int) in String(format: "%02d:%02d", minutes / 60, minutes % 60) }
            var s: [String: Any] = ["at": clock(j.atMinutes)]
            if let until = j.untilMinutes {
                s["until"] = clock(until)
                if j.times > 1 { s["times"] = j.times }
            }
            if !j.days.isEmpty { s["days"] = j.days }
            if j.pickDays > 0 { s["pickDays"] = j.pickDays }
            body["schedule"] = s
        }
        switch j.runKind {
        case "action":
            body["run"] = ["action": "test"]
        case "cmd":
            body["run"] = ["cmd": "npm test"]
        default:
            var run: [String: Any] = ["prompt": "Check the project and report anything that needs attention."]
            if !j.agent.isEmpty { run["agent"] = j.agent }
            if !j.model.isEmpty { run["model"] = j.model }
            if !j.effort.isEmpty { run["effort"] = j.effort }
            body["run"] = run
        }
        if j.duplicate { body["duplicate"] = true }
        return body
    }

    /// `every` as a band: "4h-8h" (or "4-8h", where the unit is written once on
    /// the far end). A plain value comes back as the band whose ends match.
    private static func parseEveryBand(_ every: Any) -> (Int, Int) {
        if let n = every as? Int { return (max(1, n) * 3600, max(1, n) * 3600) }
        if let n = every as? Double { return (max(1, Int(n)) * 3600, max(1, Int(n)) * 3600) }
        let s = String(describing: every).trimmingCharacters(in: .whitespaces).lowercased()
        let ends = s.split(separator: "-", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespaces) }
        guard let first = ends.first, !first.isEmpty else { return (6 * 3600, 6 * 3600) }
        let unit = ends.count == 2 ? ends[1] : first
        let scale = unit.hasSuffix("d") ? 86400 : (unit.hasSuffix("m") ? 60 : 3600)
        let count = { (part: String) -> Int? in
            let digits = "dhm".contains(part.last ?? " ") ? String(part.dropLast()) : part
            return Int(digits.trimmingCharacters(in: .whitespaces)).map { max(1, $0) }
        }
        guard let lo = count(first) else { return (6 * 3600, 6 * 3600) }
        guard ends.count == 2, let hi = count(ends[1]) else { return (lo * scale, lo * scale) }
        return (lo * scale, max(lo, hi) * scale)
    }

    private static func parseAtMinutes(_ time: String) -> Int {
        let parts = time.split(separator: ":")
        guard parts.count == 2, let h = Int(parts[0]), let m = Int(parts[1]),
              (0...23).contains(h), (0...59).contains(m) else { return 540 }
        return h * 60 + m
    }

    // MARK: helpers

    func jobIndex(_ project: String, _ jobId: String) -> Int? {
        world.jobs.firstIndex { $0.id == jobId && self.runsIn($0, project) }
    }

    private func job(_ project: String, _ jobId: String) -> DemoWorld.Job? {
        world.jobs.first { $0.id == jobId && self.runsIn($0, project) }
    }

    private func runsIn(_ j: DemoWorld.Job, _ project: String) -> Bool {
        j.project == project || world.jobTargets(j).contains(project)
    }
}
