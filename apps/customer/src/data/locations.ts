import type { Coordinates, DeliveryLocation } from '../types';

// Approximate locality centres for the SAMPLE restaurant catalogue. These are
// demo coordinates, not verified storefront or delivery-address coordinates.
type Locality = DeliveryLocation & { coordinates: Coordinates };
const locality = (city: string, area: string, lat: number, lng: number, state: string): Locality =>
  ({ city, area, state, coordinates: { lat, lng }, coordinateSource: 'locality' });

export const DEMO_LOCALITIES: Locality[] = [
  locality('Delhi NCR', 'Hauz Khas', 28.5494, 77.2001, 'Delhi'),
  locality('Delhi NCR', 'Green Park', 28.5555, 77.2021, 'Delhi'),
  locality('Delhi NCR', 'Lajpat Nagar', 28.5674, 77.2433, 'Delhi'),
  locality('Delhi NCR', 'Rajouri Garden', 28.6485, 77.1201, 'Delhi'),
  locality('Delhi NCR', 'Karol Bagh', 28.6514, 77.1905, 'Delhi'),
  locality('Delhi NCR', 'Connaught Place', 28.6315, 77.2167, 'Delhi'),
  locality('Delhi NCR', 'Dwarka', 28.5921, 77.0460, 'Delhi'),
  locality('Delhi NCR', 'Saket', 28.5245, 77.2066, 'Delhi'),
  locality('Delhi NCR', 'Gurugram Sector 29', 28.4676, 77.0679, 'Haryana'),
  locality('Delhi NCR', 'Gurugram Sector 24', 28.4955, 77.0878, 'Haryana'),
  locality('Delhi NCR', 'Noida Sector 18', 28.5703, 77.3261, 'Uttar Pradesh'),
  locality('Delhi NCR', 'Faridabad', 28.4089, 77.3178, 'Haryana'),
  locality('Delhi NCR', 'Ghaziabad', 28.6692, 77.4538, 'Uttar Pradesh'),
  locality('Hyderabad', 'Ameerpet', 17.4375, 78.4483, 'Telangana'),
  locality('Hyderabad', 'Kukatpally', 17.4849, 78.4138, 'Telangana'),
  locality('Hyderabad', 'Gachibowli', 17.4401, 78.3489, 'Telangana'),
  locality('Hyderabad', 'HITEC City', 17.4483, 78.3915, 'Telangana'),
  locality('Hyderabad', 'Madhapur', 17.4486, 78.3908, 'Telangana'),
  locality('Hyderabad', 'Kondapur', 17.4637, 78.3694, 'Telangana'),
  locality('Hyderabad', 'Jubilee Hills', 17.4325, 78.4073, 'Telangana'),
  locality('Hyderabad', 'Banjara Hills', 17.4155, 78.4347, 'Telangana'),
  locality('Hyderabad', 'Secunderabad', 17.4399, 78.4983, 'Telangana'),
  locality('Hyderabad', 'Dilsukhnagar', 17.3686, 78.5247, 'Telangana'),
  locality('Hyderabad', 'Manikonda', 17.4069, 78.3793, 'Telangana'),
  locality('Hyderabad', 'LB Nagar', 17.3457, 78.5522, 'Telangana'),
  locality('Vijayawada', 'Benz Circle', 16.4984, 80.6554, 'Andhra Pradesh'),
  locality('Vijayawada', 'Labbipet', 16.5094, 80.6377, 'Andhra Pradesh'),
  locality('Vijayawada', 'Governorpet', 16.5168, 80.6209, 'Andhra Pradesh'),
  locality('Vijayawada', 'Suryaraopeta', 16.5149, 80.6322, 'Andhra Pradesh'),
  locality('Vijayawada', 'Patamata', 16.5074, 80.6668, 'Andhra Pradesh'),
  locality('Vijayawada', 'Auto Nagar', 16.5041, 80.6763, 'Andhra Pradesh'),
  locality('Vijayawada', 'Poranki', 16.4845, 80.7176, 'Andhra Pradesh'),
  locality('Vijayawada', 'Gollapudi', 16.5471, 80.5964, 'Andhra Pradesh'),
  locality('Vijayawada', 'Moghalrajpuram', 16.5169, 80.6487, 'Andhra Pradesh'),
  locality('Vijayawada', 'Bhavanipuram', 16.5284, 80.5931, 'Andhra Pradesh'),
];

