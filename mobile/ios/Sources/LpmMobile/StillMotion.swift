import SwiftUI

extension EnvironmentValues {
    /// Whether Low Power Mode is on (`LowPowerModeRoot`).
    @Entry var lowPowerMode = false
}

/// Whether the animations that can run for minutes on end (an agent at work,
/// loading placeholders) hold still: with Reduce Motion, or in Low Power Mode.
@propertyWrapper
struct StillMotion: DynamicProperty {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.lowPowerMode) private var lowPowerMode

    var wrappedValue: Bool { reduceMotion || lowPowerMode }
}

/// Low Power Mode, as it turns on and off.
@MainActor @Observable
final class LowPowerMode {
    static let shared = LowPowerMode()

    private(set) var on = ProcessInfo.processInfo.isLowPowerModeEnabled
    @ObservationIgnored private var observer: NSObjectProtocol?

    private init() {
        observer = NotificationCenter.default.addObserver(
            forName: .NSProcessInfoPowerStateDidChange, object: nil, queue: .main
        ) { [weak self] _ in
            MainActor.assumeIsolated { self?.on = ProcessInfo.processInfo.isLowPowerModeEnabled }
        }
    }
}

/// Sets `lowPowerMode` for everything under it.
struct LowPowerModeRoot: ViewModifier {
    func body(content: Content) -> some View {
        content.environment(\.lowPowerMode, LowPowerMode.shared.on)
    }
}
