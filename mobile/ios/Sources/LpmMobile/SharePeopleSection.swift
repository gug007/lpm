import SwiftUI

/// The people in a shared tab, in its Share sheet: those asking to join, with
/// the four emoji they see too, then those let in, with what each may do.
struct SharePeopleSection: View {
    @Environment(AppModel.self) private var model
    let share: TabShare

    private var store: TabShareStore { model.tabShares }

    var body: some View {
        Section {
            if share.waiting.isEmpty && share.guests.isEmpty {
                Label("No one yet. When someone opens the link, you'll be asked before they get in.",
                      systemImage: "person.2")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            ForEach(share.waiting) { w in
                ShareWaitingRow(waiting: w) { allow in store.respond(share, w, allow: allow) }
            }
            ForEach(share.guests) { g in
                SharePersonRow(share: share, guest: g)
            }
        } header: {
            HStack {
                Text("People")
                Spacer()
                if share.anyoneTypes {
                    Button("Take Every Keyboard Back") {
                        Haptics.tap()
                        store.takeKeyboards(share)
                    }
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.orange)
                    .textCase(nil)
                    .disabled(store.busy)
                }
            }
        } footer: {
            Label("They see what happens from now on, not what's above.", systemImage: "arrow.down")
        }
    }

}

/// A person's initial in a circle, the color picked by their name, as the
/// desktop's avatars are.
struct SharePersonAvatar: View {
    let name: String
    var away = false

    private static let tints: [Color] = [.blue, .purple, .pink, .orange, .teal, .indigo, .green, .brown]

    private var tint: Color {
        let sum = name.unicodeScalars.reduce(0) { $0 + Int($1.value) }
        return Self.tints[sum % Self.tints.count]
    }

    var body: some View {
        Text(name.first.map { String($0).uppercased() } ?? "?")
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(.white)
            .frame(width: 32, height: 32)
            .background(tint.opacity(away ? 0.45 : 1), in: Circle())
            .accessibilityHidden(true)
    }
}

/// Someone asking to join: Deny or Let In.
struct ShareWaitingRow: View {
    let waiting: ShareWaiting
    let onRespond: (Bool) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 10) {
                SharePersonAvatar(name: waiting.name)
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(waiting.name) wants to join").font(.subheadline.weight(.medium))
                    Text("From \(waiting.via.name)").font(.caption).foregroundStyle(.secondary)
                }
            }
            if !waiting.code.isEmpty {
                Text(waiting.code)
                    .font(.title3)
                    .accessibilityLabel("They see \(waiting.code)")
            }
            HStack {
                Button("Deny") { onRespond(false) }
                    .buttonStyle(.bordered)
                Spacer()
                Button("Let In") { onRespond(true) }
                    .buttonStyle(.borderedProminent)
            }
        }
        .padding(.vertical, 4)
    }
}

/// Someone let in: how they joined, what they're doing, a switch for typing,
/// Remove, and their ask to type while it waits.
struct SharePersonRow: View {
    @Environment(AppModel.self) private var model
    let share: TabShare
    let guest: ShareGuest

    private var store: TabShareStore { model.tabShares }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 10) {
                SharePersonAvatar(name: guest.name, away: !guest.connected)
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 6) {
                        Text(guest.name).font(.subheadline.weight(.medium)).lineLimit(1)
                        ShareTypingBadge(guest: guest)
                    }
                    Text("\(guest.status) · \(guest.via == .browser ? "browser" : "lpm")")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Spacer(minLength: 6)
                Toggle("Can type", isOn: Binding(
                    get: { guest.canType },
                    set: { store.setGuestCanType(share, guest, $0) }
                ))
                .labelsHidden()
                .accessibilityLabel("\(guest.name) can type")
                .disabled(store.busy)
                Button {
                    Haptics.warning()
                    store.removeGuest(share, guest)
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .font(.title3)
                        .foregroundStyle(.secondary)
                }
                .buttonStyle(.borderless)
                .accessibilityLabel("Remove \(guest.name)")
                .disabled(store.busy)
            }
            if guest.asked {
                HStack {
                    Text("Asks to type").font(.subheadline)
                    Spacer()
                    Button("Not Now") { store.declineAsk(share, guest) }
                        .buttonStyle(.bordered)
                    Button("Allow") { store.setGuestCanType(share, guest, true) }
                        .buttonStyle(.borderedProminent)
                        .accessibilityLabel("Let \(guest.name) Type")
                }
                .padding(8)
                .background(Color.teal.opacity(0.12), in: RoundedRectangle(cornerRadius: 10))
            }
        }
        .padding(.vertical, 4)
        .opacity(guest.connected ? 1 : 0.6)
    }
}

/// "Typing now" for a few seconds after the Mac said they typed: one wake to
/// take it down, none while nobody types.
private struct ShareTypingBadge: View {
    @Environment(AppModel.self) private var model
    let guest: ShareGuest
    @State private var now = Date()

    var body: some View {
        let typedAt = model.tabShares.typedAt[guest.id]
        Group {
            if model.tabShares.typingNow(guest, at: now) {
                Label("Typing now", systemImage: "keyboard")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.orange)
                    .labelStyle(.titleAndIcon)
            }
        }
        .task(id: typedAt) {
            now = Date()
            guard let typedAt else { return }
            let left = TabShareStore.typingFor - now.timeIntervalSince(typedAt)
            guard left > 0 else { return }
            try? await Task.sleep(for: .seconds(left))
            now = Date()
        }
    }
}
