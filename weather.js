'use strict';

const API = {
  geocoding: 'https://geocoding-api.open-meteo.com/v1/search',
  forecast: 'https://api.open-meteo.com/v1/forecast',
  airQuality: 'https://air-quality-api.open-meteo.com/v1/air-quality'
};
const FAVORITES_KEY = 'weather-dashboard-favorites-v1';
const ALERTS_KEY = 'weather-dashboard-alerts-v1';
const $ = (id) => document.getElementById(id);
const el = {
  form: $('search-form'), search: $('search-input'), locate: $('geolocation-button'), celsius: $('celsius'), fahrenheit: $('fahrenheit'),
  loader: $('loader'), main: $('main-content'), error: $('error-message'), errorText: $('error-text'), retry: $('retry-button'), status: $('status-message'),
  city: $('city-name'), location: $('location-label'), date: $('current-date'), temperature: $('temperature'), description: $('weather-description'), feels: $('feels-like'),
  art: $('weather-art'), hero: $('weather-hero'), advice: $('weather-advice'), localTime: $('local-time'), updated: $('updated-at'), favorite: $('favorite-button'),
  favorites: $('favorites-list'), savedEmpty: $('saved-empty'), hourly: $('hourly-container'), forecast: $('forecast-container'), humidity: $('humidity'), humidityNote: $('humidity-note'),
  wind: $('wind-speed'), windNote: $('wind-note'), rain: $('rain-chance'), pressure: $('pressure'), sunrise: $('sunrise-time'), sunset: $('sunset-time'),
  aqi: $('aqi-value'), aqiLevel: $('aqi-level'), aqiIndicator: $('aqi-indicator'), pm25: $('pm25'), pm10: $('pm10'), airNote: $('air-note'),
  notificationButton: $('notification-button'), alertList: $('alert-list'), alertCount: $('alert-count'), toastRegion: $('toast-region')
};
let unit = 'celsius';
let selectedPlace = { name: 'Nairobi', country: 'Kenya', latitude: -1.2864, longitude: 36.8172 };
let activeRequest = 0;
let userHasChosenPlace = false;
let refreshTimer;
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
function weatherFor(code) { return weatherTypes.find((type) => type.codes.includes(Number(code))) || weatherTypes[2]; }
function unitLabel() { return unit === 'celsius' ? '°C' : '°F'; }
function formatTemp(value) { return Number.isFinite(Number(value)) ? `${Math.round(Number(value))}°` : '—'; }
function formatClock(value) {
  if (!value) return '—:—';
  const [hours, minutes] = String(value).split('T').pop().split(':').map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes) ? `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}` : '—:—';
}
function weekday(value, options = { weekday: 'short' }) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, options);
}
function num(value, decimals = 0) { const result = Number(value); return Number.isFinite(result) ? result.toFixed(decimals) : '—'; }
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }

