// The real data: a private database at Google (Firebase), that only opens for the accounts on the
// list. Google checks who that is, with the rules in firestore.rules. This page can't let anyone in.
import { initializeApp } from "firebase/app";
import { GoogleAuthProvider, connectAuthEmulator, getAuth, reauthenticateWithPopup, signInWithPopup, signOut } from "firebase/auth";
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

// ---------- The linked Google Sheet ----------

// Only reading, with your own login: Google asks once whether this page may see your sheets.
const SHEETS = "https://www.googleapis.com/auth/spreadsheets.readonly";
/** Google's permission to read, for an hour. Only in this window, never saved. */
let sheetToken: { value: string; until: number } | null = null;

async function askGoogle() {
  const user = auth.currentUser;
  if (!user) throw new Error("You're signed out. Reload this page and sign in.");
  const provider = new GoogleAuthProvider();
  provider.addScope(SHEETS);
  provider.setCustomParameters({ login_hint: user.email ?? "" });
  try {
    const result = await reauthenticateWithPopup(user, provider);
    const value = GoogleAuthProvider.credentialFromResult(result)?.accessToken;
    if (!value) throw new Error("no token");
    sheetToken = { value, until: Date.now() + 50 * 60e3 };
    return value;
  } catch (e) {
    const c = code(e);
    throw new Error(
      /popup-closed|cancelled-popup/.test(c) ? "Google's window was closed, so the sheet wasn't read."
      : c === "auth/popup-blocked" ? "Your browser blocked Google's window. Allow pop-ups for this page and try again."
      : c === "auth/user-mismatch" ? `Choose the account you're signed in with here: ${user.email}.`
      : "Google didn't give permission to read the sheet. Try again.",
    );
  }
}

async function fromSheets(id: string, path: string, again = true): Promise<any> {
  const token = sheetToken && sheetToken.until > Date.now() ? sheetToken.value : await askGoogle();
  const answer = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}${path}`, { headers: { Authorization: `Bearer ${token}` } })
    .catch(() => { throw new Error("There's no internet, so the sheet wasn't read."); });
  if (answer.ok) return answer.json();
  if (answer.status === 401 && again) {
    sheetToken = null;
    return fromSheets(id, path, false);
  }
  const why = JSON.stringify(await answer.json().catch(() => ({})));
  throw new Error(
    /SERVICE_DISABLED|has not been used|is disabled/.test(why) ? "Google Sheets isn't switched on for the dashboard yet: turn on the Google Sheets API in Google Cloud, wait a few minutes and try again."
    : /SCOPE_INSUFFICIENT|insufficient.*scope/i.test(why) ? (sheetToken = null, "Google didn't give permission to see your sheets. Try again, and tick that permission in Google's window.")
    : answer.status === 404 ? "There's no sheet at that link. Check the link."
    : answer.status === 403 ? `${auth.currentUser?.email ?? "This account"} can't open that sheet. Share it with that account, or link a sheet it owns.`
    : "The sheet couldn't be read. Try again in a moment.",
  );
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

  async sheet(id) {
    const { sheets = [] } = await fromSheets(id, "?fields=sheets.properties.title");
    const titles: string[] = sheets.map((s: { properties: { title: string } }) => s.properties.title);
    if (!titles.length) return {};
    const ranges = titles.map((t) => `ranges=${encodeURIComponent(`'${t.replace(/'/g, "''")}'`)}`).join("&");
    const { valueRanges = [] } = await fromSheets(id, `/values:batchGet?${ranges}`);
    return Object.fromEntries(titles.map((t, i) => [t, valueRanges[i]?.values ?? []]));
  },

  sheetReady: () => !!sheetToken && sheetToken.until > Date.now(),
};
