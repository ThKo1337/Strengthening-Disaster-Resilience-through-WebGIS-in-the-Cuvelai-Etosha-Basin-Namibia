var map = L.map("map").setView([-18.3, 15.2], 9);
map.removeControl(map.zoomControl);

var osmLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 17,
  attribution: "© OpenStreetMap contributors, Thies Henrik Kolbow",
});
osmLayer.addTo(map);

var currentLayers = [];
let currentOpacity = 1;

function getColor(gridcode) {
  switch (gridcode) {
    case 1: return "#b2fdff";
    case 2: return "#51a7fd";
    case 3: return "#3b76dd";
    case 4: return "#8e2791";
    default: return "#ffffff";
  }
}

function showSpinner(show) {
  document.getElementById("loadingSpinner").style.display = show ? "block" : "none";
}

function loadGeoJsonLayers(fileNames, shouldFitBounds = true) {
  currentLayers.forEach((layer) => map.removeLayer(layer));
  currentLayers = [];

  if (!fileNames.length) return;

  showSpinner(true);

  Promise.all(
    fileNames.map((fileName) =>
      fetch("data/" + fileName)
        .then((response) => response.json())
        .then((data) => {
          const bounds = L.geoJSON(data).getBounds();
          var layer = L.vectorGrid.slicer(data, {
            vectorTileLayerStyles: {
              sliced: (properties) => ({
                fill: true,
                fillColor: getColor(properties.gridcode),
                weight: 0.2,
                color: "#000000",
                fillOpacity: currentOpacity,
              }),
            },
            interactive: true,
            maxZoom: 17,
          });
          layer.addTo(map);
          layer.bounds = bounds;
          currentLayers.push(layer);
        })
        .catch((err) => console.error("Error loading GeoJSON:", err))
    )
  )
    .then(() => {
      if (shouldFitBounds) {
        var allBounds = currentLayers.map((layer) => layer.bounds);
        if (allBounds.length > 0) {
          var combinedBounds = allBounds[0];
          allBounds.slice(1).forEach((bounds) => combinedBounds.extend(bounds));
          map.fitBounds(combinedBounds);
        }
      }
    })
    .finally(() => {
      showSpinner(false);
    });
}

document.querySelector('#districtSelect').addEventListener('sl-change', (event) => {
  const selectedFiles = event.target.value || [];
  loadGeoJsonLayers(selectedFiles, true);
});

document.querySelector('#opacity-slider').addEventListener('sl-change', (event) => {
  currentOpacity = parseFloat(event.target.value) / 100;
  const selectedFiles = Array.from(document.querySelector('#districtSelect').selectedOptions).map(opt => opt.value);
  loadGeoJsonLayers(selectedFiles, false);
});

L.control.scale({ position: "bottomright", metric: true, imperial: false }).addTo(map);

L.control.locate({
  position: 'topright',
  strings: { title: "Show me where I am!" },
  locateOptions: { enableHighAccuracy: true }
}).addTo(map);

document.querySelector('.search-toggle').addEventListener('click', () => {
  document.querySelector('.dropdown-container').classList.add('show');
  document.querySelector('.mobile-search').classList.add('hide');
});

document.addEventListener('click', (event) => {
  if (!event.target.closest('.dropdown-container') &&
      !event.target.closest('.search-toggle')) {
    document.querySelector('.dropdown-container').classList.remove('show');
    document.querySelector('.mobile-search').classList.remove('hide');
  }
});

document.querySelector('.info-toggle').addEventListener('click', () => {
  document.querySelector('#info-dialog').show();
});

document.querySelector('#info-dialog sl-button[slot="footer"]').addEventListener('click', () => {
  document.querySelector('#info-dialog').hide();
});

window.addEventListener('load', () => {
  const infoDialog = document.querySelector('#info-dialog');
  const firstVisit = localStorage.getItem('firstVisit');

  if (!firstVisit) {
    customElements.whenDefined('sl-dialog').then(() => {
      infoDialog.updateComplete.then(() => {
        infoDialog.show();
        localStorage.setItem('firstVisit', 'true');
      });
    });
  }
});

var legend = L.control({ position: 'bottomleft' });

legend.onAdd = function(map) {
  var div = L.DomUtil.create('div', 'legend');
  div.innerHTML = '<div class="title">Flood Risk</div>';
  var grades = [1, 2, 3, 4];
  var labels = ['Significant Risk', 'High Risk', 'Very High Risk', 'Extreme Risk'];
  for (var i = 0; i < grades.length; i++) {
    div.innerHTML +=
      '<div class="item"><i style="background:' + getColor(grades[i]) + '"></i> ' +
      labels[i] + '</div>';
  }
  return div;
};
legend.addTo(map);

