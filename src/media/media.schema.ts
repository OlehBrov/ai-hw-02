import { z } from "zod";
import { MediaStatus, MediaType } from "../../generated/prisma/enums.ts";

export const mediaTypeSchema = z.enum(MediaType);
export const mediaStatusSchema = z.enum(MediaStatus);

const titleSchema = z.string().trim().min(1).max(100);

export const ratingSchema = z.number().int().min(1).max(5);

export const createMediaSchema = z.strictObject({
  title: titleSchema,
  type: mediaTypeSchema,
  status: mediaStatusSchema.default("planned"),
  rating: ratingSchema.optional(),
});

export const updateMediaSchema = z
  .strictObject({
    title: titleSchema.optional(),
    type: mediaTypeSchema.optional(),
    status: mediaStatusSchema.optional(),
    rating: ratingSchema.optional(),
  })
  .refine((changes) => Object.keys(changes).length > 0, {
    error: "At least one field is required",
    // Skip when the body already has other errors, such as unknown fields.
    when: (payload) => payload.issues.length === 0,
  });

// One `type` gives a string, a repeated `type` gives an array. Values ignore
// letter case and surrounding spaces; a repeated type counts once, and the
// rest keep the order the request first gives them.
export const mediaTypeFilterSchema = z
  .preprocess(
    (value): unknown[] => (Array.isArray(value) ? value : [value]),
    z.array(z.string().trim().toLowerCase().pipe(mediaTypeSchema)),
  )
  .transform((types) => [...new Set(types)]);

export const mediaSortSchema = z.literal("rating");
export const sortOrderSchema = z.enum(["asc", "desc"]);

export const listMediaQuerySchema = z
  .object({
    status: mediaStatusSchema.optional(),
    type: mediaTypeFilterSchema.optional(),
    sort: mediaSortSchema.optional(),
    order: sortOrderSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    perPage: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine((query) => query.order === undefined || query.sort !== undefined, {
    error: "order is allowed only with sort=rating",
    path: ["order"],
    // Skip when the query already has other errors, such as an unknown order.
    when: (payload) => payload.issues.length === 0,
  });

export const mediaIdParamsSchema = z.object({
  id: z.coerce.number().int().min(1).max(2147483647),
});

export type MediaStatusValue = z.infer<typeof mediaStatusSchema>;
export type MediaTypeValue = z.infer<typeof mediaTypeSchema>;
export type MediaSortValue = z.infer<typeof mediaSortSchema>;
export type SortOrderValue = z.infer<typeof sortOrderSchema>;
export type CreateMediaInput = z.infer<typeof createMediaSchema>;
export type UpdateMediaInput = z.infer<typeof updateMediaSchema>;
export type ListMediaQuery = z.infer<typeof listMediaQuerySchema>;
export type MediaIdParams = z.infer<typeof mediaIdParamsSchema>;
