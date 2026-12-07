import AppIntents
import UIKit

/// How long "Keep my Mac awake" holds it, as the Mac's own Keep awake menu offers.
enum KeepAwakeChoice: String, AppEnum {
    case always, agents

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Keep Awake"
    static let caseDisplayRepresentations: [KeepAwakeChoice: DisplayRepresentation] = [
        .always: "Until I turn it off",
        .agents: "While agents work",
    ]

    var mode: MacKeepAwake.Mode { self == .always ? .always : .agents }
}

/// "Keep my Mac awake with lpm": Keep awake on, set on the Mac itself.
struct KeepMacAwakeIntent: AppIntent {
    static let title: LocalizedStringResource = "Keep Mac Awake"
    static let description = IntentDescription("Keep your computer from sleeping, until you turn it off or while agents work.")
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    @Parameter(title: "How Long", default: .always) var choice: KeepAwakeChoice
    @Parameter(title: "Mac") var mac: LpmMacEntity?

    static var parameterSummary: some ParameterSummary {
        Summary("Keep \(\.$mac) awake \(\.$choice)")
    }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let name = try await KeepAwakeRequest.send(choice.mode, to: mac?.id)
        let said = choice == .always
            ? "\(name) will stay awake until you turn it off."
            : "\(name) will stay awake while agents work."
        return .result(dialog: IntentDialog(stringLiteral: said))
    }
}

/// "Let my Mac sleep with lpm": Keep awake off.
struct LetMacSleepIntent: AppIntent {
    static let title: LocalizedStringResource = "Let Mac Sleep"
    static let description = IntentDescription("Turn Keep awake off, so your computer sleeps as it normally would.")
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    @Parameter(title: "Mac") var mac: LpmMacEntity?

    static var parameterSummary: some ParameterSummary {
        Summary("Let \(\.$mac) sleep")
    }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let name = try await KeepAwakeRequest.send(.off, to: mac?.id)
        return .result(dialog: IntentDialog(stringLiteral: "Keep awake is off on \(name)."))
    }
}

struct KeepAwakeIntentError: Error, CustomLocalizedStringResourceConvertible {
    let message: String
    var localizedStringResource: LocalizedStringResource { "\(message)" }
}

/// Sets Keep awake on a Mac from Siri or Shortcuts: over the live session when the
/// app is connected to that Mac, else on an errand connection of its own, the way
/// a notification's answer goes. Returns the Mac's name.
@MainActor
enum KeepAwakeRequest {
    private static let errandTimeout: TimeInterval = 20

    static func send(_ mode: MacKeepAwake.Mode, to serverId: String?) async throws -> String {
        let model = AppDelegate.shared?.model
        if let model, let active = model.activeRecord, model.connection == .ready,
           serverId == nil || active.serverId == serverId {
            return try await live(mode, model: model, name: active.displayName)
        }
        guard let record = serverId.map({ MacErrand.mac(serverId: $0) }) ?? defaultMac(model) else {
            throw KeepAwakeIntentError(message: "No Mac is paired with lpm yet.")
        }
        return try await errand(mode, to: record)
    }

    /// The Mac the app has open, else the one it was last connected to.
    private static func defaultMac(_ model: AppModel?) -> MacRecord? {
        if let model, !model.demoMode, let active = model.activeRecord, active.via == nil, active.serverId != nil {
            return active
        }
        return MacStore.loadRecords().filter { $0.via == nil && $0.serverId != nil }
            .max { ($0.lastConnected ?? .distantPast) < ($1.lastConnected ?? .distantPast) }
    }

    private static func live(_ mode: MacKeepAwake.Mode, model: AppModel, name: String) async throws -> String {
        guard model.client?.hostFeatures.contains(LpmClient.keepAwakeFeature) == true else {
            throw KeepAwakeIntentError(message: "\(name) can't be kept awake from lpm.")
        }
        if let error = await model.keepAwake.request(mode) { throw KeepAwakeIntentError(message: error) }
        return name
    }

    private static func errand(_ mode: MacKeepAwake.Mode, to mac: MacRecord) async throws -> String {
        let background = UIApplication.shared.beginBackgroundTask(withName: "lpm.keepAwake")
        defer {
            if background != .invalid { UIApplication.shared.endBackgroundTask(background) }
        }
        var supported = true
        var error: String?
        let answered = await MacErrand.run(to: mac, deviceName: UIDevice.current.name,
                                           timeout: errandTimeout) { client, done in
            guard client.hostFeatures.contains(LpmClient.keepAwakeFeature) else {
                supported = false
                return done(true)
            }
            client.onKeepAwakeSet = { _, reason in
                error = reason
                done(true)
            }
            client.keepAwakeSet(mode: mode.rawValue, minutes: nil)
        }
        guard answered else { throw KeepAwakeIntentError(message: "Couldn't reach \(mac.displayName).") }
        guard supported else { throw KeepAwakeIntentError(message: "\(mac.displayName) can't be kept awake from lpm.") }
        if let error { throw KeepAwakeIntentError(message: error) }
        return mac.displayName
    }
}
