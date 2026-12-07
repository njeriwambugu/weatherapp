'use strict';

// Open-Meteo supplies free, keyless forecast, geocoding, and air-quality data.
const API = {
  geocoding: 'https://geocoding-api.open-meteo.com/v1/search',
  forecast: 'https://api.open-meteo.com/v1/forecast',
  airQuality: 'https://air-quality-api.open-meteo.com/v1/air-quality'
};
const FAVORITES_KEY = 'weather-dashboard-favorites-v1';
const $ = (id) => document.getElementById(id);
const elements = {
  form: $('search-form'), search: $('search-input'), locate: $('geolocation-button'),
  celsius: $('celsius'), fahrenheit: $('fahrenheit'), loader: $('loader'), main: $('main-content'),
  error: $('error-message'), errorText: $('error-text'), retry: $('retry-button'), status: $('status-message'),
  city: $('city-name'), location: $('location-label'), date: $('current-date'), temperature: $('temperature'),
  description: $('weather-description'), feels: $('feels-like'), art: $('weather-art'), hero: $('weather-hero'),
  advice: $('weather-advice'), localTime: $('local-time'), updated: $('updated-at'), favorite: $('favorite-button'),
  favorites: $('favorites-list'), savedEmpty: $('saved-empty'), hourly: $('hourly-container'), forecast: $('forecast-container'),
  humidity: $('humidity'), wind: $('wind-speed'), rain: $('rain-chance'), pressure: $('pressure'),
  sunrise: $('sunrise-time'), sunset: $('sunset-time'), aqi: $('aqi-value'), aqiLevel: $('aqi-level'),
  aqiIndicator: $('aqi-indicator'), pm25: $('pm25'), pm10: $('pm10'), airNote: $('air-note')
};
let unit = 'celsius';
let selectedPlace = { name: 'Nairobi', country: 'Kenya', latitude: -1.2864, longitude: 36.8172 };
let activeRequest = 0;
let refreshTimer;
let userHasChosenPlace = false;

const weatherTypes = [
  { codes: [0], label: 'Clear sky', icon: 'fa-sun', condition: 'clear', art: 'sun' },
  { codes: [1], label: 'Mainly clear', icon: 'fa-cloud-sun', condition: 'clear', art: 'partly' },
  { codes: [2], label: 'Partly cloudy', icon: 'fa-cloud-sun', condition: 'cloudy', art: 'partly' },
  { codes: [3], label: 'Overcast', icon: 'fa-cloud', condition: 'cloudy', art: 'cloud' },
  { codes: [45, 48], label: 'Misty skies', icon: 'fa-smog', condition: 'fog', art: 'fog' },
  { codes: [51, 53, 55, 56, 57], label: 'Light drizzle', icon: 'fa-cloud-rain', condition: 'drizzle', art: 'rain' },
  { codes: [61, 63, 65, 66, 67, 80, 81, 82], label: 'Rain showers', icon: 'fa-cloud-showers-heavy', condition: 'rain', art: 'rain' },
  { codes: [71, 73, 75, 77, 85, 86], label: 'Snowfall', icon: 'fa-snowflake', condition: 'snow', art: 'snow' },
  { codes: [95, 96, 99], label: 'Thunderstorms', icon: 'fa-cloud-bolt', condition: 'storm', art: 'storm' }
];

