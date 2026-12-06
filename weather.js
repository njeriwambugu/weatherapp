// API key for OpenWeather API - normally would be stored securely in environment variables
// This is a placeholder, you'll need to replace it with your own API key from OpenWeatherMap
const API_KEY = 'YOUR_OPENWEATHER_API_KEY';

// DOM elements
const searchInput = document.getElementById('search-input');
const searchButton = document.getElementById('search-button');
const geolocationButton = document.getElementById('geolocation-button');
const cityName = document.getElementById('city-name');
const currentDate = document.getElementById('current-date');
const weatherIcon = document.getElementById('weather-icon');
const temperature = document.getElementById('temperature');
const weatherDescription = document.getElementById('weather-description');
const feelsLike = document.getElementById('feels-like');
const humidity = document.getElementById('humidity');
const windSpeed = document.getElementById('wind-speed');
const pressure = document.getElementById('pressure');
const sunriseTime = document.getElementById('sunrise-time');
const sunsetTime = document.getElementById('sunset-time');
const forecastContainer = document.getElementById('forecast-container');
const loader = document.getElementById('loader');
const mainContent = document.getElementById('main-content');
const errorMessage = document.getElementById('error-message');
const celsiusBtn = document.getElementById('celsius');
const fahrenheitBtn = document.getElementById('fahrenheit');
const aqiIndicator = document.getElementById('aqi-indicator');
const aqiLevel = document.getElementById('aqi-level');
const uvIndicator = document.getElementById('uv-indicator');
const uvLevel = document.getElementById('uv-level');

// Variables to store weather data
let currentWeatherData = null;
let currentUnit = 'metric'; // Default temperature unit (metric = Celsius)

// Chart instance
let temperatureChart = null;

// Event listeners
document.addEventListener('DOMContentLoaded', () => {
    // When the page loads, try to get weather for user's location
    getUserLocation();
    
    // Event listeners for search and unit conversion
    searchButton.addEventListener('click', handleSearch);
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSearch();
    });
    geolocationButton.addEventListener('click', getUserLocation);
    celsiusBtn.addEventListener('click', () => changeUnit('metric'));
    fahrenheitBtn.addEventListener('click', () => changeUnit('imperial'));
});

// Function to handle search
function handleSearch() {
    const city = searchInput.value.trim();
    if (city) {
        getWeatherByCity(city);
    }
}

// Function to get user's location
function getUserLocation() {
    showLoader();
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords;
                getWeatherByCoordinates(latitude, longitude);
            },
            (error) => {
                console.error('Error getting location:', error);
                hideLoader();
                showError('Unable to get your location. Please search for a city instead.');
                // Default to a popular city if geolocation fails
                getWeatherByCity('London');
            }
        );
    } else {
        hideLoader();
        showError('Geolocation is not supported by your browser. Please search for a city.');
        // Default to a popular city if geolocation is not supported
        getWeatherByCity('London');
    }
}

// Function to get weather by city name
async function getWeatherByCity(city) {
    showLoader();
    hideError();
    
    try {
        // Get current weather
        const weatherResponse = await fetch(
            `https://api.openweathermap.org/data/2.5/weather?q=${city}&units=${currentUnit}&appid=${API_KEY}`
        );
        
        if (!weatherResponse.ok) {
            throw new Error('City not found');
        }
        
        const weatherData = await weatherResponse.json();
        
        // Get 5-day forecast
        const forecastResponse = await fetch(
            `https://api.openweathermap.org/data/2.5/forecast?q=${city}&units=${currentUnit}&appid=${API_KEY}`
        );
        
        if (!forecastResponse.ok) {
            throw new Error('Forecast data not available');
        }
        
        const forecastData = await forecastResponse.json();
        
        // Get air quality data
        const { lat, lon } = weatherData.coord;
        const airQualityResponse = await fetch(
            `https://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lon}&appid=${API_KEY}`
        );
        
        if (!airQualityResponse.ok) {
            throw new Error('Air quality data not available');
        }
        
        const airQualityData = await airQualityResponse.json();
        
        // Get UV index and hourly data
        const oneCallResponse = await fetch(
            `https://api.openweathermap.org/data/3.0/onecall?lat=${lat}&lon=${lon}&units=${currentUnit}&exclude=minutely,alerts&appid=${API_KEY}`
        );
        
        let oneCallData = null;
        if (oneCallResponse.ok) {
            oneCallData = await oneCallResponse.json();
        }
        
        // Update UI with all the data
        updateUI(weatherData, forecastData, airQualityData, oneCallData);
        
    } catch (error) {
        console.error('Error fetching weather data:', error);
        showError('Unable to fetch weather data. Please check the city name and try again.');
    } finally {
        hideLoader();
    }
}

