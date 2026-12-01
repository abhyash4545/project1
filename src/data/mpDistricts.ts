import type { CitizenGrievanceRecord } from '../types';

export interface MpDistrictRecord {
  id: string;
  nameEn: string;
  nameHi: string;
  division: string;
  lat: number;
  lng: number;
  isNewDistrict?: boolean;
  demoStats: {
    total: number;
    pending: number;
    inProgress: number;
    resolved: number;
    topDepartment: string;
  };
}

export interface MpDepartmentMeta {
  name: string;
  nameHi: string;
  categories: string[];
}

export const PILOT_DISTRICT_NAMES = ['Sehore', 'Vidisha', 'Raisen', 'Bhopal Rural'] as const;

export const PILOT_DISTRICTS = ['ALL', ...PILOT_DISTRICT_NAMES] as const;

export const PILOT_DISTRICT_BLOCKS: Record<string, string[]> = {
  Sehore: ['Nasrullaganj', 'Ichhawar', 'Ashta', 'Budhni'],
  Vidisha: ['Basoda', 'Sironj', 'Gyaraspur', 'Kurwai'],
  Raisen: ['Goharganj', 'Bareli', 'Begamganj', 'Udaipura'],
  'Bhopal Rural': ['Berasia', 'Phanda'],
};

export const MP_DIVISIONS = [
  'ALL',
  'Bhopal',
  'Chambal',
  'Gwalior',
  'Indore',
  'Jabalpur',
  'Narmadapuram',
  'Rewa',
  'Sagar',
  'Shahdol',
  'Ujjain',
] as const;

export const MP_DEPARTMENTS: MpDepartmentMeta[] = [
  {
    name: 'Roads and Infrastructure',
    nameHi: 'सड़क एवं अधोसंरचना',
    categories: ['Pothole & Road Damage', 'Culvert & Bridge Repair', 'Rural Approach Road', 'Drainage & Footpath'],
  },
  {
    name: 'Electricity',
    nameHi: 'विद्युत विभाग',
    categories: ['Transformer Burnout', 'Low Voltage & Phase Fault', 'Power Outage & Line Drop', 'Meter & Billing'],
  },
  {
    name: 'Water Supply',
    nameHi: 'पेयजल एवं लोक स्वास्थ्य यांत्रिकी',
    categories: ['Handpump Cylinder Failure', 'Nal Jal Pipeline Leakage', 'Tail-End Zero Pressure', 'Water Quality & Chlorination'],
  },
  {
    name: 'Sanitation',
    nameHi: 'स्वच्छता एवं सफाई',
    categories: ['Drainage & Solid Waste', 'Garbage Collection Delay', 'Community Toilet Maintenance'],
  },
  {
    name: 'Healthcare',
    nameHi: 'स्वास्थ्य सेवाएं',
    categories: ['Primary Healthcare & Medicines', 'Ambulance & Emergency', 'PHC Doctor Availability'],
  },
  {
    name: 'Education',
    nameHi: 'स्कूल शिक्षा',
    categories: ['School Infrastructure & Staffing', 'Scholarship & Cycle Distribution', 'Mid-Day Meal Quality'],
  },
  {
    name: 'Agriculture',
    nameHi: 'कृषि एवं किसान कल्याण',
    categories: ['Input Supply & Crop Advisory', 'Fertilizer & Seed Availability', 'Mandi Procurement & MSP'],
  },
  {
    name: 'Public Distribution System',
    nameHi: 'सार्वजनिक वितरण प्रणाली (राशन)',
    categories: ['PDS Ration Distribution', 'Fair Price Shop Timings', 'e-KYC & Ration Card Update'],
  },
  {
    name: 'Municipal Services',
    nameHi: 'नगरीय प्रशासन एवं सेवाएं',
    categories: ['Street Light Maintenance', 'Birth/Death Certificate Delay', 'Civic Amenities & Parks'],
  },
  {
    name: 'Rural Development',
    nameHi: 'ग्रामीण विकास एवं पंचायत',
    categories: ['Panchayat & Rural Works', 'MGNREGA Wage Payment', 'Rural Housing (PM Awas)'],
  },
  {
    name: 'Revenue Department',
    nameHi: 'राजस्व विभाग',
    categories: ['Land Records & Demarcation', 'Mutation (Namantaran) Delay', 'Caste/Income Certificate'],
  },
  {
    name: 'Women and Child Development',
    nameHi: 'महिला एवं बाल विकास',
    categories: ['Anganwadi & Nutrition Services', 'Ladli Laxmi / Matru Vandana', 'Child Care Center Facilities'],
  },
  {
    name: 'Public Safety',
    nameHi: 'लोक सुरक्षा एवं यातायात',
    categories: ['Civic Safety & Traffic Coordination', 'Police Beat Verification', 'Emergency Helpline Coordination'],
  },
  {
    name: 'Other Public Services',
    nameHi: 'अन्य लोक सेवाएं',
    categories: ['Lok Seva Kendra Delay', 'CM Helpline 181 Verification', 'General Service Delay'],
  },
];

