// The tournaments on the homepage: dates and schools from src/site.ts, games from
// data/games.csv. The file is read while the site is built, and a mistake in it stops the
// build, so a wrong result never goes online.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseCsv } from "./dashboard/finances";
import { SCHOOLS, TOURNAMENTS } from "./site";

const GAMES_FILE = "data/games.csv";
const STAGES = ["A", "B", "semi 1", "semi 2", "final"];

type Game = {
  tournament: number;
  stage: string;
  home: string;
  away: string;
  /** Null until the game has been played. */
  goals: [number, number] | null;
  winner: string | null;
};

function loadGames(): Game[] {
  const rows = parseCsv(readFileSync(resolve(process.cwd(), GAMES_FILE), "utf8"));
  const header = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  const names = SCHOOLS.map((s) => s.name).filter(Boolean);

  return rows.slice(1).flatMap((cells, i) => {
    if (cells.every((c) => c.trim() === "")) return [];
    const get = (name: string) => (cells[header.indexOf(name)] ?? "").trim();
    const check = (ok: boolean, message: string) => {
      if (!ok) throw new Error(`${GAMES_FILE}, row ${i + 2}: ${message}`);
    };

    const tournament = Number(get("tournament"));
    const [stage, home, away] = [get("stage"), get("home"), get("away")];
    check(Boolean(TOURNAMENTS[tournament - 1]), `there is no tournament "${get("tournament")}"`);
    check(STAGES.includes(stage), `use one of these stages: ${STAGES.join(", ")}`);
    for (const school of [home, away]) {
      check(names.includes(school), `"${school}" isn't one of the SCHOOLS in src/site.ts`);
    }
    check(home !== away, "a school can't play itself");

    const score = [get("home_goals"), get("away_goals")];
    if (score.every((g) => g === "")) return [{ tournament, stage, home, away, goals: null, winner: null }];
    check(score.every((g) => /^\d+$/.test(g)), "fill in both scores as whole numbers, or leave both empty");
    const goals: [number, number] = [Number(score[0]), Number(score[1])];

    // Level after a semi-final or final: the winner column says who won on penalties.
    let winner = goals[0] === goals[1] ? null : goals[0] > goals[1] ? home : away;
    if (!winner && stage.length > 1) {
      winner = get("winner");
      check([home, away].includes(winner), "this game ended level, so fill in who won on penalties under winner");
    }
    return [{ tournament, stage, home, away, goals, winner }];
  });
}

/** A group as a table: each school's score against every other school, and its points. */
function groupTable(games: Game[]) {
  const schools = [...new Set(games.flatMap((g) => [g.home, g.away]))];
  return schools.map((name) => {
    const own = games.filter((g) => g.goals && (g.home === name || g.away === name));
    return {
      name,
      scores: schools.map((other) => {
        const game = own.find((g) => g.home === other || g.away === other);
        if (other === name || !game?.goals) return "";
        const [home, away] = game.goals;
        return game.home === name ? `${home}–${away}` : `${away}–${home}`;
      }),
      points: own.length ? own.reduce((n, g) => n + (g.winner === name ? 3 : g.winner ? 0 : 1), 0) : null,
    };
  });
}

/** A semi-final or final as two lines: school and goals, with (p) for a win on penalties. */
function knockout(game?: Game) {
  if (!game) return null;
  return [game.home, game.away].map((name, i) => {
    const onPenalties = game.goals && game.goals[0] === game.goals[1] && game.winner === name;
    return { name, goals: game.goals ? `${game.goals[i]}${onPenalties ? " (p)" : ""}` : "" };
  });
}

/** Every tournament with its ticket and its wall chart. */
export function tournaments() {
  const games = loadGames();
  let nextFound = false;
  return TOURNAMENTS.map(({ date, confirmed }, i) => {
    const own = games.filter((g) => g.tournament === i + 1);
    const at = (stage: string) => own.filter((g) => g.stage === stage);
    const winner = at("final")[0]?.winner ?? null;
    const status = winner ? "played" : nextFound ? "later" : "next";
    if (status === "next") nextFound = true;

    const [year, month, day] = date.split("-").map(Number);
    const monthName = (style: "long" | "short") =>
      new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-GB", { month: style, timeZone: "UTC" });
    return {
      number: i + 1,
      status,
      confirmed,
      winner,
      year,
      day: day || null,
      date: day ? date : null,
      month: monthName("long"),
      monthShort: monthName("short").slice(0, 3),
      groups: ["A", "B"].map((name) => ({ name, table: groupTable(at(name)) })),
      semis: [knockout(at("semi 1")[0]), knockout(at("semi 2")[0])],
      final: knockout(at("final")[0]),
      hasGames: own.length > 0,
    };
  });
}

export type Tournament = ReturnType<typeof tournaments>[number];
