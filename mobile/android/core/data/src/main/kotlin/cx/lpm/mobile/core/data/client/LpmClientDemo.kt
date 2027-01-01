package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.data.push.PushAlert
import cx.lpm.mobile.core.demo.DemoServer
import cx.lpm.mobile.core.demo.watchAlerts
import cx.lpm.mobile.core.protocol.Wire
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

// Demo Mode: outbound frames go to the in-process DemoServer (see LpmClient.send)
// and its replies come back through `injectInbound`, the normal inbound path.

private const val DEMO_HANDSHAKE_MS = 400L

/**
 * No socket and no auth: after a short simulated handshake, inject a `ready` so its
 * usual effects run (state, re-subscribe, flush, identity). Idempotent while live.
 */
internal fun LpmClient.connectDemo() {
    wantConnected = true
    if (state == LpmClient.State.Ready) return
    set(LpmClient.State.Connecting)
    env.scope.launch {
        delay(DEMO_HANDSHAKE_MS)
        if (!wantConnected || state == LpmClient.State.Ready) return@launch
        val ready = buildJsonObject {
            put("t", "ready")
            put("serverId", DemoServer.SERVER_ID)
            put("serverName", DemoServer.SERVER_NAME)
            putJsonArray("features") {
                add(LpmClient.FILE_UPLOAD_FEATURE)
                add(LpmClient.SERVICE_LOGS_WATCH_FEATURE)
                add(LpmClient.SERVICE_RESTART_FEATURE)
                add(LpmClient.AGENT_ANSWERS_FEATURE)
                add(LpmClient.SESSION_ANSWERS_FEATURE)
                add(LpmClient.ANSWER_AGENT_FEATURE)
                add(LpmClient.AGENT_CONVERSATION_FEATURE)
                add(LpmClient.CONVERSATION_AGENTS_FEATURE)
                add(LpmClient.REWIND_AGENT_FEATURE)
                add(LpmClient.AGENT_STATUS_FEATURE)
                add(LpmClient.RESTART_TERMINAL_FEATURE)
                add(LpmClient.RESTART_AGENT_FEATURE)
                add(LpmClient.AGENT_LAUNCH_FEATURE)
                add(LpmClient.LAUNCH_ACCOUNT_FEATURE)
                add(LpmClient.AGENT_MODE_FEATURE)
                add(LpmClient.CHAT_MODEL_FEATURE)
                add(LpmClient.AGENT_SESSIONS_FEATURE)
                add(LpmClient.CHAT_SEARCH_FEATURE)
                add(LpmClient.ACTION_PROMPT_FEATURE)
                add(LpmClient.TYPED_TERMINAL_FEATURE)
                add(LpmClient.LIST_DIR_FEATURE)
                add(LpmClient.LOCATE_PATH_FEATURE)
                add(LpmClient.TAB_MENU_FEATURE)
                add(LpmClient.MOVE_TAB_FEATURE)
                add(LpmClient.CONTINUE_IN_AGENT_FEATURE)
                add(LpmClient.CLOSE_WHEN_DONE_FEATURE)
                add(LpmClient.REVEAL_TAB_FEATURE)
                add(LpmClient.TAB_ACCOUNT_FEATURE)
                add(LpmClient.LIMIT_WAYS_FEATURE)
                add(LpmClient.WEEKLY_RECAP_FEATURE)
                add(LpmClient.RECAP_MONTH_FEATURE)
                add(LpmClient.AGENT_ARCHIVE_FEATURE)
                add(LpmClient.PAUSE_JOBS_FEATURE)
                add(LpmClient.SKIP_JOB_RUN_FEATURE)
                add(LpmClient.MAIL_PREVIEW_FEATURE)
                add(LpmClient.JOB_SKILLS_FEATURE)
                add(LpmClient.LIMIT_REMINDERS_FEATURE)
                add(LpmClient.READ_USAGE_FEATURE)
                add(LpmClient.CODEX_ACCOUNTS_FEATURE)
                add(LpmClient.ALLOW_CLAUDE_ACCOUNT_FEATURE)
                add(LpmClient.PROJECT_PINS_FEATURE)
                add(LpmClient.NOTES_PIN_FEATURE)
                add(LpmClient.NOTES_SEARCH_OTHERS_FEATURE)
                add(LpmClient.NOTES_MENTIONS_FEATURE)
                add(LpmClient.MEMORY_SEARCH_FEATURE)
                add(LpmClient.GIT_HISTORY_FEATURE)
                add(LpmClient.GIT_HISTORY_SEARCH_FEATURE)
                add(LpmClient.KEEP_AWAKE_FEATURE)
                add(LpmClient.POWER_FEATURE)
                add(LpmClient.DISK_CLEAN_FEATURE)
                add(LpmClient.SIGNIN_STOP_FEATURE)
                add(LpmClient.TAB_SHARE_FEATURE)
                add(LpmClient.LPM_COMMANDS_FEATURE)
                add(LpmClient.LPM_OTHER_SKILLS_FEATURE)
                add(LpmClient.LPM_NESTED_FOLDERS_FEATURE)
                add(LpmClient.LPM_SKILL_UPDATES_FEATURE)
                add(LpmClient.LPM_SKILL_CHANGES_FEATURE)
                add(LpmClient.LPM_SKILL_AGENT_USE_FEATURE)
                add(LpmClient.GIT_CHECKS_FEATURE)
                add(LpmClient.GIT_COMMIT_CHECKS_FEATURE)
                add(LpmClient.GIT_MERGE_FEATURE)
                add(LpmClient.GIT_MERGE_WHEN_READY_FEATURE)
                add(LpmClient.CI_FIX_LOOP_FEATURE)
                add(LpmClient.AGENT_DIALOG_FEATURE)
                add(LpmClient.AGENT_DIALOG_FORM_FEATURE)
                add(LpmClient.AGENT_DIALOG_INPUT_FEATURE)
                add(LpmClient.AGENT_DIALOG_AMEND_FEATURE)
                add(LpmClient.GIT_DISCARD_FILES_FEATURE)
                add(LpmClient.GIT_CONFLICTS_FEATURE)
                add(LpmClient.GIT_BRANCH_PULLS_FEATURE)
                add(LpmClient.GIT_BRANCH_ISSUE_FEATURE)
                add(LpmClient.ACTION_POPUP_FEATURE)
                add(LpmClient.ACTION_APP_FEATURE)
                add(LpmClient.GIT_SCAN_SECRETS_FEATURE)
                add(LpmClient.GIT_COMMIT_PARTS_FEATURE)
                add(LpmClient.GIT_BRANCH_DIFF_FEATURE)
                add(LpmClient.GIT_LAST_TURN_FEATURE)
                add(LpmClient.ENV_SECRETS_FEATURE)
                add(LpmClient.GIT_PR_DISCUSSION_FEATURE)
                add(LpmClient.GIT_REVIEW_THREADS_FEATURE)
                add(LpmClient.PR_REVIEW_FEATURE)
                add(LpmClient.GIT_PICTURES_FEATURE)
                add(LpmClient.GIT_ISSUES_FEATURE)
                add(LpmClient.MERGED_COPIES_FEATURE)
                add(LpmClient.COPY_SETUP_FEATURE)
                add(LpmClient.COPY_MERGE_FEATURE)
                add(LpmClient.COPY_PROMPTS_FEATURE)
                add(LpmClient.START_FROM_ISSUE_FEATURE)
                add(LpmClient.WORKTREE_FROM_FEATURE)
                add(LpmClient.GIT_CHECK_LOG_FEATURE)
                add(LpmClient.WRITE_FILE_FEATURE)
                add(LpmClient.MAKE_DIR_FEATURE)
                add(LpmClient.CHECK_SSH_PROJECT_FEATURE)
                add(LpmClient.TALK_FEATURE)
                add(LpmClient.TALK_CHANGE_FEATURE)
                add(LpmClient.RUN_AFTER_FEATURE)
                add(LpmClient.TELL_WHEN_FEATURE)
                add(LpmClient.TODOS_FEATURE)
                add(LpmClient.TODOS_NEXT_ON_FEATURE)
                add(LpmClient.TODO_RUN_IN_TAB_FEATURE)
                add(LpmClient.TODO_RUN_OPEN_TAB_FEATURE)
                add(LpmClient.TODO_RESULT_FEATURE)
                add(LpmClient.SERVICE_PROFILES_FEATURE)
                add(LpmClient.QUEUED_PROMPTS_FEATURE)
                add(LpmClient.HISTORY_RESTORE_FEATURE)
                add(LpmClient.HISTORY_RENAME_FOLDER_FEATURE)
                add(LpmClient.PROJECT_ABOUT_FEATURE)
                add(LpmClient.LINK_ICON_FEATURE)
                add(LpmClient.COPY_PORTS_FEATURE)
                add(LpmClient.COPY_SCRIPTS_FEATURE)
                add(LpmClient.UNDO_TURN_FEATURE)
                add(LpmClient.UNDO_FILE_FEATURE)
                add(LpmClient.TAKE_BACK_FEATURE)
                add(LpmClient.CONVERSATION_IMAGES_FEATURE)
                add(LpmClient.MCP_SERVERS_FEATURE)
                add(LpmClient.START_CHECK_FEATURE)
                add(LpmClient.START_CHECK_SERVICE_FEATURE)
            }
        }
        injectInbound(Wire.json(ready))
    }
}

/** The demo Mac's alerts for lpm Link on the watch, as their pushes would read; none on a real link. */
fun LpmClient.demoWatchAlerts(): List<PushAlert> = demoServer?.watchAlerts().orEmpty().mapNotNull {
    (Json.parseToJsonElement(it) as? JsonObject)?.let(PushAlert::parse)
}
