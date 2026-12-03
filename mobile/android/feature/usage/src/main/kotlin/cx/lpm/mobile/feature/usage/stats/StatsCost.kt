package cx.lpm.mobile.feature.usage.stats

import cx.lpm.mobile.core.model.UsageBreakdown
import cx.lpm.mobile.core.model.UsageDailyModel
import cx.lpm.mobile.core.model.estimateModelCost
import kotlin.math.roundToLong

/** Summed estimated cost across every per-model breakdown. */
fun estimateTotalCost(models: List<UsageBreakdown>): Double =
    models.sumOf { estimateModelCost(it.tokens, it.key, it.provider, it.fast, it.longContext) }

/** Estimated USD for one day, priced from that day's models (`estimateDailyCost`). */
fun estimateDailyCost(models: List<UsageDailyModel>): Double =
    models.sumOf { estimateModelCost(it.tokens, it.model, it.provider, it.fast, it.longContext) }

/**
 * USD for display: `$0` at or below zero, two decimals under $10, else a rounded
 * grouped integer (`formatUsd` in statsCost.ts).
 */
fun formatUsd(value: Double): String = when {
    value <= 0 -> "$0"
    value < 10 -> "$" + fixed(value, 2)
    else -> "$" + grouped(value.roundToLong())
}
