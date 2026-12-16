import UIKit

/// An alert over whatever is on screen, a sheet included. A SwiftUI `.alert` closes the
/// sheet first, and one on a screen others are open over waits until they're gone.
@MainActor
enum TopAlert {
    static func show(_ title: String, _ message: String) {
        guard let top = UIApplication.topViewController else { return }
        // Nothing can be presented while a sheet or a menu is coming or going.
        if let transition = top.transitionCoordinator,
           transition.animate(alongsideTransition: nil, completion: { _ in show(title, message) }) {
            return
        }
        let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .cancel))
        top.present(alert, animated: true)
    }
}
