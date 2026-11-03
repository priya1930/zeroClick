import { continents, countries, getCountryCode as findCountryCode } from "countries-list";

function normalized(value) {
  return String(value ?? "").trim().toLocaleLowerCase();
}

const countryMetadata = Object.entries(countries).map(([code, country]) => ({
  code,
  aliases: [
    code,
    country.alpha3,
    country.name,
    country.native,
  ].filter(Boolean),
  continents: [continents[country.continent]].filter(Boolean),
}));

const countryByAlias = new Map(
  countryMetadata.flatMap((country) =>
    country.aliases.map((alias) => [normalized(alias), country])
  )
);
const countryByCode = new Map(
  countryMetadata.map((country) => [country.code, country])
);

export const CONTINENTS = [...new Set(
  Object.values(continents)
)].sort((first, second) => first.localeCompare(second));

export function getCountryCode(value) {
  const country = countryByAlias.get(normalized(value));
  if (country) return country.code;

  const packageCode = findCountryCode(String(value ?? "").trim());
  if (packageCode && countryByCode.has(packageCode)) return packageCode;

  const code = String(value ?? "").trim().toUpperCase();
  return countryByCode.has(code) ? code : "";
}

export function getContinentsForCountry(value) {
  const country = countryByCode.get(getCountryCode(value));
  return country?.continents ?? [];
}

export function matchesContinent(lead, continent) {
  const countryCode = getCountryCode(
    lead.CountryCode || lead.Country_Name__c || lead.Country
  );
  const continents = getContinentsForCountry(countryCode);
  if (continents.includes(continent)) return true;

  return normalized(lead.Region__c) === normalized(continent);
}

// countries-list puts the Middle East in Asia; the region filter groups it with Africa.
const AFRICA_AND_MIDDLE_EAST = "Africa & Middle East";
const MIDDLE_EAST_CODES = new Set([
  "AE", "BH", "IL", "IQ", "IR", "JO", "KW", "LB", "OM", "PS", "QA", "SA", "SY", "TR", "YE",
]);

// The region-filter name ("Europe", "Africa & Middle East", ...) for a country name or code.
export function getRegionForCountry(value) {
  const code = getCountryCode(value);
  if (!code) return "";
  if (MIDDLE_EAST_CODES.has(code)) return AFRICA_AND_MIDDLE_EAST;
  const continent = getContinentsForCountry(code)[0] ?? "";
  return continent === "Africa" ? AFRICA_AND_MIDDLE_EAST : continent;
}

// A lead matches when its stored Region__c says so, or when its country is in that region.
export function matchesRegion(country, region, storedRegion) {
  if (!normalized(region)) return false;
  if (normalized(storedRegion) === normalized(region)) return true;
  return getRegionForCountry(country) === region;
}