// Function to get weather by coordinates
function getWeatherByCoordinates(lat, lon) {
    showLoader();
    hideError();
    
    // Use reverse geocoding to get city name
    fetch(`https://api.openweathermap.org/geo/1.0/reverse?lat=${lat}&lon=${lon}&limit=1&appid=${API_KEY}`)
        .then(response => response.json())
        .then(data => {
            if (data && data.length > 0) {
                const cityName = data[0].name;
                searchInput.value = cityName;
                getWeatherByCity(cityName);
            } else {
                // If reverse geocoding fails, get weather directly by coordinates
                getWeatherDataByCoords(lat, lon);
            }
        })
        .catch(error => {
            console.error('Error with reverse geocoding:', error);
            getWeatherDataByCoords(lat, lon);
        });
}

// Function to get weather data directly by coordinates
async function getWeatherDataByCoords(lat, lon) {
    try {
        // Get current weather
        const weatherResponse = await fetch(
            `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=${currentUnit}&appid=${API_KEY}`
        );
        
        if (!weatherResponse.ok) {
            throw new Error('Weather data not available');
        }
        
        const weatherData = await weatherResponse.json();
        searchInput.value = weatherData.name;
        
        // Continue with forecast and other data
        getWeatherByCity(weatherData.name);
        
    } catch (error) {
        console.error('Error fetching weather by coordinates:', error);
        hideLoader();
        showError('Unable to fetch weather data for your location.');
    }
}

// Function to update UI with weather data
function updateUI(weatherData, forecastData, airQualityData, oneCallData) {
    // Store the current weather data
    currentWeatherData = weatherData;
    
    // Update current weather section
    cityName.textContent = `${weatherData.name}, ${weatherData.sys.country}`;
    currentDate.textContent = formatDate(new Date());
    weatherIcon.src = `https://openweathermap.org/img/wn/${weatherData.weather[0].icon}@2x.png`;
    temperature.textContent = `${Math.round(weatherData.main.temp)}°${currentUnit === 'metric' ? 'C' : 'F'}`;
    weatherDescription.textContent = weatherData.weather[0].description;
    feelsLike.textContent = `${Math.round(weatherData.main.feels_like)}°${currentUnit === 'metric' ? 'C' : 'F'}`;
    humidity.textContent = `${weatherData.main.humidity}%`;
    windSpeed.textContent = `${Math.round(weatherData.wind.speed)} ${currentUnit === 'metric' ? 'm/s' : 'mph'}`;
    pressure.textContent = `${weatherData.main.pressure} hPa`;
    
    // Update sunrise and sunset times
    const sunriseDate = new Date(weatherData.sys.sunrise * 1000);
    const sunsetDate = new Date(weatherData.sys.sunset * 1000);
    sunriseTime.textContent = formatTime(sunriseDate);
    sunsetTime.textContent = formatTime(sunsetDate);
    
    // Update forecast
    updateForecast(forecastData);
    
    // Update air quality
    updateAirQuality(airQualityData);
    
    // Update UV index and temperature chart if one call data is available
    if (oneCallData) {
        updateUVIndex(oneCallData);
        updateTemperatureChart(oneCallData);
    } else {
        // If one call data is not available, use dummy data for chart
        const dummyData = generateDummyTemperatureData(weatherData.main.temp);
        updateTemperatureChart({ hourly: dummyData });
    }
    
    // Show main content
    mainContent.classList.remove('hidden');
}

// Function to update forecast section
function updateForecast(forecastData) {
    forecastContainer.innerHTML = '';
    
    // Group forecast by day
    const dailyForecasts = {};
    forecastData.list.forEach(item => {
        const date = new Date(item.dt * 1000);
        const day = date.toISOString().split('T')[0];
        
        // Skip today
        if (new Date().toISOString().split('T')[0] === day) return;
        
        // Take the forecast for 12:00 (noon) or the first available time for each day
        if (!dailyForecasts[day] || Math.abs(date.getHours() - 12) < Math.abs(new Date(dailyForecasts[day].dt * 1000).getHours() - 12)) {
            dailyForecasts[day] = item;
        }
    });
    
    // Convert to array and limit to 5 days
    const forecasts = Object.values(dailyForecasts).slice(0, 5);
    
    // Create forecast items
    forecasts.forEach(forecast => {
        const date = new Date(forecast.dt * 1000);
        const dayName = formatDay(date);
        const icon = forecast.weather[0].icon;
        const temp = Math.round(forecast.main.temp);
        const description = forecast.weather[0].description;
        
        const forecastItem = document.createElement('div');
        forecastItem.className = 'forecast-item';
        forecastItem.innerHTML = `
            <p class="forecast-date">${dayName}</p>
            <img src="https://openweathermap.org/img/wn/${icon}.png" alt="${description}">
            <p class="forecast-temp">${temp}°${currentUnit === 'metric' ? 'C' : 'F'}</p>
            <p class="forecast-description">${description}</p>
        `;
        
        forecastContainer.appendChild(forecastItem);
    });
}

