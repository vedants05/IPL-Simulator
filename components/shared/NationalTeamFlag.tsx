const teamCountries: Record<string, string> = {
  IND: "India", AUS: "Australia", ENG: "England", BAN: "Bangladesh",
  SA: "South Africa", WI: "West Indies", NZ: "New Zealand", AFG: "Afghanistan",
};

const countryCodes: Record<string, string> = {
  SL: "LK", PAK: "PK", ZIM: "ZW", IRE: "IE", NED: "NL", NEP: "NP",
  USA: "US", CAN: "CA", NAM: "NA", UAE: "AE", OMA: "OM", PNG: "PG",
  UGA: "UG", KEN: "KE", HKG: "HK", MAS: "MY", ITA: "IT", JER: "JE",
};

export function internationalFlagArtwork() {
  const canton = <g><path d="m0 0 15 8m0-8L0 8" stroke="white" strokeWidth="2" /><path d="m0 0 15 8m0-8L0 8" stroke="#ce2539" strokeWidth=".7" /><path d="M7.5 0v8M0 4h15" stroke="white" strokeWidth="3" /><path d="M7.5 0v8M0 4h15" stroke="#ce2539" strokeWidth="1.6" /></g>;
  const star = "0,-2 .5,-.6 2,-.6 .8,.3 1.2,1.8 0,.9 -1.2,1.8 -.8,.3 -2,-.6 -.5,-.6";
  return [
    { country: "India", field: "white", detail: <><path fill="#ff9933" d="M0 0h30v6H0z" /><path fill="#138808" d="M0 12h30v6H0z" /><circle cx="15" cy="9" r="2.4" fill="none" stroke="#000080" /><circle cx="15" cy="9" r=".7" fill="#000080" /></> },
    { country: "Australia", field: "#012169", detail: <>{canton}{[[7,13],[23,3],[19,9],[27,8],[24,15]].map(([x,y]) => <polygon key={x} transform={`translate(${x} ${y})`} points={star} fill="white" />)}</> },
    { country: "England", field: "white", detail: <path d="M15 0v18M0 9h30" stroke="#ce1124" strokeWidth="3.5" /> },
    { country: "Bangladesh", field: "#006a4e", detail: <circle cx="13.5" cy="9" r="5.8" fill="#f42a41" /> },
    { country: "South Africa", field: "#002395", detail: <><path fill="#de3831" d="M0 0h30v9H0z" /><path d="m0 0 13 9L0 18m13-9h17" stroke="white" strokeWidth="8" /><path d="m0 0 13 9L0 18m13-9h17" fill="none" stroke="#007a4d" strokeWidth="5" /><path fill="#ffb612" d="m0 2 10 7-10 7z" /><path d="m0 4 7.5 5L0 14z" /></> },
    { country: "West Indies", field: "#77243b", detail: <><circle cx="15" cy="9" r="6" fill="#a9d9ec" /><path d="M9.8 12h10.4l-1.7 2h-7z" fill="#1776ad" /><path d="M12 11.8q3-2.5 6 0z" fill="#f4d85a" /><path d="m14.6 12 1-5m0 0q-2-2-4-1m4 1q0-3 2-3m-2 3q2-2 4 0m-4 0q2 0 2.5 2" fill="none" stroke="#175a38" strokeWidth=".9" strokeLinecap="round" /><path d="M12 13h6" stroke="white" strokeWidth=".6" /></> },
    { country: "New Zealand", field: "#012169", detail: <>{canton}{[[22,4],[18,9],[26,8],[23,15]].map(([x,y]) => <polygon key={x} transform={`translate(${x} ${y})`} points={star} fill="#cc142b" stroke="white" strokeWidth=".4" />)}</> },
    { country: "Afghanistan", field: "#d32011", detail: <><path fill="#000" d="M0 0h10v18H0z" /><path fill="#007a36" d="M20 0h10v18H20z" /><path d="M12.5 12.5h5m-4.5-1V9l2-2 2 2v2.5m-2-1.5v2.5m-3-6q-1 3 0 5m6-5q1 3 0 5" fill="none" stroke="white" strokeWidth=".65" strokeLinecap="round" /></> },
  ];
}

export function NationalTeamFlag({ teamId, className }: { teamId: string; className: string }) {
  const artwork = internationalFlagArtwork().find(flag => flag.country === teamCountries[teamId]);
  const code = countryCodes[teamId];
  if (!artwork && teamId !== "SCO" && code) {
    return <img aria-hidden="true" alt="" src={`https://flagcdn.com/w80/${code.toLowerCase()}.png`} className={`${className} object-cover ${teamId === "SL" ? "object-left" : "object-center"}`} />;
  }
  if (!artwork && teamId !== "SCO") {
    return <span aria-hidden="true" className={className}>{teamId}</span>;
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 30 18" preserveAspectRatio="xMidYMid slice" className={className}>
      <rect width="30" height="18" fill={artwork?.field ?? "#0065bd"} />
      {artwork?.detail ?? <path d="M0 0l30 18M30 0L0 18" stroke="white" strokeWidth="4" />}
    </svg>
  );
}
