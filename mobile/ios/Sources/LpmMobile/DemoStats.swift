import Foundation

/// Demo handlers for the agent-usage Stats screen.
extension DemoServer {
    func registerStatsHandlers() {
        // Demo Mode has no Mac to synthesize on. Answer with a clear error
        // rather than leaving the reader spinning forever.
        register("ttsSpeak") { [weak self] o in
            guard let self else { return }
            let reqId = o["reqId"] as? String ?? ""
            self.pushAfter(0.4) {
                ["t": "ttsSpeak", "reqId": reqId, "ok": false,
                 "error": "Reading aloud on the Mac isn't available in the demo. Switch the engine to This iPhone."]
            }
        }

        register("stats") { [weak self] o in
            guard let self else { return }
            let days = (o["days"] as? NSNumber)?.intValue ?? 30
            self.pushAfter(0.6) { [weak self] in self?.statsPayload(days: days) }
        }
    }

    // MARK: stats dataset

    private struct StatSession {
        let dayIndex: Int
        let provider: String
        let project: String
        let model: String
        let startedAt: Int
        let lastAt: Int
        let input: Int
        let cacheCreation: Int
        let cacheRead: Int
        let output: Int
        let reasoning: Int

        var hour: Int { Calendar(identifier: .gregorian)
            .component(.hour, from: Date(timeIntervalSince1970: Double(lastAt) / 1000)) }
    }

    private struct TokenAgg {
        var sessions = 0
        var input = 0
        var cacheCreation = 0
        var cacheRead = 0
        var output = 0
        var reasoning = 0

        mutating func add(_ s: StatSession) {
            sessions += 1
            input += s.input
            cacheCreation += s.cacheCreation
            cacheRead += s.cacheRead
            output += s.output
            reasoning += s.reasoning
        }

        var tokensDict: [String: Any] {
            [
                "inputTokens": input,
                "cachedInputTokens": cacheCreation + cacheRead,
                "cacheCreationInputTokens": cacheCreation,
                "cacheReadInputTokens": cacheRead,
                "outputTokens": output,
                "reasoningTokens": reasoning,
                "totalTokens": input + output,
            ]
        }
    }

    private func statFrac(_ a: Int, _ b: Int, _ salt: Int) -> Double {
        var x = UInt64(truncatingIfNeeded: a &* 2_654_435_761 &+ b &* 40_503 &+ salt &* 69_427)
        x ^= x >> 33
        x = x &* 0xff51_afd7_ed55_8ccd
        x ^= x >> 33
        return Double(x % 10_000) / 10_000
    }

    private func statSessions(cal: Calendar, now: Date) -> [StatSession] {
        let projectPool = ["storefront", "storefront", "api-gateway", "storefront-redesign",
                           "mobile-app", "Removed projects/landing-page", "blog", "design-system"]
        let startOfToday = cal.startOfDay(for: now)
        let nowMs = Int(now.timeIntervalSince1970 * 1000)
        var out: [StatSession] = []
        for d in 0..<14 {
            guard let dayStart = cal.date(byAdding: .day, value: -d, to: startOfToday) else { continue }
            let dayStartMs = Int(dayStart.timeIntervalSince1970 * 1000)
            let weekday = cal.component(.weekday, from: dayStart)
            let weekend = weekday == 1 || weekday == 7
            let count = weekend ? 1 + d % 2 : 3 + (d * 7) % 5
            for s in 0..<count {
                let f0 = statFrac(d, s, 1)
                let f1 = statFrac(d, s, 2)
                let f2 = statFrac(d, s, 3)
                let f3 = statFrac(d, s, 4)
                let project = projectPool[(d * 3 + s * 5) % projectPool.count]
                // All timestamps are unix millis, like the real scanner.
                let lastAt: Int
                if d == 0 {
                    let back = 1_400_000 + s * 7_600_000 + Int(f0 * 1_500_000)
                    lastAt = min(nowMs, max(dayStartMs + 1_800_000, nowMs - back))
                } else {
                    lastAt = dayStartMs + Int((9.5 + Double(s) * 1.9 + f0 * 1.3) * 3_600_000)
                }
                let startedAt = lastAt - Int((900 + f1 * 5_400) * 1_000)
                if (d + s) % 3 == 2 {
                    let input = 320_000 + Int(f1 * 1_100_000)
                    let output = 12_000 + Int(f2 * 28_000)
                    out.append(StatSession(
                        dayIndex: d, provider: "codex", project: project, model: "gpt-5.1-codex",
                        startedAt: startedAt, lastAt: lastAt,
                        input: input, cacheCreation: 0,
                        cacheRead: Int(Double(input) * (0.55 + f2 * 0.2)),
                        output: output,
                        reasoning: Int(Double(output) * (0.35 + f3 * 0.25))))
                } else {
                    let input = 1_200_000 + Int(f1 * 3_600_000)
                    out.append(StatSession(
                        dayIndex: d, provider: "claude", project: project,
                        model: (d + s) % 3 == 0 ? "claude-opus-4-5" : "claude-sonnet-4-5",
                        startedAt: startedAt, lastAt: lastAt,
                        input: input,
                        cacheCreation: Int(Double(input) * (0.05 + f3 * 0.05)),
                        cacheRead: Int(Double(input) * (0.70 + f2 * 0.16)),
                        output: 18_000 + Int(f2 * 52_000),
                        reasoning: 0))
                }
            }
        }
        return out
    }