// Offline search is a starting directory, not an exhaustive list of India.
// Manual entry supports any town/locality; optional Places searches India-wide.
const CITY_NAMES: [string, string][] = [
  ['Delhi NCR','Delhi'], ['Hyderabad','Telangana'], ['Vijayawada','Andhra Pradesh'],
  ['Bengaluru','Karnataka'], ['Mumbai','Maharashtra'], ['Pune','Maharashtra'], ['Nagpur','Maharashtra'], ['Nashik','Maharashtra'], ['Thane','Maharashtra'],
  ['Chennai','Tamil Nadu'], ['Coimbatore','Tamil Nadu'], ['Madurai','Tamil Nadu'], ['Tiruchirappalli','Tamil Nadu'], ['Salem','Tamil Nadu'],
  ['Kolkata','West Bengal'], ['Siliguri','West Bengal'], ['Howrah','West Bengal'],
  ['Visakhapatnam','Andhra Pradesh'], ['Guntur','Andhra Pradesh'], ['Tirupati','Andhra Pradesh'], ['Nellore','Andhra Pradesh'], ['Kakinada','Andhra Pradesh'], ['Rajahmundry','Andhra Pradesh'], ['Kurnool','Andhra Pradesh'], ['Amaravati','Andhra Pradesh'], ['Anantapur','Andhra Pradesh'],
  ['Warangal','Telangana'], ['Karimnagar','Telangana'], ['Nizamabad','Telangana'], ['Khammam','Telangana'],
  ['Ahmedabad','Gujarat'], ['Surat','Gujarat'], ['Vadodara','Gujarat'], ['Rajkot','Gujarat'],
  ['Jaipur','Rajasthan'], ['Jodhpur','Rajasthan'], ['Udaipur','Rajasthan'], ['Kota','Rajasthan'],
  ['Lucknow','Uttar Pradesh'], ['Kanpur','Uttar Pradesh'], ['Varanasi','Uttar Pradesh'], ['Agra','Uttar Pradesh'], ['Prayagraj','Uttar Pradesh'], ['Meerut','Uttar Pradesh'],
  ['Chandigarh','Chandigarh'], ['Ludhiana','Punjab'], ['Amritsar','Punjab'], ['Jalandhar','Punjab'],
  ['Indore','Madhya Pradesh'], ['Bhopal','Madhya Pradesh'], ['Jabalpur','Madhya Pradesh'], ['Gwalior','Madhya Pradesh'],
  ['Kochi','Kerala'], ['Thiruvananthapuram','Kerala'], ['Kozhikode','Kerala'], ['Thrissur','Kerala'],
  ['Mysuru','Karnataka'], ['Mangaluru','Karnataka'], ['Hubballi','Karnataka'], ['Belagavi','Karnataka'],
  ['Bhubaneswar','Odisha'], ['Cuttack','Odisha'], ['Puri','Odisha'], ['Patna','Bihar'], ['Gaya','Bihar'],
  ['Ranchi','Jharkhand'], ['Jamshedpur','Jharkhand'], ['Raipur','Chhattisgarh'], ['Bhilai','Chhattisgarh'],
  ['Guwahati','Assam'], ['Shillong','Meghalaya'], ['Imphal','Manipur'], ['Agartala','Tripura'], ['Aizawl','Mizoram'], ['Kohima','Nagaland'], ['Itanagar','Arunachal Pradesh'], ['Gangtok','Sikkim'],
  ['Dehradun','Uttarakhand'], ['Haridwar','Uttarakhand'], ['Shimla','Himachal Pradesh'], ['Jammu','Jammu and Kashmir'], ['Srinagar','Jammu and Kashmir'], ['Leh','Ladakh'],
  ['Panaji','Goa'], ['Margao','Goa'], ['Puducherry','Puducherry'], ['Port Blair','Andaman and Nicobar Islands'], ['Silvassa','Dadra and Nagar Haveli and Daman and Diu'], ['Daman','Dadra and Nagar Haveli and Daman and Diu'], ['Kavaratti','Lakshadweep'],
];

