import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { app } from "../app.ts";
import { prisma } from "../db/prisma.ts";

// An agent keeps the session cookie between requests, like a browser.
let agent = request.agent(app);

beforeEach(async () => {
  // Sessions and media items are deleted together with their user.
  await prisma.user.deleteMany();

  agent = request.agent(app);
  await agent
    .post("/auth/register")
    .send({ email: "user@example.com", password: "password123" });
});

describe("POST /media", () => {
  it("creates an item with the planned status by default", async () => {
    const res = await agent
      .post("/media")
      .send({ title: "Dune", type: "book" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: "Dune",
      type: "book",
      status: "planned",
      rating: null,
      completedAt: null,
    });
  });

  it("sets the completion date when creating a completed item", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed", rating: 5 });

    const item = await prisma.mediaItem.findFirstOrThrow();
    expect(item.completedAt).toBeInstanceOf(Date);
  });

  it("rejects an item without a title", async () => {
    const res = await agent.post("/media").send({ type: "book" });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.title");
  });
});

describe("GET /media/:id", () => {
  it("returns an item by id", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: item.id, title: "Dune" });
  });

  it("returns 404 for an item that does not exist", async () => {
    const res = await agent.get("/media/999999");

    expect(res.status).toBe(404);
  });
});

describe("PATCH /media/:id", () => {
  it("updates the title of an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent
      .patch(`/media/${item.id}`)
      .send({ title: "Dune Messiah" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: "Dune Messiah", type: "book" });
  });

  it("rejects an empty update", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({});

    expect(res.status).toBe(400);
  });
});

describe("DELETE /media/:id", () => {
  it("deletes an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(204);
    expect(await prisma.mediaItem.count()).toBe(0);
  });
});

describe("GET /media", () => {
  it("returns 401 without a session", async () => {
    const res = await request(app).get("/media");

    expect(res.status).toBe(401);
  });

  it("lists the newest items first by default", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Third" }, { title: "Second" }, { title: "First" }],
      sort: null,
      order: null,
    });
  });

  it("filters items by status", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed" });
    await agent
      .post("/media")
      .send({ title: "Hades", type: "game", status: "planned" });

    const res = await agent.get("/media?status=completed");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });

  it("returns the requested page with the totals", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media?page=2&perPage=2");

    expect(res.body).toMatchObject({
      items: [{ title: "First" }],
      page: 2,
      perPage: 2,
      totalItems: 3,
      totalPages: 2,
    });
  });

  it("rejects an invalid page number", async () => {
    const res = await agent.get("/media?page=0");

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.page");
  });
});

describe("GET /media sorted by rating", () => {
  type ListedItem = { id: number; title: string };

  // Created oldest to newest: "Old 4" and "New 4" share a rating, "Unrated"
  // is completed without a rating, "Planned" cannot have one.
  beforeEach(async () => {
    const items = [
      { title: "Old 4", status: "completed", rating: 4 },
      { title: "Unrated", status: "completed" },
      { title: "Top", status: "completed", rating: 5 },
      { title: "Planned", status: "planned" },
      { title: "Low", status: "completed", rating: 1 },
      { title: "New 4", status: "completed", rating: 4 },
    ];
    for (const item of items) {
      await agent.post("/media").send({ ...item, type: "book" });
    }
  });

  function titles(res: { body: unknown }): string[] {
    return (res.body as { items: ListedItem[] }).items.map(
      (item) => item.title,
    );
  }

  it("sorts from the highest rating by default, unrated items last", async () => {
    const res = await agent.get("/media?sort=rating");

    expect(res.status).toBe(200);
    expect(titles(res)).toEqual([
      "Top",
      "New 4",
      "Old 4",
      "Low",
      "Planned",
      "Unrated",
    ]);
    expect(res.body).toMatchObject({ sort: "rating", order: "desc" });
  });

  it("sorts from the lowest rating with order=asc, unrated items last", async () => {
    const res = await agent.get("/media?sort=rating&order=asc");

    expect(res.status).toBe(200);
    expect(titles(res)).toEqual([
      "Low",
      "New 4",
      "Old 4",
      "Top",
      "Planned",
      "Unrated",
    ]);
    expect(res.body).toMatchObject({ sort: "rating", order: "asc" });
  });

  it("accepts order=desc explicitly", async () => {
    const res = await agent.get("/media?sort=rating&order=desc");

    expect(titles(res)).toEqual([
      "Top",
      "New 4",
      "Old 4",
      "Low",
      "Planned",
      "Unrated",
    ]);
    expect(res.body).toMatchObject({ sort: "rating", order: "desc" });
  });

  it("combines with the status filter and pagination", async () => {
    const res = await agent.get(
      "/media?status=completed&sort=rating&page=2&perPage=2",
    );

    expect(titles(res)).toEqual(["Old 4", "Low"]);
    expect(res.body).toMatchObject({
      page: 2,
      perPage: 2,
      totalItems: 5,
      totalPages: 3,
    });
  });

  it("shows every item exactly once across pages", async () => {
    const all = await agent.get("/media?sort=rating");
    const paged: ListedItem[] = [];
    for (let page = 1; page <= 3; page += 1) {
      const res = await agent.get(`/media?sort=rating&perPage=2&page=${page}`);
      paged.push(...(res.body as { items: ListedItem[] }).items);
    }

    expect(paged.map((item) => item.id)).toEqual(
      (all.body as { items: ListedItem[] }).items.map((item) => item.id),
    );
  });

  it.each(["title", ""])("rejects sort=%j", async (sort) => {
    const res = await agent.get(`/media?sort=${sort}`);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.sort");
  });

  it.each(["up", ""])("rejects order=%j", async (order) => {
    const res = await agent.get(`/media?sort=rating&order=${order}`);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.order");
  });

  it("rejects order without sort", async () => {
    const res = await agent.get("/media?order=asc");

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      errors: { order: ["order is allowed only with sort=rating"] },
    });
  });

  it("ignores unknown query parameters", async () => {
    const res = await agent.get("/media?sort=rating&foo=bar");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ sort: "rating", order: "desc" });
  });
});

