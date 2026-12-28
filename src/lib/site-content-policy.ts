export const SITE_CONFIG_ID = "GLOBAL_SITE_CONTENT_CONFIG_V1";
export const SITE_CONFIG_TYPE = "site_config";

/** A partial/corrupt config must never be promoted into a full publish. */
export function isCompleteSiteContent(value: unknown): value is Record<string, Record<string, unknown>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const content = value as Record<string, any>;
  const sections = ["branding", "hero", "worksWheel", "templates", "featureCards", "featureTabs", "services", "streamImages"];
  if (sections.some((key) => !content[key] || typeof content[key] !== "object" || Array.isArray(content[key]))) return false;
  return typeof content["branding"].name === "string" &&
    typeof content["hero"].heading === "string" &&
    Array.isArray(content["hero"].cards) && Array.isArray(content["hero"].videos) &&
    sections.slice(2).every((key) => Array.isArray(content[key].items));
}

const mediaFields: Record<string, readonly string[]> = {
  templates:["img"],featureCards:["img"],featureTabs:["bgImage","mockupMainImage","mockupSideTop","mockupSideBottom"],
  services:["img"],streamImages:["src"],
};
export interface MediaRestoreChange {section:string;id:string;field:string;before:string;after:string}
/** Only explicit, exact-ID, exact-before, known media slots may be restored. */
export function applyMediaRestore(content: unknown, changes: unknown) {
  if (!isCompleteSiteContent(content) || !Array.isArray(changes) || !changes.length || changes.length > 100) throw Error("Invalid media restore file.");
  const next = JSON.parse(JSON.stringify(content)) as Record<string,any>;
  const seen = new Set<string>();
  for (const change of changes) {
    if (!change || typeof change !== "object") throw Error("Invalid media restore row.");
    const {section,id,field,before,after} = change as MediaRestoreChange;
    if (typeof section!=="string" || typeof id!=="string" || typeof field!=="string" || typeof before!=="string" || typeof after!=="string" ||
      !Object.hasOwn(mediaFields,section) || !mediaFields[section]?.includes(field) || !id || before===after ||
      !/^https:\/\/storage\.googleapis\.com\/crearemind-media-prod\/site-media\/[A-Za-z0-9_./%-]+$/.test(after)) throw Error("Unexpected media slot or storage URL.");
    const key = JSON.stringify([section,id,field]);
    if (seen.has(key)) throw Error("Duplicate media restore slot.");
    seen.add(key);
    const matches = next[section].items.filter((item:any)=>item?.id===id);
    if (matches.length!==1 || matches[0][field]!==before) throw Error("A media slot changed since recovery was prepared. Reload and recheck the file.");
    matches[0][field]=after;
  }
  return {content:next,count:changes.length};
}
