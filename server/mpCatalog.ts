export interface MpDistrictMeta {
  id: string;
  nameEn: string;
  nameHi: string;
  division: string;
  lat: number;
  lng: number;
}

export const MP_DEPARTMENTS = [
  'Roads and Infrastructure',
  'Electricity',
  'Water Supply',
  'Sanitation',
  'Healthcare',
  'Education',
  'Agriculture',
  'Public Distribution System',
  'Municipal Services',
  'Rural Development',
  'Revenue Department',
  'Women and Child Development',
  'Public Safety',
  'Other Public Services',
] as const;

export type MpDepartment = (typeof MP_DEPARTMENTS)[number];

export const DEPARTMENT_AUTHORITY_MAP: Record<MpDepartment, string> = {
  'Roads and Infrastructure': 'Executive Engineer, Public Works Department (PWD)',
  Electricity: 'Superintending Engineer, MP Electricity Discom (MPPKVVCL / MPMKVVCL / MPPoKVVCL)',
  'Water Supply': 'Executive Engineer, Public Health Engineering (PHE) / Jal Nigam',
  Sanitation: 'Chief Municipal Officer (CMO) / Swachh Bharat Mission Nodal Desk',
  Healthcare: 'Chief Medical & Health Officer (CMHO), District Health Office',
  Education: 'District Education Officer (DEO) / DPC Samagra Shiksha',
  Agriculture: 'Deputy Director, Farmer Welfare & Agriculture Development',
  'Public Distribution System': 'District Supply Officer (DSO), Food & Civil Supplies',
  'Municipal Services': 'Municipal Commissioner / Chief Municipal Officer (ULB)',
  'Rural Development': 'Chief Executive Officer (CEO), Zila Panchayat',
  'Revenue Department': 'Sub-Divisional Magistrate (SDM) / Tehsildar Revenue Desk',
  'Women and Child Development': 'District Programme Officer (DPO), Women & Child Development',
  'Public Safety': 'District Control Desk / Additional Superintendent of Police (Coordination)',
  'Other Public Services': 'District Collectorate Public Grievance Cell (Lok Seva)',
};

