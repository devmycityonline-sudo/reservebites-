/** Major cities and localities for India — used in Area Admin geo selectors. */

export const CITIES_BY_STATE: Record<string, string[]> = {
  'Andhra Pradesh': ['Visakhapatnam', 'Vijayawada', 'Guntur', 'Nellore', 'Kurnool', 'Tirupati', 'Kakinada', 'Rajahmundry'],
  'Arunachal Pradesh': ['Itanagar', 'Tawang', 'Ziro', 'Pasighat', 'Naharlagun'],
  'Assam': ['Guwahati', 'Silchar', 'Dibrugarh', 'Jorhat', 'Nagaon', 'Tezpur', 'Tinsukia'],
  'Bihar': ['Patna', 'Gaya', 'Bhagalpur', 'Muzaffarpur', 'Darbhanga', 'Purnia', 'Arrah'],
  'Chhattisgarh': ['Raipur', 'Bhilai', 'Bilaspur', 'Korba', 'Durg', 'Rajnandgaon'],
  'Goa': ['Panaji', 'Margao', 'Vasco da Gama', 'Mapusa', 'Ponda', 'Calangute'],
  'Gujarat': ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot', 'Gandhinagar', 'Bhavnagar', 'Jamnagar', 'Junagadh', 'Anand', 'Nadiad'],
  'Haryana': ['Gurgaon', 'Faridabad', 'Panipat', 'Ambala', 'Karnal', 'Hisar', 'Rohtak', 'Sonipat'],
  'Himachal Pradesh': ['Shimla', 'Manali', 'Dharamshala', 'Solan', 'Mandi', 'Kullu'],
  'Jharkhand': ['Ranchi', 'Jamshedpur', 'Dhanbad', 'Bokaro', 'Deoghar', 'Hazaribagh'],
  'Karnataka': ['Bengaluru', 'Mysuru', 'Mangaluru', 'Hubballi', 'Belagavi', 'Davanagere', 'Ballari', 'Tumakuru'],
  'Kerala': ['Thiruvananthapuram', 'Kochi', 'Kozhikode', 'Thrissur', 'Kollam', 'Kannur', 'Alappuzha'],
  'Madhya Pradesh': ['Indore', 'Bhopal', 'Jabalpur', 'Gwalior', 'Ujjain', 'Sagar', 'Dewas', 'Ratlam'],
  'Maharashtra': ['Mumbai', 'Pune', 'Nagpur', 'Thane', 'Nashik', 'Aurangabad', 'Solapur', 'Kolhapur', 'Amravati', 'Navi Mumbai'],
  'Manipur': ['Imphal', 'Thoubal', 'Bishnupur', 'Churachandpur'],
  'Meghalaya': ['Shillong', 'Tura', 'Jowai', 'Nongstoin'],
  'Mizoram': ['Aizawl', 'Lunglei', 'Champhai'],
  'Nagaland': ['Kohima', 'Dimapur', 'Mokokchung'],
  'Odisha': ['Bhubaneswar', 'Cuttack', 'Rourkela', 'Berhampur', 'Sambalpur', 'Puri'],
  'Punjab': ['Ludhiana', 'Amritsar', 'Jalandhar', 'Patiala', 'Bathinda', 'Mohali', 'Pathankot'],
  'Rajasthan': ['Jaipur', 'Jodhpur', 'Kota', 'Bikaner', 'Ajmer', 'Udaipur', 'Alwar', 'Bhilwara'],
  'Sikkim': ['Gangtok', 'Namchi', 'Gyalshing'],
  'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem', 'Tirunelveli', 'Erode', 'Vellore'],
  'Telangana': ['Hyderabad', 'Warangal', 'Nizamabad', 'Karimnagar', 'Khammam', 'Secunderabad'],
  'Tripura': ['Agartala', 'Udaipur', 'Dharmanagar'],
  'Uttar Pradesh': ['Lucknow', 'Kanpur', 'Ghaziabad', 'Agra', 'Varanasi', 'Meerut', 'Prayagraj', 'Noida', 'Bareilly', 'Gorakhpur'],
  'Uttarakhand': ['Dehradun', 'Haridwar', 'Roorkee', 'Haldwani', 'Rishikesh', 'Nainital'],
  'West Bengal': ['Kolkata', 'Howrah', 'Durgapur', 'Siliguri', 'Asansol', 'Kharagpur', 'Bardhaman'],
  'Andaman and Nicobar Islands': ['Port Blair', 'Havelock Island'],
  'Chandigarh': ['Chandigarh'],
  'Dadra and Nagar Haveli and Daman and Diu': ['Silvassa', 'Daman', 'Diu'],
  'Delhi': ['New Delhi', 'Delhi', 'Dwarka', 'Rohini', 'Saket', 'Karol Bagh', 'Lajpat Nagar'],
  'Jammu and Kashmir': ['Srinagar', 'Jammu', 'Anantnag', 'Baramulla', 'Udhampur'],
  'Ladakh': ['Leh', 'Kargil'],
  'Lakshadweep': ['Kavaratti', 'Agatti'],
  'Puducherry': ['Puducherry', 'Karaikal', 'Mahe', 'Yanam'],
};