interface RawDistrictSeed {
  id: string;
  nameEn: string;
  nameHi: string;
  division: string;
  lat: number;
  lng: number;
  isNewDistrict?: boolean;
  topDepartment: string;
  total: number;
}

const RAW_55_DISTRICTS: RawDistrictSeed[] = [
  { id: 'agar-malwa', nameEn: 'Agar Malwa', nameHi: 'आगर मालवा', division: 'Ujjain', lat: 23.7153, lng: 76.0132, topDepartment: 'Water Supply', total: 194 },
  { id: 'alirajpur', nameEn: 'Alirajpur', nameHi: 'अलीराजपुर', division: 'Indore', lat: 22.3083, lng: 74.3587, topDepartment: 'Water Supply', total: 212 },
  { id: 'anuppur', nameEn: 'Anuppur', nameHi: 'अनूपपुर', division: 'Shahdol', lat: 23.0985, lng: 81.6877, topDepartment: 'Roads and Infrastructure', total: 205 },
  { id: 'ashoknagar', nameEn: 'Ashoknagar', nameHi: 'अशोकनगर', division: 'Gwalior', lat: 24.5851, lng: 77.7265, topDepartment: 'Electricity', total: 228 },
  { id: 'balaghat', nameEn: 'Balaghat', nameHi: 'बालाघाट', division: 'Jabalpur', lat: 21.8037, lng: 80.1845, topDepartment: 'Agriculture', total: 286 },
  { id: 'barwani', nameEn: 'Barwani', nameHi: 'बड़वानी', division: 'Indore', lat: 22.0326, lng: 74.908, topDepartment: 'Water Supply', total: 244 },
  { id: 'betul', nameEn: 'Betul', nameHi: 'बैतूल', division: 'Narmadapuram', lat: 21.9168, lng: 77.9004, topDepartment: 'Electricity', total: 274 },
  { id: 'bhind', nameEn: 'Bhind', nameHi: 'भिंड', division: 'Chambal', lat: 26.5605, lng: 78.7853, topDepartment: 'Electricity', total: 318 },
  { id: 'bhopal', nameEn: 'Bhopal', nameHi: 'भोपाल', division: 'Bhopal', lat: 23.2599, lng: 77.4126, topDepartment: 'Municipal Services', total: 468 },
  { id: 'burhanpur', nameEn: 'Burhanpur', nameHi: 'बुरहानपुर', division: 'Indore', lat: 21.3003, lng: 76.2254, topDepartment: 'Municipal Services', total: 216 },
  { id: 'chhatarpur', nameEn: 'Chhatarpur', nameHi: 'छतरपुर', division: 'Sagar', lat: 24.9163, lng: 79.5904, topDepartment: 'Water Supply', total: 332 },
  { id: 'chhindwara', nameEn: 'Chhindwara', nameHi: 'छिंदवाड़ा', division: 'Jabalpur', lat: 22.0574, lng: 78.9382, topDepartment: 'Roads and Infrastructure', total: 348 },
  { id: 'damoh', nameEn: 'Damoh', nameHi: 'दमोह', division: 'Sagar', lat: 23.8347, lng: 79.4445, topDepartment: 'Water Supply', total: 262 },
  { id: 'datia', nameEn: 'Datia', nameHi: 'दतिया', division: 'Gwalior', lat: 25.676, lng: 78.4573, topDepartment: 'Revenue Department', total: 204 },
  { id: 'dewas', nameEn: 'Dewas', nameHi: 'देवास', division: 'Ujjain', lat: 22.9676, lng: 76.0534, topDepartment: 'Electricity', total: 312 },
  { id: 'dhar', nameEn: 'Dhar', nameHi: 'धार', division: 'Indore', lat: 22.6001, lng: 75.2954, topDepartment: 'Water Supply', total: 364 },
  { id: 'dindori', nameEn: 'Dindori', nameHi: 'डिंडोरी', division: 'Jabalpur', lat: 22.9475, lng: 81.0822, topDepartment: 'Rural Development', total: 198 },
  { id: 'guna', nameEn: 'Guna', nameHi: 'गुना', division: 'Gwalior', lat: 24.6482, lng: 77.3152, topDepartment: 'Electricity', total: 284 },
  { id: 'gwalior', nameEn: 'Gwalior', nameHi: 'ग्वालियर', division: 'Gwalior', lat: 26.2183, lng: 78.1828, topDepartment: 'Municipal Services', total: 432 },
  { id: 'harda', nameEn: 'Harda', nameHi: 'हरदा', division: 'Narmadapuram', lat: 22.3421, lng: 77.0941, topDepartment: 'Agriculture', total: 188 },
  { id: 'indore', nameEn: 'Indore', nameHi: 'इंदौर', division: 'Indore', lat: 22.7179, lng: 75.8333, topDepartment: 'Electricity', total: 492 },
  { id: 'jabalpur', nameEn: 'Jabalpur', nameHi: 'जबलपुर', division: 'Jabalpur', lat: 23.1815, lng: 79.9864, topDepartment: 'Roads and Infrastructure', total: 424 },
  { id: 'jhabua', nameEn: 'Jhabua', nameHi: 'झाबुआ', division: 'Indore', lat: 22.7713, lng: 74.588, topDepartment: 'Water Supply', total: 238 },
  { id: 'katni', nameEn: 'Katni', nameHi: 'कटनी', division: 'Jabalpur', lat: 23.8364, lng: 80.3957, topDepartment: 'Roads and Infrastructure', total: 294 },
  { id: 'khandwa', nameEn: 'Khandwa', nameHi: 'खंडवा', division: 'Indore', lat: 21.8252, lng: 76.3537, topDepartment: 'Water Supply', total: 276 },
  { id: 'khargone', nameEn: 'Khargone', nameHi: 'खरगोन', division: 'Indore', lat: 21.8173, lng: 75.6055, topDepartment: 'Agriculture', total: 322 },
  { id: 'maihar', nameEn: 'Maihar', nameHi: 'मैहर', division: 'Rewa', lat: 24.2659, lng: 80.7606, isNewDistrict: true, topDepartment: 'Water Supply', total: 218 },
  { id: 'mandla', nameEn: 'Mandla', nameHi: 'मंडला', division: 'Jabalpur', lat: 22.5973, lng: 80.3708, topDepartment: 'Healthcare', total: 226 },
  { id: 'mandsaur', nameEn: 'Mandsaur', nameHi: 'मंदसौर', division: 'Ujjain', lat: 24.0734, lng: 75.074, topDepartment: 'Agriculture', total: 296 },
  { id: 'mauganj', nameEn: 'Mauganj', nameHi: 'मऊगंज', division: 'Rewa', lat: 24.6672, lng: 81.8734, isNewDistrict: true, topDepartment: 'Electricity', total: 192 },
  { id: 'morena', nameEn: 'Morena', nameHi: 'मुरैना', division: 'Chambal', lat: 26.5003, lng: 77.9946, topDepartment: 'Electricity', total: 386 },
  { id: 'narmadapuram', nameEn: 'Narmadapuram', nameHi: 'नर्मदापुरम', division: 'Narmadapuram', lat: 22.7533, lng: 77.7175, topDepartment: 'Agriculture', total: 268 },
  { id: 'narsinghpur', nameEn: 'Narsinghpur', nameHi: 'नरसिंहपुर', division: 'Jabalpur', lat: 22.9501, lng: 79.2016, topDepartment: 'Revenue Department', total: 248 },
  { id: 'neemuch', nameEn: 'Neemuch', nameHi: 'नीमच', division: 'Ujjain', lat: 24.4713, lng: 74.8649, topDepartment: 'Sanitation', total: 214 },
  { id: 'niwari', nameEn: 'Niwari', nameHi: 'निवाड़ी', division: 'Sagar', lat: 25.0722, lng: 78.749, topDepartment: 'Water Supply', total: 176 },
  { id: 'pandhurna', nameEn: 'Pandhurna', nameHi: 'पांढुर्ना', division: 'Jabalpur', lat: 21.5976, lng: 78.8459, isNewDistrict: true, topDepartment: 'Roads and Infrastructure', total: 184 },
  { id: 'panna', nameEn: 'Panna', nameHi: 'पन्ना', division: 'Sagar', lat: 24.7176, lng: 80.1989, topDepartment: 'Water Supply', total: 234 },
  { id: 'raisen', nameEn: 'Raisen', nameHi: 'रायसेन', division: 'Bhopal', lat: 23.3323, lng: 77.7832, topDepartment: 'Water Supply', total: 316 },
  { id: 'rajgarh', nameEn: 'Rajgarh', nameHi: 'राजगढ़', division: 'Bhopal', lat: 23.993, lng: 76.7297, topDepartment: 'Electricity', total: 304 },
  { id: 'ratlam', nameEn: 'Ratlam', nameHi: 'रतलाम', division: 'Ujjain', lat: 23.3315, lng: 75.0367, topDepartment: 'Municipal Services', total: 326 },
  { id: 'rewa', nameEn: 'Rewa', nameHi: 'रीवा', division: 'Rewa', lat: 24.5362, lng: 81.3037, topDepartment: 'Roads and Infrastructure', total: 398 },
  { id: 'sagar', nameEn: 'Sagar', nameHi: 'सागर', division: 'Sagar', lat: 23.8388, lng: 78.7378, topDepartment: 'Water Supply', total: 392 },
  { id: 'satna', nameEn: 'Satna', nameHi: 'सतना', division: 'Rewa', lat: 24.5776, lng: 80.8302, topDepartment: 'Water Supply', total: 384 },
  { id: 'sehore', nameEn: 'Sehore', nameHi: 'सीहोर', division: 'Bhopal', lat: 23.201, lng: 77.0841, topDepartment: 'Water Supply', total: 342 },
  { id: 'seoni', nameEn: 'Seoni', nameHi: 'सिवनी', division: 'Jabalpur', lat: 22.5095, lng: 79.5441, topDepartment: 'Rural Development', total: 256 },
  { id: 'shahdol', nameEn: 'Shahdol', nameHi: 'शहडोल', division: 'Shahdol', lat: 23.2942, lng: 81.3533, topDepartment: 'Healthcare', total: 264 },
  { id: 'shajapur', nameEn: 'Shajapur', nameHi: 'शाजापुर', division: 'Ujjain', lat: 23.4316, lng: 76.2694, topDepartment: 'Electricity', total: 252 },
  { id: 'sheopur', nameEn: 'Sheopur', nameHi: 'श्योपुर', division: 'Chambal', lat: 25.6672, lng: 76.6974, topDepartment: 'Healthcare', total: 196 },
  { id: 'shivpuri', nameEn: 'Shivpuri', nameHi: 'शिवपुरी', division: 'Gwalior', lat: 25.4243, lng: 77.6593, topDepartment: 'Water Supply', total: 338 },
  { id: 'sidhi', nameEn: 'Sidhi', nameHi: 'सीधी', division: 'Rewa', lat: 24.4128, lng: 81.8845, topDepartment: 'Roads and Infrastructure', total: 258 },
  { id: 'singrauli', nameEn: 'Singrauli', nameHi: 'सिंगरौली', division: 'Rewa', lat: 24.2003, lng: 82.6647, topDepartment: 'Roads and Infrastructure', total: 292 },
  { id: 'tikamgarh', nameEn: 'Tikamgarh', nameHi: 'टीकमगढ़', division: 'Sagar', lat: 24.7456, lng: 78.8354, topDepartment: 'Water Supply', total: 266 },
  { id: 'ujjain', nameEn: 'Ujjain', nameHi: 'उज्जैन', division: 'Ujjain', lat: 23.1793, lng: 75.7849, topDepartment: 'Municipal Services', total: 416 },
  { id: 'umaria', nameEn: 'Umaria', nameHi: 'उमरिया', division: 'Shahdol', lat: 23.5197, lng: 80.8358, topDepartment: 'Public Distribution System', total: 190 },
  { id: 'vidisha', nameEn: 'Vidisha', nameHi: 'विदिशा', division: 'Bhopal', lat: 23.5252, lng: 77.8081, topDepartment: 'Water Supply', total: 328 },
];

