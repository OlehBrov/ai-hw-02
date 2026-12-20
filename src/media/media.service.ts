import createError from "http-errors";
import { Prisma } from "../../generated/prisma/client.ts";
import { prisma } from "../db/prisma.ts";
import { applyCompletionRule } from "./completion-rule.ts";
import type {
  CreateMediaInput,
  MediaSortValue,
  MediaStatusValue,
  MediaTypeValue,
  SortOrderValue,
  UpdateMediaInput,
} from "./media.schema.ts";

const MEDIA_NOT_FOUND = "Media item not found";
const PAGE_NOT_FOUND = "Page not found";

const mediaSelect = {
  id: true,
  title: true,
  type: true,
  status: true,
  rating: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.MediaItemSelect;

export type MediaItem = Prisma.MediaItemGetPayload<{
  select: typeof mediaSelect;
}>;

type ListParams = {
  status?: MediaStatusValue;
  type?: MediaTypeValue[];
  sort?: MediaSortValue;
  order?: SortOrderValue;
  page: number;
  perPage: number;
};

type MediaPage = {
  items: MediaItem[];
  page: number;
  perPage: number;
  totalItems: number;
  totalPages: number;
  type: MediaTypeValue[] | null;
  sort: MediaSortValue | null;
  order: SortOrderValue | null;
};

// Ties and items without a rating come newest first; `id` keeps pages stable.
const NEWEST_FIRST = [
  { createdAt: "desc" },
  { id: "desc" },
] satisfies Prisma.MediaItemOrderByWithRelationInput[];

export async function list(
  userId: number,
  { status, type, sort, order, page, perPage }: ListParams,
): Promise<MediaPage> {
  const where = { userId, status, type: type && { in: type } };
  const appliedOrder = sort === undefined ? null : (order ?? "desc");
  const orderBy: Prisma.MediaItemOrderByWithRelationInput[] =
    appliedOrder === null
      ? NEWEST_FIRST
      : [{ rating: { sort: appliedOrder, nulls: "last" } }, ...NEWEST_FIRST];
  const [items, totalItems] = await Promise.all([
    prisma.mediaItem.findMany({
      where,
      select: mediaSelect,
      orderBy,
      skip: (page - 1) * perPage,
      take: perPage,
    }),
    prisma.mediaItem.count({ where }),
  ]);
  const totalPages = Math.ceil(totalItems / perPage);
  // Page 1 always exists, even for an empty list.
  if (page > 1 && page > totalPages) {
    throw createError(404, PAGE_NOT_FOUND);
  }
  return {
    items,
    page,
    perPage,
    totalItems,
    totalPages,
    type: type ?? null,
    sort: sort ?? null,
    order: appliedOrder,
  };
}

export async function getById(userId: number, id: number): Promise<MediaItem> {
  const item = await prisma.mediaItem.findFirst({
    where: { id, userId },
    select: mediaSelect,
  });
  if (item === null) {
    throw createError(404, MEDIA_NOT_FOUND);
  }
  return item;
}

export async function create(
  userId: number,
  input: CreateMediaInput,
): Promise<MediaItem> {
  const now = new Date();
  const state = applyCompletionRule(null, input, now);
  return prisma.mediaItem.create({
    data: {
      title: input.title,
      type: input.type,
      ...state,
      userId,
      createdAt: now,
    },
    select: mediaSelect,
  });
}

export async function update(
  userId: number,
  id: number,
  input: UpdateMediaInput,
): Promise<MediaItem> {
  const current = await getById(userId, id);
  const state = applyCompletionRule(current, input, new Date());
  try {
    return await prisma.mediaItem.update({
      where: { id, userId },
      data: { title: input.title, type: input.type, ...state },
      select: mediaSelect,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw createError(404, MEDIA_NOT_FOUND);
    }
    throw error;
  }
}

export async function remove(userId: number, id: number): Promise<void> {
  const { count } = await prisma.mediaItem.deleteMany({
    where: { id, userId },
  });
  if (count === 0) {
    throw createError(404, MEDIA_NOT_FOUND);
  }
}
