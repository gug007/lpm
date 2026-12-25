import { SignInMissed, SignInMissedClose } from "../../bridge/commands";
import { toast } from "../notifications/toast";
import { useKeptNotices, type KeptNotices } from "../notifications/useKeptNotices";
import { SIGNIN_MISSED_EVENT, type MissedSignIn } from "../signin";
import { missedWords, signInNow } from "../signInMissed";
import { useAppStore } from "../store/app";
import { displayNameForProjectName } from "./ProjectNameDisplay";

const MISSED: KeptNotices<MissedSignIn> = {
  event: SIGNIN_MISSED_EVENT,
  list: () => SignInMissed(),
  idOf: (missed) => `signin-missed-${missed.id}`,
  show: (missed, kept) => {
    const { title, description } = missedWords(missed);
    toast.warning(title, {
      ...kept,
      description,
      action: missed.signIn
        ? {
            label: "Sign in now",
            onClick: () =>
              void signInNow(missed, displayNameForProjectName(missed.project, useAppStore.getState().projects)),
          }
        : undefined,
    });
  },
  close: (missed) => SignInMissedClose(missed.id),
};

// A card nobody answered goes when its time runs out. This stays in its place
// until the person closes it (signin/missed.rs keeps the list).
export function SignInMissedNotices() {
  useKeptNotices(MISSED);
  return null;
}