export const MP_55_DISTRICTS: MpDistrictRecord[] = RAW_55_DISTRICTS.map((d) => {
  const pending = Math.round(d.total * 0.24);
  const inProgress = Math.round(d.total * 0.28);
  const resolved = d.total - pending - inProgress;
  return {
    id: d.id,
    nameEn: d.nameEn,
    nameHi: d.nameHi,
    division: d.division,
    lat: d.lat,
    lng: d.lng,
    isNewDistrict: d.isNewDistrict,
    demoStats: {
      total: d.total,
      pending,
      inProgress,
      resolved,
      topDepartment: d.topDepartment,
    },
  };
});

export function projectMpCoord(lat: number, lng: number): { x: number; y: number } {
  const minLng = 74.0;
  const maxLng = 82.9;
  const minLat = 21.0;
  const maxLat = 26.9;

  const clampedLng = Math.min(maxLng, Math.max(minLng, lng));
  const clampedLat = Math.min(maxLat, Math.max(minLat, lat));

  const x = Math.round((40 + ((clampedLng - minLng) / (maxLng - minLng)) * 740) * 10) / 10;
  const y = Math.round((520 - ((clampedLat - minLat) / (maxLat - minLat)) * 480) * 10) / 10;

  return { x, y };
}

export function getDefaultDueDate(daysAhead = 14): string {
  const d = new Date(Date.now() + daysAhead * 86400 * 1000);
  return d.toISOString().slice(0, 10);
}

