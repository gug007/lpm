import Foundation
import Observation

/// What the agents of open chats run on, by terminal, reached as `model.chatModels`:
/// asked for as a chat opens and as its agent starts or ends a turn.
@Observable @MainActor
final class ChatModels {
    private(set) var known: [String: ChatModel] = [:]
    /// The tabs whose agent is being switched to another model or level.
    private(set) var switching: Set<String> = []
    @ObservationIgnored let requests = MacRequests<ChatModel>(timeout: .seconds(12))

    /// Codex's picker is walked a list at a time, and Claude can ask before it switches.
    private static let switchTimeout: Duration = .seconds(50)

    func look(_ terminal: String, _ send: (String) -> Void) async {
        do {
            let now = try await requests.request(send)
            if !switching.contains(terminal) { known[terminal] = now }
        } catch let MacRequestError.mac(error) {
            // The Mac's own no: the agent has quit, or isn't one with a model to switch.
            // It says nothing when it couldn't tell.
            if !error.isEmpty { known[terminal] = nil }
        } catch {}
    }

    /// Switches the agent; gives what went wrong.
    func pick(_ terminal: String, _ send: (String) -> Void) async -> String? {
        guard switching.insert(terminal).inserted else { return nil }
        defer { switching.remove(terminal) }
        do {
            known[terminal] = try await requests.request(timeout: Self.switchTimeout, send)
            return nil
        } catch {
            return error.localizedDescription
        }
    }

    func reset() {
        requests.failAll()
        known = [:]
    }
}

extension AppModel {
    var offersChatModel: Bool { client?.hostFeatures.contains(LpmClient.chatModelFeature) == true }

    func lookAtChatModel(_ source: AnswerSource) async {
        guard offersChatModel else { return }
        await chatModels.look(source.terminal) { [weak self] reqId in
            self?.client?.chatModel(project: source.project, terminalId: source.terminal, reqId: reqId)
        }
    }

    func pickChatModel(_ source: AnswerSource, model: String = "", effort: String = "") {
        Haptics.tap()
        let asked = activeMacId
        Task {
            let error = await chatModels.pick(source.terminal) { [weak self] reqId in
                self?.client?.setChatModel(project: source.project, terminalId: source.terminal,
                                           model: model, effort: effort, reqId: reqId)
            }
            // The computer it was for may no longer be the one shown.
            guard let error, activeMacId == asked else { return }
            actionError = error
            await lookAtChatModel(source)
        }
    }
}
