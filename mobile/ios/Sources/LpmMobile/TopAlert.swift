import UIKit

/// An alert over whatever is on screen, a sheet included. A SwiftUI `.alert` closes the
/// sheet first, and one on a screen others are open over waits until they're gone.
@MainActor
enum TopAlert {
    static func show(_ title: String, _ message: String) {
        present(title, message, [UIAlertAction(title: "OK", style: .cancel)])
    }

    /// A question whose answer, when it's yes, runs `then`.
    static func ask(_ title: String, _ message: String, confirm: String, cancel: String = "Cancel",
                    then: @escaping () -> Void) {
        let yes = UIAlertAction(title: confirm, style: .default) { _ in then() }
        present(title, message, [UIAlertAction(title: cancel, style: .cancel), yes])
    }

    private static func present(_ title: String, _ message: String, _ actions: [UIAlertAction]) {
        guard let top = UIApplication.topViewController else { return }
        // Nothing can be presented while a sheet or a menu is coming or going.
        if let transition = top.transitionCoordinator,
           transition.animate(alongsideTransition: nil, completion: { _ in present(title, message, actions) }) {
            return
        }
        let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
        actions.forEach(alert.addAction)
        top.present(alert, animated: true)
    }
}
