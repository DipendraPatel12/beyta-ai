/**
 * Sample listings for mock mode only. The real backend reads properties
 * from the Beyta database and returns them in the same `property` shape
 * (see docs/api-contract.md → property_results / comparison).
 */
import { assetUrl } from '../config.js';

const img = (n) => assetUrl(`mock/property-${n}.jpg`);

// base: shown on cards. extra: used by the comparison report.
export const PROPERTIES = [
  { id: 41161, title: 'Modern 3-Bedroom Apartment', type: 'apartment', price: 2_350_000, beds: 3, baths: 2, area: 110, verified: true, image: img(1), amenities: ['parking', 'balcony', 'elevator', 'security'], feature: 'a renovated kitchen and great natural light',
    street: 'Nachal Shaham 13', street_he: 'נחל שחם 13', neighborhood: 'Park Quarter', neighborhood_he: 'רובע הפארק', tag: 'Park', outdoor: 20, outdoor_type: 'Balcony & Terrace Garden', floor: 2, parking: '1 Covered Deeded', storage: true, built: 2019, availability: 'Immediate' },
  { id: 41218, title: 'Spacious City Apartment', type: 'apartment', price: 2_200_000, beds: 3, baths: 2, area: 102, verified: true, image: img(4), amenities: ['balcony', 'elevator', 'transport'], feature: 'a bright, open living layout',
    street: 'Yeshayahu Hanavi 2', street_he: 'ישעיהו הנביא 2', neighborhood: 'City Gardens', neighborhood_he: 'גני העיר', tag: 'Gardens', outdoor: 0, outdoor_type: null, floor: 4, parking: '1 On-Street', storage: false, built: 2016, availability: 'Flexible / 90 Days' },
  { id: 41305, title: 'Garden Apartment Near the Park', type: 'apartment', price: 2_450_000, beds: 3, baths: 2, area: 118, verified: true, image: img(3), amenities: ['garden', 'parking', 'storage'], feature: 'a private garden and quiet street',
    street: 'Herzl 45', street_he: 'הרצל 45', neighborhood: 'Old City Center', neighborhood_he: 'מרכז העיר', tag: 'Center', outdoor: 45, outdoor_type: 'Private Garden', floor: 0, parking: '1 Covered Deeded', storage: true, built: 2012, availability: 'Immediate' },
  { id: 41322, title: 'Bright 2-Bedroom with Balcony', type: 'apartment', price: 1_890_000, beds: 2, baths: 1, area: 78, verified: false, image: img(2), amenities: ['balcony', 'elevator'], feature: 'a sunny balcony and efficient layout',
    street: 'Ben Yehuda 112', street_he: 'בן יהודה 112', neighborhood: 'North District', neighborhood_he: 'הצפון הישן', tag: 'North', outdoor: 9, outdoor_type: 'Balcony', floor: 3, parking: 'None', storage: false, built: 1998, availability: 'Within 60 Days' },
  { id: 41347, title: 'Penthouse with Sea View', type: 'penthouse', price: 2_950_000, beds: 4, baths: 3, area: 145, verified: true, image: img(3), amenities: ['sea_view', 'balcony', 'parking', 'elevator', 'pool'], feature: 'a wide terrace with sea views',
    street: 'HaYarkon 210', street_he: 'הירקון 210', neighborhood: 'Seafront', neighborhood_he: 'קו הים', tag: 'Sea', outdoor: 60, outdoor_type: 'Roof Terrace', floor: 12, parking: '2 Covered Deeded', storage: true, built: 2021, availability: 'Immediate' },
  { id: 41388, title: 'Family Apartment, Top Floor', type: 'apartment', price: 2_280_000, beds: 4, baths: 2, area: 124, verified: true, image: img(2), amenities: ['parking', 'elevator', 'storage', 'security'], feature: 'extra space for a growing family',
    street: 'Weizmann 8', street_he: 'ויצמן 8', neighborhood: 'Neve Avivim', neighborhood_he: 'נווה אביבים', tag: 'Neve', outdoor: 12, outdoor_type: 'Balcony', floor: 7, parking: '1 Covered Deeded', storage: true, built: 2010, availability: 'Flexible / 90 Days' },
  { id: 41402, title: 'Boutique Building Apartment', type: 'apartment', price: 2_520_000, beds: 3, baths: 2, area: 105, verified: false, image: img(1), amenities: ['gym', 'elevator', 'security'], feature: 'a gym and 24/7 security in the building',
    street: 'Rothschild 30', street_he: 'רוטשילד 30', neighborhood: 'Lev HaIr', neighborhood_he: 'לב העיר', tag: 'Lev', outdoor: 6, outdoor_type: 'French Balcony', floor: 5, parking: '1 Robotic', storage: false, built: 2022, availability: 'Immediate' },
  { id: 41419, title: 'Cozy Studio Near the Station', type: 'apartment', price: 1_390_000, beds: 0, baths: 1, area: 42, verified: true, image: img(4), amenities: ['transport', 'elevator'], feature: 'a 3-minute walk to the train station',
    street: 'HaRakevet 5', street_he: 'הרכבת 5', neighborhood: 'Station Quarter', neighborhood_he: 'רובע התחנה', tag: 'Station', outdoor: 0, outdoor_type: null, floor: 1, parking: 'None', storage: false, built: 2005, availability: 'Immediate' },
  { id: 41436, title: 'Detached Villa with Pool', type: 'villa', price: 2_990_000, beds: 5, baths: 3, area: 210, verified: true, image: img(3), amenities: ['pool', 'garden', 'parking', 'storage'], feature: 'a private pool and large garden',
    street: 'HaZayit 17', street_he: 'הזית 17', neighborhood: 'Villa Quarter', neighborhood_he: 'שכונת הווילות', tag: 'Villas', outdoor: 320, outdoor_type: 'Garden & Pool', floor: 0, parking: '2 Private Driveway', storage: true, built: 2014, availability: 'Within 60 Days' },
  { id: 41457, title: 'Renovated 1-Bedroom Apartment', type: 'apartment', price: 1_650_000, beds: 1, baths: 1, area: 55, verified: false, image: img(2), amenities: ['balcony', 'transport'], feature: 'a full renovation and low running costs',
    street: 'Allenby 77', street_he: 'אלנבי 77', neighborhood: 'Allenby', neighborhood_he: 'אלנבי', tag: 'Allenby', outdoor: 5, outdoor_type: 'Balcony', floor: 2, parking: 'None', storage: false, built: 1975, availability: 'Immediate' },
];
