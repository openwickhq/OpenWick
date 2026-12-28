// NSE's industry names (the ones its index lists use: "Capital Goods", "Fast Moving Consumer Goods"…)
// for a company NSE's lists don't classify, from Yahoo's sector and industry. Used by
// scripts/update-lists.js when it builds the list of all NSE stocks, so the screener's Sector filter
// and Industry P/E use one set of names. Matched on Yahoo's industry first, then its sector.

const BY_INDUSTRY = [
  [/^auto (manufacturers|parts)|recreational vehicles|auto & truck dealerships/i, "Automobile and Auto Components"],
  [/farm & heavy construction machinery/i, "Automobile and Auto Components"],
  [/^banks|credit services|capital markets|asset management|insurance|mortgage finance|financial (conglomerates|data)|shell companies/i, "Financial Services"],
  [/drug manufacturers|biotechnology|diagnostics|medical|health ?care plans|pharmaceutical retailers/i, "Healthcare"],
  [/^software|information technology services|computer hardware|semiconductor|scientific & technical instruments|consumer electronics/i, "Information Technology"],
  [/electronic components|electrical equipment|industrial machinery|aerospace|tools & accessories|metal fabrication|pollution|industrial distribution|railroads|solar|packaging|building products|conglomerates|communication equipment/i, "Capital Goods"],
  [/engineering & construction|infrastructure operations/i, "Construction"],
  [/building materials/i, "Construction Materials"],
  [/steel|aluminum|copper|gold|silver|other industrial metals|other precious metals/i, "Metals & Mining"],
  [/chemicals|agricultural inputs/i, "Chemicals"],
  [/paper|lumber|wood/i, "Forest Materials"],
  [/textile|apparel manufacturing/i, "Textiles"],
  [/footwear|furnishings|luxury goods|home improvement|household appliances|leisure products/i, "Consumer Durables"],
  [/packaged foods|confectioners|beverages|household & personal|tobacco|farm products|food distribution|grocery/i, "Fast Moving Consumer Goods"],
  [/retail|restaurants|lodging|travel|resorts|leisure|education|personal services|internet content|gambling|department stores|discount stores/i, "Consumer Services"],
  [/oil & gas|thermal coal|coking coal|uranium|utilities—regulated gas/i, "Oil Gas & Consumable Fuels"],
  [/utilities—(independent power|regulated electric|renewable|diversified)/i, "Power"],
  [/utilities—regulated water/i, "Utilities"],
  [/real estate/i, "Realty"],
  [/telecom/i, "Telecommunication"],
  [/broadcasting|entertainment|publishing|advertising/i, "Media Entertainment & Publication"],
  [/freight|logistics|marine shipping|trucking|airlines|airports|staffing|consulting|security & protection|specialty business services|rental & leasing|waste management/i, "Services"],
];
const BY_SECTOR = {
  "Financial Services": "Financial Services", Healthcare: "Healthcare", Technology: "Information Technology",
  Industrials: "Capital Goods", "Basic Materials": "Chemicals", "Consumer Cyclical": "Consumer Services",
  "Consumer Defensive": "Fast Moving Consumer Goods", Energy: "Oil Gas & Consumable Fuels", "Real Estate": "Realty",
  Utilities: "Power", "Communication Services": "Media Entertainment & Publication",
};

export function nseSector(sector, industry) {
  const hit = industry && BY_INDUSTRY.find(([re]) => re.test(industry));
  return hit ? hit[1] : BY_SECTOR[sector] || "";
}
