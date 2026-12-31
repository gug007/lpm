import Foundation

/// Demo Mode's crash: the storefront's worker, started on its own, dies on its
/// first job, so a crashed service, its log and the ways to fix it can be seen.
/// Started with the rest of the project it keeps running, leaving the demo's
/// other screens as they are.
extension DemoServer {
    static let crashingService = (project: "storefront", service: "worker")

    static let workerCrashLog = """
        worker ready — waiting for jobs

        processed image-resize #1043 (911ms)
        processed inventory-sync #1044 (204ms)
        sending email-receipt #1045
        jobs/receipt.ts:42
          const total = formatMoney(order.totals.grand)
                                                 ^

        TypeError: Cannot read properties of undefined (reading 'grand')
            at sendReceipt (jobs/receipt.ts:42:41)
            at processJob (jobs/worker.ts:88:11)
            at Queue.run (jobs/worker.ts:31:7)

        Node.js v22.11.0

        """

    static let restartTries = 5

    /// Seconds before a crashed service starts again, twice as long each time.
    static func restartWait(after tries: Int) -> Int { 2 << tries }

    /// Ends `service` with exit code 1 a moment after it starts, if it's the one
    /// that crashes. Set to start again, it does, and crashes each time.
    func crashSoon(project: String, service: String) {
        guard project == Self.crashingService.project, service == Self.crashingService.service else { return }
        pushAfter(2.4) { [weak self] in
            guard let self, let (idx, si) = self.demoService(project, service),
                  self.world.projects[idx].services[si].running,
                  !self.world.projects[idx].services[si].exited else { return nil }
            self.world.projects[idx].services[si].exited = true
            self.world.projects[idx].services[si].exitCode = 1
            if self.world.restartsOnCrash(service, in: project) {
                self.comeBack(project: project, service: service)
            }
            return ["t": "projects-changed"]
        }
    }

    /// Why the Mac wouldn't start `service`: a secret its variables point at isn't there.
    func startRefusal(project: String, service: String) -> String? {
        let env = serviceExtras(project, service)["env"] as? [String: Any] ?? [:]
        for (name, value) in env.sorted(by: { $0.key < $1.key }) {
            guard let value = value as? String, let secret = EnvSecret(value) else { continue }
            let found = demoSecretState(value, secret, ask: true)
            if found["state"] as? String != "found" {
                return "\(service) needs \(name). \(found["message"] as? String ?? "")"
            }
        }
        return nil
    }

    private func comeBack(project: String, service: String) {
        guard let (idx, si) = demoService(project, service) else { return }
        let tries = world.projects[idx].services[si].tries
        guard tries < Self.restartTries else {
            world.projects[idx].services[si].gaveUp = true
            return
        }
        let wait = Self.restartWait(after: tries)
        let at = Int(Date().timeIntervalSince1970 * 1000) + wait * 1000
        world.projects[idx].services[si].restartAt = at
        pushAfter(Double(wait)) { [weak self] in
            guard let self, let (idx, si) = self.demoService(project, service),
                  self.world.projects[idx].services[si].restartAt == at else { return nil }
            self.world.projects[idx].services[si].start()
            self.world.projects[idx].services[si].tries = tries + 1
            self.crashSoon(project: project, service: service)
            return ["t": "projects-changed"]
        }
    }

    func registerServiceRestarts() {
        register("restartService") { [weak self] o in self?.settleService(o, running: true) }
        register("stopService") { [weak self] o in self?.settleService(o, running: false) }
        register("stopRestarting") { [weak self] o in
            guard let self, let name = o["name"] as? String, let service = o["service"] as? String,
                  let (idx, si) = self.demoService(name, service) else { return }
            self.world.projects[idx].services[si].restartAt = nil
            self.pushAfter(0.1, ["t": "stopRestarting", "ok": true])
            self.pushAfter(0.2, ["t": "projects-changed"])
        }
    }

    /// Starts `o`'s service again, or leaves it down, whatever it was doing.
    private func settleService(_ o: [String: Any], running: Bool) {
        guard let verb = o["t"] as? String, let name = o["name"] as? String,
              let service = o["service"] as? String, demoService(name, service) != nil else { return }
        pushAfter(0.8, ["t": verb, "ok": true, "name": name, "service": service])
        pushAfter(0.9) { [weak self] in
            guard let self, let (idx, si) = self.demoService(name, service) else { return nil }
            if running {
                self.world.projects[idx].services[si].start()
                self.crashSoon(project: name, service: service)
            } else {
                self.world.projects[idx].services[si].stop()
            }
            self.world.projects[idx].running = self.world.projects[idx].services.contains { $0.running }
            return ["t": "projects-changed"]
        }
    }

    private func demoService(_ project: String, _ service: String) -> (Int, Int)? {
        guard let idx = world.projectIndex(project),
              let si = world.projects[idx].services.firstIndex(where: { $0.name == service }) else { return nil }
        return (idx, si)
    }
}

extension DemoWorld.Svc {
    mutating func start() {
        running = true
        settle()
    }

    mutating func stop() {
        running = false
        settle()
    }

    private mutating func settle() {
        exited = false
        exitCode = nil
        tries = 0
        restartAt = nil
        gaveUp = false
    }
}