export const MP_55_DISTRICTS: MpDistrictMeta[] = [
  { id: 'agar-malwa', nameEn: 'Agar Malwa', nameHi: 'आगर मालवा', division: 'Ujjain', lat: 23.7153, lng: 76.0132 },
  { id: 'alirajpur', nameEn: 'Alirajpur', nameHi: 'अलीराजपुर', division: 'Indore', lat: 22.3083, lng: 74.3587 },
  { id: 'anuppur', nameEn: 'Anuppur', nameHi: 'अनूपपुर', division: 'Shahdol', lat: 23.0985, lng: 81.6877 },
  { id: 'ashoknagar', nameEn: 'Ashoknagar', nameHi: 'अशोकनगर', division: 'Gwalior', lat: 24.5851, lng: 77.7265 },
  { id: 'balaghat', nameEn: 'Balaghat', nameHi: 'बालाघाट', division: 'Jabalpur', lat: 21.8037, lng: 80.1845 },
  { id: 'barwani', nameEn: 'Barwani', nameHi: 'बड़वानी', division: 'Indore', lat: 22.0326, lng: 74.908 },
  { id: 'betul', nameEn: 'Betul', nameHi: 'बैतूल', division: 'Narmadapuram', lat: 21.9168, lng: 77.9004 },
  { id: 'bhind', nameEn: 'Bhind', nameHi: 'भिंड', division: 'Chambal', lat: 26.5605, lng: 78.7853 },
  { id: 'bhopal', nameEn: 'Bhopal', nameHi: 'भोपाल', division: 'Bhopal', lat: 23.2599, lng: 77.4126 },
  { id: 'burhanpur', nameEn: 'Burhanpur', nameHi: 'बुरहानपुर', division: 'Indore', lat: 21.3003, lng: 76.2254 },
  { id: 'chhatarpur', nameEn: 'Chhatarpur', nameHi: 'छतरपुर', division: 'Sagar', lat: 24.9163, lng: 79.5904 },
  { id: 'chhindwara', nameEn: 'Chhindwara', nameHi: 'छिंदवाड़ा', division: 'Jabalpur', lat: 22.0574, lng: 78.9382 },
  { id: 'damoh', nameEn: 'Damoh', nameHi: 'दमोह', division: 'Sagar', lat: 23.8347, lng: 79.4445 },
  { id: 'datia', nameEn: 'Datia', nameHi: 'दतिया', division: 'Gwalior', lat: 25.676, lng: 78.4573 },
  { id: 'dewas', nameEn: 'Dewas', nameHi: 'देवास', division: 'Ujjain', lat: 22.9676, lng: 76.0534 },
  { id: 'dhar', nameEn: 'Dhar', nameHi: 'धार', division: 'Indore', lat: 22.6001, lng: 75.2954 },
  { id: 'dindori', nameEn: 'Dindori', nameHi: 'डिंडोरी', division: 'Jabalpur', lat: 22.9475, lng: 81.0822 },
  { id: 'guna', nameEn: 'Guna', nameHi: 'गुना', division: 'Gwalior', lat: 24.6482, lng: 77.3152 },
  { id: 'gwalior', nameEn: 'Gwalior', nameHi: 'ग्वालियर', division: 'Gwalior', lat: 26.2183, lng: 78.1828 },
  { id: 'harda', nameEn: 'Harda', nameHi: 'हरदा', division: 'Narmadapuram', lat: 22.3421, lng: 77.0941 },
  { id: 'indore', nameEn: 'Indore', nameHi: 'इंदौर', division: 'Indore', lat: 22.7179, lng: 75.8333 },
  { id: 'jabalpur', nameEn: 'Jabalpur', nameHi: 'जबलपुर', division: 'Jabalpur', lat: 23.1815, lng: 79.9864 },
  { id: 'jhabua', nameEn: 'Jhabua', nameHi: 'झाबुआ', division: 'Indore', lat: 22.7713, lng: 74.588 },
  { id: 'katni', nameEn: 'Katni', nameHi: 'कटनी', division: 'Jabalpur', lat: 23.8364, lng: 80.3957 },
  { id: 'khandwa', nameEn: 'Khandwa', nameHi: 'खंडवा', division: 'Indore', lat: 21.8252, lng: 76.3537 },
  { id: 'khargone', nameEn: 'Khargone', nameHi: 'खरगोन', division: 'Indore', lat: 21.8173, lng: 75.6055 },
  { id: 'maihar', nameEn: 'Maihar', nameHi: 'मैहर', division: 'Rewa', lat: 24.2659, lng: 80.7606 },
  { id: 'mandla', nameEn: 'Mandla', nameHi: 'मंडला', division: 'Jabalpur', lat: 22.5973, lng: 80.3708 },
  { id: 'mandsaur', nameEn: 'Mandsaur', nameHi: 'मंदसौर', division: 'Ujjain', lat: 24.0734, lng: 75.074 },
  { id: 'mauganj', nameEn: 'Mauganj', nameHi: 'मऊगंज', division: 'Rewa', lat: 24.6672, lng: 81.8734 },
  { id: 'morena', nameEn: 'Morena', nameHi: 'मुरैना', division: 'Chambal', lat: 26.5003, lng: 77.9946 },
  { id: 'narmadapuram', nameEn: 'Narmadapuram', nameHi: 'नर्मदापुरम', division: 'Narmadapuram', lat: 22.7533, lng: 77.7175 },
  { id: 'narsinghpur', nameEn: 'Narsinghpur', nameHi: 'नरसिंहपुर', division: 'Jabalpur', lat: 22.9501, lng: 79.2016 },
  { id: 'neemuch', nameEn: 'Neemuch', nameHi: 'नीमच', division: 'Ujjain', lat: 24.4713, lng: 74.8649 },
  { id: 'niwari', nameEn: 'Niwari', nameHi: 'निवाड़ी', division: 'Sagar', lat: 25.0722, lng: 78.749 },
  { id: 'pandhurna', nameEn: 'Pandhurna', nameHi: 'पांढुर्ना', division: 'Jabalpur', lat: 21.5976, lng: 78.8459 },
  { id: 'panna', nameEn: 'Panna', nameHi: 'पन्ना', division: 'Sagar', lat: 24.7176, lng: 80.1989 },
  { id: 'raisen', nameEn: 'Raisen', nameHi: 'रायसेन', division: 'Bhopal', lat: 23.3323, lng: 77.7832 },
  { id: 'rajgarh', nameEn: 'Rajgarh', nameHi: 'राजगढ़', division: 'Bhopal', lat: 23.993, lng: 76.7297 },
  { id: 'ratlam', nameEn: 'Ratlam', nameHi: 'रतलाम', division: 'Ujjain', lat: 23.3315, lng: 75.0367 },
  { id: 'rewa', nameEn: 'Rewa', nameHi: 'रीवा', division: 'Rewa', lat: 24.5362, lng: 81.3037 },
  { id: 'sagar', nameEn: 'Sagar', nameHi: 'सागर', division: 'Sagar', lat: 23.8388, lng: 78.7378 },
  { id: 'satna', nameEn: 'Satna', nameHi: 'सतना', division: 'Rewa', lat: 24.5776, lng: 80.8302 },
  { id: 'sehore', nameEn: 'Sehore', nameHi: 'सीहोर', division: 'Bhopal', lat: 23.201, lng: 77.0841 },
  { id: 'seoni', nameEn: 'Seoni', nameHi: 'सिवनी', division: 'Jabalpur', lat: 22.5095, lng: 79.5441 },
  { id: 'shahdol', nameEn: 'Shahdol', nameHi: 'शहडोल', division: 'Shahdol', lat: 23.2942, lng: 81.3533 },
  { id: 'shajapur', nameEn: 'Shajapur', nameHi: 'शाजापुर', division: 'Ujjain', lat: 23.4316, lng: 76.2694 },
  { id: 'sheopur', nameEn: 'Sheopur', nameHi: 'श्योपुर', division: 'Chambal', lat: 25.6672, lng: 76.6974 },
  { id: 'shivpuri', nameEn: 'Shivpuri', nameHi: 'शिवपुरी', division: 'Gwalior', lat: 25.4243, lng: 77.6593 },
  { id: 'sidhi', nameEn: 'Sidhi', nameHi: 'सीधी', division: 'Rewa', lat: 24.4128, lng: 81.8845 },
  { id: 'singrauli', nameEn: 'Singrauli', nameHi: 'सिंगरौली', division: 'Rewa', lat: 24.2003, lng: 82.6647 },
  { id: 'tikamgarh', nameEn: 'Tikamgarh', nameHi: 'टीकमगढ़', division: 'Sagar', lat: 24.7456, lng: 78.8354 },
  { id: 'ujjain', nameEn: 'Ujjain', nameHi: 'उज्जैन', division: 'Ujjain', lat: 23.1793, lng: 75.7849 },
  { id: 'umaria', nameEn: 'Umaria', nameHi: 'उमरिया', division: 'Shahdol', lat: 23.5197, lng: 80.8358 },
  { id: 'vidisha', nameEn: 'Vidisha', nameHi: 'विदिशा', division: 'Bhopal', lat: 23.5252, lng: 77.8081 },
];

