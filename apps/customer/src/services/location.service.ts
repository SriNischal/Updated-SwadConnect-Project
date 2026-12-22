import type { Coordinates, DeliveryLocation } from '../types';
import { knownLocation } from '../data/locations';

// Optional Maps JS API + Places (New) browser integration. The Google widget
// handles provider branding, autocomplete keyboard interaction and session tokens.
type MapsApi = { importLibrary: (name: string) => Promise<unknown> };
type MapsWindow = Window & { google?: { maps?: MapsApi }; swadMapsReady?: () => void };
type Component = { types: string[]; longText?: string; shortText?: string; long_name?: string; short_name?: string };
type GooglePoint = { lat: () => number; lng: () => number };
type GooglePlace = { formattedAddress?: string; location?: GooglePoint; addressComponents?: Component[]; fetchFields: (request: {fields:string[]})=>Promise<unknown> };
type PlaceEvent = Event & { placePrediction?: { toPlace: ()=>GooglePlace } };
type PlacesLibrary = { PlaceAutocompleteElement: new (options: { includedRegionCodes: string[] })=>HTMLElement };
type GeocodingLibrary = { Geocoder: new ()=>{geocode: (request:{location:Coordinates})=>Promise<{results:{address_components:Component[];formatted_address:string}[]}>} };
export type ResolvedLocation = { location: DeliveryLocation; formattedAddress?: string };

const key=import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
export const hasPlacesKey=!!key;
let loading:Promise<MapsApi>|undefined;
function maps():Promise<MapsApi> {
  const w=window as MapsWindow;
  if (w.google?.maps?.importLibrary) return Promise.resolve(w.google.maps);
  if (!key) return Promise.reject(new Error('Google Maps address search is not configured.'));
  if (loading) return loading;
  loading=new Promise<MapsApi>((resolve,reject)=>{
    const script=document.createElement('script');
    const fail=()=>{
      clearTimeout(timeout);
      delete w.swadMapsReady;
      script.remove();
      loading=undefined;
      reject(new Error('Google Maps address search unavailable. Use manual entry.'));
    };
    const timeout=window.setTimeout(fail,15000);
    w.swadMapsReady=()=>{
      clearTimeout(timeout);
      delete w.swadMapsReady;
      if (w.google?.maps?.importLibrary) resolve(w.google.maps);
      else fail();
    };
    script.async=true;
    script.src='https://maps.googleapis.com/maps/api/js?'+new URLSearchParams({key, v:'weekly', loading:'async', region:'IN', language:'en', callback:'swadMapsReady'}).toString();
    script.onerror=fail;
    document.head.append(script);
  });
  return loading;
}

function parseComponents(parts:Component[],point:Coordinates,source:'gps'|'google'):DeliveryLocation {
  const find=(...types:string[])=>{
    for(const t of types) {
      const p=parts.find(c=>c.types.includes(t));
      const v=p?.longText??p?.long_name;
      if(v) return v;
    }
    return '';
  };
  const country=find('country');
  if(country && country.toLowerCase()!=='india') throw new Error('Please choose a delivery location in India.');
  const city=find('locality','postal_town','administrative_area_level_3','administrative_area_level_2');
  const area=find('sublocality_level_1','sublocality','neighborhood','sublocality_level_2','route')||city;
  return knownLocation({ city,area,state:find('administrative_area_level_1'),pin:find('postal_code'),coordinates:point,coordinateSource:source });
}

export async function mountPlacesSearch(container:HTMLElement,onSelect:(value:ResolvedLocation)=>void,onError:(message:string)=>void) {
  const api=await maps();
  const lib=await api.importLibrary('places') as PlacesLibrary;
  const widget=new lib.PlaceAutocompleteElement({includedRegionCodes:['in']});
  widget.setAttribute('placeholder','Search for an area, landmark or address in India');
  widget.setAttribute('aria-label','Search India addresses with Google Places');
  widget.style.width='100%';
  const choose=async (e:Event)=>{
    try {
      const place=(e as PlaceEvent).placePrediction?.toPlace();
      if(!place) return;
      await place.fetchFields({fields:['formattedAddress','location','addressComponents']});
      if(!place.location) throw new Error('No location coordinates are available. Please enter the address manually.');
      const point={lat:place.location.lat(),lng:place.location.lng()};
      onSelect({location:parseComponents(place.addressComponents??[],point,'google'),formattedAddress:place.formattedAddress});
    } catch (error) { onError(error instanceof Error?error.message:'Address lookup failed. Use manual entry.'); }
  };
  const error=()=>onError('Google Places search unavailable. Check API setup or enter your address manually.');
  widget.addEventListener('gmp-select',choose);
  widget.addEventListener('gmp-error',error);
  container.replaceChildren(widget);
  return ()=>{widget.removeEventListener('gmp-select',choose);widget.removeEventListener('gmp-error',error);widget.remove();};
}

export async function reverseLocation(point:Coordinates):Promise<ResolvedLocation> {
  const api=await maps();
  const {Geocoder}=await api.importLibrary('geocoding') as GeocodingLibrary;
  const {results}=await new Geocoder().geocode({location:point});
  const first=results[0];
  if(!first) throw new Error('Could not identify the address. Enter it manually.');
  return {location:parseComponents(first.address_components,point,'gps'),formattedAddress:first.formatted_address};
}

export function getDeviceLocation():Promise<Coordinates> {
  return new Promise((resolve,reject)=>{
    if(!navigator.geolocation) return reject(new Error('Location access is unavailable in this browser.'));
    navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lng:p.coords.longitude}),e=>{
      reject(new Error(e.code===1?'Location permission was denied. Search or enter an address instead.':e.code===3?'Location lookup timed out. Try again or enter an address.':'Could not get your GPS location. Enter an address instead.'));
    },{enableHighAccuracy:true,timeout:15000,maximumAge:30000});
  });
}
