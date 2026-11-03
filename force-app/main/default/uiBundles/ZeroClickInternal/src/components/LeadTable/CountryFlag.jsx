import ReactCountryFlag from "react-country-flag";

// SVG flag from react-country-flag; Windows has no emoji flags, so the emoji mode would only show letters.
const FLAG_SIZE = { width: "20px", height: "15px", verticalAlign: "middle" };

export default function CountryFlag({ code }) {
  if (!code) return null;
  return (
    <ReactCountryFlag
      countryCode={code}
      svg
      className="lead-country-flag"
      style={FLAG_SIZE}
      loading="lazy"
      aria-hidden="true"
    />
  );
}
