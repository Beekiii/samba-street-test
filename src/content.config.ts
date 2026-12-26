import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

// The sticker album: one YAML file per sticker in src/content/album/. The user sends the photos and
// YouTube links; they're put in by editing these files (README explains how).
// A sticker without a photo or video is still an empty place. Photos live in src/assets/album/.
const album = defineCollection({
  loader: glob({ pattern: "*.yml", base: "./src/content/album" }),
  schema: ({ image }) => {
    // A field left empty can be "" or null.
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

export const collections = { album };
