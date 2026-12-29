import { describe, expect, it } from 'vitest';
import { publicCatalogTypes, ownProfileColumns } from '@/lib/gcp-db-access-policy';
const catalog = {action:'select', table:'media', filters:[{op:'in',column:'resource_type',value:['image','video','deleted']}],columns:'id, public_id, resource_type, url, original_filename, created_at'};
describe('generic DB emergency access policy', () => {
  it('allows exact public catalog reads, strips tombstones', () => expect(publicCatalogTypes(catalog)).toEqual(['image','video']));
  it('rejects anonymous private queries and arbitrary filters', () => {
    expect(publicCatalogTypes({...catalog,filters:[]})).toBeNull();
    expect(publicCatalogTypes({...catalog,filters:[{op:'eq',column:'resource_type',value:'intern_profile'}]})).toBeNull();
    expect(publicCatalogTypes({...catalog,filters:[...catalog.filters,{op:'or',column:'',value:'original_filename.ilike.%private%'}]})).toBeNull();
    expect(publicCatalogTypes({...catalog,action:'insert'})).toBeNull();
    expect(publicCatalogTypes({...catalog,range:{from:0,to:100}})).toBeNull();
  });
  it('recognizes only own-profile select shapes', () => {
    expect(ownProfileColumns({action:'select',table:'profiles',columns:'full_name',filters:[{op:'eq',column:'id',value:'supplied-id'}]})).toEqual(['full_name']);
    expect(ownProfileColumns({action:'update',table:'profiles'})).toBeNull();
    expect(ownProfileColumns({action:'select',table:'media'})).toBeNull();
    expect(ownProfileColumns({action:'select',table:'profiles',filters:[{op:'or',column:'',value:'id.eq.other'}]})).toBeNull();
  });
});
