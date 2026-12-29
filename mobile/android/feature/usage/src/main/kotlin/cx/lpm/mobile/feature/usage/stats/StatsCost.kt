package cx.lpm.mobile.feature.usage.stats

import cx.lpm.mobile.core.model.UsageBreakdown
import cx.lpm.mobile.core.model.UsageDailyModel
import cx.lpm.mobile.core.model.UsageSession
import cx.lpm.mobile.core.model.estimateModelCost
import cx.lpm.mobile.core.model.hasListedRate
import kotlin.math.roundToLong

/** Summed estimated cost across every per-model breakdown. */
fun estimateTotalCost(models: List<UsageBreakdown>): Double =
    models.sumOf { estimateModelCost(it.tokens, it.key, it.provider, it.fast, it.longContext) }

/** Estimated USD for one day, priced from that day's models (`estimateDailyCost`). */
fun estimateDailyCost(models: List<UsageDailyModel>): Double =
    models.sumOf { estimateModelCost(it.tokens, it.model, it.provider, it.fast, it.longContext) }

/** What the Mac names a session that used several models. */
private const val SEVERAL_MODELS = "Multiple models"

/**
 * Estimated USD for one session, each of its models priced on its own (`sessionCost` in
 * statsCost.ts); null when a model has no known price.
 */
fun estimateSessionCost(session: UsageSession): Double? = when {
    session.models.isNotEmpty() ->
        if (session.models.all { hasListedRate(it.model) }) {
            estimateDailyCost(session.models)
        } else {
            null
        }

    session.model == SEVERAL_MODELS || !hasListedRate(session.model) -> null

    else -> estimateModelCost(session.tokens, session.model, session.provider)
}

/** A price in a list, where one too small to show still isn't free. */
fun formatPrice(usd: Double): String = if (usd > 0 && usd < 0.005) "<$0.01" else formatUsd(usd)

/**
 * USD for display: `$0` at or below zero, two decimals under $10, else a rounded
 * grouped integer (`formatUsd` in statsCost.ts).
 */
fun formatUsd(value: Double): String = when {
    value <= 0 -> "$0"
    value < 10 -> "$" + fixed(value, 2)
    else -> "$" + grouped(value.roundToLong())
}
