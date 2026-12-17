import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const query = vi.fn();
  const on = vi.fn();
  const end = vi.fn().mockResolvedValue(undefined);
  const attach = vi.fn();
  const Pool = vi.fn(function () { return { query, on, end }; });
  return { query, on, end, attach, Pool };
});

vi.mock("pg", () => ({ default: { Pool: mocks.Pool } }));
vi.mock("@vercel/functions", () => ({ attachDatabasePool: mocks.attach }));

import { getCloudSqlPool, handleGcpDbRequest } from "../lib/server-gcp-db";

const env = { GCP_DATABASE_URL: "postgres://synthetic-task-incident/fixture", VERCEL: "1" };
const readTasks = () => new Request("http://example.test/api/gcp-db", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    action: "select", table: "media", columns: "resource_type,url",
    filters: [{ op: "eq", column: "resource_type", value: "intern_task" }],
  }),
});

afterEach(() => vi.restoreAllMocks());

describe("workspace database pressure", () => {
  it("attaches one shared Vercel pool and reuses it with a short idle timeout", () => {
    const pool = getCloudSqlPool(env);
    expect(getCloudSqlPool(env)).toBe(pool);
    expect(mocks.Pool).toHaveBeenCalledTimes(1);
    expect(mocks.Pool).toHaveBeenCalledWith(expect.objectContaining({ max: 5, idleTimeoutMillis: 5000 }));
    expect(mocks.attach).toHaveBeenCalledExactlyOnceWith(pool);
    expect(mocks.on).toHaveBeenCalledWith("error", expect.any(Function));
  });

  it("does not pass failed task reads off as empty lists, and returns tasks on the next successful read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const overCapacity = Object.assign(new Error("remaining connection slots are reserved"), { code: "53300" });
    const row = { resource_type: "intern_task", url: JSON.stringify({ id: "synthetic-task", status: "Completed" }) };
    mocks.query.mockRejectedValueOnce(overCapacity).mockResolvedValueOnce({ rows: [row] });

    const failed = await handleGcpDbRequest(readTasks(), env);
    expect(failed.status).toBe(503);
    expect(await failed.json()).toEqual({ data: null, error: { message: "Database is temporarily busy. Please retry." } });

    const retried = await handleGcpDbRequest(readTasks(), env);
    expect(retried.status).toBe(200);
    expect(await retried.json()).toEqual({ data: [row], error: null });
  });
});
