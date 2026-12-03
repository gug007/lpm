import SwiftUI

/// A context meter's reading that opens its card over it.
struct ConversationMeterButton<Content: View>: View {
    let meter: ConversationMeter
    @ViewBuilder let label: () -> Content
    @State private var showsCard = false

    var body: some View {
        Button(action: { showsCard = true }, label: label)
            .popover(isPresented: $showsCard) {
                ConversationContextCard(meter: meter).presentationCompactAdaptation(.popover)
            }
    }
}
