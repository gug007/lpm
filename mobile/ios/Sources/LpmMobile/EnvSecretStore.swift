import Foundation

/// A service's secrets, reached as `model.envSecrets`: where each reference points
/// and whether it's there, and keeping or picking one. A secret only travels
/// towards the Mac; none comes back.
@Observable @MainActor
final class EnvSecretStore {
    @ObservationIgnored weak var model: AppModel?

    private(set) var stores = EnvSecretStores()
    private(set) var states: [String: EnvSecretState] = [:]
    private(set) var checking: Set<String> = []

    // 1Password may wait for someone at the Mac to unlock it.
    @ObservationIgnored let answers = MacRequests<EnvSecretReply>(timeout: .seconds(100))

    var available: Bool { client?.hostFeatures.contains(LpmClient.envSecretsFeature) == true }
    private var client: LpmClient? { model?.client }

    /// What the Mac knows of these already; 1Password isn't asked.
    func look(_ project: String, _ values: [String]) async {
        let references = values.filter { EnvSecret($0) != nil }
        guard available, let reply = try? await ask(project, references, ask: false) else { return }
        stores = reply.stores
        states.merge(reply.states) { _, new in new }
    }

    /// Reads one, which can put 1Password's sign-in on the Mac's screen.
    func check(_ project: String, _ value: String) async {
        checking.insert(value)
        defer { checking.remove(value) }
        do {
            states.merge(try await ask(project, [value], ask: true).states) { _, new in new }
        } catch {
            states[value] = EnvSecretState(state: "failed", message: error.localizedDescription)
        }
    }

    func save(_ project: String, reference: String, secret: String) async throws {
        guard let client else { throw MacRequestError.disconnected }
        _ = try await answers.request {
            client.sendEnvSecret(Wire.envSecretSave(project: project, reference: reference, secret: secret, reqId: $0))
        }
        states[reference] = EnvSecretState(state: "found", message: "")
    }

    func items(_ project: String) async throws -> [OnePasswordItem] {
        guard let client else { throw MacRequestError.disconnected }
        return try await answers.request {
            client.sendEnvSecret(Wire.onePasswordItems(project: project, reqId: $0))
        }.items
    }

    func fields(_ project: String, of item: OnePasswordItem) async throws -> [OnePasswordField] {
        guard let client else { throw MacRequestError.disconnected }
        return try await answers.request {
            client.sendEnvSecret(Wire.onePasswordFields(project: project, item: item, reqId: $0))
        }.fields
    }

    func handleConnectionReset() {
        answers.failAll()
        checking = []
    }

    private func ask(_ project: String, _ values: [String], ask: Bool) async throws -> EnvSecretReply {
        guard let client else { throw MacRequestError.disconnected }
        return try await answers.request {
            client.sendEnvSecret(Wire.envSecrets(project: project, values: values, ask: ask, reqId: $0))
        }
    }
}

extension AppModel {
    func wireEnvSecrets(_ c: LpmClient) {
        c.onEnvSecret = { [weak self] in
            self?.envSecrets.answers.deliver(reqId: $0.reqId, $0.error == nil ? $0 : nil, error: $0.error)
        }
    }
}