function weatherFor(code) {
  return weatherTypes.find((type) => type.codes.includes(Number(code))) || weatherTypes[2];
}
function temperatureUnit() { return unit === 'celsius' ? '°C' : '°F'; }
function formatTemperature(value) { return Number.isFinite(Number(value)) ? `${Math.round(Number(value))}°` : '—'; }
function formatClock(value) {
  if (!value) return '—:—';
  const time = String(value).split('T').pop();
  const [hours, minutes] = time.split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return '—:—';
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`;
}
function weekday(value, options = { weekday: 'short' }) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, options);
}
function safeNumber(value, decimals = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toFixed(decimals) : '—';
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function weatherIllustration(kind, isDay) {
  const sun = `<g class="sun-group"><circle class="sun-core" cx="130" cy="91" r="37"/><g class="sun-ray"><path d="M130 31v-13M130 164v-13M70 91H56M204 91h-14M87 48l-10-10M183 144l-10-10M173 48l10-10M87 134l-10 10"/></g></g>`;
  const moon = `<path class="moon-shape" d="M148 42c-3 28 17 51 44 52-10 24-37 36-62 24-25-13-34-43-21-68 9-17 26-26 44-25-3 5-5 11-5 17Z"/>`;
  const cloud = `<g class="cloud-group"><ellipse class="cloud-shade" cx="130" cy="133" rx="68" ry="28"/><circle class="cloud-base" cx="96" cy="118" r="28"/><circle class="cloud-base" cx="132" cy="99" r="39"/><circle class="cloud-base" cx="166" cy="119" r="27"/><rect class="cloud-base" x="81" y="117" width="100" height="34" rx="17"/></g>`;
  let scene = '';
  if (kind === 'sun') scene = isDay ? sun : moon;
  else if (kind === 'partly') scene = `${isDay ? sun : moon}<g transform="translate(0 23) scale(.92)">${cloud}</g>`;
  else if (kind === 'cloud') scene = cloud;
  else if (kind === 'rain') scene = `${cloud}<g class="rain-drop"><path d="m94 170-9 19M130 171l-9 19M166 170l-9 19M111 194l-8 17M148 194l-8 17"/></g>`;
  else if (kind === 'snow') scene = `${cloud}<g class="snowflake"><path d="M95 177v19m-8-15 16 11m0-11-16 11M132 177v19m-8-15 16 11m0-11-16 11M169 177v19m-8-15 16 11m0-11-16 11"/></g>`;
  else if (kind === 'storm') scene = `${cloud}<path class="lightning" d="m130 155-22 39h18l-7 29 32-43h-20l12-25z"/>`;
  else if (kind === 'fog') scene = `${cloud}<g class="fog-line"><path d="M65 169h110M82 187h96M99 205h68"/></g>`;
  return `<svg viewBox="0 0 260 240" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true">${scene}</svg>`;
}

async function getJson(url, signal) {
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) {
    if (response.status === 429) throw new Error('The weather service is busy right now. Please try again in a moment.');
    throw new Error(`Weather service returned an error (${response.status}). Please try again.`);
  }
  return response.json();
}
function setLoading(loading) {
  elements.loader.classList.toggle('hidden', !loading);
  elements.main.setAttribute('aria-busy', String(loading));
}
function showError(message) {
  elements.errorText.textContent = message;
  elements.error.classList.remove('hidden');
  elements.status.textContent = message;
}
function clearError() { elements.error.classList.add('hidden'); }

async function searchPlace(query) {
  const url = new URL(API.geocoding);
  url.search = new URLSearchParams({ name: query, count: '10', language: 'en', format: 'json' });
  const data = await getJson(url);
  const results = data.results || [];
  if (!results.length) throw new Error(`We couldn't find “${query}”. Try another city or include its country.`);
  const normalized = query.toLocaleLowerCase();
  const result = results.find((place) => place.name.toLocaleLowerCase() === normalized) || results[0];
  return { name: result.name, country: result.country || '', admin1: result.admin1 || '', latitude: result.latitude, longitude: result.longitude };
}
function forecastUrl(place) {
  const params = new URLSearchParams({
    latitude: String(place.latitude), longitude: String(place.longitude),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure',
    hourly: 'temperature_2m,precipitation_probability,weather_code',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max',
    forecast_days: '6', timezone: 'auto', temperature_unit: unit,
    wind_speed_unit: unit === 'celsius' ? 'kmh' : 'mph', precipitation_unit: unit === 'celsius' ? 'mm' : 'inch'
  });
  return `${API.forecast}?${params}`;
}

async function loadWeather(place) {
  selectedPlace = place;
  const requestId = ++activeRequest;
  clearError();
  setLoading(true);
  elements.status.textContent = `Loading weather for ${place.name}.`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const airUrl = new URL(API.airQuality);
    airUrl.search = new URLSearchParams({ latitude: String(place.latitude), longitude: String(place.longitude), current: 'us_aqi,european_aqi,pm2_5,pm10', timezone: 'auto' });
    const [forecastResult, airResult] = await Promise.allSettled([
      getJson(forecastUrl(place), controller.signal), getJson(airUrl, controller.signal)
    ]);
    if (requestId !== activeRequest) return;
    if (forecastResult.status === 'rejected') throw forecastResult.reason;
    renderWeather(forecastResult.value, place);
    renderAirQuality(airResult.status === 'fulfilled' ? airResult.value : null);
    elements.main.classList.remove('hidden');
    elements.status.textContent = `Weather loaded for ${place.name}.`;
    elements.updated.textContent = 'Just updated';
    clearError();
  } catch (error) {
    if (requestId !== activeRequest) return;
    const message = error.name === 'AbortError' ? 'The weather request took too long. Check your connection and try again.' : error.message || 'Unable to load weather. Please try again.';
    showError(message);
  } finally {
    clearTimeout(timer);
    if (requestId === activeRequest) setLoading(false);
  }
}

