import { afterEach, describe, expect, it, vi } from 'vitest';
const promotedLegacy = vi.hoisted(() => vi.fn().mockResolvedValue('Super Admin'));
vi.mock('@/lib/admin-users', () => ({getUserRoleAsync: promotedLegacy}));
import { verifyAdminRequest } from '@/lib/server-email';
import { ADMIN_EMAILS } from '@/lib/admin';
const authRequest = (token?: string) => new Request('https://example.invalid/api/admin', {headers: token ? {Authorization:`Bearer ${token}`} : undefined});
const env = {SUPABASE_URL:'https://auth.example.invalid', SUPABASE_PUBLISHABLE_KEY:'synthetic-publishable-key'};
function stubAuth(user: unknown, status=200) {
 const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(user),{status,headers:{'content-type':'application/json'}}));
 vi.stubGlobal('fetch',fetchMock);return fetchMock;
}
afterEach(()=>{vi.unstubAllGlobals();promotedLegacy.mockClear();});
describe('strict server admin authorization using verified Auth identity',()=>{
 it('denies missing authentication without provider fetch or legacy lookup', async()=>{
  const f=stubAuth({}); expect(await verifyAdminRequest(authRequest(),env)).toMatchObject({authorized:false,status:401}); expect(f).not.toHaveBeenCalled();expect(promotedLegacy).not.toHaveBeenCalled();
 });
 it('denies invalid or expired token',async()=>{
  const f=stubAuth({error:'invalid'},401);expect(await verifyAdminRequest(authRequest('bad'),env)).toMatchObject({authorized:false,status:401});expect(f).toHaveBeenCalledTimes(1);expect(promotedLegacy).not.toHaveBeenCalled();
 });
 it('rejects forged cloud role and self-editable user_metadata',async()=>{
  const f=stubAuth({id:'fixture-user',email:'ordinary@example.invalid',app_metadata:{},user_metadata:{role:'Super Admin'}});
  expect(await verifyAdminRequest(authRequest('valid-fixture-token'),env)).toMatchObject({authorized:false,status:403});
  expect(f).toHaveBeenCalledExactlyOnceWith('https://auth.example.invalid/auth/v1/user',expect.objectContaining({headers:expect.objectContaining({Authorization:'Bearer valid-fixture-token'})}));
  expect(promotedLegacy).not.toHaveBeenCalled();
 });
 it.each(ADMIN_EMAILS)('preserves verified configured administrator access for %s',async(email)=>{
  const f=stubAuth({id:'fixture-owner',email,app_metadata:{},user_metadata:{}});
  expect(await verifyAdminRequest(authRequest('valid'),env)).toEqual({authorized:true,email}); expect(f).toHaveBeenCalledTimes(1);expect(promotedLegacy).not.toHaveBeenCalled();
 });
 it('permits only server-controlled admin app_metadata for non-whitelisted identity',async()=>{
  stubAuth({id:'fixture-operator',email:'operator@example.invalid',app_metadata:{role:'Super Admin'},user_metadata:{role:'Customer'}});
  expect(await verifyAdminRequest(authRequest('valid'),env)).toMatchObject({authorized:true});expect(promotedLegacy).not.toHaveBeenCalled();
 });
 it('fails closed if Auth is unavailable',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new Error('offline')));
  expect(await verifyAdminRequest(authRequest('valid'),env)).toMatchObject({authorized:false,status:503});expect(promotedLegacy).not.toHaveBeenCalled();
 });
});
