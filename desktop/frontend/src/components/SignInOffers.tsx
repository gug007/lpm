import { useCallback, useEffect, useState } from "react";
import { EventsOn } from "../../bridge/runtime";
import { SignInDismiss, SignInOffers as ListOffers, SignInSave } from "../../bridge/commands";
import { SIGNIN_OFFER_EVENT, type SignInOffer, type SignInSave as Save } from "../signin";
import { toast } from "../notifications/toast";
import { SignInSaveCard } from "./SignInSaveCard";

// After the person signed in for an agent themselves, the offer to save that
// login for next time (signin/offer.rs). Shown on this Mac only: the phone
// keeps no passwords.
export function SignInOffers() {
  const [offers, setOffers] = useState<SignInOffer[]>([]);

  const refresh = useCallback(async () => {
    try {
      setOffers((await ListOffers()) ?? []);
    } catch {
      setOffers([]);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return EventsOn(SIGNIN_OFFER_EVENT, () => void refresh());
  }, [refresh]);

  const offer = offers[0] ?? null;
  if (!offer) return null;

  const save = async (choices: Save) => {
    try {
      await SignInSave(offer.id, choices);
      toast.success(`Saved the login for ${offer.site}`);
      void refresh();
      return true;
    } catch (err) {
      toast.error("Couldn't save the login", { description: String(err) });
      void refresh();
      return false;
    }
  };

  const dismiss = () => {
    setOffers((cur) => cur.filter((o) => o.id !== offer.id));
    void SignInDismiss(offer.id).catch(() => undefined);
  };

  return <SignInSaveCard key={offer.id} offer={offer} onSave={save} onDismiss={dismiss} />;
}