export const INDIA_CITIES: DeliveryLocation[] = CITY_NAMES.map(([city,state])=>({city,area:'',state}));
const clean = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9\p{L}]+/gu,' ').trim();
const ALIASES: Record<string,string> = {
  'new delhi':'Delhi NCR', delhi:'Delhi NCR', 'delhi ncr':'Delhi NCR', gurgaon:'Delhi NCR', gurugram:'Delhi NCR',
  noida:'Delhi NCR', 'greater noida':'Delhi NCR', ghaziabad:'Delhi NCR', faridabad:'Delhi NCR',
  secunderabad:'Hyderabad', cyberabad:'Hyderabad', bezawada:'Vijayawada',
  bangalore:'Bengaluru', bombay:'Mumbai', madras:'Chennai', calcutta:'Kolkata',
  vizag:'Visakhapatnam', vishakhapatnam:'Visakhapatnam', mysore:'Mysuru', mangalore:'Mangaluru',
  cochin:'Kochi', trivandrum:'Thiruvananthapuram', pondicherry:'Puducherry', allahabad:'Prayagraj',
};
export const canonicalCity = (city:string) => ALIASES[clean(city)] ?? INDIA_CITIES.find(c=>clean(c.city)===clean(city))?.city ?? city.trim();
export function knownLocality(city:string, area:string) {
  return DEMO_LOCALITIES.find(x=>canonicalCity(city)===x.city && clean(area)===clean(x.area));
}
export function knownLocation(input: DeliveryLocation): DeliveryLocation {
  const city=canonicalCity(input.city);
  const area=input.area.trim();
  const local=knownLocality(city,area);
  const directory=INDIA_CITIES.find(x=>x.city===city);
  return {city,area,state:input.state?.trim()||local?.state||directory?.state,
    pin:input.pin?.trim()||undefined,
    coordinates:input.coordinates??local?.coordinates,
    coordinateSource:input.coordinates?(input.coordinateSource??'manual'):local?'locality':undefined,
  };
}
export const DEMO_CITY_CENTRES: Record<string, Coordinates> = {
  'Delhi NCR': {lat:28.6315,lng:77.2167},
  Hyderabad: {lat:17.4375,lng:78.4483},
  Vijayawada: {lat:16.5168,lng:80.6209},
};

export function distanceBetween(a:Coordinates,b:Coordinates) {
  const rad=(n:number)=>n*Math.PI/180;
  const dLat=rad(b.lat-a.lat), dLng=rad(b.lng-a.lng);
  const h=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;
  return 6371*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}
export function closestDemoLocality(point:Coordinates) {
  return DEMO_LOCALITIES.map(l=>({location:l,km:distanceBetween(point,l.coordinates)})).sort((a,b)=>a.km-b.km)[0];
}
export function searchLocalDirectory(query:string, preferredCity:string) {
  const q=clean(query);
  if (!q) return [...DEMO_LOCALITIES.filter(x=>x.city===preferredCity).slice(0,6), ...INDIA_CITIES.slice(0,6)];
  const alias=ALIASES[q];
  return [...DEMO_LOCALITIES,...INDIA_CITIES].filter(l=>{
    const label=clean([l.area,l.city,l.state].filter(Boolean).join(' '));
    return q.split(' ').every(token=>label.includes(token)) || (alias && l.city===alias && !l.area);
  }).sort((a,b)=>Number(!!b.area)-Number(!!a.area)).slice(0,20);
}
export const locationLabel = (l:DeliveryLocation) => [l.area,l.city,l.state,l.pin].filter(Boolean).join(', ');
