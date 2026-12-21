// scripts/generate_rates.js
// Utility script to generate static JSON files for California (CDTFA) and Colorado (DR 1002) tax rates

const fs = require('fs');
const path = require('path');

const caRates = [
  { city: "San Francisco", county: "San Francisco", stateRate: 0.0725, districtRate: 0.01375, totalRate: 0.08625 },
  { city: "Los Angeles", county: "Los Angeles", stateRate: 0.0725, districtRate: 0.0225, totalRate: 0.0950 },
  { city: "San Jose", county: "Santa Clara", stateRate: 0.0725, districtRate: 0.02125, totalRate: 0.09375 },
  { city: "San Diego", county: "San Diego", stateRate: 0.0725, districtRate: 0.0050, totalRate: 0.0775 },
  { city: "Oakland", county: "Alameda", stateRate: 0.0725, districtRate: 0.0200, totalRate: 0.0925 },
  { city: "Sacramento", county: "Sacramento", stateRate: 0.0725, districtRate: 0.0150, totalRate: 0.0875 },
  { city: "Anaheim", county: "Orange", stateRate: 0.0725, districtRate: 0.0050, totalRate: 0.0775 },
  { city: "Long Beach", county: "Los Angeles", stateRate: 0.0725, districtRate: 0.0300, totalRate: 0.1025 },
  { city: "Santa Clara", county: "Santa Clara", stateRate: 0.0725, districtRate: 0.01875, totalRate: 0.09125 },
  { city: "Sunnyvale", county: "Santa Clara", stateRate: 0.0725, districtRate: 0.01875, totalRate: 0.09125 },
  { city: "Palo Alto", county: "Santa Clara", stateRate: 0.0725, districtRate: 0.01875, totalRate: 0.09125 },
  { city: "Mountain View", county: "Santa Clara", stateRate: 0.0725, districtRate: 0.01875, totalRate: 0.09125 },
  { city: "Berkeley", county: "Alameda", stateRate: 0.0725, districtRate: 0.0200, totalRate: 0.0925 },
  { city: "Fremont", county: "Alameda", stateRate: 0.0725, districtRate: 0.0200, totalRate: 0.0925 },
  { city: "Irvine", county: "Orange", stateRate: 0.0725, districtRate: 0.0050, totalRate: 0.0775 },
  { city: "Fresno", county: "Fresno", stateRate: 0.0725, districtRate: 0.0110, totalRate: 0.0835 },
  { city: "Bakersfield", county: "Kern", stateRate: 0.0725, districtRate: 0.0100, totalRate: 0.0825 },
  { city: "Pasadena", county: "Los Angeles", stateRate: 0.0725, districtRate: 0.0300, totalRate: 0.1025 },
  { city: "Glendale", county: "Los Angeles", stateRate: 0.0725, districtRate: 0.0300, totalRate: 0.1025 },
  { city: "Santa Monica", county: "Los Angeles", stateRate: 0.0725, districtRate: 0.0300, totalRate: 0.1025 },
  { city: "Culver City", county: "Los Angeles", stateRate: 0.0725, districtRate: 0.0300, totalRate: 0.1025 },
  { city: "Burbank", county: "Los Angeles", stateRate: 0.0725, districtRate: 0.0300, totalRate: 0.1025 },
  { city: "San Mateo", county: "San Mateo", stateRate: 0.0725, districtRate: 0.02375, totalRate: 0.09625 },
  { city: "Redwood City", county: "San Mateo", stateRate: 0.0725, districtRate: 0.02375, totalRate: 0.09625 },
  { city: "Santa Barbara", county: "Santa Barbara", stateRate: 0.0725, districtRate: 0.0150, totalRate: 0.0875 },
  { city: "Riverside", county: "Riverside", stateRate: 0.0725, districtRate: 0.0150, totalRate: 0.0875 }
];

const coRates = [
  { city: "Denver", county: "Denver", stateRate: 0.029, districtRate: 0.0591, totalRate: 0.0881 },
  { city: "Boulder", county: "Boulder", stateRate: 0.029, districtRate: 0.05945, totalRate: 0.08845 },
  { city: "Colorado Springs", county: "El Paso", stateRate: 0.029, districtRate: 0.0530, totalRate: 0.0820 },
  { city: "Aurora", county: "Arapahoe / Adams", stateRate: 0.029, districtRate: 0.0550, totalRate: 0.0840 },
  { city: "Fort Collins", county: "Larimer", stateRate: 0.029, districtRate: 0.0465, totalRate: 0.0755 },
  { city: "Lakewood", county: "Jefferson", stateRate: 0.029, districtRate: 0.0460, totalRate: 0.0750 },
  { city: "Thornton", county: "Adams", stateRate: 0.029, districtRate: 0.0560, totalRate: 0.0850 },
  { city: "Arvada", county: "Jefferson / Adams", stateRate: 0.029, districtRate: 0.0506, totalRate: 0.0796 },
  { city: "Westminster", county: "Adams / Jefferson", stateRate: 0.029, districtRate: 0.0570, totalRate: 0.0860 },
  { city: "Centennial", county: "Arapahoe", stateRate: 0.029, districtRate: 0.0385, totalRate: 0.0675 },
  { city: "Pueblo", county: "Pueblo", stateRate: 0.029, districtRate: 0.0450, totalRate: 0.0740 },
  { city: "Greeley", county: "Weld", stateRate: 0.029, districtRate: 0.0410, totalRate: 0.0700 },
  { city: "Longmont", county: "Boulder", stateRate: 0.029, districtRate: 0.0563, totalRate: 0.0853 },
  { city: "Loveland", county: "Larimer", stateRate: 0.029, districtRate: 0.0410, totalRate: 0.0700 },
  { city: "Broomfield", county: "Broomfield", stateRate: 0.029, districtRate: 0.0525, totalRate: 0.0815 },
  { city: "Castle Rock", county: "Douglas", stateRate: 0.029, districtRate: 0.0500, totalRate: 0.0790 },
  { city: "Grand Junction", county: "Mesa", stateRate: 0.029, districtRate: 0.0537, totalRate: 0.0827 },
  { city: "Littleton", county: "Arapahoe", stateRate: 0.029, districtRate: 0.0485, totalRate: 0.0775 },
  { city: "Vail", county: "Eagle", stateRate: 0.029, districtRate: 0.0600, totalRate: 0.0890 },
  { city: "Aspen", county: "Pitkin", stateRate: 0.029, districtRate: 0.0640, totalRate: 0.0930 }
];

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

fs.writeFileSync(path.join(dataDir, 'ca_rates.json'), JSON.stringify(caRates, null, 2));
fs.writeFileSync(path.join(dataDir, 'co_rates.json'), JSON.stringify(coRates, null, 2));

console.log(`Generated ca_rates.json (${caRates.length} cities) and co_rates.json (${coRates.length} cities).`);
