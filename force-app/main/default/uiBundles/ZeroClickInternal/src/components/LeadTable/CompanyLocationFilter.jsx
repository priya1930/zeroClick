import { Country, State } from "country-state-city";
import { useEffect, useMemo, useState } from "react";
import { CONTINENTS, getContinentsForCountry } from "./locationUtils";

const MAX_CITY_RESULTS = 100;
const COUNTRIES = Country.getAllCountries().map(({ isoCode, name }) => ({
  code: isoCode,
  label: name,
}));

function normalized(value) {
  return String(value ?? "").trim().toLocaleLowerCase();
}

function CompanyLocationFields({ company, onChange }) {
  const [citySearch, setCitySearch] = useState("");
  const [cities, setCities] = useState([]);
  const [citiesLoading, setCitiesLoading] = useState(false);
  const [citiesError, setCitiesError] = useState("");
  const selectedStates = company.states ?? [];
  const selectedCities = company.cities ?? [];

  const inferredContinent = company.continent
    || (CONTINENTS.includes(company.region) ? company.region : "")
    || getContinentsForCountry(company.countryCode)[0]
    || "";
  const countryOptions = COUNTRIES.filter(({ code }) =>
    !inferredContinent || getContinentsForCountry(code).includes(inferredContinent)
  );
  const selectedCountry = countryOptions.find(({ code }) => code === company.countryCode);
  const states = useMemo(
    () => company.countryCode ? State.getStatesOfCountry(company.countryCode) : [],
    [company.countryCode]
  );
  const cityOptions = useMemo(
    () => [...new Set(cities.map(({ name }) => name).filter(Boolean))]
      .sort((first, second) => first.localeCompare(second)),
    [cities]
  );
  const matchingCities = useMemo(() => {
    const query = normalized(citySearch);
    const matches = query
      ? cityOptions.filter((city) => normalized(city).includes(query))
      : cityOptions;
    return matches.slice(0, MAX_CITY_RESULTS);
  }, [cityOptions, citySearch]);

  useEffect(() => setCitySearch(""), [company.countryCode]);

  useEffect(() => {
    let active = true;

    async function loadCities() {
      if (!company.countryCode) {
        setCities([]);
        setCitiesLoading(false);
        setCitiesError("");
        return;
      }

      setCitiesLoading(true);
      setCitiesError("");
      try {
        const { City } = await import("country-state-city");
        if (active) setCities(City.getCitiesOfCountry(company.countryCode) ?? []);
      } catch (cause) {
        if (active) {
          setCitiesError(cause instanceof Error ? cause.message : "Unable to load city options.");
        }
      } finally {
        if (active) setCitiesLoading(false);
      }
    }

    void loadCities();
    return () => { active = false; };
  }, [company.countryCode]);

  function selectContinent(event) {
    onChange({
      ...company,
      continent: event.target.value,
      country: "",
      countryCode: "",
      states: [],
      cities: [],
    });
  }

  function selectCountry(event) {
    const country = COUNTRIES.find(({ code }) => code === event.target.value);
    if (!country) {
      const nextCompany = { ...company, country: "", countryCode: "", states: [] };
      if (Object.prototype.hasOwnProperty.call(company, "cities")) nextCompany.cities = [];
      onChange(nextCompany);
      return;
    }

    const nextCompany = {
      ...company,
      country: country.label,
      countryCode: country.code,
      states: [],
    };
    if (Object.prototype.hasOwnProperty.call(company, "cities")) nextCompany.cities = [];
    onChange(nextCompany);
  }

  function selectStates(event) {
    const selectedStates = Array.from(event.target.selectedOptions, (option) => option.value);
    onChange({ ...company, states: selectedStates });
  }

  function selectCities(event) {
    const selectedCities = Array.from(event.target.selectedOptions, (option) => option.value);
    onChange({ ...company, cities: selectedCities });
  }

  function removeCity(city) {
    onChange({ ...company, cities: selectedCities.filter((selected) => selected !== city) });
  }

  return (
    <>
      {/* <label className="lead-filter-label" htmlFor="lead-continent-select">Continent</label> */}
      {/* <select
        id="lead-continent-select"
        className="lead-filter-search"
        value={inferredContinent}
        onChange={selectContinent}
      >
        <option value="">All continents</option>
        {CONTINENTS.map((continent) => (
          <option key={continent} value={continent}>{continent}</option>
        ))}
      </select> */}

      <label className="lead-filter-label" htmlFor="lead-country-select">Country</label>
      <select
        id="lead-country-select"
        className="lead-filter-search"
        value={company.countryCode}
        disabled={!inferredContinent}
        onChange={selectCountry}
      >
        <option value="">{inferredContinent ? "All countries" : "Select a continent first"}</option>
        {countryOptions.map(({ code, label }) => (
          <option key={code} value={code}>{label}</option>
        ))}
      </select>

      {inferredContinent && countryOptions.length === 0 && (
        <p className="lead-filter-empty">No countries are available for this continent.</p>
      )}

      {selectedCountry && (
        <>
          {states.length > 0 && (
            <>
              <label className="lead-filter-label" htmlFor="lead-state-select">States / Provinces</label>
              <select
                id="lead-state-select"
                className="lead-filter-search lead-filter-multi-select"
                multiple
                value={selectedStates}
                onChange={selectStates}
              >
                {states.map(({ isoCode, name }) => (
                  <option key={isoCode} value={name}>{name}</option>
                ))}
              </select>
              {/* <p className="lead-filter-hint">Select one or more states. Use Ctrl or Command to select multiple.</p> */}
            </>
          )}

          {/* <label className="lead-filter-label" htmlFor="lead-city-search">Cities</label>
          <input
            id="lead-city-search"
            type="search"
            className="lead-filter-search"
            placeholder="Search cities in this country"
            value={citySearch}
            onChange={(event) => setCitySearch(event.target.value)}
          />
          {citiesLoading && <p className="lead-filter-hint" role="status">Loading city options…</p>}
          {citiesError && <p className="lead-filter-warning" role="alert">{citiesError}</p>}
          {!citiesLoading && !citiesError && cityOptions.length > 0 ? (
            <>
              <select
                aria-label="Cities"
                className="lead-filter-search lead-filter-multi-select"
                multiple
                value={selectedCities}
                onChange={selectCities}
              >
                {matchingCities.map((city) => (
                  <option key={city} value={city}>{city}</option>
                ))}
              </select>
              <p className="lead-filter-hint">
                {cityOptions.length > MAX_CITY_RESULTS && matchingCities.length === MAX_CITY_RESULTS
                  ? `Showing the first ${MAX_CITY_RESULTS} matches. Search to find other cities.`
                  : "Select one or more cities. Use Ctrl or Command to select multiple."}
              </p>
            </>
          ) : !citiesLoading && !citiesError ? (
            <p className="lead-filter-empty">No city data is available for this country.</p>
          ) : null
          } */}

          {selectedCities.length > 0 && (
            <div className="lead-filter-selected-list">
              Selected cities: {selectedCities.map((city) => (
                <button key={city} type="button" className="lead-filter-selected-city" onClick={() => removeCity(city)}>
                  {city} <span aria-hidden="true">×</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}

export default function CompanyLocationFilter({ company, onChange }) {
  return <CompanyLocationFields company={company} onChange={onChange} />;
}
