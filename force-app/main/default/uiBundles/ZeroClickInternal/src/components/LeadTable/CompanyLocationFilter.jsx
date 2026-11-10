import { Country, State } from "country-state-city";
import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import CountryFlag from "./CountryFlag";
import { getContinentsForCountry, getRegionForCountry } from "./locationUtils";

const MAX_CITY_RESULTS = 100;
const COUNTRIES = Country.getAllCountries().map(({ isoCode, name }) => ({
  code: isoCode,
  label: name,
}));

function normalized(value) {
  return String(value ?? "").trim().toLocaleLowerCase();
}

// A native <select> can only show text, so the country list is a searchable listbox with flags.
function CountryPicker({ id, options, value, disabled, placeholder, onSelect }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const listId = `${id}-listbox`;
  const selected = options.find(({ code }) => code === value);
  const term = normalized(query);
  const items = [
    { code: "", label: "All countries" },
    ...options.filter(({ label }) => !term || normalized(label).includes(term)),
  ];

  useEffect(() => {
    if (!open) return undefined;
    function closeOnOutsideClick(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [open]);

  useEffect(() => {
    listRef.current?.children[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  // The list opens inline, so bring all of it into view inside the filter card.
  useEffect(() => {
    if (open) listRef.current?.parentElement?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);

  function openPicker() {
    setQuery("");
    setActiveIndex(Math.max(0, items.findIndex(({ code }) => code === value)));
    setOpen(true);
  }

  function choose(code) {
    onSelect(code);
    setOpen(false);
    buttonRef.current?.focus();
  }

  function handleKeyDown(event) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, items.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (items[activeIndex]) choose(items[activeIndex].code);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    }
  }

  return (
    <div className="lead-country-picker" ref={rootRef}>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        className="lead-country-picker-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openPicker())}
      >
        <CountryFlag code={selected?.code} />
        <span>{selected ? selected.label : placeholder}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="lead-country-picker-popup">
          <input
            type="search"
            role="combobox"
            aria-label="Search countries"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={items[activeIndex] ? `${listId}-${items[activeIndex].code || "all"}` : undefined}
            placeholder="Search countries"
            value={query}
            autoFocus
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
          />
          <ul id={listId} ref={listRef} role="listbox" className="lead-country-picker-list">
            {items.map(({ code, label }, index) => (
              <li
                key={code || "all"}
                id={`${listId}-${code || "all"}`}
                role="option"
                aria-selected={code === value}
                className={index === activeIndex ? "is-active" : undefined}
                onPointerEnter={() => setActiveIndex(index)}
                onClick={() => choose(code)}
              >
                <CountryFlag code={code} />
                {label}
              </li>
            ))}
          </ul>
          {items.length === 1 && term && <p className="lead-country-picker-empty">No countries match “{query}”.</p>}
        </div>
      )}
    </div>
  );
}

function CompanyLocationFields({ company, onChange }) {
  const [citySearch, setCitySearch] = useState("");
  const [cities, setCities] = useState([]);
  const [citiesLoading, setCitiesLoading] = useState(false);
  const [citiesError, setCitiesError] = useState("");
  const selectedStates = company.states ?? [];
  const selectedCities = company.cities ?? [];

  // The region buttons list the countries in that region, including "Africa & Middle East".
  const selectedRegion = company.region && company.region !== "ALL" ? company.region : "";
  const inferredContinent = company.continent
    || selectedRegion
    || getRegionForCountry(company.countryCode)
    || "";
  const countryOptions = COUNTRIES.filter(({ code }) =>
    !inferredContinent || (company.continent
      ? getContinentsForCountry(code).includes(company.continent)
      : getRegionForCountry(code) === inferredContinent)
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

  function selectCountry(countryCode) {
    const country = COUNTRIES.find(({ code }) => code === countryCode);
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
      <CountryPicker
        id="lead-country-select"
        options={countryOptions}
        value={company.countryCode}
        disabled={!inferredContinent}
        placeholder={inferredContinent ? "All countries" : "Select a continent first"}
        onSelect={selectCountry}
      />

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
