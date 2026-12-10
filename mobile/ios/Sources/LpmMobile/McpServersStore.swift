import Foundation
import Observation

/// What an MCP server change says, at the foot of the screen for a few seconds.
struct McpToast: Equatable, Identifiable {
    let id = UUID()
    let text: String
    var failed = false
}

/// The MCP servers per project, and the requests that read and change them
/// (PROTOCOL.md, MCP servers). Owned by `AppModel` and reached as
/// `model.mcpServers`. Replies are paired with their request by `reqId`.
@Observable @MainActor
final class McpServersStore {
    @ObservationIgnored weak var model: AppModel?
    private var client: LpmClient? { model?.client }

    /// Each project's list as the Mac last sent it; `""` is the global one alone.
    var lists: [String: McpServerList] = [:]
    /// Why a project's list couldn't be read, while none was.
    var failure: [String: String] = [:]
    var toast: McpToast?

    /// The Mac's answer to a save made with a form read before its file changed.
    nonisolated static let changedElsewhere =
        "It changed in its file since you opened it, so nothing was saved. Here it is as it is now."

    @ObservationIgnored private let requests = MacRequests<McpServersReply>(timeout: .seconds(30))
    // Projects a screen is showing, so a change push or a reconnect refreshes just those.
    @ObservationIgnored private var watched: [String: Int] = [:]
    @ObservationIgnored private var loading: Set<String> = []
    // Asked again while a read was out: read once more when it lands.
    @ObservationIgnored private var stale: Set<String> = []

    func open(_ project: String) {
        watched[project, default: 0] += 1
        load(project)
    }

    func close(_ project: String) {
        guard let n = watched[project] else { return }
        watched[project] = n > 1 ? n - 1 : nil
    }

    func load(_ project: String) {
        guard !loading.contains(project) else {
            stale.insert(project)
            return
        }
        loading.insert(project)
        Task {
            defer {
                loading.remove(project)
                if stale.remove(project) != nil { load(project) }
            }
            do {
                let reply = try await request { Wire.mcpServers(project: project, reqId: $0) }
                if let servers = reply.servers { lists[project] = servers }
                failure[project] = nil
            } catch {
                if lists[project] == nil { failure[project] = error.localizedDescription }
            }
        }
    }

    /// One server as its edit screen shows it.
    func form(_ project: String, key: String) async throws -> McpServerForm {
        let reply = try await request { Wire.mcpServer(project: project, key: key, reqId: $0) }
        guard let form = reply.form else { throw MacRequestError.mac("That server isn't there any more.") }
        return form
    }

    func save(_ project: String, _ input: McpServerInput) async throws {
        try await change(project) { Wire.mcpServerSave(project: project, server: input, reqId: $0) }
    }

    func remove(_ project: String, _ row: McpServerRow) async throws {
        try await change(project) { Wire.mcpServerRemove(project: project, key: row.key, base: row.base, reqId: $0) }
    }

    /// The row's switch, or with `agent` only that agent's (Codex: every project).
    func setOn(_ project: String, _ row: McpServerRow, on: Bool, agent: McpAgent? = nil) async throws {
        try await change(project) {
            Wire.mcpServerEnabled(project: project, key: row.key, on: on, agent: agent, reqId: $0)
        }
    }

    func show(_ text: String, failed: Bool = false) {
        toast = McpToast(text: text, failed: failed)
    }

    func dismiss(_ id: UUID) {
        if toast?.id == id { toast = nil }
    }

    /// What a failed request says: the Mac's sentence, or for "modified" what happened.
    nonisolated static func errorText(_ error: Error) -> String {
        let text = error.localizedDescription
        return text == "modified" ? changedElsewhere : text
    }

    // MARK: replies (driven by AppModel.wireMcpServers)

    func deliver(_ reply: McpServersReply) {
        requests.deliver(reqId: reply.reqId, reply.error == nil ? reply : nil, error: reply.error)
    }

    /// A server changed somewhere. A global one shows in every project, so every
    /// list on screen is read again, whatever project the push names.
    func changed(_ project: String) {
        for p in watched.keys { load(p) }
    }

    func handleConnectionReset() {
        failAll()
        loading = []
        stale = []
        for p in watched.keys { load(p) }
    }

    func failAll() {
        requests.failAll()
    }

    private func change(_ project: String, _ frame: (String) -> String) async throws {
        let reply = try await request(frame)
        if let servers = reply.servers { lists[project] = servers }
    }

    private func request(_ frame: (String) -> String) async throws -> McpServersReply {
        guard let client else { throw MacRequestError.disconnected }
        return try await requests.request { client.sendMcpRequest(frame($0)) }
    }
}

extension AppModel {
    /// The Mac reads and writes the MCP servers its agents start.
    var mcpServersAvailable: Bool {
        client?.hostFeatures.contains(LpmClient.mcpServersFeature) == true
    }

    func wireMcpServers(_ c: LpmClient) {
        c.onMcpServersReply = { [weak self, weak c] reply in
            guard let self, let c, c === self.client else { return }
            self.mcpServers.deliver(reply)
        }
        c.onMcpServersChanged = { [weak self, weak c] project in
            guard let self, let c, c === self.client else { return }
            self.mcpServers.changed(project)
        }
    }
}

extension Wire {
    static func mcpServers(project: String, reqId: String) -> String {
        json(["t": "mcpServers", "project": project, "reqId": reqId])
    }

    static func mcpServer(project: String, key: String, reqId: String) -> String {
        json(["t": "mcpServer", "project": project, "key": key, "reqId": reqId])
    }

    static func mcpServerSave(project: String, server: McpServerInput, reqId: String) -> String {
        json(["t": "mcpServerSave", "project": project, "server": server.wire, "reqId": reqId])
    }

    /// `base` is each source's fingerprint, so a file changed since is refused.
    static func mcpServerRemove(project: String, key: String, base: [String: String], reqId: String) -> String {
        json(["t": "mcpServerRemove", "project": project, "key": key, "base": base, "reqId": reqId])
    }

    static func mcpServerEnabled(project: String, key: String, on: Bool, agent: McpAgent?, reqId: String) -> String {
        var o: [String: Any] = ["t": "mcpServerEnabled", "project": project, "key": key, "on": on, "reqId": reqId]
        if let agent { o["agent"] = agent.rawValue }
        return json(o)
    }
}
