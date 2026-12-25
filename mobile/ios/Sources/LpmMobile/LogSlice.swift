import SwiftUI

/// One slice of `LogText`. A view of its own, so output that grows only has its new
/// end read for colors again.
struct LogSlice: View {
    let text: String

    var body: some View {
        Text(AnsiText.attributed(text))
            .font(.system(.caption, design: .monospaced))
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}
