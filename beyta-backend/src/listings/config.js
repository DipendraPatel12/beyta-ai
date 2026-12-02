// Everything WordPress/RealHomes-specific lives here. If the theme or plugin changes,
// edit this file only. Keys were confirmed against the beytanew site.
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env'), quiet: true });

const { wpPrefix: prefix, table } = require('../config/tables');

module.exports = {
  prefix,
  indexTable: table('listings_index'),
  siteUrl: (process.env.WP_SITE_URL || '').replace(/\/+$/, ''),
  postType: 'property',
  liveStatuses: ['publish'], // a listing is "live" when its WordPress status is in this list
  propertyUrlBase: 'property', // permalink: {siteUrl}/property/{post_name}/
  uploadsPath: 'wp-content/uploads',
  currency: 'ILS',

  taxonomies: {
    listing_type: 'listing_type',
    property_type: 'property-type',
    city: 'property-city',
  },

  // column -> WordPress meta key
  meta: {
    price: 'REAL_HOMES_property_price',
    bedrooms: 'REAL_HOMES_property_bedrooms',
    bathrooms: 'REAL_HOMES_property_bathrooms',
    balconies: 'REAL_HOMES_property_balconies',
    parking: 'REAL_HOMES_property_garage',
    storage: 'REAL_HOMES_property_storage_space',
    size: 'REAL_HOMES_property_size',
    sizeUnit: 'REAL_HOMES_property_size_postfix',
    lotSize: 'REAL_HOMES_property_lot_size',
    outdoorSize: 'REAL_HOMES_property_outdoor_size_sqm',
    floor: 'REAL_HOMES_property_floor_number',
    yearBuilt: 'REAL_HOMES_property_year_built',
    location: 'REAL_HOMES_property_location', // "lat,lng,zoom"
    address: 'REAL_HOMES_property_address',
    neighborhood: 'REAL_HOMES_property_neighborhood',
    condition: 'REAL_HOMES_property_condition',
    furnished: 'REAL_HOMES_property_furnished',
    thumbnail: '_thumbnail_id',
  },

  // amenity name -> meta key holding "yes" / "no"
  yesNoAmenities: {
    elevator: 'REAL_HOMES_property_elevator',
    shabbat_elevator: 'REAL_HOMES_property_shabbat_elevator',
    mamad: 'REAL_HOMES_property_mamad',
    air_conditioning: 'REAL_HOMES_property_air_conditioning',
    window_bars: 'REAL_HOMES_property_window_bars',
    window_screens: 'REAL_HOMES_property_window_screens',
    door_screens: 'REAL_HOMES_property_door_screens',
    accessibility: 'REAL_HOMES_property_accessibility',
    security: 'REAL_HOMES_property_security',
  },
  poolMeta: 'REAL_HOMES_property_pool', // "None" / "Shared" / ...

  // Contact data. Never read or copied (the tests check this list is not in the read set).
  forbiddenMeta: [
    'REAL_HOMES_property_phone',
    'REAL_HOMES_property_email',
    'REAL_HOMES_property_name',
    'REAL_HOMES_property_whatsapp_number',
  ],

  sqftToSqm: 0.09290304,
};
