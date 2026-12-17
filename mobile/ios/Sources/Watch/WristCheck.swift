import LocalAuthentication

/// A press that acts on the Mac needs the Watch on its owner's wrist and
/// unlocked, as a notification's button needs the iPhone unlocked. The demo Mac's
/// items and plans don't ask.
enum WristCheck {
    /// Nil when the Watch may act; else what the user has to do first.
    static func confirm() async -> String? {
        #if targetEnvironment(simulator)
        return nil
        #else
        let context = LAContext()
        var error: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithWristDetection, error: &error) else {
            return "Set a passcode on your Watch to answer from it."
        }
        do {
            try await context.evaluatePolicy(.deviceOwnerAuthenticationWithWristDetection,
                                             localizedReason: "Answer on your Mac")
            return nil
        } catch {
            return "Unlock your Watch to answer from it."
        }
        #endif
    }
}
