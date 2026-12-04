/* Footfall: sample data for the prototype.
 *
 * Every figure here is illustrative: it is shaped like what the real product would collect (census and
 * survey data, mobile-money and POS volumes, map listings, street counts, grid-supply logs), but it is not
 * measured. The catchment for every street is an 800 m radius, about a 10-minute walk.
 */
(function () {
  var SEGMENTS = {
    students: 'Students',
    office: 'Office & tech workers',
    residents: 'Families & residents',
    traders: 'Traders & artisans'
  };

  var CATEGORIES = {
    food: 'Food & groceries',
    transport: 'Transport',
    eatingOut: 'Eating out',
    health: 'Health & medicine',
    personal: 'Hair & beauty',
    household: 'Laundry & home services',
    gadgets: 'Phones, airtime & data',
    cash: 'Cash & transfer fees',
    other: 'Everything else'
  };

  /* One row per street. spend = average weekly household spend (₦). mix = how that spend splits.
     footfall = people passing per day. rent = a year's rent for a ~20 m² shop (₦). grid = hours of grid
     power a day. flood / traffic / cashUse are 0–1 indexes. levies = street and association dues per week. */
  var LOCATIONS = [
    {
      id: 'yaba', street: 'Herbert Macaulay Way', area: 'Yaba', city: 'Lagos', lat: 6.51408, lng: 3.37623,
      households: 14000, spend: 38000, footfall: 42000, rent: 2800000, grid: 10,
      flood: 0.3, traffic: 0.7, cashUse: 0.6, levies: 3000,
      segments: { students: 0.38, office: 0.22, residents: 0.30, traders: 0.10 },
      mix: { food: 0.36, transport: 0.15, eatingOut: 0.12, health: 0.06, personal: 0.06, household: 0.05, gadgets: 0.09, cash: 0.02, other: 0.09 },
      notes: { traffic: 'Jams 7–10am by the rail crossing', flood: 'Drains back up after heavy rain', power: 'about 10 h of grid power a day' },
      competitors: { pharmacy: 10, laundry: 6, quickfood: 44, salon: 37, minimart: 27, phone: 18, pos: 39 },
      map: {
        roads: [
          { angle: 338, offset: 0, major: true, name: 'Herbert Macaulay Way' },
          { angle: 68, offset: 250 }, { angle: 68, offset: -300 }, { angle: 340, offset: 430 },
          { angle: 335, offset: -250, rail: true }
        ],
        areas: [
          { bearing: 355, dist: 430, spread: 210, w: 1.0, seg: 'students', label: 'Yaba Tech side' },
          { bearing: 65, dist: 480, spread: 250, w: 0.8, seg: 'residents', label: 'Back streets east' },
          { bearing: 235, dist: 470, spread: 200, w: 0.75, seg: 'traders', label: 'Market side' },
          { bearing: 140, dist: 420, spread: 190, w: 0.6, seg: 'office', label: 'Offices south' }
        ],
        flood: [{ bearing: 185, dist: 380, r: 150, label: 'By the rail crossing' }],
        jams: [
          { bearing: 192, dist: 360, label: 'Rail crossing', note: '7–10am' },
          { bearing: 338, dist: 150, label: 'Yaba bus stop', note: 'all day' }
        ],
        landmarks: [
          { name: 'Yaba Tech', bearing: 0, dist: 440 },
          { name: 'Tejuosho Market', bearing: 232, dist: 560 },
          { name: 'Bus stop', bearing: 338, dist: 150 }
        ]
      }
    },
    {
      id: 'ikeja', street: 'Allen Avenue', area: 'Ikeja', city: 'Lagos', lat: 6.60058, lng: 3.35251,
      households: 9500, spend: 62000, footfall: 30000, rent: 4500000, grid: 14,
      flood: 0.15, traffic: 0.8, cashUse: 0.45, levies: 4000,
      segments: { office: 0.40, residents: 0.35, traders: 0.15, students: 0.10 },
      mix: { food: 0.34, transport: 0.14, eatingOut: 0.12, health: 0.08, personal: 0.07, household: 0.05, gadgets: 0.07, cash: 0.015, other: 0.115 },
      notes: { traffic: 'Gridlock 4–8pm at the roundabout', flood: 'Rarely floods', power: 'about 14 h of grid power a day' },
      competitors: { pharmacy: 6, laundry: 9, quickfood: 23, salon: 31, minimart: 17, phone: 32, pos: 21 },
      map: {
        roads: [
          { angle: 334, offset: 0, major: true, name: 'Allen Avenue' },
          { angle: 64, offset: 380 }, { angle: 64, offset: -200 }, { angle: 334, offset: 300 }, { angle: 334, offset: -320 }
        ],
        areas: [
          { bearing: 154, dist: 330, spread: 220, w: 1.0, seg: 'office', label: 'Roundabout offices' },
          { bearing: 244, dist: 450, spread: 260, w: 0.85, seg: 'residents', label: 'Estates west' },
          { bearing: 59, dist: 420, spread: 200, w: 0.6, seg: 'traders', label: 'Shops east' },
          { bearing: 339, dist: 560, spread: 200, w: 0.35, seg: 'students', label: 'Opebi side' }
        ],
        flood: [{ bearing: 69, dist: 620, r: 120, label: 'Low corner east' }],
        jams: [
          { bearing: 154, dist: 380, label: 'Allen roundabout', note: '4–8pm' },
          { bearing: 334, dist: 420, label: 'Opebi junction', note: 'evenings' }
        ],
        landmarks: [
          { name: 'Allen roundabout', bearing: 154, dist: 400 },
          { name: 'Opebi junction', bearing: 334, dist: 470 },
          { name: 'Banks', bearing: 134, dist: 170 }
        ]
      }
    },
    {
      id: 'surulere', street: 'Adeniran Ogunsanya', area: 'Surulere', city: 'Lagos', lat: 6.49404, lng: 3.35729,
      households: 16000, spend: 45000, footfall: 24000, rent: 2400000, grid: 11,
      flood: 0.25, traffic: 0.5, cashUse: 0.65, levies: 2500,
      segments: { residents: 0.62, traders: 0.15, office: 0.13, students: 0.10 },
      mix: { food: 0.42, transport: 0.13, eatingOut: 0.08, health: 0.08, personal: 0.07, household: 0.04, gadgets: 0.05, cash: 0.02, other: 0.11 },
      notes: { traffic: 'Slow at weekends near the mall', flood: 'Side streets flood in July', power: 'about 11 h of grid power a day' },
      competitors: { pharmacy: 14, laundry: 10, quickfood: 16, salon: 62, minimart: 58, phone: 20, pos: 38 },
      map: {
        roads: [
          { angle: 16, offset: 0, major: true, name: 'Adeniran Ogunsanya' },
          { angle: 286, offset: 260 }, { angle: 286, offset: -300 }, { angle: 16, offset: 380 }, { angle: 16, offset: -420 }
        ],
        areas: [
          { bearing: 296, dist: 430, spread: 280, w: 1.0, seg: 'residents', label: 'Homes west' },
          { bearing: 106, dist: 470, spread: 280, w: 0.9, seg: 'residents', label: 'Homes east' },
          { bearing: 196, dist: 420, spread: 170, w: 0.6, seg: 'traders', label: 'Bode Thomas side' },
          { bearing: 11, dist: 260, spread: 140, w: 0.4, seg: 'office', label: 'Mall & offices' }
        ],
        flood: [{ bearing: 111, dist: 560, r: 150, label: 'Side streets east' }],
        jams: [
          { bearing: 11, dist: 260, label: 'Mall entrance', note: 'weekends' },
          { bearing: 196, dist: 300, label: 'Bode Thomas junction', note: 'evenings' }
        ],
        landmarks: [
          { name: 'Mall', bearing: 8, dist: 270 },
          { name: 'Bode Thomas junction', bearing: 198, dist: 330 },
          { name: 'Market', bearing: 96, dist: 440 }
        ]
      }
    },
    {
      id: 'lekki', street: 'Admiralty Way', area: 'Lekki Phase 1', city: 'Lagos', lat: 6.44780, lng: 3.47201,
      households: 6000, spend: 115000, footfall: 9000, rent: 9000000, grid: 18,
      flood: 0.55, traffic: 0.6, cashUse: 0.2, levies: 1500,
      segments: { residents: 0.55, office: 0.35, traders: 0.07, students: 0.03 },
      mix: { food: 0.30, transport: 0.16, eatingOut: 0.14, health: 0.08, personal: 0.09, household: 0.06, gadgets: 0.06, cash: 0.005, other: 0.105 },
      notes: { traffic: 'Most buyers arrive by car; parking is tight', flood: 'Roads flood after heavy rain, Jun–Oct', power: 'about 18 h of grid power a day' },
      competitors: { pharmacy: 4, laundry: 8, quickfood: 22, salon: 17, minimart: 12, phone: 7, pos: 5 },
      map: {
        roads: [
          { angle: 90, offset: 0, major: true, name: 'Admiralty Way' },
          { angle: 180, offset: -200 }, { angle: 180, offset: 350 }, { angle: 90, offset: 300 }, { angle: 90, offset: -350 }
        ],
        areas: [
          { bearing: 0, dist: 450, spread: 300, w: 1.0, seg: 'residents', label: 'Estates north' },
          { bearing: 180, dist: 450, spread: 280, w: 0.85, seg: 'residents', label: 'Estates south' },
          { bearing: 90, dist: 280, spread: 200, w: 0.7, seg: 'office', label: 'Offices & restaurants' },
          { bearing: 270, dist: 560, spread: 160, w: 0.25, seg: 'traders', label: 'Market lane' }
        ],
        flood: [
          { bearing: 175, dist: 480, r: 220, label: 'Low streets south' },
          { bearing: 30, dist: 680, r: 140, label: 'Canal edge' }
        ],
        jams: [
          { bearing: 270, dist: 360, label: 'West junction', note: 'evenings' },
          { bearing: 90, dist: 210, label: 'Restaurant row', note: 'parking, weekends' }
        ],
        landmarks: [
          { name: 'Restaurant row', bearing: 86, dist: 240 },
          { name: 'West junction', bearing: 272, dist: 380 },
          { name: 'Estate gate', bearing: 0, dist: 420 }
        ]
      }
    },
    {
      id: 'ajah', street: 'Addo Road', area: 'Ajah', city: 'Lagos', lat: 6.47486, lng: 3.56789,
      households: 18000, spend: 40000, footfall: 20000, rent: 1600000, grid: 8,
      flood: 0.75, traffic: 0.9, cashUse: 0.7, levies: 3000,
      segments: { residents: 0.70, traders: 0.15, office: 0.10, students: 0.05 },
      mix: { food: 0.44, transport: 0.17, eatingOut: 0.07, health: 0.07, personal: 0.06, household: 0.035, gadgets: 0.05, cash: 0.025, other: 0.085 },
      notes: { traffic: 'Heavy jams both ways, morning and evening', flood: 'Road floods most weeks of the rainy season', power: 'about 8 h of grid power a day' },
      competitors: { pharmacy: 10, laundry: 6, quickfood: 19, salon: 49, minimart: 52, phone: 15, pos: 34 },
      map: {
        roads: [
          { angle: 24, offset: 0, major: true, name: 'Addo Road' },
          { angle: 114, offset: 380 }, { angle: 114, offset: -250 }, { angle: 24, offset: -380 }, { angle: 24, offset: 400 }
        ],
        areas: [
          { bearing: 294, dist: 430, spread: 290, w: 1.0, seg: 'residents', label: 'Estates west' },
          { bearing: 119, dist: 470, spread: 290, w: 0.9, seg: 'residents', label: 'Estates east' },
          { bearing: 24, dist: 330, spread: 160, w: 0.6, seg: 'traders', label: 'Market stretch' },
          { bearing: 204, dist: 420, spread: 150, w: 0.3, seg: 'office', label: 'Junction offices' }
        ],
        flood: [
          { bearing: 299, dist: 420, r: 220, label: 'Estates west' },
          { bearing: 199, dist: 300, r: 140, label: 'Dip in the road' }
        ],
        jams: [
          { bearing: 204, dist: 390, label: 'Junction', note: 'both peaks' },
          { bearing: 24, dist: 300, label: 'Market stretch', note: 'daytime' }
        ],
        landmarks: [
          { name: 'Market', bearing: 21, dist: 340 },
          { name: 'Junction', bearing: 206, dist: 410 },
          { name: 'Church', bearing: 119, dist: 300 }
        ]
      }
    },
    {
      id: 'oshodi', street: 'Agege Motor Road', area: 'Oshodi', city: 'Lagos', lat: 6.55941, lng: 3.35019,
      households: 22000, spend: 24000, footfall: 120000, rent: 1900000, grid: 7,
      flood: 0.4, traffic: 0.95, cashUse: 0.95, levies: 7000,
      segments: { traders: 0.45, residents: 0.40, office: 0.08, students: 0.07 },
      mix: { food: 0.48, transport: 0.16, eatingOut: 0.09, health: 0.06, personal: 0.05, household: 0.02, gadgets: 0.05, cash: 0.04, other: 0.05 },
      notes: { traffic: 'Crowded all day; deliveries are slow', flood: 'Market drains overflow in heavy rain', power: 'about 7 h of grid power a day' },
      competitors: { pharmacy: 14, laundry: 4, quickfood: 54, salon: 33, minimart: 52, phone: 66, pos: 92 },
      map: {
        roads: [
          { angle: 157, offset: 0, major: true, name: 'Agege Motor Road' },
          { angle: 67, offset: -300 }, { angle: 67, offset: 480 }, { angle: 157, offset: 300 }, { angle: 157, offset: -320 }
        ],
        areas: [
          { bearing: 67, dist: 260, spread: 220, w: 1.0, seg: 'traders', label: 'Market' },
          { bearing: 247, dist: 480, spread: 300, w: 0.9, seg: 'residents', label: 'Homes west' },
          { bearing: 107, dist: 600, spread: 240, w: 0.65, seg: 'residents', label: 'Homes east' },
          { bearing: 337, dist: 330, spread: 150, w: 0.35, seg: 'office', label: 'Interchange' }
        ],
        flood: [{ bearing: 57, dist: 280, r: 160, label: 'Market drains' }],
        jams: [
          { bearing: 337, dist: 300, label: 'Transport interchange', note: 'all day' },
          { bearing: 157, dist: 480, label: 'Bolade bus stop', note: 'evenings' }
        ],
        landmarks: [
          { name: 'Interchange', bearing: 339, dist: 320 },
          { name: 'Oshodi market', bearing: 69, dist: 270 },
          { name: 'Bolade bus stop', bearing: 159, dist: 500 }
        ]
      }
    }
  ];

  /* One row per kind of business.
     freq     = purchases per household per week, across every shop of this kind
     ticket   = a typical purchase (₦) on an average street
     local    = share of those purchases made within walking distance
     capture  = share of passers-by who buy, per day, across every shop of this kind
     elastic  = how demand moves with income (negative: more demand where money is tight)
     setup    = fit-out, equipment and opening stock (₦), before rent
     rentSize = rent relative to a ~20 m² shop
     power    = generator cost per hour when the grid is off (₦)
     open     = opening hours a day                                                              */
  var BUSINESSES = [
    {
      id: 'pharmacy', name: 'Pharmacy', plural: 'pharmacies', unit: 'pharmacy', category: 'health',
      freq: 0.25, ticket: 4500, local: 0.5, capture: 0.0015, elastic: 0.4,
      margin: 0.26, setup: 6500000, rentSize: 1.0, staff: 420000, power: 900, open: 13,
      floodHit: 0.5, trafficHit: 0.5,
      affinity: { students: 0.6, office: 1.0, residents: 1.3, traders: 0.8 },
      licence: { title: 'Pharmacy premises licence', note: 'and a registered pharmacist' },
      rivals: ['Gracefield Pharmacy', 'Bolaji Chemists', 'Unity Cross Pharmacy', 'Mercy Rose Pharmacy', 'Lifeline Pharmacy', 'Medville Pharmacy', 'Kemsy Chemists', 'Royal Mint Pharmacy', 'Ade-Ola Pharmacy', 'Goodhealth Chemists', 'St. Jude Pharmacy', 'Dayspring Pharmacy', 'Primecare Pharmacy', 'Ireti Chemists']
    },
    {
      id: 'laundry', name: 'Laundry', plural: 'laundries', unit: 'laundry', category: 'household',
      freq: 0.2, ticket: 4500, local: 0.6, capture: 0.0004, elastic: 1.1,
      margin: 0.55, setup: 5200000, rentSize: 1.1, staff: 260000, power: 3200, open: 11,
      floodHit: 0.7, trafficHit: 0.3,
      affinity: { students: 1.4, office: 1.3, residents: 0.8, traders: 0.4 },
      licence: { title: 'State trade permit', note: '2–3 weeks' },
      rivals: ['Spotless Laundry', 'Fresh Fold', 'Iron & Co.', 'Mama Tolu Dry Cleaners', 'Crisp Laundromat', 'Bubbles Dry Clean', 'Neat Threads', 'Ever-Clean']
    },
    {
      id: 'quickfood', name: 'Quick food', plural: 'food spots', unit: 'food spot', category: 'eatingOut',
      freq: 0.8, ticket: 3500, local: 0.4, capture: 0.006, elastic: 0.7,
      margin: 0.4, setup: 3800000, rentSize: 0.9, staff: 330000, power: 2000, open: 12,
      floodHit: 0.5, trafficHit: 0.8,
      affinity: { students: 1.5, office: 1.4, residents: 0.7, traders: 0.9 },
      licence: { title: 'Food-safety and trade permits', note: '3–4 weeks' },
      rivals: ['Suya Spot', 'Mr. Grills', 'Shawarma Hub', 'Mama Put Junction', 'Chop Box', 'Grill Republic', 'Bole Corner', 'Amala Express', 'Puff & Wrap', 'Smokey Joint', 'Jollof Station', 'Wrap Avenue']
    },
    {
      id: 'salon', name: 'Salon', plural: 'salons', unit: 'salon', category: 'personal',
      freq: 0.25, ticket: 6500, local: 0.45, capture: 0.0004, elastic: 0.9,
      margin: 0.55, setup: 2600000, rentSize: 0.8, staff: 180000, power: 1600, open: 11,
      floodHit: 0.4, trafficHit: 0.2,
      affinity: { students: 1.1, office: 1.2, residents: 1.1, traders: 0.8 },
      licence: { title: 'State trade permit', note: '1–2 weeks' },
      rivals: ['Glam Studio', 'Kinks & Coils', 'Bella Hair Lounge', 'Crown Braids', 'Lush Beauty Bar', 'Fade Masters', "Tee's Hair Palace", 'Silk Press Studio', 'Sharp Cutz', 'Halo Beauty']
    },
    {
      id: 'minimart', name: 'Mini-mart', plural: 'mini-marts', unit: 'mini-mart', category: 'food',
      freq: 2.0, ticket: 2800, local: 0.5, capture: 0.003, elastic: 0.25,
      margin: 0.15, setup: 3400000, rentSize: 1.2, staff: 160000, power: 900, open: 14,
      floodHit: 0.8, trafficHit: 0.9,
      affinity: { residents: 1.4, students: 0.9, office: 0.6, traders: 0.7 },
      licence: { title: 'State trade permit', note: '1–2 weeks' },
      rivals: ['Daily Needs Mart', 'Corner Basket', 'Iya Basira Provisions', 'Mega Value Store', 'Ayo Supermart', 'Fresh Basket', 'Shop Easy Mini', 'Good Choice Stores', 'Family Pantry', 'Bright Mart']
    },
    {
      id: 'phone', name: 'Phone shop', plural: 'phone shops', unit: 'phone shop', category: 'gadgets',
      freq: 0.08, ticket: 8500, local: 0.25, capture: 0.003, elastic: 0.6,
      margin: 0.28, setup: 3000000, rentSize: 0.5, staff: 100000, power: 500, open: 11,
      floodHit: 0.4, trafficHit: 0.4,
      affinity: { students: 1.6, office: 1.0, residents: 0.6, traders: 1.0 },
      licence: { title: 'State trade permit', note: '1–2 weeks' },
      rivals: ['Gadget Hub', 'Phone Doctor', 'Volt Accessories', 'Screen Fix', 'Tech Corner', 'Charge Point', 'Plug & Play', 'Unique Gadgets', 'Smart Plaza', 'Cell Care']
    },
    {
      id: 'pos', name: 'POS agent', plural: 'POS agents', unit: 'POS agent', category: 'cash',
      freq: 1.0, ticket: 200, local: 0.6, capture: 0.008, elastic: -0.6,
      margin: 0.65, setup: 550000, rentSize: 0.06, staff: 80000, power: 100, open: 12,
      floodHit: 0.3, trafficHit: 0.3, usesCash: true, duesShare: 0.5,
      affinity: { traders: 1.8, students: 1.0, residents: 1.0, office: 0.4 },
      licence: { title: 'Agent sign-up with a provider', note: '3–5 days' },
      rivals: ['Agent at the bus stop', 'Kiosk by the mosque', 'Filling-station agent', "Tunde's POS", 'Mama Chika POS', 'Kiosk opposite the church', 'Market-gate agent', 'Junction kiosk']
    }
  ];

  window.FF = window.FF || {};
  window.FF.data = { SEGMENTS: SEGMENTS, CATEGORIES: CATEGORIES, LOCATIONS: LOCATIONS, BUSINESSES: BUSINESSES };
})();
