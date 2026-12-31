package cx.lpm.mobile.core.model

import java.util.Locale
import kotlin.math.roundToInt

/** Several requests of one agent in one project, answered at once (iOS `GenerateBatch`). */
data class GenerateBatch(val requests: List<GenerateRequest>) {
    val allowsProject: Boolean get() = requests.firstOrNull()?.allowsProject == true

    /** "3 images", "2 images and 1 clip". */
    val count: String
        get() {
            val clips = requests.count { it.isSpeech }
            val images = requests.size - clips
            return listOfNotNull(
                "$images image${if (images == 1) "" else "s"}".takeIf { images > 0 },
                "$clips clip${if (clips == 1) "" else "s"}".takeIf { clips > 0 }
            ).joinToString(" and ")
        }

    val title: String
        get() {
            val changes = requests.all { it.source != null }
            return "${requests.first().who} wants to ${if (changes) "change" else "make"} $count"
        }

    /** "3 images, about 9¢". */
    val cost: String
        get() {
            val cents = requests.sumOf { it.cents }
            val money = when {
                cents < 1 -> "under 1¢"
                cents < 100 -> "about ${cents.roundToInt()}¢"
                else -> "about $" + String.format(Locale.US, "%.2f", cents / 100)
            }
            return "$count, $money"
        }

    /** What the requests have in common; the rest is said beside each file. */
    val shared: List<String>
        get() = requests.first().chips.filter { chip -> requests.all { chip in it.chips } }

    fun own(request: GenerateRequest): List<String> = request.chips - shared.toSet()

    fun answers(decision: String, prompts: Map<String, String> = emptyMap()): List<GenerateAnswer> =
        requests.map { it.answer(decision, prompts[it.id]) }

    /**
     * The project's yes also starts what it has waiting, with the prompts as they came,
     * so the ones changed here are answered before it.
     */
    fun projectAnswers(prompts: Map<String, String>): List<GenerateAnswer> {
        val (changed, plain) = answers("once", prompts).partition { it.prompt != null }
        val last = plain.firstOrNull() ?: changed.last()
        return changed.filter { it.id != last.id } + last.copy(decision = "project")
    }

    companion object {
        /**
         * The oldest request, with the others its agent waits for in the same project.
         * One that needs a key or is past the limit is asked alone.
         */
        fun askedTogether(requests: List<GenerateRequest>): GenerateBatch {
            val first = requests.firstOrNull()
            if (first == null || first.asksAlone) return GenerateBatch(requests.take(1))
            return GenerateBatch(
                requests.filter {
                    !it.asksAlone && it.agent == first.agent && it.project == first.project &&
                        it.projectGrant == first.projectGrant
                }
            )
        }
    }
}

private val GenerateRequest.asksAlone: Boolean get() = needsKey != null || overLimit

private val GenerateRequest.chips: List<String> get() = listOf("$model · $provider") + details

/** What the sheet stays open for while its requests come and go. */
val GenerateBatch.sheetKey: String?
    get() = requests.firstOrNull()?.let {
        if (it.asksAlone) it.id else "${it.agent}\n${it.project}"
    }
