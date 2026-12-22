// Where the data is kept:
// - On the website: a private database at Google, behind a Google login. See online.ts.
// - With `npm run dev`: a file on the laptop, to try things out without the real data. See storage.mjs.
import type { Funding } from "./numbers";

export type Saved =
  | { rev: number } // saved, and this is the new version number
  | { current: Funding } // another window was first: this is the latest version
  | { refused: string }; // something is wrong with the data, so trying again doesn't help

export interface Store {
  /** Waits until someone is in who may see it. `door` is where the login goes. */
  enter(door: HTMLElement): Promise<void>;
  load(): Promise<Funding>;
  /** Throws if it can be tried again later, for example without internet. */
  save(data: Funding): Promise<Saved>;
  /** Only where you can sign in. */
  leave?(): Promise<void>;
  /** Reads every tab of the linked Google Sheet: its rows, by the name of the tab. Only reading. */
  sheet(id: string): Promise<Record<string, string[][]>>;
  /** Whether the sheet can be read without asking Google again (a window that opens needs a click). */
  sheetReady(): boolean;
}

const DATA = "/dashboard/funding/data";
const laptop: Store = {
  async enter() {},
  async load() {
    const answer = await fetch(DATA);
    const result = await answer.json();
    if (!answer.ok) throw new Error(result.message);
    return result;
  },
  async save(data) {
    const answer = await fetch(DATA, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).catch(() => {
      throw new Error("Not saved yet: the test version has stopped. Start it again, then this page saves your change by itself.");
    });
    const result = await answer.json();
    if (answer.status === 409) return { current: result.current };
    if (answer.ok) return { rev: result.rev };
    if (answer.status < 500) return { refused: result.message };
    throw new Error(result.message);
  },
  // The test version reads sheet.json next to funding.json: { "Companies": [[…], …], "Clubs": … }.
  async sheet() {
    const answer = await fetch(`${DATA}/../sheet`);
    const result = await answer.json();
    if (!answer.ok) throw new Error(result.message);
    return result;
  },
  sheetReady: () => true,
};

/** `astro dev` uses the file, the website the database. FUNDING_ONLINE tries out the database locally. */
export const openStore = async (): Promise<Store> =>
  import.meta.env.DEV && !import.meta.env.PUBLIC_FUNDING_TEST ? laptop : (await import("./online")).online;
