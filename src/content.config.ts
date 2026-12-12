import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

// Journal posts: one Markdown file per post in src/content/journal/,
// written in Pages CMS (see .pages.yml). Photos live in src/assets/journal/.
const journal = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/journal" }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      date: z.coerce.date(),
      summary: z.string().nullish(),
      cover: image(),
      coverAlt: z.string().nullish(),
      // Drafts are saved in the repo but never shown on the site.
      draft: z.boolean().nullish().default(false),
    }),
});

// The sticker album: one YAML file per sticker in src/content/album/, filled in with Pages CMS.
// A sticker without a photo or video is still an empty place. Photos live in src/assets/album/.
const album = defineCollection({
  loader: glob({ pattern: "*.yml", base: "./src/content/album" }),
  schema: ({ image }) => {
    // The editor can save a field that was left empty as "" or null.
    const optional = <T extends z.ZodTypeAny>(field: T) =>
      z.preprocess((v) => (v === "" || v === null ? undefined : v), field.optional());
    return z.object({
      season: z.number(),
      number: z.number(),
      title: z.string(),
      wide: optional(z.boolean()),
      photo: optional(image()),
      video: optional(z.string()),
      date: optional(z.coerce.date()),
      text: optional(z.string()),
    });
  },
});

export const collections = { journal, album };
