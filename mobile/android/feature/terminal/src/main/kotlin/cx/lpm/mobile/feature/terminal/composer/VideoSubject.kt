package cx.lpm.mobile.feature.terminal.composer

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.model.GitBranch
import cx.lpm.mobile.core.model.MentionEntry
import cx.lpm.mobile.core.model.ServiceInfo
import cx.lpm.mobile.feature.terminal.R

/**
 * What a video can be about without a typed prompt: Send asks for the first with an
 * empty field while video is on, and its long-press menu lists them all. Kept in step
 * with the desktop's `videoSubjects.ts` and iOS's `VideoSubject.swift`.
 */
enum class VideoSubject(
    @param:StringRes val label: Int,
    /** What the row says under its label; [Changes] counts files instead. */
    @param:StringRes val about: Int?,
    @param:DrawableRes val icon: Int,
    val prompt: String
) {
    Recap(
        R.string.video_subject_recap,
        R.string.video_subject_recap_about,
        DesignR.drawable.ic_replay,
        "Recap what you did in this session: what changed, why, and how to try it --for me"
    ),
    Changes(
        R.string.video_subject_changes,
        null,
        DesignR.drawable.ic_checklist,
        "Walk me through my uncommitted changes --for me"
    ),
    Commit(
        R.string.video_subject_commit,
        R.string.video_subject_commit_about,
        DesignR.drawable.ic_schedule,
        "Explain the last commit: what it changed and why --for me"
    ),
    Project(
        R.string.video_subject_project,
        R.string.video_subject_project_about,
        DesignR.drawable.ic_map,
        "Give a tour of this project: what it does and how it is put together"
    ),
    Demo(
        R.string.video_subject_demo,
        R.string.video_subject_demo_about,
        DesignR.drawable.ic_smart_display_fill,
        "Demo the running app: open it at its local address and show its main flows"
    );

    companion object {
        val Default = Recap

        /** The subjects that apply to the project right now, in menu order. */
        fun available(gitRepo: Boolean, changed: Int, appRunning: Boolean): List<VideoSubject> =
            entries.filter {
                when (it) {
                    Recap, Project -> true
                    Changes -> gitRepo && changed > 0
                    Commit -> gitRepo
                    Demo -> appRunning
                }
            }
    }
}

/** What an empty field can ask a video about: the subjects, and the uncommitted files [VideoSubject.Changes] counts. */
data class VideoSubjects(val list: List<VideoSubject> = emptyList(), val changed: Int = 0)

/** The subjects for a project from what the composer already loads: its files, branches and services. */
internal fun videoSubjectsOf(
    mentions: List<MentionEntry>,
    branches: List<GitBranch>,
    services: List<ServiceInfo>
): VideoSubjects {
    val changed = mentions.count { it.changed && !it.dir }
    val running = services.any { it.running && !it.exited }
    return VideoSubjects(VideoSubject.available(branches.isNotEmpty(), changed, running), changed)
}
