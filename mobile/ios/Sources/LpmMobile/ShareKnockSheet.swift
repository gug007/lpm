import SwiftUI

/// Someone asking to join a shared tab, or to type in one, as a card over
/// whatever is open: the desktop's corner cards. Putting it away leaves them
/// waiting in the tab's Share sheet rather than turning them away.
struct ShareKnockSheet: View {
    @Environment(AppModel.self) private var model
    let knock: ShareKnock

    private var store: TabShareStore { model.tabShares }
    private var mac: String { model.link.macLabel }
    private var more: Int { max(0, store.knocks.count - 1) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                switch knock {
                case .join(let share, let waiting): join(share, waiting)
                case .ask(let share, let guest): ask(share, guest)
                }
                if more > 0 {
                    Text("\(more) more waiting")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .padding(20)
        }
        .disabled(store.busy)
    }

    private func header(_ name: String, title: String, subtitle: String) -> some View {
        HStack(spacing: 12) {
            SharePersonAvatar(name: name)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.headline)
                Text(subtitle).font(.subheadline).foregroundStyle(.secondary)
            }
        }
    }

    /// The tab and the project it's in: most tabs that run an agent share its name.
    private func place(_ share: TabShare) -> String {
        share.project.isEmpty ? share.label : "\(share.label) in \(model.projectLabel(share.project))"
    }

    private func join(_ share: TabShare, _ waiting: ShareWaiting) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            header(waiting.name, title: "\(waiting.name) wants to join",
                   subtitle: "From \(waiting.via.name) · \(place(share))")
            if !waiting.code.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    Text(waiting.code).font(.largeTitle)
                    Text("\(waiting.name) sees the same four. Ask which ones if you're unsure.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            if share.canType {
                Label("Let In gives \(waiting.name) the keyboard in this tab", systemImage: "keyboard")
                    .font(.footnote)
                    .foregroundStyle(.orange)
            }
            VStack(spacing: 10) {
                Button {
                    store.respond(share, waiting, allow: true)
                } label: {
                    Text("Let In").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                HStack(spacing: 10) {
                    Button {
                        store.respond(share, waiting, allow: true, canType: false)
                        } label: {
                        Label("Let In to Watch", systemImage: "eye").frame(maxWidth: .infinity)
                    }
                    Button {
                        store.respond(share, waiting, allow: true, canType: true)
                        } label: {
                        Label("Let In, Can Type", systemImage: "keyboard").frame(maxWidth: .infinity)
                    }
                }
                .buttonStyle(.bordered)
                Button(role: .destructive) {
                    Haptics.warning()
                    store.respond(share, waiting, allow: false)
                } label: {
                    Text("Deny").frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)
            }
            .controlSize(.large)
        }
    }

    private func ask(_ share: TabShare, _ guest: ShareGuest) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            header(guest.name, title: "\(guest.name) asks to type",
                   subtitle: "In \(share.label) · from \(guest.via.name)")
            Text("Only \(guest.name) gets the keyboard. They could run commands on \(mac) from this tab, until you take it back.")
                .font(.subheadline)
            HStack(spacing: 10) {
                Button {
                    store.declineAsk(share, guest)
                } label: {
                    Text("Not Now").frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)
                Button {
                    Haptics.success()
                    store.setGuestCanType(share, guest, true)
                } label: {
                    Text("Let \(guest.name) Type").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
            }
            .controlSize(.large)
        }
    }
}

/// Shows the live Mac's first person at a shared tab's door over whatever is
/// open, another sheet included, until the Mac's list moves past them. Swiping
/// it away leaves them waiting.
struct ShareKnockSheets: ViewModifier {
    @Environment(AppModel.self) private var model
    @State private var presenter = TopSheetPresenter()

    func body(content: Content) -> some View {
        content
            .onChange(of: model.tabShares.shownKnock?.id, initial: true) { _, _ in show() }
            .onDisappear { presenter.dismiss() }
    }

    private func show() {
        guard let knock = model.tabShares.shownKnock else { return presenter.dismiss() }
        presenter.present(ShareKnockSheet(knock: knock).environment(model)) { [model] in
            model.tabShares.setAside(knock)
        }
    }
}