describe("GET /media filtered by type", () => {
  type ListedItem = { title: string };

  // Created oldest to newest.
  beforeEach(async () => {
    const items = [
      { title: "Dune", type: "book", status: "completed", rating: 4 },
      { title: "Arrival", type: "movie", status: "completed", rating: 5 },
      { title: "Fargo", type: "series", status: "planned" },
      { title: "Hades", type: "game", status: "planned" },
      { title: "Neuromancer", type: "book", status: "planned" },
    ];
    for (const item of items) {
      await agent.post("/media").send(item);
    }
  });

  function titles(res: { body: unknown }): string[] {
    return (res.body as { items: ListedItem[] }).items.map(
      (item) => item.title,
    );
  }

  it("returns every type without the filter", async () => {
    const res = await agent.get("/media");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ totalItems: 5, type: null });
  });

  it("returns only items of the given type", async () => {
    const res = await agent.get("/media?type=book");

    expect(res.status).toBe(200);
    expect(titles(res)).toEqual(["Neuromancer", "Dune"]);
    expect(res.body).toMatchObject({ totalItems: 2, type: ["book"] });
  });

  it("returns items of any of several types", async () => {
    const res = await agent.get("/media?type=book&type=movie");

    expect(titles(res)).toEqual(["Neuromancer", "Arrival", "Dune"]);
    expect(res.body).toMatchObject({ type: ["book", "movie"] });
  });

  it("ignores letter case and surrounding spaces", async () => {
    const res = await agent.get("/media?type=Book&type=%20MOVIE%20");

    expect(res.status).toBe(200);
    expect(titles(res)).toEqual(["Neuromancer", "Arrival", "Dune"]);
    expect(res.body).toMatchObject({ type: ["book", "movie"] });
  });

  it("counts a repeated type once, in the order first given", async () => {
    const res = await agent.get(
      "/media?type=Movie&type=book&type=movie&type=BOOK",
    );

    expect(res.status).toBe(200);
    expect(titles(res)).toEqual(["Neuromancer", "Arrival", "Dune"]);
    expect(res.body).toMatchObject({ type: ["movie", "book"] });
  });

  it("combines with the status filter", async () => {
    const res = await agent.get("/media?type=book&type=movie&status=completed");

    expect(titles(res)).toEqual(["Arrival", "Dune"]);
  });

  it("combines with sorting by rating", async () => {
    const res = await agent.get("/media?type=book&type=movie&sort=rating");

    expect(titles(res)).toEqual(["Arrival", "Dune", "Neuromancer"]);
    expect(res.body).toMatchObject({
      sort: "rating",
      order: "desc",
      type: ["book", "movie"],
    });
  });

  it("pages and counts only the filtered items", async () => {
    const res = await agent.get("/media?type=book&type=movie&page=2&perPage=2");

    expect(titles(res)).toEqual(["Dune"]);
    expect(res.body).toMatchObject({
      page: 2,
      perPage: 2,
      totalItems: 3,
      totalPages: 2,
    });
  });

  it("returns an empty first page when no item matches", async () => {
    const res = await agent.get("/media?type=game&status=completed");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      items: [],
      page: 1,
      totalItems: 0,
      totalPages: 0,
      type: ["game"],
    });
  });

  it.each([
    ["an unknown type", "type=comic"],
    ["an empty type", "type="],
    ["a type of only spaces", "type=%20"],
    ["an unknown type beside a valid one", "type=book&type=comic"],
    ["an empty type beside a valid one", "type=book&type="],
  ])("rejects %s", async (_name, query) => {
    const res = await agent.get(`/media?${query}`);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.type");
  });
});

describe("GET /media page past the last one", () => {
  it("returns 404 past the last page", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    expect((await agent.get("/media?page=2&perPage=2")).status).toBe(200);
    const res = await agent.get("/media?page=3&perPage=2");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: "Page not found" });
  });

  it("returns 404 past the last page of a filtered list", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    await agent.post("/media").send({ title: "Hades", type: "game" });

    const res = await agent.get("/media?type=book&page=2&perPage=1");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: "Page not found" });
  });

  it("returns 404 past the last page of a list sorted by rating", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });

    const res = await agent.get("/media?sort=rating&page=2");

    expect(res.status).toBe(404);
  });

  it("returns page 1 of an empty list", async () => {
    const res = await agent.get("/media");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ items: [], page: 1, totalPages: 0 });
  });

  it("returns 404 for page 2 of an empty list", async () => {
    const res = await agent.get("/media?page=2");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: "Page not found" });
  });
});

describe("another user's items", () => {
  beforeEach(async () => {
    const otherAgent = request.agent(app);
    await otherAgent
      .post("/auth/register")
      .send({ email: "other@example.com", password: "password123" });
    await otherAgent.post("/media").send({ title: "Hades", type: "game" });
  });

  it("returns 404 when reading another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(404);
  });

  it("returns 404 and changes nothing when updating another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({ title: "Mine" });

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.findFirstOrThrow()).toEqual(item);
  });

  it("returns 404 and keeps the item when deleting another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.count()).toBe(1);
  });

  it("lists only the user's own items", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });

  it("leaves another user's items out of a filtered list", async () => {
    const res = await agent.get("/media?type=game");

    expect(res.body).toMatchObject({ items: [], totalItems: 0 });
  });
});
