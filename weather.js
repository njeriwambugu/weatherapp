'use strict';

// Open-Meteo provides free, keyless forecast, geocoding, and air-quality APIs.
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
  description: $('weather-description'), feels: $('feels-like'), icon: $('weather-icon'), hero: $('weather-hero'),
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
let airQualityAvailable = false;

const weatherTypes = [
  { codes: [0], label: 'Clear sky', icon: 'fa-sun', condition: 'clear' },
  { codes: [1], label: 'Mainly clear', icon: 'fa-cloud-sun', condition: 'clear' },
  { codes: [2], label: 'Partly cloudy', icon: 'fa-cloud-sun', condition: 'cloudy' },
  { codes: [3], label: 'Overcast', icon: 'fa-cloud', condition: 'cloudy' },
  { codes: [45, 48], label: 'Foggy', icon: 'fa-smog', condition: 'fog' },
  { codes: [51, 53, 55, 56, 57], label: 'Drizzle', icon: 'fa-cloud-rain', condition: 'drizzle' },
  { codes: [61, 63, 65, 66, 67, 80, 81, 82], label: 'Rain showers', icon: 'fa-cloud-showers-heavy', condition: 'rain' },
  { codes: [71, 73, 75, 77, 85, 86], label: 'Snowfall', icon: 'fa-snowflake', condition: 'snow' },
  { codes: [95, 96, 99], label: 'Thunderstorms', icon: 'fa-cloud-bolt', condition: 'storm' }
];

function weatherFor(code, isDay = true) {
  const match = weatherTypes.find((type) => type.codes.includes(Number(code)));
  if (!match) return { label: 'Weather conditions', icon: isDay ? 'fa-cloud-sun' : 'fa-cloud-moon', condition: 'cloudy' };
  if (Number(code) === 0 && !isDay) return { ...match, icon: 'fa-moon' };
  return match;
}

function temperatureUnit() { return unit === 'celsius' ? '°C' : '°F'; }
function formatTemperature(value) { return Number.isFinite(value) ? `${Math.round(value)}°` : '—'; }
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
  if (loading && elements.main.classList.contains('hidden')) elements.loader.classList.remove('hidden');
}
function showError(message) {
  elements.errorText.textContent = message;
  elements.error.classList.remove('hidden');
  elements.status.textContent = message;
}
function clearError() { elements.error.classList.add('hidden'); }

async function searchPlace(query) {
  const url = new URL(API.geocoding);
  url.search = new URLSearchParams({ name: query, count: '1', language: 'en', format: 'json' });
  const data = await getJson(url);
  const result = data.results?.[0];
  if (!result) throw new Error(`We couldn't find “${query}”. Try a city or town name.`);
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
    if (airResult.status === 'fulfilled') {
      renderAirQuality(airResult.value);
      airQualityAvailable = true;
    } else {
      renderAirQuality(null);
      airQualityAvailable = false;
    }
    elements.main.classList.remove('hidden');
    elements.status.textContent = `Weather loaded for ${place.name}.`;
    elements.updated.textContent = 'Updated just now';
    clearError();
  } catch (error) {
    if (requestId !== activeRequest) return;
    const message = error.name === 'AbortError' ? 'The weather request took too long. Check your connection and try again.' : error.message || 'Unable to load weather. Please try again.';
    showError(message);
    if (!elements.main.classList.contains('hidden')) elements.status.textContent = `Couldn't refresh weather. ${message}`;
  } finally {
    clearTimeout(timer);
    if (requestId === activeRequest) setLoading(false);
  }
}

function renderWeather(data, place) {
  const current = data.current;
  const daily = data.daily;
  const nowWeather = weatherFor(current.weather_code, current.is_day === 1);
  const labelParts = [place.admin1, place.country].filter(Boolean);
  elements.city.textContent = place.name;
  elements.location.textContent = labelParts.join(', ') || 'Selected location';
  elements.date.textContent = weekday(current.time?.split('T')[0], { weekday: 'long', month: 'long', day: 'numeric' });
  elements.temperature.textContent = `${formatTemperature(current.temperature_2m)}${temperatureUnit()}`;
  elements.description.textContent = nowWeather.label;
  elements.feels.textContent = `${formatTemperature(current.apparent_temperature)}${temperatureUnit()}`;
  elements.icon.className = `fa-solid ${nowWeather.icon}`;
  elements.hero.dataset.condition = nowWeather.condition;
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
  if ([61, 63, 65, 80, 81, 82, 95, 96, 99].includes(code) || chance >= 60) return 'Rain is in the forecast — a light layer might come in handy.';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Bundle up if you’re heading outside.';
  if (Number(current.is_day) === 1 && Number(current.temperature_2m) >= (unit === 'celsius' ? 28 : 82)) return 'It’s a warm one — remember to stay hydrated.';
  if ([0, 1, 2].includes(code)) return 'A lovely time to get outside.';
  return 'Here’s what the weather has in store for you.';
}

function renderHourly(hourly, currentTime) {
  if (!hourly?.time?.length) { elements.hourly.textContent = 'Hourly forecast unavailable.'; return; }
  let start = hourly.time.findIndex((time) => time >= currentTime);
  if (start < 0) start = 0;
  const end = Math.min(start + 8, hourly.time.length);
  elements.hourly.replaceChildren();
  for (let index = start; index < end; index++) {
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
  const count = Math.min(5, daily.time.length);
  for (let index = 1; index < count; index++) {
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
  elements.favorite.setAttribute('aria-label', saved ? 'Remove this place from saved places' : 'Save this place');
  elements.favorite.title = saved ? 'Remove from saved places' : 'Save this place';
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
    button.addEventListener('click', () => loadWeather(place));
    elements.favorites.append(button);
  });
}

async function handleSearch(event) {
  event.preventDefault();
  const query = elements.search.value.trim();
  if (!query) { elements.search.focus(); return; }
  elements.search.disabled = true;
  try {
    const place = await searchPlace(query);
    elements.search.value = '';
    await loadWeather(place);
  } catch (error) {
    showError(error.message || 'Could not find that place. Please try another city.');
  } finally { elements.search.disabled = false; }
}

function useCurrentLocation() {
  if (!navigator.geolocation) { showError('Location is not supported by this browser. Search for a city instead.'); return; }
  clearError();
  elements.status.textContent = 'Requesting your location…';
  elements.locate.disabled = true;
  navigator.geolocation.getCurrentPosition(
    (position) => {
      elements.locate.disabled = false;
      loadWeather({ name: 'Your location', country: '', latitude: position.coords.latitude, longitude: position.coords.longitude });
    },
    (error) => {
      elements.locate.disabled = false;
      const message = error.code === error.PERMISSION_DENIED ? 'Location access was declined. Search for a city instead.' : 'Could not determine your location. Check your connection or search for a city.';
      showError(message);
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
  elements.locate.addEventListener('click', useCurrentLocation);
  elements.celsius.addEventListener('click', () => changeUnit('celsius'));
  elements.fahrenheit.addEventListener('click', () => changeUnit('fahrenheit'));
  elements.favorite.addEventListener('click', toggleFavorite);
  elements.retry.addEventListener('click', () => loadWeather(selectedPlace));
  loadWeather(selectedPlace);
  refreshTimer = setInterval(() => {
    if (document.visibilityState === 'visible') {
      elements.updated.textContent = 'Refreshing…';
      loadWeather(selectedPlace);
    }
  }, 15 * 60 * 1000);
  window.addEventListener('beforeunload', () => clearInterval(refreshTimer), { once: true });
}

document.addEventListener('DOMContentLoaded', start);
