import Foundation

/// Each copy on its own ports, as the Mac moves them (copyports.rs): when an
/// original sets `copyPorts`, every copy runs its services on the original's
/// ports moved up by its `copySlot` times the step.
extension DemoWorld {
    /// The step and how far `p`'s ports move; nil while copies share the
    /// original's ports. The original itself moves by 0.
    func portShift(_ p: Project) -> (step: Int, offset: Int)? {
        let original = p.parentName.isEmpty ? p : project(named: p.parentName)
        guard let step = original?.copyPorts else { return nil }
        return (step, p.parentName.isEmpty ? 0 : (p.copySlot ?? 0) * step)
    }

    /// A port as `p` runs it. One that would pass 65535 stays where it is.
    func movedPort(_ port: Int, in p: Project) -> Int {
        let moved = port + (portShift(p)?.offset ?? 0)
        return port <= 0 || moved > 65535 ? port : moved
    }

    /// The lowest slot no copy of `original` holds, so numbers stay small as
    /// copies come and go.
    func freeCopySlot(of original: String) -> Int {
        let taken = Set(projects.filter { $0.parentName == original }.compactMap(\.copySlot))
        var slot = 1
        while taken.contains(slot) { slot += 1 }
        return slot
    }
}

extension DemoServer {
    func registerCopyPortsHandlers() {
        register("setCopyPorts") { [weak self] o in
            guard let self else { return }
            let project = o["project"] as? String ?? ""
            let original = self.world.originalName(of: project)
            guard let idx = self.world.projectIndex(original) else {
                self.push(["t": "setCopyPorts", "project": project, "ok": false,
                           "error": "That project isn't available."])
                return
            }
            let step = o["step"] as? Int
            if let step, !(1..<65535).contains(step) {
                self.push(["t": "setCopyPorts", "project": project, "ok": false,
                           "error": "\(step) can't be a step between copies' ports"])
                return
            }
            let changed = self.world.projects[idx].copyPorts != step
            self.world.projects[idx].copyPorts = step
            // Copies made before get a slot, in the order they were made.
            if step != nil {
                for i in self.world.projects.indices
                where self.world.projects[i].parentName == original && self.world.projects[i].copySlot == nil {
                    self.world.projects[i].copySlot = self.world.freeCopySlot(of: original)
                }
            }
            self.push(["t": "setCopyPorts", "project": project, "ok": true])
            if changed { self.pushAfter(0.1) { ["t": "projects-changed"] } }
        }
    }
}
