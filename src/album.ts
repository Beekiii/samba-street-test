// The sticker album: the places and their photos and videos from src/content/album/.
import { getCollection } from "astro:content";

/** For example "10 March 2027". */
export function formatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

const YOUTUBE =
  /^https:\/\/(?:youtu\.be\/|(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|(shorts)\/|live\/|embed\/))([\w-]{11})/;

/** Every sticker of a season in order, with the empty places. */
export async function getAlbum(season: number) {
  const entries = await getCollection("album", ({ data }) => data.season === season);
  return entries
    .map(({ id, data }) => {
      const match = data.video ? YOUTUBE.exec(data.video) : null;
      if (data.video && !match) {
        throw new Error(`Sticker album, ${id}: "${data.video}" isn't a link to a YouTube video`);
      }
      return {
        ...data,
        // A Short is a vertical video.
        video: match ? { id: match[2], vertical: Boolean(match[1]), url: data.video! } : null,
        filled: Boolean(data.photo || data.video),
      };
    })
    .sort((a, b) => a.number - b.number);
}

export type Sticker = Awaited<ReturnType<typeof getAlbum>>[number];

/** The row of five stickers that was filled in last, for the programme on the homepage. */
export function latestRow(stickers: Sticker[]) {
  const last = stickers.findLastIndex((s) => s.filled);
  const start = Math.floor(Math.max(last, 0) / 5) * 5;
  return stickers.slice(start, start + 5);
}
