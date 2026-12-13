// The real data: a private database at Google (Firebase), that only opens for the accounts on the
// list. Google checks who that is, with the rules in firestore.rules. This page can't let anyone in.
import { initializeApp } from "firebase/app";
import { GoogleAuthProvider, connectAuthEmulator, getAuth, signInWithPopup, signOut } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, getFirestore, runTransaction } from "firebase/firestore/lite";
import { problem } from "./check.mjs";
import { config } from "./firebase.config";
import { today, type Funding } from "./numbers";
import { esc } from "./pitch";
import type { Saved, Store } from "./store";

// Only to try this out with a test database on the laptop: the website never has this.
const TEST = import.meta.env.PUBLIC_FUNDING_TEST;

const app = initializeApp(TEST ? { apiKey: "test", projectId: "demo-samba", authDomain: "localhost" } : config);
const auth = getAuth(app);
const db = getFirestore(app);
if (TEST) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8088);
}
// Always ask which account, because you may have more than one.
const google = new GoogleAuthProvider().setCustomParameters({ prompt: "select_account" });
const NOW = doc(db, "funding", "now");

const code = (e: unknown) => String((e as { code?: string })?.code ?? "");
const refused = (e: unknown) => /permission-denied|unauthenticated/.test(code(e));

async function read(): Promise<Funding> {
  const found = await getDoc(NOW);
  if (!found.exists()) throw new Error("The database is empty.");
  return JSON.parse(found.get("json"));
}

/** Already read while checking who is at the door. */
let first: Funding | null = null;

/** The login: waits until someone has signed in. */
function knock(door: HTMLElement, stranger: string | null) {
  door.hidden = false;
  door.innerHTML = `<img src="/images/logo-128.png" alt="Samba Street" width="88" height="88">
    <h1>${stranger ? "You're not on the team sheet" : "Players only"}<span class="dot">.</span></h1>
    <p>${stranger ? `${esc(stranger)} can't open this page.` : "This is the dressing room of Samba Street."}</p>
    <button type="button" class="btn">${stranger ? "Use another account" : "Sign in with Google"}</button>
    <p class="wrong" role="alert" hidden></p>`;
  return new Promise<void>((done) => {
    door.querySelector("button")!.onclick = async () => {
      const wrong = door.querySelector<HTMLElement>(".wrong")!;
      wrong.hidden = true;
      try {
        await signInWithPopup(auth, google);
        done();
      } catch (e) {
        if (/popup-closed|cancelled-popup/.test(code(e))) return;
        wrong.textContent = code(e) === "auth/popup-blocked"
          ? "Your browser blocked Google's window. Allow pop-ups for this page and try again."
          : "That didn't work. Check your internet and try again.";
        wrong.hidden = false;
      }
    };
  });
}

export const online: Store = {
  async enter(door) {
    await auth.authStateReady();
    let stranger: string | null = null;
    while (!first) {
      const user = auth.currentUser;
      if (user) {
        try {
          first = await read();
          continue;
        } catch (e) {
          if (!refused(e)) throw new Error("There's no connection with the database. Check your internet and reload this page.");
          // Not on the list: don't keep the account of someone who isn't let in.
          stranger = user.email;
          await user.delete().catch(() => signOut(auth));
        }
      }
      await knock(door, stranger);
    }
    door.hidden = true;
  },

  async load() {
    const data = first ?? (await read());
    first = null;
    return data;
  },

  async save(data) {
    const wrong = problem(data);
    if (wrong) return { refused: `Not saved: ${wrong}.` };
    try {
      if (!navigator.onLine) throw new Error("offline"); // otherwise it first keeps trying for a while
      return await runTransaction(db, async (t): Promise<Saved> => {
        const before = await t.get(NOW);
        const current: Funding = JSON.parse(before.get("json"));
        if (current.rev !== data.rev) return { current };
        // The first change of the day: keep how it was.
        const copy = doc(db, "backups", today());
        if (!(await t.get(copy)).exists()) t.set(copy, { json: before.get("json") });
        const rev = data.rev + 1;
        t.set(NOW, { rev, json: JSON.stringify({ ...data, rev }) });
        return { rev };
      });
    } catch (e) {
      throw new Error(
        refused(e) || code(e).startsWith("auth/user")
          ? "Not saved yet: you're signed out. Reload this page and sign in, then your change is saved by itself."
          : "Not saved yet: there's no internet. Your change is kept here and saved by itself when you're back online.",
      );
    }
  },

  async leave() {
    await signOut(auth);
    location.reload();
  },
};