function renderWeather(data, place) {
  const current = data.current;
  const daily = data.daily;
  const condition = weatherFor(current.weather_code);
  const isDay = Number(current.is_day) === 1;
  const temperature = Number(current.temperature_2m);
  const celsius = unit === 'celsius' ? temperature : (temperature - 32) * 5 / 9;
  const warmth = celsius >= 24 ? 'warm' : 'cool';
  const locationParts = [place.admin1, place.country].filter(Boolean);
  elements.city.textContent = place.name;
  elements.location.textContent = locationParts.join(', ') || (place.name === 'Your location' ? 'Current location' : 'Selected location');
  elements.date.textContent = weekday(current.time?.split('T')[0], { weekday: 'long', month: 'long', day: 'numeric' });
  elements.temperature.textContent = `${formatTemperature(current.temperature_2m)}${temperatureUnit()}`;
  elements.description.textContent = condition.label;
  elements.feels.textContent = `${formatTemperature(current.apparent_temperature)}${temperatureUnit()}`;
  elements.art.innerHTML = weatherIllustration(condition.art, isDay);
  elements.art.setAttribute('aria-label', `${condition.label}${isDay ? '' : ', nighttime'}`);
  elements.hero.dataset.condition = condition.condition;
  elements.hero.dataset.time = isDay ? 'day' : 'night';
  elements.hero.dataset.warmth = warmth;
  document.body.dataset.sky = !isDay ? 'night' : condition.condition === 'clear' && warmth === 'warm' ? 'clear-warm' : 'clear-cool';
  elements.localTime.textContent = formatClock(current.time);
  elements.humidity.textContent = `${safeNumber(current.relative_humidity_2m)}%`;
  elements.wind.textContent = `${safeNumber(current.wind_speed_10m)} ${unit === 'celsius' ? 'km/h' : 'mph'}`;
  elements.pressure.textContent = `${safeNumber(current.surface_pressure)} hPa`;
  elements.rain.textContent = `${safeNumber(data.hourly?.precipitation_probability?.[0])}%`;
  elements.sunrise.textContent = formatClock(daily.sunrise?.[0]);
  elements.sunset.textContent = formatClock(daily.sunset?.[0]);
  elements.advice.textContent = makeAdvice(current, data.hourly);
  renderHourly(data.hourly, current.time);
  renderForecast(daily);
  renderFavoriteButton();
}
function makeAdvice(current, hourly) {
  const chance = Number(hourly?.precipitation_probability?.[0]);
  const code = Number(current.weather_code);
  if ([61, 63, 65, 80, 81, 82, 95, 96, 99].includes(code) || chance >= 60) return 'Rain is on the way — a light layer might come in handy.';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Bundle up if you’re heading outside.';
  const tempC = unit === 'celsius' ? Number(current.temperature_2m) : (Number(current.temperature_2m) - 32) * 5 / 9;
  if (Number(current.is_day) === 1 && tempC >= 28) return 'A warm one today — remember to stay hydrated.';
  if ([0, 1, 2].includes(code)) return 'A lovely time to get outside.';
  return 'Here’s what the weather has in store for you.';
}
function renderHourly(hourly, currentTime) {
  if (!hourly?.time?.length) { elements.hourly.textContent = 'Hourly forecast unavailable.'; return; }
  let start = hourly.time.findIndex((time) => time >= currentTime);
  if (start < 0) start = 0;
  elements.hourly.replaceChildren();
  for (let index = start; index < Math.min(start + 8, hourly.time.length); index++) {
    const type = weatherFor(hourly.weather_code[index]);
    const card = document.createElement('article');
    card.className = 'hour-card';
    const timeLabel = index === start ? 'Now' : formatClock(hourly.time[index]).replace(' ', '');
    const rain = Number(hourly.precipitation_probability?.[index]);
    card.innerHTML = `<span class="hour-time">${escapeHtml(timeLabel)}</span><i class="fa-solid ${type.icon}" aria-label="${escapeHtml(type.label)}" title="${escapeHtml(type.label)}"></i><strong class="hour-temp">${escapeHtml(formatTemperature(hourly.temperature_2m[index]))}${temperatureUnit()}</strong><span class="hour-rain"><i class="fa-solid fa-droplet" aria-hidden="true"></i> ${Number.isFinite(rain) ? `${rain}%` : '—'}</span>`;
    elements.hourly.append(card);
  }
}
function renderForecast(daily) {
  if (!daily?.time?.length) { elements.forecast.textContent = 'Forecast unavailable.'; return; }
  elements.forecast.replaceChildren();
  for (let index = 1; index < Math.min(6, daily.time.length); index++) {
    const type = weatherFor(daily.weather_code[index]);
    const row = document.createElement('div');
    row.className = 'forecast-row';
    row.innerHTML = `<span class="forecast-day">${escapeHtml(weekday(daily.time[index]))}</span><i class="fa-solid ${type.icon}" aria-label="${escapeHtml(type.label)}" title="${escapeHtml(type.label)}"></i><span class="forecast-summary">${escapeHtml(type.label)}</span><span class="forecast-temps"><strong>${escapeHtml(formatTemperature(daily.temperature_2m_max[index]))}</strong><span>${escapeHtml(formatTemperature(daily.temperature_2m_min[index]))}</span></span>`;
    elements.forecast.append(row);
  }
}
function renderAirQuality(data) {
  if (!data?.current) {
    elements.aqi.textContent = '—';
    elements.aqiLevel.textContent = 'Unavailable';
    elements.aqiLevel.style.background = '#f0f2f5';
    elements.aqiLevel.style.color = '#8290a5';
    elements.aqiIndicator.style.marginLeft = '0%';
    elements.pm25.textContent = '— μg/m³';
    elements.pm10.textContent = '— μg/m³';
    elements.airNote.textContent = 'Air quality readings are temporarily unavailable.';
    return;
  }
  const current = data.current;
  const aqi = Number(current.us_aqi);
  const categories = [
    { max: 50, label: 'Good', color: '#e9f7ef', text: '#3b9661' },
    { max: 100, label: 'Moderate', color: '#fff5df', text: '#a77921' },
    { max: 150, label: 'Sensitive groups', color: '#fff0e4', text: '#b66b31' },
    { max: 200, label: 'Unhealthy', color: '#fff0ef', text: '#b65149' },
    { max: 300, label: 'Very unhealthy', color: '#f5efff', text: '#7655a8' },
    { max: Infinity, label: 'Hazardous', color: '#fcecf2', text: '#a54668' }
  ];
  const category = categories.find((item) => aqi <= item.max) || categories[0];
  elements.aqi.textContent = Number.isFinite(aqi) ? String(Math.round(aqi)) : '—';
  elements.aqiLevel.textContent = category.label;
  elements.aqiLevel.style.background = category.color;
  elements.aqiLevel.style.color = category.text;
  elements.aqiIndicator.style.marginLeft = `${Math.max(0, Math.min(100, (aqi / 300) * 100))}%`;
  elements.pm25.textContent = `${safeNumber(current.pm2_5, 1)} μg/m³`;
  elements.pm10.textContent = `${safeNumber(current.pm10, 1)} μg/m³`;
  elements.airNote.textContent = Number.isFinite(Number(current.european_aqi)) ? `European AQI ${Math.round(Number(current.european_aqi))} · Modelled estimate` : 'Modelled air quality estimate.';
}
function getFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter((place) => place && typeof place.name === 'string' && Number.isFinite(Number(place.latitude)) && Number.isFinite(Number(place.longitude))).slice(0, 5) : [];
  } catch { return []; }
}
function saveFavorites(favorites) {
  try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites.slice(0, 5))); }
  catch { elements.status.textContent = 'Your browser could not save this place.'; }
}
function isFavorite(place) {
  return getFavorites().some((saved) => Number(saved.latitude) === Number(place.latitude) && Number(saved.longitude) === Number(place.longitude));
}
function renderFavoriteButton() {
  const saved = isFavorite(selectedPlace);
  elements.favorite.classList.toggle('is-saved', saved);
  elements.favorite.setAttribute('aria-label', saved ? 'Remove this city from pinned places' : 'Pin this city');
  elements.favorite.title = saved ? 'Remove from pinned places' : 'Pin this city';
  elements.favorite.innerHTML = `<i class="${saved ? 'fa-solid' : 'fa-regular'} fa-bookmark" aria-hidden="true"></i>`;
}
function renderFavorites() {
  const favorites = getFavorites();
  elements.favorites.replaceChildren();
  elements.savedEmpty.classList.toggle('hidden', favorites.length > 0);
  favorites.forEach((place) => {
    const button = document.createElement('button');
    button.className = 'favorite-chip';
    button.type = 'button';
    button.innerHTML = `<i class="fa-solid fa-location-dot" aria-hidden="true"></i><span>${escapeHtml(place.name)}</span>`;
    button.addEventListener('click', () => { userHasChosenPlace = true; loadWeather(place); });
    elements.favorites.append(button);
  });
}
async function handleSearch(event) {
  event.preventDefault();
  const query = elements.search.value.trim();
  if (!query) { elements.search.focus(); return; }
  userHasChosenPlace = true;
  elements.search.disabled = true;
  try {
    const place = await searchPlace(query);
    elements.search.value = '';
    await loadWeather(place);
  } catch (error) { showError(error.message || 'Could not find that place. Please try another city.'); }
  finally { elements.search.disabled = false; }
}
function useCurrentLocation(isAutomatic = false) {
  if (!navigator.geolocation) {
    if (!isAutomatic) showError('Location is not supported by this browser. Search for a city instead.');
    return;
  }
  if (!isAutomatic) {
    userHasChosenPlace = true;
    clearError();
    elements.status.textContent = 'Finding your location…';
    elements.locate.disabled = true;
  }
  navigator.geolocation.getCurrentPosition(
    (position) => {
      if (!isAutomatic) elements.locate.disabled = false;
      if (isAutomatic && userHasChosenPlace) return;
      loadWeather({ name: 'Your location', country: '', latitude: position.coords.latitude, longitude: position.coords.longitude });
    },
    (error) => {
      if (!isAutomatic) {
        elements.locate.disabled = false;
        const message = error.code === error.PERMISSION_DENIED ? 'Location access was declined. Search for any city instead.' : 'Could not determine your location. Check your connection or search for a city.';
        showError(message);
      }
      // On first visit, stay on the Nairobi forecast when permission is denied or unavailable.
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
  );
}
function changeUnit(nextUnit) {
  if (unit === nextUnit) return;
  unit = nextUnit;
  elements.celsius.classList.toggle('active', unit === 'celsius');
  elements.fahrenheit.classList.toggle('active', unit === 'fahrenheit');
  elements.celsius.setAttribute('aria-pressed', String(unit === 'celsius'));
  elements.fahrenheit.setAttribute('aria-pressed', String(unit === 'fahrenheit'));
  loadWeather(selectedPlace);
}
function toggleFavorite() {
  const favorites = getFavorites();
  const existing = favorites.findIndex((place) => Number(place.latitude) === Number(selectedPlace.latitude) && Number(place.longitude) === Number(selectedPlace.longitude));
  if (existing >= 0) favorites.splice(existing, 1);
  else {
    if (favorites.length >= 5) favorites.shift();
    favorites.push({ ...selectedPlace });
  }
  saveFavorites(favorites);
  renderFavorites();
  renderFavoriteButton();
}
function start() {
  renderFavorites();
  elements.form.addEventListener('submit', handleSearch);
  elements.locate.addEventListener('click', () => useCurrentLocation(false));
  elements.celsius.addEventListener('click', () => changeUnit('celsius'));
  elements.fahrenheit.addEventListener('click', () => changeUnit('fahrenheit'));
  elements.favorite.addEventListener('click', toggleFavorite);
  elements.retry.addEventListener('click', () => loadWeather(selectedPlace));
  // Show a useful forecast immediately, then replace it with the user's precise location if allowed.
  loadWeather(selectedPlace);
  useCurrentLocation(true);
  refreshTimer = setInterval(() => {
    if (document.visibilityState === 'visible') {
      elements.updated.textContent = 'Refreshing…';
      loadWeather(selectedPlace);
    }
  }, 15 * 60 * 1000);
  window.addEventListener('beforeunload', () => clearInterval(refreshTimer), { once: true });
}
document.addEventListener('DOMContentLoaded', start);
