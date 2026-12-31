import AVFoundation
import Foundation

/// iOS quits the app when its camera access changes in Settings, so what the
/// scanner was open over is kept for the next start, which opens it again.
struct ScannerReturn: Codable, Equatable {
    var adding = false
    var repairMacId: UUID?
    var localOnly = false
    var left = Date()

    private static let key = "scannerReturn"
    private static let lifetime: TimeInterval = 10 * 60

    static var cameraAllowed: Bool { AVCaptureDevice.authorizationStatus(for: .video) == .authorized }

    static var cameraRefused: Bool {
        [.denied, .restricted].contains(AVCaptureDevice.authorizationStatus(for: .video))
    }

    func keep(in defaults: UserDefaults = .standard) {
        defaults.set(try? JSONEncoder().encode(self), forKey: Self.key)
    }

    static func forget(in defaults: UserDefaults = .standard) {
        defaults.removeObject(forKey: key)
    }

    /// What to open the scanner over again, once: nothing while the camera is still
    /// off, or when Settings was opened too long ago to be what this start is about.
    static func take(cameraAllowed: Bool = Self.cameraAllowed, now: Date = Date(),
                     from defaults: UserDefaults = .standard) -> ScannerReturn? {
        guard let data = defaults.data(forKey: key) else { return nil }
        forget(in: defaults)
        guard cameraAllowed, let kept = try? JSONDecoder().decode(ScannerReturn.self, from: data),
              now.timeIntervalSince(kept.left) < lifetime else { return nil }
        return kept
    }
}
