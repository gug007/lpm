package cx.lpm.mobile.feature.projects.talk

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.data.talk.TalkPhase
import cx.lpm.mobile.core.designsystem.component.MessageReading
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TalkAnswer
import cx.lpm.mobile.core.ui.HapticEffect
import cx.lpm.mobile.core.ui.dictation.FieldDictation
import cx.lpm.mobile.core.ui.dictation.rememberDictationStart
import cx.lpm.mobile.feature.projects.R

/**
 * The Talk sheet over the projects list while the button's request is open, wired to
 * the app's recorder and, for a spoken question's answer, to the reader
 * ([reading], `:feature:speech`). It slides away when the request closes, whoever
 * closed it.
 */
@Composable
internal fun TalkSheetHost(
    reading: TalkReadingSlot? = null,
    viewModel: TalkViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    HapticEffect(state.talk.feedback)
    val wanted by rememberUpdatedState(state.offered && state.open)
    var showing by remember { mutableStateOf(wanted) }
    var round by remember { mutableIntStateOf(0) }
    LaunchedEffect(wanted) { if (wanted) showing = true }
    if (!showing) return

    val take by viewModel.dictationState.collectAsStateWithLifecycle()
    val dictate = rememberDictationStart(
        needsMicrophone = viewModel.needsMicrophone,
        onStart = viewModel::startDictation,
        onRefuse = viewModel::refuseDictation
    )
    // A request opened while the last one's sheet slides away gets a sheet of its own.
    key(round) {
        val sheet = rememberModalSheetState()
        LaunchedEffect(wanted) {
            if (wanted) return@LaunchedEffect
            sheet.dismiss {
                round += 1
                showing = wanted
            }
        }
        TalkSheet(
            state = state,
            dictation = FieldDictation(
                state = take,
                owner = TalkViewModel.DICTATION_OWNER,
                meter = viewModel.dictationMeter,
                start = dictate,
                stop = viewModel::stopDictation,
                cancel = viewModel::cancelDictation,
                resend = viewModel::resendDictation
            ),
            actions = TalkSheetActions(
                setText = viewModel::setText,
                makePlan = viewModel::makePlan,
                edit = viewModel::editSentence,
                sayAgain = {
                    viewModel.sayAgain()
                    dictate()
                },
                close = viewModel::close,
                cancel = viewModel::cancel,
                askAgain = { if (viewModel.askAgain()) dictate() },
                abandonDictation = viewModel::abandonDictation,
                plan = TalkPlanActions(
                    setProject = viewModel::setProject,
                    setAgent = viewModel::setAgent,
                    setModel = viewModel::setModel,
                    setEffort = viewModel::setEffort,
                    setLabel = viewModel::setLabel,
                    setPrompt = viewModel::setPrompt,
                    setTab = viewModel::setTab,
                    setWhen = viewModel::setWhen,
                    setAt = viewModel::setAt,
                    setStepVerb = viewModel::setStepVerb,
                    toggleStepService = viewModel::toggleStepService,
                    moveStep = viewModel::moveStep,
                    addStep = viewModel::addStep,
                    removeStep = viewModel::removeStep,
                    dropPart = viewModel::dropPart,
                    startChange = viewModel::startChange,
                    approve = viewModel::approve
                )
            ),
            sheet = sheet
        )
    }
    val answer = state.talk.answer.takeIf {
        state.talk.phase == TalkPhase.Answer &&
            state.talk.spoken
    }
    if (reading != null && answer != null && wanted) AnswerReading(answer, reading)
}

/** What reads a message aloud: `messageReading` of [cx.lpm.mobile.feature.projects.ProjectsSlots]. */
internal typealias TalkReadingSlot = @Composable (
    sourceId: String,
    title: String,
    subtitle: String,
    markdown: String,
    session: SessionKey
) -> MessageReading

/**
 * A spoken question's answer, read aloud as it comes and quiet once it's off the sheet
 * (iOS `TalkStore.read`/`quiet`). A typed question's answer stays quiet.
 */
@Composable
private fun AnswerReading(answer: TalkAnswer, reading: TalkReadingSlot) {
    val now = reading(
        ANSWER_SOURCE,
        stringResource(R.string.talk_answer_reader),
        answer.title,
        answer.say,
        SessionKey.Live
    )
    val latest by rememberUpdatedState(now)
    DisposableEffect(answer) {
        if (latest.mode == null) latest.toggle()
        onDispose { if (latest.mode != null) latest.toggle() }
    }
}

private const val ANSWER_SOURCE = "talk-answer"
