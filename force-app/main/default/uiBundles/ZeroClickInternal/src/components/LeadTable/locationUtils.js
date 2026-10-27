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

export function matchesRegion(_country, region, storedRegion) {
  return Boolean(normalized(storedRegion) && normalized(storedRegion) === normalized(region));
}
