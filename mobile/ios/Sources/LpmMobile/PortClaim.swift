import Foundation

/// Who a port already belongs to, for one about to be written into a service, and
/// the next one nobody has. Mirrors the desktop's portClaims.ts: ports are compared
/// as the config writes them within the project, and as they are listened on (a copy
/// may move its own) with every other project on the same computer.
struct PortClaim: Equatable {
    let port: Int
    let service: String
    /// The other project's label; empty when it is this one's own service.
    let projectLabel: String
    /// 0 when there is none left.
    let next: Int

    /// `savedPort` is the one the service already had, held only against its own
    /// project: projects are often run one at a time on the same port.
    init?(port: Int, savedPort: Int, services: [Service], project: Project, projects: [Project]) {
        guard port > 0 else { return nil }
        let neighbors = Self.neighbors(of: project, in: projects)
        let offset = project.portOffset ?? 0
        if let own = services.first(where: { $0.writtenPort == port }) {
            service = own.name
            projectLabel = ""
        } else if port != savedPort,
                  let (other, theirs) = neighbors.lazy.compactMap({ p in
                      p.allServices.first { $0.port == port + offset }.map { (p, $0) }
                  }).first {
            service = theirs.name
            projectLabel = other.label
        } else {
            return nil
        }
        self.port = port
        next = Self.nextFree(after: port, services: services, project: project, neighbors: neighbors)
    }

    var text: String {
        let place = projectLabel.isEmpty ? "" : " in \(projectLabel)"
        return "\(service)\(place) already uses port \(String(port)), so they can't run together."
    }

    /// Copies of one project share its ports by design, and an SSH project's are on
    /// its own server.
    private static func neighbors(of project: Project, in projects: [Project]) -> [Project] {
        guard !project.isRemote else { return [] }
        return projects.filter { $0.name != project.name && !$0.isRemote && $0.family != project.family }
    }

    private static func nextFree(after port: Int, services: [Service], project: Project, neighbors: [Project]) -> Int {
        let offset = project.portOffset ?? 0
        let inProject = Set(services.map(\.writtenPort) + project.actions.flatMap(\.ports))
        let onComputer = Set(neighbors.flatMap { $0.allServices.map(\.port) + $0.actions.flatMap(\.ports) })
        guard port + offset < 65535 else { return 0 }
        return (port + 1 ... 65535 - offset).first { !inProject.contains($0) && !onComputer.contains($0 + offset) } ?? 0
    }
}

private extension Service {
    var writtenPort: Int { configPort ?? port }
}

private extension Project {
    var family: String { parentName.isEmpty ? name : parentName }
}
