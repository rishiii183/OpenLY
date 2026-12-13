export type GeoLocation = {
  country: string;
  lat: number;
  lng: number;
};

const GEO_ENTRIES: Array<[RegExp, GeoLocation]> = [
  // US States & Major Cities
  [/\b(san francisco|bay area|silicon valley|palo alto|mountain view|menlo park|oakland|san jose|los angeles|san diego|california|ca)\b/i, { country: "California, USA", lat: 37.39, lng: -122.08 }],
  [/\b(new york|nyc|brooklyn|manhattan|ny)\b/i, { country: "New York, USA", lat: 40.71, lng: -74.01 }],
  [/\b(seattle|redmond|bellevue|washington|wa)\b/i, { country: "Washington, USA", lat: 47.61, lng: -122.33 }],
  [/\b(austin|dallas|houston|san antonio|texas|tx)\b/i, { country: "Texas, USA", lat: 30.27, lng: -97.74 }],
  [/\b(boston|cambridge|massachusetts|ma)\b/i, { country: "Massachusetts, USA", lat: 42.36, lng: -71.06 }],
  [/\b(chicago|illinois|il)\b/i, { country: "Illinois, USA", lat: 41.88, lng: -87.63 }],
  [/\b(denver|boulder|colorado|co)\b/i, { country: "Colorado, USA", lat: 39.74, lng: -104.99 }],
  [/\b(atlanta|georgia|ga)\b/i, { country: "Georgia, USA", lat: 33.75, lng: -84.39 }],
  [/\b(miami|orlando|tampa|florida|fl)\b/i, { country: "Florida, USA", lat: 25.76, lng: -80.19 }],
  [/\b(portland|oregon|or)\b/i, { country: "Oregon, USA", lat: 45.52, lng: -122.68 }],
  [/\b(raleigh|durham|charlotte|north carolina|nc|virginia|va|dc|washington,? d\.?c\.?)\b/i, { country: "East Coast, USA", lat: 38.9, lng: -77.04 }],
  [/\b(utah|salt lake|arizona|phoenix|nevada|las vegas|minnesota|michigan|ohio|pennsylvania|philadelphia|pittsburgh)\b/i, { country: "USA", lat: 39.83, lng: -98.58 }],
  [/\b(usa|u\.s\.a\.|u\.s\.|united states|america)\b/i, { country: "USA", lat: 39.83, lng: -98.58 }],

  // Canada & LatAm
  [/\b(toronto|waterloo|ottawa|ontario)\b/i, { country: "Ontario, Canada", lat: 43.65, lng: -79.38 }],
  [/\b(vancouver|british columbia|bc|montreal|quebec|calgary|canada)\b/i, { country: "Canada", lat: 49.28, lng: -123.12 }],
  [/\b(mexico|ciudad de mexico|guadalajara|monterrey)\b/i, { country: "Mexico", lat: 19.43, lng: -99.13 }],
  [/\b(sao paulo|são paulo|rio de janeiro|brazil|brasil)\b/i, { country: "Brazil", lat: -23.55, lng: -46.63 }],
  [/\b(buenos aires|argentina|santiago|chile|bogota|colombia|peru|lima)\b/i, { country: "South America", lat: -34.6, lng: -58.38 }],

  // Europe
  [/\b(london|manchester|edinburgh|bristol|cambridge|oxford|uk|u\.k\.|united kingdom|england|scotland)\b/i, { country: "United Kingdom", lat: 51.51, lng: -0.13 }],
  [/\b(berlin|munich|münchen|hamburg|frankfurt|cologne|stuttgart|germany|deutschland)\b/i, { country: "Germany", lat: 52.52, lng: 13.4 }],
  [/\b(paris|lyon|marseille|toulouse|france)\b/i, { country: "France", lat: 48.86, lng: 2.35 }],
  [/\b(amsterdam|rotterdam|utrecht|eindhoven|netherlands|holland)\b/i, { country: "Netherlands", lat: 52.37, lng: 4.9 }],
  [/\b(zurich|zürich|geneva|basel|switzerland)\b/i, { country: "Switzerland", lat: 47.37, lng: 8.54 }],
  [/\b(stockholm|gothenburg|sweden|oslo|norway|copenhagen|denmark|helsinki|finland)\b/i, { country: "Nordics", lat: 59.33, lng: 18.07 }],
  [/\b(madrid|barcelona|spain|españa|lisbon|portugal)\b/i, { country: "Spain / Portugal", lat: 40.42, lng: -3.7 }],
  [/\b(rome|milan|milano|italy|italia)\b/i, { country: "Italy", lat: 45.46, lng: 9.19 }],
  [/\b(warsaw|krakow|wroclaw|poland|prague|czech|vienna|austria|budapest|hungary)\b/i, { country: "Central Europe", lat: 52.23, lng: 21.01 }],
  [/\b(kyiv|kiev|lviv|ukraine|bucharest|romania|sofia|bulgaria)\b/i, { country: "Eastern Europe", lat: 50.45, lng: 30.52 }],
  [/\b(moscow|saint petersburg|russia)\b/i, { country: "Russia", lat: 55.75, lng: 37.62 }],
  [/\b(istanbul|ankara|turkey|türkiye)\b/i, { country: "Turkey", lat: 41.01, lng: 28.98 }],
  [/\b(tel aviv|jerusalem|israel|dubai|uae|riyadh|saudi)\b/i, { country: "Middle East", lat: 32.09, lng: 34.78 }],
  [/\b(lagos|nigeria|nairobi|kenya|cape town|johannesburg|south africa|cairo|egypt)\b/i, { country: "Africa", lat: 6.52, lng: 3.38 }],

  // Asia & Oceania
  [/\b(bengaluru|bangalore|karnataka)\b/i, { country: "Karnataka, India", lat: 12.97, lng: 77.59 }],
  [/\b(mumbai|pune|maharashtra)\b/i, { country: "Maharashtra, India", lat: 19.08, lng: 72.88 }],
  [/\b(delhi|new delhi|noida|gurgaon|gurugram|hyderabad|chennai|kolkata|india)\b/i, { country: "India", lat: 28.61, lng: 77.21 }],
  [/\b(karachi|lahore|islamabad|rawalpindi|pakistan)\b/i, { country: "Pakistan", lat: 30.38, lng: 69.35 }],
  [/\b(dhaka|bangladesh|kathmandu|nepal|colombo|sri lanka)\b/i, { country: "South Asia", lat: 23.81, lng: 90.41 }],
  [/\b(beijing|shanghai|shenzhen|hangzhou|guangzhou|chengdu|nanjing|wuhan|china|hong kong|taipei|taiwan)\b/i, { country: "China", lat: 31.23, lng: 121.47 }],
  [/\b(tokyo|osaka|kyoto|yokohama|japan)\b/i, { country: "Japan", lat: 35.68, lng: 139.77 }],
  [/\b(seoul|busan|korea|south korea)\b/i, { country: "South Korea", lat: 37.57, lng: 126.98 }],
  [/\b(singapore|jakarta|indonesia|bangkok|thailand|vietnam|hanoi|ho chi minh|manila|philippines|malaysia|kuala lumpur)\b/i, { country: "Southeast Asia", lat: 1.35, lng: 103.82 }],
  [/\b(sydney|melbourne|brisbane|perth|australia|auckland|new zealand)\b/i, { country: "Australia", lat: -33.87, lng: 151.21 }],
];

export function resolveLocationToGeo(location?: string | null): GeoLocation | null {
  if (!location) return null;
  const trimmed = location.trim();
  if (!trimmed) return null;

  for (const [pattern, geo] of GEO_ENTRIES) {
    if (pattern.test(trimmed)) {
      return geo;
    }
  }
  return null;
}
