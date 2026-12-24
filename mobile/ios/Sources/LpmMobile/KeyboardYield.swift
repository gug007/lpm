import SwiftUI

extension View {
    /// Puts the message box's keyboard away while a sheet has it `covered`, and
    /// brings it back after. Left alone, iOS only hides it: the first list opened in the
    /// sheet shows it again, over the sheet, and what's typed goes to the box below.
    func yieldsKeyboard(while covered: Bool, composer: @escaping () -> ComposerStore?) -> some View {
        modifier(KeyboardYield(covered: covered, composer: composer))
    }
}

private struct KeyboardYield: ViewModifier {
    let covered: Bool
    let composer: () -> ComposerStore?
    @State private var typing = false

    func body(content: Content) -> some View {
        content.onChange(of: covered) { _, covered in
            if covered {
                typing = composer()?.isEditorFocused == true
                Keyboard.dismiss()
            } else if typing {
                typing = false
                composer()?.focusAsked += 1
            }
        }
    }
}
