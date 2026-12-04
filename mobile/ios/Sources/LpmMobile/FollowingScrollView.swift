import SwiftUI

private let followBottomID = "following-bottom"
// How far above the end still counts as reading it: a couple of lines.
private let followSlack: CGFloat = 40
// What came before is asked for while this many screens are still above the
// reader, so a fast scroll back doesn't wait at the start for it.
private let aheadScreens: CGFloat = 3

/// A vertical scroll view over live output that keeps the newest line in view
/// while the reader is at the end, and leaves them where they are once they
/// scroll back to read, so the next poll doesn't drag them down again.
struct FollowingScrollView<Content: View, Key: Equatable>: View {
    /// Changes whenever new output lands.
    let follow: Key
    /// Turning true takes the reader back to the end wherever they are, as
    /// sending a reply does.
    var returnToEnd = false
    /// What's listed, oldest first. Given, a button back to the end shows while the
    /// reader is away from it, with how many of these came in since they left.
    var entries: [String]?
    /// What the button back to the end says beyond how many came in.
    var note: JumpNote?
    /// A view to open on rather than the end, put at the top. One less than a
    /// screen from the end leaves the end in view.
    var start: String?
    /// A view to bring to the top now, each time it's set again.
    var reveal: ConversationReveal?
    /// Whether the end is on screen, each time that changes.
    var onSeesEnd: ((Bool) -> Void)?
    /// Given, it's called while the reader nears the start of `entries`, or all of it
    /// fits, and entries put in before the first keep the reader where they are.
    var onNearStart: (() -> Void)?
    @ViewBuilder let content: () -> Content

    @State private var atEnd = true
    @State private var viewportHeight: CGFloat = 0
    /// Where the content is in the scroll view. Read only off the body, so scrolling
    /// doesn't draw the view again.
    @State private var placed: CGRect?
    /// The end is on screen, and the reader got there.
    @State private var seesEnd = false
    /// The newest entry when the reader left the end.
    @State private var leftAt: String?
    /// On the way to the end or to `start`: passing by isn't the reader moving.
    @State private var heading: Heading?
    /// The first entry when the content was last placed.
    @State private var placedFirst: String?