export const VALID_MP_DISTRICT_NAMES = new Set(MP_55_DISTRICTS.map((d) => d.nameEn));

export function isValidMpDistrict(name: string): boolean {
  return VALID_MP_DISTRICT_NAMES.has(name);
}

export function normalizeDepartment(input?: string): MpDepartment {
  if (input && (MP_DEPARTMENTS as readonly string[]).includes(input)) {
    return input as MpDepartment;
  }
  return 'Other Public Services';
}

export function deterministicClassifyGrievance(
  paramsOrText: string | { redactedText: string; district?: string; preferredDepartment?: string },
  maybeDept?: string,
  maybeDistrict?: string,
): {
  department: MpDepartment;
  category: string;
  urgency: 'low' | 'medium' | 'high' | 'critical';
  summaryEn: string;
  summaryHi: string;
  suggestedAuthority: string;
  advisoryNote: string;
} {
  const isObject = typeof paramsOrText === 'object' && paramsOrText !== null;
  const rawText = isObject ? paramsOrText.redactedText : paramsOrText;
  const preferredDept = isObject ? paramsOrText.preferredDepartment : maybeDept;
  const district = isObject ? (paramsOrText.district || 'Sehore') : (maybeDistrict || 'Sehore');

  const lower = (rawText || '').toLowerCase();
  let department: MpDepartment = normalizeDepartment(preferredDept);
  let category = 'General Service Delay';
  let urgency: 'low' | 'medium' | 'high' | 'critical' = 'medium';

  if (/road|pothole|bridge|culvert|highway|सड़क|गड्ढे|पुल|रास्ता/.test(lower)) {
    department = 'Roads and Infrastructure';
    category = 'Road & Culvert Repair';
  } else if (/electric|power|transformer|voltage|meter|bill|बिजली|ट्रांसफार्मर|वोल्टेज|खंभा/.test(lower)) {
    department = 'Electricity';
    category = /transformer|voltage|ट्रांसफार्मर|वोल्टेज/.test(lower) ? 'Transformer Voltage Drop' : 'Transformer & Line Fault';
    urgency = /spark|wire|fallen|hospital|करंट|तार/.test(lower) ? 'critical' : 'high';
  } else if (/water|handpump|pipeline|nal jal|tank|washer|cylinder|पानी|पेयजल|हैंडपंप|नल|टंकी|वॉशर|सिलेंडर/.test(lower)) {
    department = 'Water Supply';
    category = /cylinder|washer|handpump|हैंडपंप|वॉशर|सिलेंडर/.test(lower)
      ? 'Handpump Cylinder Failure'
      : 'Drinking Water & Pipeline';
    urgency = 'high';
  } else if (/garbage|drain|sewage|sanitation|toilet|कचरा|नाली|सफाई|सीवेज/.test(lower)) {
    department = 'Sanitation';
    category = 'Drainage & Solid Waste';
  } else if (/hospital|doctor|medicine|clinic|ambulance|अस्पताल|डॉक्टर|दवा|स्वास्थ्य/.test(lower)) {
    department = 'Healthcare';
    category = 'Primary Healthcare & Medicines';
    urgency = /emergency|pregnant|ambulance|आपात/.test(lower) ? 'critical' : 'high';
  } else if (/school|teacher|scholarship|exam|स्कूल|शिक्षक|छात्रवृत्ति|विद्यालय/.test(lower)) {
    department = 'Education';
    category = 'School Infrastructure & Staffing';
  } else if (/crop|fertilizer|seed|mandi|irrigation|फसल|खाद|बीज|मंडी|सिंचाई|किसान/.test(lower)) {
    department = 'Agriculture';
    category = 'Input Supply & Crop Advisory';
  } else if (/ration|pds|fair price|wheat|rice|राशन|कोटा|उचित मूल्य|गेहूं/.test(lower)) {
    department = 'Public Distribution System';
    category = 'PDS Ration Distribution';
  } else if (/street light|park|property tax|birth|certificate|नगर|स्ट्रीट लाइट|प्रमाण/.test(lower)) {
    department = 'Municipal Services';
    category = 'Civic Amenities & Certificates';
  } else if (/panchayat|mgnrega|awas|ग्राम पंचायत|मनरेगा|आवास/.test(lower)) {
    department = 'Rural Development';
    category = 'Panchayat & Rural Works';
  } else if (/land|patwari|khasra|mutation|revenue|जमीन|पटवारी|खसरा|नामांतरण/.test(lower)) {
    department = 'Revenue Department';
    category = 'Land Records & Demarcation';
  } else if (/anganwadi|nutrition|women|child|आंगनवाड़ी|पोषण|महिला|बाल/.test(lower)) {
    department = 'Women and Child Development';
    category = 'Anganwadi & Nutrition Services';
    urgency = 'high';
  } else if (/police|safety|theft|harassment|traffic|सुरक्षा|पुलिस|यातायात/.test(lower)) {
    department = 'Public Safety';
    category = 'Civic Safety & Traffic Coordination';
    urgency = 'high';
  }

  if (/urgent|days|week|emergency|danger|तत्काल|गंभीर|खतरा/.test(lower) && urgency === 'medium') {
    urgency = 'high';
  }

  return {
    department,
    category,
    urgency,
    summaryEn: `Advisory triage (${district}): Citizen submission mapped to ${department} (${category}) with ${urgency} priority for field verification.`,
    summaryHi: `परामर्श वर्गीकरण (${district}): यह शिकायत ${department} (${category}) से संबंधित है और ${urgency} प्राथमिकता के साथ क्षेत्रीय सत्यापन हेतु प्रस्तावित है।`,
    suggestedAuthority: DEPARTMENT_AUTHORITY_MAP[department],
    advisoryNote: 'AI-generated advisory classification only — not an official government decision.',
  };
}