// Function to update air quality data
function updateAirQuality(airQualityData) {
    const aqi = airQualityData.list[0].main.aqi;
    const aqiLabels = ['Good', 'Fair', 'Moderate', 'Poor', 'Very Poor'];
    
    // Set width of indicator (1-5 corresponds to 0-100%)
    aqiIndicator.style.width = `${aqi * 20}%`;
    aqiLevel.textContent = aqiLabels[aqi - 1] || 'Unknown';
}

// Function to update UV index
function updateUVIndex(oneCallData) {
    const uvi = oneCallData.current?.uvi || 0;
    let uvCategory;
    let uvPercentage;
    
    if (uvi < 3) {
        uvCategory = 'Low';
        uvPercentage = (uvi / 3) * 20;
    } else if (uvi < 6) {
        uvCategory = 'Moderate';
        uvPercentage = 20 + ((uvi - 3) / 3) * 20;
    } else if (uvi < 8) {
        uvCategory = 'High';
        uvPercentage = 40 + ((uvi - 6) / 2) * 20;
    } else if (uvi < 11) {
        uvCategory = 'Very High';
        uvPercentage = 60 + ((uvi - 8) / 3) * 20;
    } else {
        uvCategory = 'Extreme';
        uvPercentage = 80 + ((uvi - 11) / 5) * 20;
    }
    
    // Cap at 100%
    uvPercentage = Math.min(uvPercentage, 100);
    
    uvIndicator.style.width = `${Math.max(5, uvPercentage)}%`;
    uvLevel.textContent = `${uvCategory} (${uvi.toFixed(1)})`;
}

// Function to update temperature chart
function updateTemperatureChart(oneCallData) {
    const chartCanvas = document.getElementById('temperature-chart');
    const hourlyData = oneCallData.hourly || [];
    
    // Extract data for the next 24 hours
    const labels = [];
    const temperatures = [];
    
    for (let i = 0; i < Math.min(24, hourlyData.length); i++) {
        const date = new Date(hourlyData[i].dt * 1000);
        labels.push(formatTime(date));
        temperatures.push(Math.round(hourlyData[i].temp));
    }
    
    // If a chart already exists, destroy it
    if (temperatureChart) {
        temperatureChart.destroy();
    }
    
    // Create new chart
    temperatureChart = new Chart(chartCanvas, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: `Temperature (°${currentUnit === 'metric' ? 'C' : 'F'})`,
                data: temperatures,
                backgroundColor: 'rgba(46, 134, 222, 0.2)',
                borderColor: '#2e86de',
                borderWidth: 2,
                tension: 0.4,
                pointRadius: 3,
                pointBackgroundColor: '#ffffff',
                pointBorderColor: '#2e86de',
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    mode: 'index',
                    intersect: false
                }
            },
            scales: {
                y: {
                    beginAtZero: false,
                    grid: {
                        display: true,
                        color: 'rgba(0, 0, 0, 0.05)'
                    }
                },
                x: {
                    grid: {
                        display: false
                    }
                }
            }
        }
    });
}

// Function to change temperature unit
function changeUnit(unit) {
    currentUnit = unit;
    if (currentWeatherData) {
        getWeatherByCity(currentWeatherData.name);
    }
}

// Utility functions
function showLoader() {
    loader.classList.remove('hidden');
    mainContent.classList.add('hidden');
}

function hideLoader() {
    loader.classList.add('hidden');
}

function showError(message) {
    errorMessage.classList.remove('hidden');
    errorMessage.textContent = message;
}

function hideError() {
    errorMessage.classList.add('hidden');
}

function formatDate(date) {
    return date.toLocaleDateString(undefined, {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
}

function formatTime(date) {
    return date.toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit'
    });
}

function formatDay(date) {
    return date.toLocaleDateString(undefined, { weekday: 'long' });
}

function generateDummyTemperatureData(baseTemp) {
    const dummyData = [];
    for (let i = 0; i < 24; i++) {
        dummyData.push({
            dt: Date.now() / 1000 + i * 3600,
            temp: baseTemp + Math.sin(i / 3) * 3
        });
    }
    return dummyData;
}