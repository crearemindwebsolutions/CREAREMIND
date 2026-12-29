import { Blob as NativeBlob } from "node:buffer";
import { afterEach, describe, expect, it, vi } from "vitest";
const auth = vi.hoisted(() => vi.fn());
vi.mock("@/lib/server-email", () => ({ verifyAdminRequest: auth }));
import { handleGcpStorageRequest } from "@/lib/server-gcp-db";
import { handleUploadResumeRequest } from "@/lib/server-db-status";
const env = {GCP_BUCKET_NAME:"fixture",GCP_STORAGE_ACCESS_KEY:"fake", GCP_STORAGE_SECRET_KEY:"fake"};
function req(folder="intern-task-images", action="upload", path="tasks/example.png", paths?: unknown, valid=true) {
  vi.stubGlobal("Blob", NativeBlob);
  const values: Record<string, unknown> = {folder, action, path, file: new NativeBlob([valid ? new Uint8Array([137,80,78,71,13,10,26,10]) : "fake"],{type:"image/png"})};
  if(paths!==undefined) values.paths=JSON.stringify(paths);
  return {method:"POST",formData:async()=>({get:(key:string)=>values[key] ?? null})} as Request;
}
afterEach(()=>{auth.mockReset();vi.unstubAllGlobals()});
describe("temporary storage containment",()=>{
 it("blocks anonymous and ordinary users before provider access",async()=>{
  const f=vi.fn();vi.stubGlobal("fetch",f);
  for(const status of [401,403]) {auth.mockResolvedValue({authorized:false,status,reason:"Denied"});expect((await handleGcpStorageRequest(req(),env)).status).toBe(status)}
  expect(f).not.toHaveBeenCalled();
 });
 it("blocks arbitrary folder, path, fake image, and malformed batch before provider access",async()=>{
  auth.mockResolvedValue({authorized:true});const f=vi.fn();vi.stubGlobal("fetch",f);
  expect((await handleGcpStorageRequest(req("intern-submissions"),env)).status).toBe(503);
  expect((await handleGcpStorageRequest(req("site-media"),env)).status).toBe(503);
  expect((await handleGcpStorageRequest(req(undefined,undefined,"tasks/../private.png"),env)).status).toBe(400);
  expect((await handleGcpStorageRequest(req(undefined,undefined,undefined,undefined,false),env)).status).toBe(400);
  expect((await handleGcpStorageRequest(req(undefined,"remove",undefined,["tasks/example.png","tasks/../private.png"]),env)).status).toBe(400);
  expect(f).not.toHaveBeenCalled();
 });
 it("allows a trusted admin to upload task images",async()=>{
  auth.mockResolvedValue({authorized:true});const f=vi.fn().mockResolvedValue(new Response(null,{status:200}));vi.stubGlobal("fetch",f);
  expect((await handleGcpStorageRequest(req(),env)).status).toBe(200);
  expect(f).toHaveBeenCalledExactlyOnceWith("https://storage.googleapis.com/fixture/intern-task-images/tasks/example.png",expect.objectContaining({method:"PUT"}));
 });
 it("supports scoped admin remove and rejects provider failure",async()=>{
  auth.mockResolvedValue({authorized:true});const f=vi.fn().mockResolvedValue(new Response(null,{status:204}));vi.stubGlobal("fetch",f);
  expect((await handleGcpStorageRequest(req(undefined,"remove",undefined,["tasks/example.png"]),env)).status).toBe(200);
  expect(f).toHaveBeenCalledExactlyOnceWith("https://storage.googleapis.com/fixture/intern-task-images/tasks/example.png",expect.objectContaining({method:"DELETE"}));
  f.mockResolvedValue(new Response(null,{status:403}));
  expect((await handleGcpStorageRequest(req(undefined,"remove",undefined,["tasks/example.png"]),env)).status).toBe(502);
 });
 it("blocks resume endpoint without any provider calls",async()=>{
  const f=vi.fn();vi.stubGlobal("fetch",f);
  expect((await handleUploadResumeRequest(new Request("https://example.invalid/api/upload-resume",{method:"POST"}),env)).status).toBe(503);
  expect(f).not.toHaveBeenCalled();
 });
});
