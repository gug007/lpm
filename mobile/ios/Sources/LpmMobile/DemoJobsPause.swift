import Foundation

/// Demo handlers for pausing every automation at once, leaving out one run, going on
/// with a finished run in a terminal, and the mail that starts one (none does).
extension DemoServer {
    func registerJobsPauseHandlers() {
        register("pauseJobs") { [weak self] o in
            guard let self else { return }
            self.world.jobsPause = DemoWorld.JobsPause(until: o["until"] as? Int)
            self.push(["t": "pauseJobs", "ok": true])
            self.push(["t": "jobs-changed"])
        }
        register("resumeJobs") { [weak self] _ in
            guard let self else { return }
            self.world.jobsPause = nil
            self.push(["t": "resumeJobs", "ok": true])
            self.push(["t": "jobs-changed"])
        }
        register("skipJobRun") { [weak self] o in
            guard let self, let project = o["project"] as? String, let jobId = o["jobId"] as? String else { return }
            if let i = self.jobIndex(project, jobId) {
                let next = self.world.jobs[i].nextFireAt
                if o["skip"] as? Bool ?? true {
                    if (self.world.jobs[i].skips ?? 0) <= Int(Date().timeIntervalSince1970) {
                        self.world.jobs[i].skips = next
                    }
                } else {
                    self.world.jobs[i].skips = nil
                }
                self.world.jobs[i].nextFireAt = self.nextFire(self.world.jobs[i])
            }
            self.push(["t": "skipJobRun", "project": project, "jobId": jobId, "ok": true])
            self.push(["t": "jobs-changed"])
        }
        register("mailPreview") { [weak self] o in
            self?.push(["t": "mailPreview", "project": o["project"] as? String ?? "",
                        "jobId": o["jobId"] as? String ?? "", "ok": true, "mail": NSNull()])
        }
        register("continueJobRun") { [weak self] o in
            guard let self, let project = o["project"] as? String, let jobId = o["jobId"] as? String else { return }
            self.demoOpenTab(["agent": "claude"], project: project)
            self.push(["t": "continueJobRun", "project": project, "jobId": jobId, "ok": true])
        }
    }

    /// Runs whose conversation a terminal can go on with: the last word of each one a
    /// Claude prompt left.
    func demoContinuable(_ j: DemoWorld.Job) -> Set<Int> {
        guard j.runKind == "prompt", j.agent == "claude" else { return [] }
        let answered = Set(j.history.compactMap(\.follows))
        return Set(j.history.filter { !$0.session.isEmpty && !answered.contains($0.at) }.map(\.at))
    }
}
