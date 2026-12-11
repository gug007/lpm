import SwiftUI

/// Starts the update on the live Mac. When the restart it ends in would stop
/// work there, it says what first, and offers to wait for that work to finish.
struct MacUpdateButton<Label: View>: View {
    @Environment(AppModel.self) private var model
    @State private var review: RestartImpact?
    @State private var busy: [BusyAgentPlace] = []
    @State private var confirming = false
    @ViewBuilder let label: () -> Label

    private var store: MacUpdateStore { model.macUpdate }
    private var total: Int { busy.reduce(0) { $0 + $1.count } }

    var body: some View {
        Button {
            press()
        } label: {
            label()
        }
        .disabled(!store.canInstall || !model.link.isReady || store.scheduling)
        .confirmationDialog(title, isPresented: $confirming, titleVisibility: .visible) {
            if let review {
                if review.canWait {
                    Button("Update When Done") { store.schedule() }
                }
                Button(review.stops.isEmpty ? "Update Now" : "Update Anyway",
                       role: review.stops.isEmpty ? nil : .destructive) { store.install() }
            } else {
                Button("Update Anyway", role: .destructive) { store.install() }
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text(message)
        }
    }

    private func press() {
        if let impact = store.verdictImpact {
            switch impact.verdict {
            case .stops, .waits:
                review = impact
                confirming = true
            case .safe, .calm:
                store.install()
            }
            return
        }
        review = nil
        busy = store.busyPlaces
        if busy.isEmpty {
            store.install()
        } else {
            confirming = true
        }
    }

    private var title: String {
        if let review { return review.reviewTitle }
        return total == 1 ? "An agent is still running" : "Agents are still running"
    }

    private var message: String {
        let mac = model.link.macLabel
        if let review { return review.reviewMessage(mac: mac) }
        let agents = total == 1 ? "an agent" : "\(total) agents"
        let places = busy.map(\.label).formatted(.list(type: .and))
        return "Updating restarts lpm on \(mac), which stops \(agents) mid-task in \(places)."
    }
}