function weatherIllustration(kind, isDay) {
  const sun = `<g class="sun-group"><circle class="sun-core" cx="130" cy="91" r="37"/><g class="sun-ray"><path d="M130 31v-13M130 164v-13M70 91H56M204 91h-14M87 48l-10-10M183 144l-10-10M173 48l10-10M87 134l-10 10"/></g></g>`;
  const moon = '<path class="moon-shape" d="M148 42c-3 28 17 51 44 52-10 24-37 36-62 24-25-13-34-43-21-68 9-17 26-26 44-25-3 5-5 11-5 17Z"/>';
  const cloud = '<g class="cloud-group"><ellipse class="cloud-shade" cx="130" cy="133" rx="68" ry="28"/><circle class="cloud-base" cx="96" cy="118" r="28"/><circle class="cloud-base" cx="132" cy="99" r="39"/><circle class="cloud-base" cx="166" cy="119" r="27"/><rect class="cloud-base" x="81" y="117" width="100" height="34" rx="17"/></g>';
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
  if (!response.ok) throw new Error(response.status === 429 ? 'The weather service is busy. Please try again shortly.' : `Weather service returned an error (${response.status}).`);
  return response.json();
}
function setLoading(value) { el.loader.classList.toggle('hidden', !value); el.main.setAttribute('aria-busy', String(value)); }
function showError(message) { el.errorText.textContent = message; el.error.classList.remove('hidden'); el.status.textContent = message; }
function clearError() { el.error.classList.add('hidden'); }
async function searchPlace(query) {
  const url = new URL(API.geocoding);
  url.search = new URLSearchParams({ name: query, count: '10', language: 'en', format: 'json' });
  const data = await getJson(url);
  const results = data.results || [];
  if (!results.length) throw new Error(`Couldn't find “${query}”. Try another city or add its country.`);
  const exact = results.find((place) => place.name.toLocaleLowerCase() === query.toLocaleLowerCase()) || results[0];
  return { name: exact.name, country: exact.country || '', admin1: exact.admin1 || '', latitude: exact.latitude, longitude: exact.longitude };
}
function forecastUrl(place) {
  const params = new URLSearchParams({ latitude: String(place.latitude), longitude: String(place.longitude),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure',
    hourly: 'temperature_2m,precipitation_probability,weather_code,relative_humidity_2m,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max', forecast_days: '6', timezone: 'auto', temperature_unit: unit,
    wind_speed_unit: unit === 'celsius' ? 'kmh' : 'mph', precipitation_unit: unit === 'celsius' ? 'mm' : 'inch' });
  return `${API.forecast}?${params}`;
}
async function loadWeather(place) {
  selectedPlace = place;
  const requestId = ++activeRequest;
  clearError(); setLoading(true); el.status.textContent = `Loading weather for ${place.name}.`;
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const airUrl = new URL(API.airQuality);
    airUrl.search = new URLSearchParams({ latitude: String(place.latitude), longitude: String(place.longitude), current: 'us_aqi,european_aqi,pm2_5,pm10', timezone: 'auto' });
    const [forecastResult, airResult] = await Promise.allSettled([getJson(forecastUrl(place), controller.signal), getJson(airUrl, controller.signal)]);
    if (requestId !== activeRequest) return;
    if (forecastResult.status === 'rejected') throw forecastResult.reason;
    const data = forecastResult.value;
    renderWeather(data, place);
    renderAirQuality(airResult.status === 'fulfilled' ? airResult.value : null);
    renderAlerts(data, place);
    el.main.classList.remove('hidden'); el.status.textContent = `Weather loaded for ${place.name}.`;
    el.updated.textContent = `Updated ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
  } catch (error) {
    if (requestId !== activeRequest) return;
    showError(error.name === 'AbortError' ? 'The weather request took too long. Check your connection and try again.' : error.message || 'Unable to load weather.');
  } finally { clearTimeout(timer); if (requestId === activeRequest) setLoading(false); }
}
function renderWeather(data, place) {
  const current = data.current; const daily = data.daily; const condition = weatherFor(current.weather_code);
  const isDay = Number(current.is_day) === 1; const celsius = unit === 'celsius' ? Number(current.temperature_2m) : (Number(current.temperature_2m) - 32) * 5 / 9;
  const warmth = celsius >= 24 ? 'warm' : 'cool';
  el.city.textContent = place.name;
  el.location.textContent = [place.admin1, place.country].filter(Boolean).join(', ') || (place.name === 'Your location' ? 'Current location' : 'Selected location');
  el.date.textContent = weekday(current.time?.split('T')[0], { weekday: 'long', month: 'long', day: 'numeric' });
  el.temperature.textContent = `${formatTemp(current.temperature_2m)}${unitLabel()}`;
  el.description.textContent = condition.label; el.feels.textContent = `${formatTemp(current.apparent_temperature)}${unitLabel()}`;
  el.art.innerHTML = weatherIllustration(condition.art, isDay); el.art.setAttribute('aria-label', `${condition.label}${isDay ? '' : ', nighttime'}`);
  el.hero.dataset.condition = condition.condition; el.hero.dataset.time = isDay ? 'day' : 'night'; el.hero.dataset.warmth = warmth;
  document.body.dataset.sky = !isDay ? 'night' : condition.condition === 'clear' && warmth === 'warm' ? 'warm' : 'cool';
  el.localTime.textContent = formatClock(current.time); el.humidity.textContent = `${num(current.relative_humidity_2m)}%`;
  el.wind.textContent = `${num(current.wind_speed_10m)} ${unit === 'celsius' ? 'km/h' : 'mph'}`; el.pressure.textContent = `${num(current.surface_pressure)} hPa`;
  el.rain.textContent = `${num(data.hourly?.precipitation_probability?.[0])}%`;
  const humidity = Number(current.relative_humidity_2m); el.humidityNote.textContent = humidity >= 85 ? 'Quite humid outside' : humidity >= 65 ? 'A little muggy' : 'Air moisture';
  const windKmh = unit === 'celsius' ? Number(current.wind_speed_10m) : Number(current.wind_speed_10m) * 1.60934;
  el.windNote.textContent = windKmh >= 40 ? 'Very windy' : windKmh >= 20 ? 'Breezy outside' : 'A gentle breeze';
  el.sunrise.textContent = formatClock(daily.sunrise?.[0]); el.sunset.textContent = formatClock(daily.sunset?.[0]);
  el.advice.textContent = makeAdvice(current, data.hourly); renderHourly(data.hourly, current.time); renderForecast(daily); renderFavoriteButton();
}
function makeAdvice(current, hourly) {
  const rain = Number(hourly?.precipitation_probability?.[0]); const code = Number(current.weather_code);
  if ([61, 63, 65, 80, 81, 82, 95, 96, 99].includes(code) || rain >= 60) return 'Rain could make an appearance — a light layer might come in handy.';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Bundle up if you’re heading outside.';
  const tempC = unit === 'celsius' ? Number(current.temperature_2m) : (Number(current.temperature_2m) - 32) * 5 / 9;
  if (Number(current.is_day) === 1 && tempC >= 28) return 'A warm one today — remember to stay hydrated.';
  if ([0, 1, 2].includes(code)) return 'A lovely time to get outside.';
  return 'Here’s what the weather has in store for you.';
}
function renderHourly(hourly, currentTime) {
  if (!hourly?.time?.length) { el.hourly.textContent = 'Hourly forecast unavailable.'; return; }
  let start = hourly.time.findIndex((time) => time >= currentTime); if (start < 0) start = 0; el.hourly.replaceChildren();
  for (let i = start; i < Math.min(start + 8, hourly.time.length); i++) {
    const card = document.createElement('article'); card.className = 'hour-card'; const type = weatherFor(hourly.weather_code[i]);
    const timeLabel = i === start ? 'Now' : formatClock(hourly.time[i]).replace(' ', ''); const rain = Number(hourly.precipitation_probability?.[i]);
    card.innerHTML = `<span class="hour-time">${escapeHtml(timeLabel)}</span><i class="fa-solid ${type.icon}" aria-label="${type.label}" title="${type.label}"></i><strong class="hour-temp">${formatTemp(hourly.temperature_2m[i])}${unitLabel()}</strong><span class="hour-rain"><i class="fa-solid fa-droplet" aria-hidden="true"></i> ${Number.isFinite(rain) ? `${rain}%` : '—'}</span>`;
    el.hourly.append(card);
  }
}
function renderForecast(daily) {
  if (!daily?.time?.length) { el.forecast.textContent = 'Forecast unavailable.'; return; } el.forecast.replaceChildren();
  for (let i = 1; i < Math.min(6, daily.time.length); i++) {
    const type = weatherFor(daily.weather_code[i]); const row = document.createElement('div'); row.className = 'forecast-row';
    row.innerHTML = `<span class="forecast-day">${escapeHtml(weekday(daily.time[i]))}</span><i class="fa-solid ${type.icon}" aria-label="${type.label}" title="${type.label}"></i><span class="forecast-summary">${type.label}</span><span class="forecast-temps"><strong>${formatTemp(daily.temperature_2m_max[i])}</strong><span>${formatTemp(daily.temperature_2m_min[i])}</span></span>`;
    el.forecast.append(row);
  }
}
function renderAirQuality(data) {
  if (!data?.current) { el.aqi.textContent = '—'; el.aqiLevel.textContent = 'Unavailable'; el.aqiLevel.style.background = '#f0f2f5'; el.aqiLevel.style.color = '#8290a5'; el.aqiIndicator.style.marginLeft = '0%'; el.pm25.textContent = '— μg/m³'; el.pm10.textContent = '— μg/m³'; el.airNote.textContent = 'Air quality readings are temporarily unavailable.'; return; }
  const c = data.current; const aqi = Number(c.us_aqi); const bands = [{max:50,label:'Good',bg:'#e9f7ef',fg:'#3b9661'},{max:100,label:'Moderate',bg:'#fff5df',fg:'#a77921'},{max:150,label:'Sensitive groups',bg:'#fff0e4',fg:'#b66b31'},{max:200,label:'Unhealthy',bg:'#fff0ef',fg:'#b65149'},{max:300,label:'Very unhealthy',bg:'#f5efff',fg:'#7655a8'},{max:Infinity,label:'Hazardous',bg:'#fcecf2',fg:'#a54668'}];
  const band = bands.find((item) => aqi <= item.max) || bands[0]; el.aqi.textContent = Number.isFinite(aqi) ? String(Math.round(aqi)) : '—'; el.aqiLevel.textContent = band.label; el.aqiLevel.style.background = band.bg; el.aqiLevel.style.color = band.fg; el.aqiIndicator.style.marginLeft = `${Math.max(0, Math.min(100, aqi / 3))}%`; el.pm25.textContent = `${num(c.pm2_5, 1)} μg/m³`; el.pm10.textContent = `${num(c.pm10, 1)} μg/m³`; el.airNote.textContent = Number.isFinite(Number(c.european_aqi)) ? `European AQI ${Math.round(Number(c.european_aqi))} · Modelled estimate` : 'Modelled air quality estimate.';
}
function alertDefinitions(data, place) {
  const current = data.current; const hourly = data.hourly || {}; const alerts = [];
  const times = hourly.time || []; const start = Math.max(0, times.findIndex((time) => time >= current.time));
  const near = (key, hours = 3) => (hourly[key] || []).slice(start, start + hours);
  const rainValues = near('precipitation_probability'); const rainMax = Math.max(-1, ...rainValues.map(Number));
  if (rainMax >= 55) {
    const at = rainValues.findIndex((value) => Number(value) >= 55); const time = times[start + Math.max(0, at)];
    alerts.push({ id: 'rain', type: 'rain', icon: 'fa-cloud-showers-heavy', title: 'Rain on the way', detail: `${Math.round(rainMax)}% chance${time ? ` around ${formatClock(time)}` : ''}. You might want to bring a jacket.` });
  }
  const windValues = near('wind_speed_10m', 3).map(Number).filter(Number.isFinite);
  const peakWind = Math.max(Number(current.wind_speed_10m) || 0, ...windValues);
  const windKmh = unit === 'celsius' ? peakWind : peakWind * 1.60934;
  if (windKmh >= 40) alerts.push({ id: 'wind', type: 'wind', icon: 'fa-wind', title: 'Wind is picking up', detail: `Gusty conditions ahead, with winds around ${Math.round(peakWind)} ${unit === 'celsius' ? 'km/h' : 'mph'}. Take care outside.` });
  const humidity = Number(current.relative_humidity_2m);
  if (humidity >= 88) alerts.push({ id: 'humidity', type: 'humidity', icon: 'fa-droplet', title: 'It may feel humid', detail: `Humidity is ${Math.round(humidity)}%. Keep cool and take water if you’re heading out.` });
  return alerts.map((alert) => ({ ...alert, key: `${place.latitude.toFixed(2)},${place.longitude.toFixed(2)}:${alert.id}` }));
}
function readAlertHistory() { try { return JSON.parse(localStorage.getItem(ALERTS_KEY) || '{}'); } catch { return {}; } }
function renderAlerts(data, place) {
  const alerts = alertDefinitions(data, place); el.alertCount.textContent = String(alerts.length); el.alertCount.classList.toggle('has-alerts', alerts.length > 0); el.alertList.replaceChildren();
  if (!alerts.length) { el.alertList.innerHTML = '<p class="no-alerts">All clear — no weather alerts right now.</p>'; return; }
  const history = readAlertHistory(); const now = Date.now();
  alerts.forEach((alert) => {
    const item = document.createElement('article'); item.className = `weather-alert alert-${alert.type}`;
    item.innerHTML = `<i class="fa-solid ${alert.icon}" aria-hidden="true"></i><div><strong>${alert.title}</strong><span>${alert.detail}</span></div>`; el.alertList.append(item);
    const lastSent = Number(history[alert.key]) || 0;
    if (now - lastSent > 3 * 60 * 60 * 1000) {
      showToast(alert);
      if ('Notification' in window && Notification.permission === 'granted') {
        try { new Notification(`${alert.title} · ${place.name}`, { body: alert.detail, tag: alert.key, icon: '/favicon.ico' }); } catch { /* in-app alert remains available */ }
      }
      history[alert.key] = now;
    }
  });
  try { localStorage.setItem(ALERTS_KEY, JSON.stringify(history)); } catch { /* alerts still work for this session */ }
}
function showToast(alert) {
  const toast = document.createElement('div'); toast.className = `weather-toast toast-${alert.type}`; toast.setAttribute('role', 'status');
  toast.innerHTML = `<span class="toast-icon"><i class="fa-solid ${alert.icon}" aria-hidden="true"></i></span><span><strong>${alert.title}</strong><span>${alert.detail}</span></span><button class="toast-dismiss" type="button" aria-label="Dismiss alert"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>`;
  toast.querySelector('button').addEventListener('click', () => toast.remove()); el.toastRegion.append(toast); setTimeout(() => toast.remove(), 9000);
}
function getFavorites() { try { const data = JSON.parse(localStorage.getItem('weather-dashboard-favorites-v1') || '[]'); return Array.isArray(data) ? data.filter((p) => p && typeof p.name === 'string' && Number.isFinite(Number(p.latitude)) && Number.isFinite(Number(p.longitude))).slice(0, 5) : []; } catch { return []; } }
function saveFavorites(data) { try { localStorage.setItem('weather-dashboard-favorites-v1', JSON.stringify(data.slice(0, 5))); } catch { el.status.textContent = 'Your browser could not save this place.'; } }
function isFavorite(place) { return getFavorites().some((saved) => Number(saved.latitude) === Number(place.latitude) && Number(saved.longitude) === Number(place.longitude)); }
function renderFavoriteButton() { const saved = isFavorite(selectedPlace); el.favorite.classList.toggle('is-saved', saved); el.favorite.setAttribute('aria-label', saved ? 'Remove this city from pinned places' : 'Pin this city'); el.favorite.innerHTML = `<i class="${saved ? 'fa-solid' : 'fa-regular'} fa-bookmark" aria-hidden="true"></i>`; }
function renderFavorites() {
  const favorites = getFavorites(); el.favorites.replaceChildren(); el.savedEmpty.classList.toggle('hidden', favorites.length > 0);
  favorites.forEach((place) => { const button = document.createElement('button'); button.className = 'favorite-chip'; button.type = 'button'; button.innerHTML = `<i class="fa-solid fa-location-dot" aria-hidden="true"></i><span>${escapeHtml(place.name)}</span>`; button.addEventListener('click', () => { userHasChosenPlace = true; loadWeather(place); }); el.favorites.append(button); });
}
async function handleSearch(event) {
  event.preventDefault(); const query = el.search.value.trim(); if (!query) { el.search.focus(); return; } userHasChosenPlace = true; el.search.disabled = true;
  try { const place = await searchPlace(query); el.search.value = ''; await loadWeather(place); } catch (error) { showError(error.message || 'Could not find that place.'); } finally { el.search.disabled = false; }
}
function useCurrentLocation(automatic = false) {
  if (!navigator.geolocation) { if (!automatic) showError('Location is not supported. Search for a city instead.'); return; }
  if (!automatic) { userHasChosenPlace = true; clearError(); el.status.textContent = 'Finding your location…'; el.locate.disabled = true; }
  navigator.geolocation.getCurrentPosition((position) => {
    if (!automatic) el.locate.disabled = false; if (automatic && userHasChosenPlace) return;
    loadWeather({ name: 'Your location', country: '', latitude: position.coords.latitude, longitude: position.coords.longitude });
  }, (error) => {
    if (!automatic) { el.locate.disabled = false; showError(error.code === error.PERMISSION_DENIED ? 'Location access was declined. Search for a city instead.' : 'Could not determine location. Check your connection or search for a city.'); }
  }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
}
function changeUnit(next) {
  if (unit === next) return; unit = next; el.celsius.classList.toggle('active', unit === 'celsius'); el.fahrenheit.classList.toggle('active', unit === 'fahrenheit');
  el.celsius.setAttribute('aria-pressed', String(unit === 'celsius')); el.fahrenheit.setAttribute('aria-pressed', String(unit === 'fahrenheit')); loadWeather(selectedPlace);
}
function toggleFavorite() {
  const saved = getFavorites(); const index = saved.findIndex((p) => Number(p.latitude) === Number(selectedPlace.latitude) && Number(p.longitude) === Number(selectedPlace.longitude));
  if (index >= 0) saved.splice(index, 1); else { if (saved.length >= 5) saved.shift(); saved.push({ ...selectedPlace }); }
  saveFavorites(saved); renderFavorites(); renderFavoriteButton();
}
async function enableNotifications() {
  if (!('Notification' in window)) { showToast({ type: 'wind', icon: 'fa-bell', title: 'Notifications not supported', detail: 'Your browser does not support push notifications. Weather alerts will still appear here.' }); return; }
  if (Notification.permission === 'granted') { updateNotificationButton(); showToast({ type: 'humidity', icon: 'fa-bell', title: 'Alerts are on', detail: 'We’ll let you know when rain, strong wind, or high humidity is expected.' }); return; }
  if (Notification.permission === 'denied') { showToast({ type: 'wind', icon: 'fa-bell', title: 'Notifications are blocked', detail: 'Allow notifications in your browser settings to receive weather alerts.' }); return; }
  const result = await Notification.requestPermission(); updateNotificationButton();
  if (result === 'granted') showToast({ type: 'humidity', icon: 'fa-bell', title: 'Alerts are on', detail: 'Rain, wind, and humidity heads-ups will appear when the forecast calls for them.' });
}
function updateNotificationButton() {
  const enabled = 'Notification' in window && Notification.permission === 'granted'; el.notificationButton.classList.toggle('enabled', enabled);
  el.notificationButton.innerHTML = `<i class="fa-${enabled ? 'solid' : 'regular'} fa-bell" aria-hidden="true"></i><span>${enabled ? 'Alerts are on' : 'Turn on alerts'}</span>`;
}
function start() {
  renderFavorites(); updateNotificationButton();
  el.form.addEventListener('submit', handleSearch); el.locate.addEventListener('click', () => useCurrentLocation());
  el.celsius.addEventListener('click', () => changeUnit('celsius')); el.fahrenheit.addEventListener('click', () => changeUnit('fahrenheit'));
  el.favorite.addEventListener('click', toggleFavorite); el.retry.addEventListener('click', () => loadWeather(selectedPlace));
  el.notificationButton.addEventListener('click', enableNotifications);
  loadWeather(selectedPlace); useCurrentLocation(true);
  refreshTimer = setInterval(() => { if (document.visibilityState === 'visible') { el.updated.textContent = 'Refreshing…'; loadWeather(selectedPlace); } }, 15 * 60 * 1000);
  window.addEventListener('beforeunload', () => clearInterval(refreshTimer), { once: true });
}
document.addEventListener('DOMContentLoaded', start);
