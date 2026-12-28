package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The desktop's src/conversation/closingQuestion.test.ts. */
class ClosingQuestionTest {
    @Test
    fun offersTheTwoWaysAQuestionNames() {
        assertEquals(
            ClosingQuestion(
                "Should I push it now, or wait for review?",
                listOf("Push it now", "Wait for review")
            ),
            ClosingQuestion.of("Tests pass.\n\nShould I push it now, or wait for review?")
        )
        assertEquals(
            listOf("Keep the cache", "Drop it"),
            ClosingQuestion.of("Want me to keep the cache or drop it?")?.options
        )
    }

    @Test
    fun offersYesAndNoToAQuestionThatTakesThem() {
        assertEquals(
            ClosingQuestion("Should I open a PR?", listOf("Yes", "No")),
            ClosingQuestion.of("Done. Should I open a PR?")
        )
        assertEquals(
            listOf("Yes", "No"),
            ClosingQuestion.of("Want me to run the **full** suite?")?.options
        )
        assertEquals(listOf("Yes", "No"), ClosingQuestion.of("Should I push it or not?")?.options)
    }

    @Test
    fun takesAQuestionThatOpensWithAVerbAsAnOffer() {
        for (question in listOf(
            "Refit and score it so you see the honest ones before this is committed?",
            "Push it?",
            "Now run the full suite?",
            "Also re-run the migration?",
            "Push it or not?"
        )) {
            assertEquals(
                ClosingQuestion(question, listOf("Yes", "No")),
                ClosingQuestion.of("Done. $question")
            )
        }
        assertEquals(
            listOf("Keep the cache", "Drop it"),
            ClosingQuestion.of("Keep the cache or drop it?")?.options
        )
        assertEquals(
            listOf("Merge it now", "Wait for review"),
            ClosingQuestion.of("So, merge it now, or wait for review?")?.options
        )
    }

    @Test
    fun asksForWordsWhenAVerbAsksForSomethingOrForWhichOne() {
        for (question in listOf(
            "Send me the log?",
            "Pick one of these?",
            "Use which port?",
            "Run it when the build is done?",
            "Any objections?",
            "Additional context?",
            "Release notes?",
            "Use Postgres, SQLite or keep the files?"
        )) {
            assertEquals(ClosingQuestion(question, emptyList()), ClosingQuestion.of(question))
        }
    }

    @Test
    fun namesTheSecondWayWithoutAskingItAgain() {
        fun options(question: String) = ClosingQuestion.of(question)?.options
        assertEquals(
            listOf("Fix it now", "Leave it"),
            options("Want me to fix it now, or should I leave it?")
        )
        assertEquals(
            listOf("Push now", "Do it later"),
            options("Should I push now or do it later?")
        )
        assertEquals(emptyList<String>(), options("Should I fix it, or is it fine as it is?"))
        assertEquals(emptyList<String>(), options("Want me to fix it, or what do you prefer?"))
    }

    @Test
    fun readsAQuestionInBoldAndOneWithAnExampleInIt() {
        assertEquals(
            ClosingQuestion("Want me to commit this?", listOf("Yes", "No")),
            ClosingQuestion.of("Done.\n\n**Want me to commit this?**")
        )
        val example = "Should I add a rate limit (e.g. 100 req/min) or caching?"
        assertEquals(
            ClosingQuestion(example, listOf("Add a rate limit (e.g. 100 req/min)", "Caching")),
            ClosingQuestion.of(example)
        )
        assertEquals(
            emptyList<String>(),
            ClosingQuestion.of("Should I keep it (the cache or the index)?")?.options
        )
    }

    @Test
    fun asksForWordsWhenItAsksTheReaderToSayOrSendSomething() {
        for (question in listOf(
            "Can you tell me the port number?",
            "Could you please paste the log?",
            "Would you share the file?"
        )) {
            assertEquals(ClosingQuestion(question, emptyList()), ClosingQuestion.of(question))
        }
        assertEquals(listOf("Yes", "No"), ClosingQuestion.of("Can you run the build?")?.options)
    }

    @Test
    fun asksForWordsWhenTheAnswerCantBePicked() {
        assertEquals(
            ClosingQuestion("Which port should the server use?", emptyList()),
            ClosingQuestion.of("Which port should the server use?")
        )
        assertEquals(
            emptyList<String>(),
            ClosingQuestion.of("Is this for iOS or Android?")?.options
        )
        assertEquals(
            emptyList<String>(),
            ClosingQuestion.of("Should I use Postgres, SQLite or keep the files?")?.options
        )
        assertEquals(
            emptyList<String>(),
            ClosingQuestion.of(
                "Should I rewrite the whole parser from scratch using the new grammar, or patch it?"
            )?.options
        )
    }

    @Test
    fun leavesAListOfNextStepsToItsOwnChips() {
        val text = "Next steps:\n\n- Add tests\n- Update docs\n\nWant me to do any of these?"
        assertEquals(
            ClosingQuestion("Want me to do any of these?", emptyList()),
            ClosingQuestion.of(text)
        )
    }

    @Test
    fun isNullForAReplyThatDoesntEndOnAQuestion() {
        assertNull(ClosingQuestion.of("All done."))
        assertNull(ClosingQuestion.of("Did it work?\n\nYes, it did."))
        assertNull(ClosingQuestion.of("- What about `x`?"))
        assertNull(ClosingQuestion.of("```\nwhy?\n```"))
        assertNull(ClosingQuestion.of(""))
    }

    @Test
    fun readsCodeAndLinksAsTheirWords() {
        assertEquals(
            "Should I rename user_id?",
            ClosingQuestion.of("Should I rename `user_id`?")?.question
        )
        assertEquals(
            "Should I follow the guide?",
            ClosingQuestion.of("Should I follow [the guide](https://x.dev)?")?.question
        )
    }

    @Test
    fun namesAnOfferInFewerWords() {
        val short = { question: String -> ClosingQuestion(question, emptyList()).short }
        assertEquals(
            "Wire it into the sidebar nav?",
            short("Want me to wire it into the sidebar nav?")
        )
        assertEquals(
            "Push it now, or wait for review?",
            short("So, should I push it now, or wait for review?")
        )
        assertEquals("Open a PR?", short("Would you like me to open a PR?"))
        listOf(
            "Which port should the server use?",
            "Do you want it?",
            "Should I?",
            "Is this for iOS?"
        ).forEach { assertEquals(it, short(it)) }
    }
}