const daysAgoIso = (days: number) => new Date(Date.now() - days * 86400 * 1000).toISOString();

export const DEMO_CITIZEN_GRIEVANCES: CitizenGrievanceRecord[] = [
  {
    id: 'DEMO-CG-8401',
    trackingId: 'CM181-DEMO-8401',
    maskedCitizenName: 'R***** P******',
    maskedMobile: '******2345',
    district: 'Sehore',
    department: 'Water Supply',
    category: 'Handpump Cylinder Failure',
    locationDetails: 'Ward 4, Ladkui, Nasrullaganj Block',
    redactedDescription:
      'ग्राम पंचायत लाड़कुई वार्ड 4 का इंडिया मार्क II हैंडपंप 12 दिन में तीसरी बार खराब हो गया है। पिछली बार केवल बोल्ट कसा गया, सिलेंडर वॉशर नहीं बदला गया।',
    piiRedactedCount: 1,
    urgency: 'high',
    status: 'In Progress',
    aiDepartment: 'Water Supply',
    aiCategory: 'Handpump Cylinder Failure',
    aiSummaryEn:
      'Advisory triage (Sehore): Recurring India Mark II handpump prime loss in Nasrullaganj points to worn cylinder washer and corroded riser joints.',
    aiSummaryHi:
      'परामर्श वर्गीकरण (सीहोर): नसरुल्लागंज वार्ड 4 में बार-बार हैंडपंप बंद होना सिलेंडर वॉशर और राइजर पाइप की खराबी का संकेत देता है।',
    suggestedAuthority: 'Executive Engineer, Public Health Engineering (PHE) / Jal Nigam',
    possibleDuplicate: true,
    modelName: 'gemini-4-hydrogen',
    attachmentName: 'handpump_ward4_photo.jpg',
    attachmentMime: 'image/jpeg',
    timeline: [
      {
        step: 'Submitted',
        timestamp: daysAgoIso(4),
        actor: 'Citizen Portal (PII Masked)',
        note: 'Complaint registered for Sehore (Ward 4, Ladkui). Mobile and complainant identity masked.',
      },
      {
        step: 'AI Advisory Triage',
        timestamp: daysAgoIso(4),
        actor: 'gemini-4-hydrogen',
        note: 'Advisory classification: Water Supply · Urgency: HIGH · Linked to cluster RC-PHE-001.',
      },
      {
        step: 'In Progress',
        timestamp: daysAgoIso(2),
        actor: 'Sub-Divisional Engineer (PHE Sehore)',
        note: 'Mobile handpump crane unit scheduled for cylinder & riser extraction check.',
      },
    ],
    createdAt: daysAgoIso(4),
    updatedAt: daysAgoIso(2),
    advisoryDisclaimer: 'AI-generated advisory classification only — not an official government decision.',
    isDemoData: true,
  },
  {
    id: 'DEMO-CG-8402',
    trackingId: 'CM181-DEMO-8402',
    maskedCitizenName: 'S***** T*****',
    maskedMobile: '******8812',
    district: 'Maihar',
    department: 'Water Supply',
    category: 'Nal Jal Pipeline Leakage',
    locationDetails: 'Amarpatan Block, Ward 7, Maihar',
    redactedDescription:
      'नल जल योजना की मुख्य पाइपलाइन में रिसाव के कारण पिछले 8 दिनों से घरों में गंदा पानी आ रहा है और अंतिम छोर पर प्रेशर शून्य है।',
    piiRedactedCount: 0,
    urgency: 'high',
    status: 'Pending Review',
    aiDepartment: 'Water Supply',
    aiCategory: 'Nal Jal Pipeline Leakage',
    aiSummaryEn:
      'Advisory triage (Maihar): Main distribution leak in Amarpatan causing turbid supply and zero tail-end pressure.',
    aiSummaryHi:
      'परामर्श वर्गीकरण (मैहर): अमरपाटन ब्लॉक में पाइपलाइन रिसाव से मटमैला पानी और कम दबाव की समस्या दर्ज की गई है।',
    suggestedAuthority: 'Executive Engineer, Public Health Engineering (PHE) / Jal Nigam',
    possibleDuplicate: false,
    modelName: 'gemini-4-hydrogen',
    attachmentName: null,
    attachmentMime: null,
    timeline: [
      {
        step: 'Submitted',
        timestamp: daysAgoIso(3),
        actor: 'Citizen Portal (PII Masked)',
        note: 'Registered for Maihar (Amarpatan Block, Ward 7).',
      },
      {
        step: 'Pending Review',
        timestamp: daysAgoIso(2),
        actor: 'PHE Maihar Nodal Desk',
        note: 'Assigned for line pressure & joint inspection.',
      },
    ],
    createdAt: daysAgoIso(3),
    updatedAt: daysAgoIso(2),
    advisoryDisclaimer: 'AI-generated advisory classification only — not an official government decision.',
    isDemoData: true,
  },
  {
    id: 'DEMO-CG-8403',
    trackingId: 'CM181-DEMO-8403',
    maskedCitizenName: 'A**** V****',
    maskedMobile: '******4490',
    district: 'Indore',
    department: 'Electricity',
    category: 'Transformer Burnout',
    locationDetails: 'Rajendra Nagar Sector B, Indore',
    redactedDescription:
      'Distribution transformer near primary school is sparking repeatedly with severe low voltage across 40 households.',
    piiRedactedCount: 0,
    urgency: 'critical',
    status: 'In Progress',
    aiDepartment: 'Electricity',
    aiCategory: 'Transformer Voltage Drop',
    aiSummaryEn:
      'Advisory triage (Indore): Repeated transformer sparking near school zone flagged as critical public safety & power stability priority.',
    aiSummaryHi:
      'परामर्श वर्गीकरण (इंदौर): प्राथमिक विद्यालय के पास ट्रांसफार्मर स्पार्किंग और कम वोल्टेज को गंभीर प्राथमिकता के रूप में चिह्नित किया गया है।',
    suggestedAuthority: 'Superintending Engineer, MP Electricity Discom (MPPKVVCL / MPMKVVCL / MPPoKVVCL)',
    possibleDuplicate: false,
    modelName: 'gemini-4-hydrogen',
    attachmentName: null,
    attachmentMime: null,
    timeline: [
      {
        step: 'Submitted',
        timestamp: daysAgoIso(2),
        actor: 'Citizen Portal (PII Masked)',
        note: 'Registered for Indore (Rajendra Nagar Sector B).',
      },
      {
        step: 'In Progress',
        timestamp: daysAgoIso(1),
        actor: 'MPPKVVCL Zone Maintenance',
        note: 'Feeder load balancing & bushing replacement team dispatched.',
      },
    ],
    createdAt: daysAgoIso(2),
    updatedAt: daysAgoIso(1),
    advisoryDisclaimer: 'AI-generated advisory classification only — not an official government decision.',
    isDemoData: true,
  },
  {
    id: 'DEMO-CG-8404',
    trackingId: 'CM181-DEMO-8404',
    maskedCitizenName: 'M***** K***',
    maskedMobile: '******7104',
    district: 'Mauganj',
    department: 'Electricity',
    category: 'Low Voltage & Phase Fault',
    locationDetails: 'Hanumana Road, Ward 11, Mauganj',
    redactedDescription:
      'मऊगंज वार्ड 11 में पिछले 6 दिन से सिंगल फेज फॉल्ट और लो वोल्टेज की वजह से सिंचाई पंप और घरेलू उपकरण नहीं चल पा रहे हैं।',
    piiRedactedCount: 0,
    urgency: 'high',
    status: 'Submitted',
    aiDepartment: 'Electricity',
    aiCategory: 'Transformer Voltage Drop',
    aiSummaryEn:
      'Advisory triage (Mauganj): Single-phase feeder imbalance in Ward 11 affecting domestic and borewell loads.',
    aiSummaryHi:
      'परामर्श वर्गीकरण (मऊगंज): वार्ड 11 में सिंगल फेज फॉल्ट और कम वोल्टेज से घरेलू एवं पंप संचालन प्रभावित है।',
    suggestedAuthority: 'Superintending Engineer, MP Electricity Discom (MPPKVVCL / MPMKVVCL / MPPoKVVCL)',
    possibleDuplicate: false,
    modelName: 'gemini-4-hydrogen',
    attachmentName: null,
    attachmentMime: null,
    timeline: [
      {
        step: 'Submitted',
        timestamp: daysAgoIso(1),
        actor: 'Citizen Portal (PII Masked)',
        note: 'Complaint logged for Mauganj (Hanumana Road, Ward 11).',
      },
    ],
    createdAt: daysAgoIso(1),
    updatedAt: daysAgoIso(1),
    advisoryDisclaimer: 'AI-generated advisory classification only — not an official government decision.',
    isDemoData: true,
  },
  {
    id: 'DEMO-CG-8405',
    trackingId: 'CM181-DEMO-8405',
    maskedCitizenName: 'P****** D*******',
    maskedMobile: '******5531',
    district: 'Pandhurna',
    department: 'Roads and Infrastructure',
    category: 'Pothole & Road Damage',
    locationDetails: 'Station Road Culvert, Pandhurna',
    redactedDescription:
      'पांढुर्ना स्टेशन रोड पुलिया के पास बारिश से गहरे गड्ढे बन गए हैं जिससे स्कूल बस और एम्बुलेंस आवागमन में बाधा आ रही है।',
    piiRedactedCount: 0,
    urgency: 'high',
    status: 'Resolved',
    aiDepartment: 'Roads and Infrastructure',
    aiCategory: 'Road & Culvert Repair',
    aiSummaryEn:
      'Advisory triage (Pandhurna): Post-rain culvert approach road damage prioritized for patching and drainage clearance.',
    aiSummaryHi:
      'परामर्श वर्गीकरण (पांढुर्ना): स्टेशन रोड पुलिया के पास गड्ढों की मरम्मत एवं जल निकासी सुधार कार्य पूर्ण।',
    suggestedAuthority: 'Executive Engineer, Public Works Department (PWD)',
    possibleDuplicate: false,
    modelName: 'gemini-4-hydrogen',
    attachmentName: 'culvert_repair_site.png',
    attachmentMime: 'image/png',
    timeline: [
      {
        step: 'Submitted',
        timestamp: daysAgoIso(9),
        actor: 'Citizen Portal (PII Masked)',
        note: 'Registered for Pandhurna (Station Road Culvert).',
      },
      {
        step: 'In Progress',
        timestamp: daysAgoIso(6),
        actor: 'PWD Sub-Division Pandhurna',
        note: 'WBM patching and culvert shoulder restoration initiated.',
      },
      {
        step: 'Resolved',
        timestamp: daysAgoIso(2),
        actor: 'Assistant Engineer (PWD Pandhurna)',
        note: 'Road surface restored and verified with site inspection.',
      },
    ],
    createdAt: daysAgoIso(9),
    updatedAt: daysAgoIso(2),
    advisoryDisclaimer: 'AI-generated advisory classification only — not an official government decision.',
    isDemoData: true,
  },
  {
    id: 'DEMO-CG-8406',
    trackingId: 'CM181-DEMO-8406',
    maskedCitizenName: 'K**** S****',
    maskedMobile: '******9021',
    district: 'Bhopal',
    department: 'Roads and Infrastructure',
    category: 'Pothole & Road Damage',
    locationDetails: 'Hoshangabad Road, Ward 52, Bhopal',
    redactedDescription:
      'मुख्य मार्ग पर बारिश के बाद गहरे गड्ढे हो गए हैं और स्ट्रीट लाइट भी खराब है जिससे रोज दुर्घटना का खतरा बना रहता है।',
    piiRedactedCount: 0,
    urgency: 'high',
    status: 'In Progress',
    aiDepartment: 'Roads and Infrastructure',
    aiCategory: 'Road & Culvert Repair',
    aiSummaryEn:
      'Advisory triage (Bhopal): Arterial road pothole cluster with dark street-light stretch requiring joint PWD–BMC repair.',
    aiSummaryHi:
      'परामर्श वर्गीकरण (भोपाल): मुख्य मार्ग पर गड्ढों और स्ट्रीट लाइट खराबी के संयुक्त सुधार की अनुशंसा।',
    suggestedAuthority: 'Executive Engineer, Public Works Department (PWD)',
    possibleDuplicate: true,
    modelName: 'gemini-4-hydrogen',
    attachmentName: null,
    attachmentMime: null,
    timeline: [
      {
        step: 'Submitted',
        timestamp: daysAgoIso(5),
        actor: 'Citizen Portal (PII Masked)',
        note: 'Registered for Bhopal (Ward 52).',
      },
      {
        step: 'In Progress',
        timestamp: daysAgoIso(3),
        actor: 'BMC Ward 52 Engineering Desk',
        note: 'Asphalt cold-mix patching & street lamp ballast replacement queued.',
      },
    ],
    createdAt: daysAgoIso(5),
    updatedAt: daysAgoIso(3),
    advisoryDisclaimer: 'AI-generated advisory classification only — not an official government decision.',
    isDemoData: true,
  },
];
