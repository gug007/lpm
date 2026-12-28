package cx.lpm.mobile.feature.projects.duplicate

import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.DuplicateRun
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.RunMode
import cx.lpm.mobile.core.model.copyActions
import cx.lpm.mobile.core.model.matching

/** The most copies one duplicate makes, as on the desktop. */
const val MAX_COPIES = 50

/**
 * The options a duplicate sheet opens with: count, labels and run start fresh; the
 * git toggles follow the desktop's saved duplicate settings. From the composer's
 * "Run in N duplicates" the prompt and count come along in [run], and the copies run
 * what the composer's terminal does.
 */
fun duplicateSeed(
    project: Project,
    defaults: DuplicateOptions,
    run: DuplicateRun? = null
): DuplicateOptions {
    val seed = DuplicateOptions(
        excludeUncommitted = defaults.excludeUncommitted,
        reinstallDeps = defaults.reinstallDeps,
        pullLatest = defaults.pullLatest
    )
    if (run == null) return seed
    return seed.copy(prompt = run.prompt)
        .withCount(run.copies.coerceIn(1, MAX_COPIES))
        .matching(run, project)
}

/** The run modes the sheet offers: Action only when the project has one to run. */
fun Project.duplicateRunModes(): List<RunMode> =
    if (copyActions.isEmpty()) listOf(RunMode.None, RunMode.Command) else RunMode.entries

/**
 * A new count, with one label, About and task field per copy (kept where they already were).
 * One copy has a single task.
 */
fun DuplicateOptions.withCount(count: Int): DuplicateOptions = copy(
    count = count,
    labels = labels.sized(count),
    abouts = abouts.sized(count),
    prompts = prompts.sized(count),
    promptEach = promptEach && count > 1
)

private fun List<String>.sized(count: Int): List<String> =
    if (size < count) this + List(count - size) { "" } else take(count)

/** The options with copy [i]'s label, About or task replaced. */
fun DuplicateOptions.withLabel(i: Int, text: String): DuplicateOptions =
    copy(labels = labels.replacing(i, text))

fun DuplicateOptions.withAbout(i: Int, text: String): DuplicateOptions =
    copy(abouts = abouts.replacing(i, text))

fun DuplicateOptions.withPrompt(i: Int, text: String): DuplicateOptions =
    copy(prompts = prompts.replacing(i, text))

/** What was written for one copy stays its own; the shared task starts the first. */
fun DuplicateOptions.withPromptEach(each: Boolean): DuplicateOptions {
    val next = copy(promptEach = each)
    return if (each && !promptEach && prompts.firstOrNull().isNullOrEmpty()) {
        next.withPrompt(0, prompt)
    } else {
        next
    }
}

private fun List<String>.replacing(i: Int, text: String): List<String> =
    sized(maxOf(size, i + 1)).toMutableList().also { it[i] = text }

/** Picking Action with none chosen yet picks the first runnable one. */
fun DuplicateOptions.withRunMode(mode: RunMode, project: Project): DuplicateOptions {
    val next = copy(runMode = mode)
    return if (mode == RunMode.Action && actionName.isEmpty()) {
        next.copy(actionName = project.copyActions.firstOrNull()?.name.orEmpty())
    } else {
        next
    }
}