    private func sessionTokensDict(_ s: StatSession) -> [String: Any] {
        var agg = TokenAgg()
        agg.add(s)
        return agg.tokensDict
    }

    private func sessionModelDict(_ s: StatSession) -> [String: Any] {
        ["provider": s.provider, "model": s.model, "tokens": sessionTokensDict(s)]
    }

    /// Each agent's tokens under `date`, a day's or an hour's.
    private func activityDict(_ date: String, _ sessions: [StatSession]) -> [String: Any] {
        let claude = sessions.filter { $0.provider == "claude" }.reduce(0) { $0 + $1.input + $1.output }
        let codex = sessions.filter { $0.provider == "codex" }.reduce(0) { $0 + $1.input + $1.output }
        return ["date": date, "claudeTokens": claude, "codexTokens": codex, "totalTokens": claude + codex,
                "models": sessions.map(sessionModelDict)]
    }

    private func breakdownDicts(_ sessions: [StatSession], key: (StatSession) -> String,
                                label: (String) -> String) -> [[String: Any]] {
        var order: [String] = []
        var aggs: [String: TokenAgg] = [:]
        for s in sessions {
            let k = key(s)
            if aggs[k] == nil { order.append(k) }
            aggs[k, default: TokenAgg()].add(s)
        }
        return order.map { k in
            let a = aggs[k] ?? TokenAgg()
            return ["key": k, "label": label(k), "sessions": a.sessions, "tokens": a.tokensDict]
        }
    }

    private func statsPayload(days: Int) -> [String: Any] {
        let cal = Calendar(identifier: .gregorian)
        let now = Date()
        let nowMs = Int(now.timeIntervalSince1970 * 1000)
        let all = statSessions(cal: cal, now: now)
        let included = days == 0 ? all : all.filter { $0.dayIndex < days }

        var totals = TokenAgg()
        for s in included { totals.add(s) }

        var daily: [[String: Any]] = []
        for d in stride(from: 13, through: 0, by: -1) {
            let daySessions = included.filter { $0.dayIndex == d }
            guard !daySessions.isEmpty,
                  let dayStart = cal.date(byAdding: .day, value: -d, to: cal.startOfDay(for: now))
            else { continue }
            let c = cal.dateComponents([.year, .month, .day], from: dayStart)
            daily.append(activityDict(
                String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0), daySessions))
        }
        let today = daily.last?["date"] as? String ?? ""
        let hours = Dictionary(grouping: included, by: \.hour).sorted { $0.key < $1.key }
            .map { activityDict(today + String(format: "T%02d", $0.key), $0.value) }

        let recent = included.sorted { $0.lastAt > $1.lastAt }.prefix(12)
            .map { s -> [String: Any] in
                ["provider": s.provider, "project": s.project, "model": s.model,
                 "startedAt": s.startedAt, "lastAt": s.lastAt, "tokens": sessionTokensDict(s),
                 "models": [sessionModelDict(s)]]
            }

        let providerLabels = ["claude": "Claude Code", "codex": "Codex"]
        let modelProviders = Dictionary(included.map { ($0.model, $0.provider) }) { first, _ in first }
        var stats: [String: Any] = [
            "generatedAt": nowMs,
            // Echo the requested period — the phone drops a reply whose days
            // don't match the current selection.
            "days": days,
            "sessions": included.count,
            "totals": totals.tokensDict,
            "providers": breakdownDicts(included, key: \.provider) { providerLabels[$0] ?? $0 },
            "projects": breakdownDicts(included, key: \.project) { $0 },
            "models": breakdownDicts(included, key: \.model) { $0 }.map { row in
                row.merging(["provider": modelProviders[row["key"] as? String ?? ""] ?? ""]) { $1 }
            },
            "daily": daily,
            "copies": ["storefront-redesign": "storefront"],
            "recentSessions": recent,
            "sources": [
                ["provider": "claude", "files": all.filter { $0.provider == "claude" }.count],
                ["provider": "codex", "files": all.filter { $0.provider == "codex" }.count],
            ],
        ]
        if days == 1 { stats["hours"] = hours }
        return ["t": "stats", "ok": true, "stats": stats]
    }
}
