import SwiftUI

extension DismissAction {
    /// Opens a tab once the sheet, and any sheet on it, is out of the way.
    @MainActor
    func then(_ open: ((TerminalInfo) -> Void)?) -> ((TerminalInfo) -> Void)? {
        open.map { open in
            { terminal in
                self()
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { open(terminal) }
            }
        }
    }
}