export const AREAS_BY_CITY: Record<string, string[]> = {
  Ahmedabad: [
    'Navrangpura',
    'Satellite',
    'Vastrapur',
    'Maninagar',
    'Chandkheda',
    'Bopal',
    'Thaltej',
    'Paldi',
    'SG Highway',
    'Bodakdev',
    'Sarkhej',
    'Makarba',
    'Prahlad Nagar',
    'Gota',
    'Ambli',
    'Shela',
    'Juhapura',
    'Memnagar',
    'Naranpura',
  ],
  Surat: ['Adajan', 'Vesu', 'Athwa', 'Varachha', 'Piplod', 'City Light', 'Pal', 'Udhna'],
  Vadodara: ['Alkapuri', 'Gotri', 'Manjalpur', 'Fatehgunj', 'Akota', 'Karelibaug', 'Sayajigunj'],
  Rajkot: ['Kalawad Road', 'University Road', 'Raiya Road', '150 Feet Ring Road', 'Gondal Road'],
  Gandhinagar: ['Sector 21', 'Sector 16', 'Kudasan', 'Infocity'],
  Mumbai: ['Andheri', 'Bandra', 'Borivali', 'Dadar', 'Goregaon', 'Juhu', 'Lower Parel', 'Malad', 'Powai', 'Thane West'],
  Pune: ['Koregaon Park', 'Hinjewadi', 'Kothrud', 'Baner', 'Wakad', 'Viman Nagar', 'Aundh', 'Hadapsar'],
  'Navi Mumbai': ['Vashi', 'Nerul', 'Belapur', 'Kharghar', 'Panvel', 'Airoli'],
  Bengaluru: ['Indiranagar', 'Koramangala', 'Whitefield', 'HSR Layout', 'Jayanagar', 'Marathahalli', 'Electronic City', 'MG Road'],
  Hyderabad: ['Banjara Hills', 'Jubilee Hills', 'Gachibowli', 'Madhapur', 'Kukatpally', 'Secunderabad', 'Hitech City'],
  Secunderabad: ['Paradise', 'Trimulgherry', 'Secunderabad Cantonment', 'Maredpally'],
  Chennai: ['T Nagar', 'Anna Nagar', 'Adyar', 'Velachery', 'OMR', 'Nungambakkam', 'Porur'],
  Kolkata: ['Park Street', 'Salt Lake', 'New Town', 'Ballygunge', 'Howrah', 'Dum Dum', 'Rajarhat'],
  Delhi: ['Connaught Place', 'Karol Bagh', 'Lajpat Nagar', 'Rohini', 'Dwarka', 'Saket', 'Pitampura'],
  'New Delhi': ['Connaught Place', 'Karol Bagh', 'Chanakyapuri', 'Lajpat Nagar', 'Saket'],
  Gurgaon: ['DLF Phase 1', 'DLF Phase 3', 'Sohna Road', 'Sector 29', 'Sector 56', 'Cyber City'],
  Noida: ['Sector 18', 'Sector 62', 'Sector 50', 'Greater Noida', 'Sector 15'],
  Ghaziabad: ['Vaishali', 'Indirapuram', 'Raj Nagar', 'Kaushambi'],
  Jaipur: ['Malviya Nagar', 'Vaishali Nagar', 'C Scheme', 'Mansarovar', 'Raja Park', 'Tonk Road'],
  Lucknow: ['Gomti Nagar', 'Hazratganj', 'Aliganj', 'Indira Nagar', 'Mahanagar'],
  Chandigarh: ['Sector 17', 'Sector 22', 'Sector 35', 'Sector 43', 'Manimajra'],
  Kochi: ['Edappally', 'Kakkanad', 'Fort Kochi', 'MG Road', 'Palarivattom'],
  Thiruvananthapuram: ['Kowdiar', 'Pattom', 'Kazhakootam', 'Vellayambalam'],
  Indore: ['Vijay Nagar', 'Palasia', 'AB Road', 'Rau', 'Bhanwarkuan'],
  Bhopal: ['Arera Colony', 'MP Nagar', 'Kolar Road', 'Hoshangabad Road'],
  Nagpur: ['Dharampeth', 'Sadar', 'Civil Lines', 'Wardha Road'],
  Visakhapatnam: ['MVP Colony', 'Dwaraka Nagar', 'Gajuwaka', 'Madhurawada'],
  Vijayawada: ['Benz Circle', 'Governorpet', 'Labbipet', 'Auto Nagar'],
  Coimbatore: ['RS Puram', 'Peelamedu', 'Saibaba Colony', 'Gandhipuram'],
};

export function getCitiesForStates(states: string[]): string[] {
  const cities = new Set<string>();
  for (const state of states) {
    for (const city of CITIES_BY_STATE[state] ?? []) {
      cities.add(city);
    }
  }
  return [...cities].sort((a, b) => a.localeCompare(b));
}

export function getAreasForCities(cities: string[]): string[] {
  const areas = new Set<string>();
  for (const city of cities) {
    for (const area of AREAS_BY_CITY[city] ?? []) {
      areas.add(area);
    }
  }
  return [...areas].sort((a, b) => a.localeCompare(b));
}

export function mergeUniqueSorted(base: string[], extra: string[]): string[] {
  return [...new Set([...base, ...extra])].sort((a, b) => a.localeCompare(b));
}
