import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppError } from "./errors";
import { actionRoute, bearerToken, emptyBody, nameSchema, parseBody, respond, roomCode } from "./http";

const params = (code: string) => ({ params: Promise.resolve({ code }) });

function request(body?: string, headers: Record<string, string> = {}): Request {
  return new Request("http://test/api", { method: "POST", headers, body });
}

async function expectAppError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === code);
}

describe("respond", () => {
  afterEach(() => vi.restoreAllMocks());

  it("wraps data in the success envelope and disables caching", async () => {
    const response = await respond(async () => ({ hello: "world" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: true, data: { hello: "world" } });
  });

  it("maps an AppError to its status and the error envelope", async () => {
    const response = await respond(async () => {
      throw new AppError("NAME_TAKEN", "That name is taken.");
    });
    expect(response.status).toBe(409);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: false, error: { code: "NAME_TAKEN", message: "That name is taken." } });
  });

  it("hides unexpected errors behind a generic 500 and logs them", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await respond(async () => {
      throw new Error("redis exploded");
    });
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.error.code).toBe("INTERNAL");
    expect(JSON.stringify(body)).not.toContain("redis exploded");
    expect(log).toHaveBeenCalled();
  });
});

describe("roomCode", () => {
  it("upper-cases a valid code", async () => {
    expect(await roomCode(params("abcd"))).toBe("ABCD");
  });

  it.each(["ABC", "ABCDE", "AB1D", "AB-D"])("treats %s as not found", async (code) => {
    await expectAppError(roomCode(params(code)), "NOT_FOUND");
  });
});

describe("bearerToken", () => {
  it("reads the token from the Authorization header", () => {
    expect(bearerToken(request(undefined, { authorization: "Bearer abc_123" }))).toBe("abc_123");
  });

  it.each<Record<string, string>>([{}, { authorization: "abc" }, { authorization: "Basic abc" }, { authorization: "Bearer " }])(
    "rejects a missing or malformed header %o",
    (headers) => {
      expect(() => bearerToken(request(undefined, headers))).toThrow(AppError);
    },
  );
});

describe("parseBody", () => {
  it("returns the validated body", async () => {
    expect(await parseBody(request('{"name":"  Vito "}'), nameSchema)).toEqual({ name: "Vito" });
  });

  it("rejects a body that is not JSON", async () => {
    await expectAppError(parseBody(request("{nope"), nameSchema), "BAD_REQUEST");
  });

  it("rejects a body that fails the schema with its message", async () => {
    await expect(parseBody(request('{"name":"   "}'), nameSchema)).rejects.toThrow("Enter a nickname.");
  });

  it("accepts an empty body for actions with no payload", async () => {
    expect(await parseBody(request(), emptyBody)).toEqual({});
    expect(await parseBody(request("{}"), emptyBody)).toEqual({});
  });
});

describe("actionRoute", () => {
  const route = actionRoute(z.object({}), (_body, playerId) => ({ type: "start", playerId }));

  it("returns 404 for a malformed room code", async () => {
    const response = await route(request("{}", { authorization: "Bearer t" }), params("nope!"));
    expect(response.status).toBe(404);
  });

  it("returns 401 without a token", async () => {
    const response = await route(request("{}"), params("ABCD"));
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHORIZED");
  });

  it("returns 400 for a body that fails the schema", async () => {
    const response = await route(request("[]", { authorization: "Bearer t" }), params("ABCD"));
    expect(response.status).toBe(400);
  });
});