    private enum Heading { case end, start }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(spacing: 0) {
                    content()
                    Color.clear.frame(height: 1).id(followBottomID)
                }
                // Only scrolling moves the content's top, so only scrolling
                // decides where the reader is; new output just grows the content
                // and can't count as them leaving the end.
                .onGeometryChange(for: CGRect.self) { $0.frame(in: .scrollView) } action: { frame in
                    let old = placed
                    placed = frame
                    defer { settle() }
                    let first = entries?.first
                    if onNearStart != nil, first != placedFirst, placedFirst != nil, let old, !follows {
                        keepPlace(endAt: old.maxY, proxy)
                    }
                    placedFirst = first
                    nearStart(frame, moved: old.map { $0.minY != frame.minY } ?? false)
                    // An entry that grows once it's drawn (a diff loading, a step opened)
                    // keeps the end in view while the reader is at it.
                    if let old, frame.height > old.height, frame.minY == old.minY, follows, heading == nil {
                        DispatchQueue.main.async {
                            guard follows, heading == nil else { return }
                            withAnimation(.easeOut(duration: 0.15)) { proxy.scrollTo(followBottomID, anchor: .bottom) }
                        }
                    }
                    // Turning the phone reflows the content and moves it too.
                    guard let old, frame.minY != old.minY, frame.width == old.width,
                          viewportHeight > 0 else { return }
                    let end = nearEnd(frame)
                    if heading == .end {
                        if end { heading = nil }
                        return
                    }
                    // Only the reader going back up leaves the end: the screen getting
                    // taller or shorter moves the content too.
                    if end { atEnd = true } else if frame.minY > old.minY { atEnd = false }
                }
            }
            .onGeometryChange(for: CGSize.self) { $0.size } action: { size in
                viewportHeight = size.height
                guard follows else { return }
                DispatchQueue.main.async { proxy.scrollTo(followBottomID, anchor: .bottom) }
            }
            .overlay(alignment: .bottom) {
                if entries != nil, !atEnd, heading == nil {
                    JumpToEndButton(count: unseen, note: note) { toEnd(proxy) }
                        .padding(.horizontal, 24)
                        .padding(.bottom, 10)
                        .transition(.opacity.combined(with: .scale(scale: 0.85)))
                }
            }
            .animation(.easeOut(duration: 0.15), value: atEnd)
            .onAppear {
                if let start { open(at: start, proxy) } else { proxy.scrollTo(followBottomID, anchor: .bottom) }
            }
            .onChange(of: start) { _, id in
                if let id { open(at: id, proxy) }
            }
            .onChange(of: reveal) { _, asked in
                if let asked { open(at: asked.id, proxy) }
            }
            .onChange(of: follow) { _, _ in
                guard follows else { return }
                // Once the new output is laid out: a lazy stack sizes a row only after
                // it's there, so the end isn't where it will be until then.
                DispatchQueue.main.async {
                    guard follows else { return }
                    withAnimation(.easeOut(duration: 0.15)) { proxy.scrollTo(followBottomID, anchor: .bottom) }
                }
            }
            .onChange(of: returnToEnd) { _, now in
                if now { toEnd(proxy) }
            }
            .onChange(of: atEnd) { _, now in leftAt = now ? nil : entries?.last }
            .onChange(of: seesEnd, initial: true) { _, now in onSeesEnd?(now) }
        }
    }

    /// New output keeps the end in view.
    private var follows: Bool { atEnd && heading != .start }

    private func nearEnd(_ frame: CGRect) -> Bool {
        viewportHeight > 0 && frame.maxY - viewportHeight <= followSlack
    }

    private func nearStart(_ frame: CGRect, moved: Bool) {
        guard let onNearStart, heading == nil, viewportHeight > 0 else { return }
        if frame.height <= viewportHeight || (moved && frame.minY > -viewportHeight * aheadScreens) {
            onNearStart()
        }
    }

    /// Puts the end back `endAt` down from the top of the screen, as it was before
    /// entries went in above. The end marker is a point tall, so the anchor that lines
    /// it up there is that distance over the screen's height less the marker's.
    private func keepPlace(endAt: CGFloat, _ proxy: ScrollViewProxy) {
        guard viewportHeight > 1 else { return }
        proxy.scrollTo(followBottomID, anchor: UnitPoint(x: 0.5, y: (endAt - 1) / (viewportHeight - 1)))
    }

    private func settle() {
        let now = heading == nil && placed.map(nearEnd) == true
        if seesEnd != now { seesEnd = now }
    }

    private var unseen: Int {
        guard let entries, let leftAt, let at = entries.lastIndex(of: leftAt) else { return 0 }
        return entries.count - 1 - at
    }

    private func toEnd(_ proxy: ScrollViewProxy) {
        heading = .end
        atEnd = true
        settle()
        withAnimation(.easeOut(duration: 0.2)) { proxy.scrollTo(followBottomID, anchor: .bottom) }
        // A lazy stack learns its rows' heights on the way, so the end may have moved.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
            guard heading == .end else { return }
            heading = nil
            proxy.scrollTo(followBottomID, anchor: .bottom)
            settle()
        }
    }

    private func open(at id: String, _ proxy: ScrollViewProxy) {
        heading = .start
        settle()
        DispatchQueue.main.async {
            proxy.scrollTo(id, anchor: .top)
            DispatchQueue.main.async {
                guard heading == .start else { return }
                heading = nil
                if let placed { atEnd = nearEnd(placed) }
                settle()
            }
        }
    }
}

/// A view to bring into a scroll view; asking for the same one again is another ask.
struct ConversationReveal: Equatable {
    let id: String
    private let ask = UUID()

    init(_ id: String) { self.id = id }
}
