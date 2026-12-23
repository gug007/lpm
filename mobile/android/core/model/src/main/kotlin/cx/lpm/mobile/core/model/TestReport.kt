package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * What a run's tests came to, read from the tool's output by the Mac that ran it
 * (mirrors the Rust `TestReport` and the desktop's testReport.ts).
 */
data class TestReport(
    /** "5 failed, 1 not run"; empty when nothing did. */
    val failedLabel: String,
    /** "4 passed"; empty when nothing did. */
    val passedLabel: String,
    val failures: List<Failure>,
    val passes: List<Pass>,
    /** What a list leaves out, under it. */
    val failuresNote: String = "",
    val passesNote: String = ""
) {
    data class Failure(
        val name: String,
        val file: String,
        val line: Int?,
        val message: String,
        /**
         * "Not run" for a file that never got to its tests, "Error" for a test that
         * couldn't be set up.
         */
        val tag: String
    ) {
        /** "src/cart.test.ts:12"; empty when the tool named no file. */
        val place: String get() = line?.let { "$file:$it" } ?: file

        /**
         * Where the file may be, likeliest first: a tool names it from the folder it ran
         * in, [folder].
         */
        fun paths(folder: String): List<String> = when {
            file.isEmpty() -> emptyList()
            folder.isEmpty() || file.startsWith("/") -> listOf(file)
            else -> listOf(if (folder.endsWith("/")) folder + file else "$folder/$file", file)
        }
    }

    /** [count] is how many tests a file stands for. */
    data class Pass(val name: String, val count: Int?)

    enum class Tab { Failed, Passed, Output }

    /** The tabs there's something to show in, in order. */
    val tabs: List<Tab>
        get() = buildList {
            if (failedLabel.isNotEmpty()) add(Tab.Failed)
            if (passedLabel.isNotEmpty()) add(Tab.Passed)
            add(Tab.Output)
        }

    /**
     * What failed comes first. A run that failed with no test to blame, such as one under
     * its coverage limit, says why only in its output.
     */
    fun openingTab(success: Boolean): Tab = when {
        failures.isNotEmpty() -> Tab.Failed
        success && passes.isNotEmpty() -> Tab.Passed
        else -> Tab.Output
    }

    companion object {
        fun parse(o: JsonObject?): TestReport? = o?.let {
            TestReport(
                failedLabel = it.string("failedLabel").orEmpty(),
                passedLabel = it.string("passedLabel").orEmpty(),
                failures = it.list("failures") { f ->
                    Failure(
                        name = f.string("name").orEmpty(),
                        file = f.string("file").orEmpty(),
                        line = f.int("line"),
                        message = f.string("message").orEmpty(),
                        tag = f.string("tag").orEmpty()
                    )
                },
                passes = it.list("passes") { p ->
                    Pass(p.string("name").orEmpty(), p.int("count"))
                },
                failuresNote = it.string("failuresNote").orEmpty(),
                passesNote = it.string("passesNote").orEmpty()
            )
        }
    }
}