const poiLegend = L.control({ position: 'bottomleft' });

poiLegend.onAdd = function(map) {
  const div = L.DomUtil.create('div', 'poi-legend');
  div.innerHTML += '<div class="title">Point of Interest</div>';

  const icons = [
    { label: 'Fuel', icon: 'fuel.png' },
    { label: 'Healthcare', icon: 'healthcare.png' },
    { label: 'Police', icon: 'police.png' },
    { label: 'Shelter', icon: 'shelter.png' }
  ];

  icons.forEach(item => {
    div.innerHTML += `
      <div class="item" style="display: flex; align-items: center; margin-bottom: 4px;">
        <img src="data/icons/${item.icon}" style="width: 20px; height: 20px; margin-right: 8px;">
        ${item.label}
      </div>
    `;
  });

  return div;
};

poiLegend.addTo(map);

function getCustomIcon(typus) {
  let iconFile;

  switch (typus) {
    case "Fuel":
      iconFile = "fuel.png";
      break;
    case "Healthcare":
      iconFile = "healthcare.png";
      break;
    case "Police":
      iconFile = "police.png";
      break;
    case "Shelter":
      iconFile = "shelter.png";
      break;
    default:
      iconFile = "default.png";
  }

  return L.icon({
    iconUrl: `data/icons/${iconFile}`,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -32]
  });
}

let poiLayer;

fetch("data/poi.geojson")
  .then((response) => response.json())
  .then((data) => {
  poiLayer = L.geoJSON(data, {
  pointToLayer: (feature, latlng) => {
    const typus = feature.properties.typus;
    const icon = getCustomIcon(typus);

    return L.marker(latlng, { icon: icon }).bindPopup(`
      <div style="min-width: 200px;">
        <strong>${feature.properties.name || "No name"}</strong><br><br>
        <strong>Type:</strong> ${feature.properties.typus || "—"}<br>
        <strong>Constituency:</strong> ${feature.properties.const || "—"}<br>
        <strong>Address:</strong> ${feature.properties.address || "—"}<br>
        <strong>Amenity:</strong> ${feature.properties.amenity || "—"}<br>
        <strong>Service:</strong> ${feature.properties.service || "—"}<br>
        <strong>Capacity:</strong> ${feature.properties.capacity || "—"}<br>
        <strong>Opening Hours:</strong> ${feature.properties.opening_ho || "—"}<br>
        <strong>Phone:</strong> ${feature.properties.phone || "—"}<br>
        <strong>Website:</strong> ${feature.properties.website || "—"}<br>
        <strong>Language(s):</strong> ${feature.properties.language || "—"}<br>
      </div>
    `);
  }
});

  })
  .catch((error) => console.error("Error loading POI GeoJSON:", error));

document.querySelector("#toggle-poi").addEventListener("sl-change", (event) => {
  if (event.target.checked) {
    if (poiLayer) poiLayer.addTo(map);
  } else {
    if (poiLayer) map.removeLayer(poiLayer);
  }
});



var satelliteLayer = L.tileLayer(
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  {
    attribution: 'Tiles © Esri',
    maxZoom: 17
  }
);

document.querySelector("#toggle-basemap").addEventListener("sl-change", (event) => {
  if (event.target.checked) {
    map.removeLayer(osmLayer);
    satelliteLayer.addTo(map);
  } else {
    map.removeLayer(satelliteLayer);
    osmLayer.addTo(map);
  }

  currentLayers.forEach((layer) => {
    map.removeLayer(layer);
    map.addLayer(layer);
  });
});

let mobileBasemapState = false;
document.querySelector(".mobile-basemap-toggle").addEventListener("click", () => {
  mobileBasemapState = !mobileBasemapState;
  document.querySelector("#toggle-basemap").checked = mobileBasemapState;
  document.querySelector("#toggle-basemap").dispatchEvent(new Event("sl-change"));
});

let mobilePoiState = false;
document.querySelector(".mobile-poi-toggle").addEventListener("click", () => {
  mobilePoiState = !mobilePoiState;
  document.querySelector("#toggle-poi").checked = mobilePoiState;
  document.querySelector("#toggle-poi").dispatchEvent(new Event("sl-change"));
});
